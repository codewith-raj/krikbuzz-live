import {
  deliver,
  fresh,
  next,
  simulate,
  target,
  type State,
  type Ball,
  type Outcome,
} from '../shared/cricket.ts'
import { leagueGames, finalGame } from '../shared/bpl.ts'
import { rscGames, rscFinal } from '../shared/rsc.ts'
import type { Room, Schedule } from '../shared/schedule.ts'
import { transaction, db, emit, state, type Tx } from './db.ts'
import { demoInterval, settle } from './game.ts'
import { finishMatch, league } from './league.ts'
import { seasonDelivery } from './season.ts'
import { archive, finishCupMatch, rising } from './tournaments.ts'

const minute = 60000,
  day = 1440 * minute
// Fixed-offset broadcast day. Settings are pinned in PostgreSQL at activation.
export const defaults = {
  cap: 6,
  offsetMinutes: 330,
  resetMinute: 0,
  bplMs: 30 * minute,
  rscMs: 50 * minute,
  gapMs: 60 * minute,
}
type Config = typeof defaults
export function calendar(cfg: Config) {
  const { cap, bplMs, rscMs, gapMs, offsetMinutes, resetMinute } = cfg
  const interval = day / cap
  if (
    !Object.values(cfg).every(Number.isSafeInteger) ||
    cap < 1 ||
    !Number.isInteger(interval) ||
    bplMs < 1000 ||
    rscMs < 1000 ||
    gapMs < 1 ||
    bplMs + gapMs > interval ||
    resetMinute < 0 ||
    resetMinute >= 1440 ||
    Math.abs(offsetMinutes) > 840
  )
    throw Error('Invalid broadcast schedule or insufficient BPL cooldown')
  const offset = (offsetMinutes - resetMinute) * minute
  const localDay = (t: number) => Math.floor((t + offset) / day)
  const midnight = (t: number) => localDay(t) * day - offset
  const slot = (t: number) => Math.floor((t - midnight(t)) / interval)
  return { interval, localDay, midnight, slot }
}
type Plan = { origin: number; duration: number; deliveries: Outcome[]; index: number }
type Clock = { active: Room; nextBpl: number; config: Config; demo?: Plan; rsc?: Plan }
type Row = { state: State; seq: number }
// "demo" remains the historical BPL key in persisted broadcast plans and archives.
export const storageId = (id: Room) => (id === 'demo' ? 'bpl' : 'rsc')
const parked = Number.MAX_SAFE_INTEGER
function opening(room: Room, cycle = 1, game = 1): State {
  return room === 'demo'
    ? fresh(cycle, null, game)
    : { ...fresh(cycle, null, null, 2, true), rsc: game }
}
// Compute the private stream once. Only deliveries whose deadlines have passed
// are published. A deployment cannot change the length of an in-flight game.
function plan(row: Row, origin: number, duration: number): Plan {
  let s = row.state
  let seq = row.seq
  const deliveries: Outcome[] = []
  while (!s.result) {
    const before = next(s)
    seq++
    const value =
      before.bpl && before.openingSeq
        ? seasonDelivery(seq, before)
        : simulate(seq, 719 + s.cycle * 31, before)
    deliveries.push(value)
    s = deliver(before, value, seq, 0).score
  }
  return { origin, duration, deliveries, index: 0 }
}
function deadline(p: Plan, index = p.index) {
  return (
    p.origin +
    (p.deliveries.length === 1 ? 0 : Math.floor((index * p.duration) / (p.deliveries.length - 1)))
  )
}
// Publish only the cutoff. Wides and no-balls extend an over, but the first
// delivery of the predicted over always locks it, even when that ball is illegal.
export function predictionWindow(k: Clock, row: Row, now: number) {
  const p = k[k.active]
  let s = row.state
  const pick = target(s)
  if (!p || !pick) return null
  for (let i = p.index; i < p.deliveries.length; i++) {
    const at = deadline(p, i)
    if (at >= k.nextBpl) return { target: pick, now, closesAt: k.nextBpl, pausing: true }
    s = deliver(s, p.deliveries[i], row.seq + i - p.index + 1, at, k.active).score
    const after = target(s)
    if (
      s.result ||
      !after ||
      after.over !== pick.over ||
      after.innings !== pick.innings ||
      after.cycle !== pick.cycle
    )
      return { target: pick, now, closesAt: at, pausing: false }
  }
  return null
}

export async function currentWindow(room: string) {
  if (room === 'demo') {
    const row = await state(room)
    if (!row.state.exhibition || !Number(row.due)) return null
    const remaining = row.state.started && !row.state.ended ? 6 - (row.state.legalBalls % 6) : 0
    return {
      target: target(row.state),
      closesAt: Number(row.due) + remaining * demoInterval,
      now: Date.now(),
      pausing: false,
      estimated: true,
      remaining,
    }
  }
  // One snapshot keeps the cursor and scoreboard consistent during a handoff.
  const {
    rows: [row],
  } = await db.query<Row & { body: Clock }>(
    "SELECT body, state, seq FROM broadcast JOIN matches ON matches.id=CASE WHEN body->>'active'='demo' THEN 'bpl' ELSE 'rsc' END WHERE broadcast.id AND matches.id=$1",
    [room],
  )
  return row ? predictionWindow(row.body, row, Date.now()) : null
}

function due(k: Clock) {
  const p = k[k.active]
  return p ? Math.min(deadline(p), k.nextBpl) : k.nextBpl
}
function schedule(k: Clock, now: number): Schedule {
  const { active, nextBpl, config } = k
  const changeAt = active === 'demo' ? k.demo!.origin + k.demo!.duration : nextBpl
  return {
    active,
    matchId: storageId(active),
    nextBpl,
    changeAt,
    now,
    interval: calendar(config).interval,
    bplMs: config.bplMs,
    rscMs: config.rscMs,
    rscRemaining: k.rsc
      ? k.rsc.origin + k.rsc.duration - (active === 'demo' ? changeAt : now)
      : config.rscMs,
  }
}
async function save(c: Tx, id: Room, row: Row) {
  // Disable the legacy per-room timer, including while old workers drain.
  await c.query('UPDATE matches SET seq=$2,state=$3,due=$4 WHERE id=$1', [
    storageId(id),
    row.seq,
    row.state,
    parked,
  ])
}
async function reset(c: Tx, id: Room, row: Row, at: number) {
  const s = row.state
  const game = (s.rsc ?? s.bpl ?? 0) + 1
  const final = game > (id === 'demo' ? finalGame : rscFinal)
  if (final) await archive(c, id, at)
  row.state = opening(id, s.cycle + 1, final ? 1 : game)
  await c.query('INSERT INTO cycles VALUES($1,$2,NULL) ON CONFLICT DO NOTHING', [
    storageId(id),
    row.state.cycle,
  ])
  await save(c, id, row)
}
async function activate(c: Tx, now: number, config: Config, demo: Row) {
  const { midnight, interval, localDay } = calendar(config)
  const start = midnight(now)
  const k: Clock = { active: 'rsc', nextBpl: start, config }
  await c.query("INSERT INTO matches(id,state,due) VALUES('rsc',$1,$2)", [opening('rsc'), parked])
  await c.query("INSERT INTO cycles VALUES('rsc',1,NULL)")
  if (demo.seq || demo.state.result) {
    // One-time cutover. Do not replay slots over matches played by the old engine.
    const {
      rows: [{ last, used }],
    } = await c.query(
      `SELECT max(at)::float8 AS last,count(*) FILTER(WHERE first_at >= $1)::int AS used FROM
  (SELECT max((body->>'timestamp')::bigint) at,min((body->>'timestamp')::bigint) first_at FROM balls WHERE match_id='demo' GROUP BY cycle) history`,
      [start],
    )
    let available = Math.max(now, last + config.gapMs)
    if (demo.state.result) await reset(c, 'demo', demo, last)
    else if (demo.state.legalBalls || demo.state.started || demo.state.first) {
      k.active = 'demo'
      k.demo = plan(demo, now, config.bplMs)
      available = now + config.bplMs + config.gapMs
    }
    k.nextBpl =
      start + Math.max(Math.min(used, config.cap), Math.ceil((available - start) / interval)) * interval
    if (localDay(k.nextBpl) > localDay(now) + 1) throw Error('Invalid legacy timestamps')
  }
  await save(c, 'demo', demo)
  if (k.active === 'rsc' && k.nextBpl > start) {
    k.rsc = plan({ state: opening('rsc'), seq: 0 }, now, config.rscMs)
  }
  return k
}
async function begin(c: Tx, k: Clock, id: Room, row: Row, at: number) {
  const s = row.state
  if (id === 'demo') {
    const { interval, localDay, slot } = calendar(k.config)
    await c.query('INSERT INTO bpl_slots VALUES($1,$2,$3,$4)', [at, localDay(at), slot(at), s.cycle])
    k.nextBpl = at + interval
    s.openingSeq = row.seq + 1
    if (s.bpl! > leagueGames) s.playoffs = (await league(c)).playoffs.map((p) => p.sides ?? [])
  } else if (s.rsc! > rscGames) s.playoffs = (await rising(c)).playoffs.map((p) => p.sides ?? [])
  await save(c, id, row)
  k.active = id
  k[id] = plan(row, at, id === 'demo' ? k.config.bplMs : k.config.rscMs)
}
async function publish(c: Tx, room: Room, row: Row, balls: Ball[], now: number) {
  const id = storageId(room)
  await c.query(
    `INSERT INTO balls(match_id,seq,cycle,innings,over_no,body,producer)
 SELECT $1,(b->>'seq')::int,(b->>'cycle')::int,(b->>'innings')::int,(b->>'over')::int,b,'scheduler'
 FROM jsonb_array_elements($2::jsonb) b`,
    [id, JSON.stringify(balls)],
  )
  await save(c, room, row)
  await c.query(
    "INSERT INTO jobs(match_id,seq,kind,backfill) SELECT $1,unnest($2::int[]),'commentary',unnest($3::boolean[])",
    [id, balls.map((b) => b.seq), balls.map((b) => b.timestamp < now - 30000)],
  )
  const picks =
    balls.length <= 2 ||
    (
      await c.query(
        "SELECT 1 FROM predictions WHERE match_id=$1 AND cycle=$2 AND status IN ('picked','locked') LIMIT 1",
        [id, row.state.cycle],
      )
    ).rowCount
  for (const b of balls) {
    if (picks) await settle(c, b)
    if (b.timestamp >= now - 60000) {
      await emit(c, id, b)
      if (b.wicket)
        await c.query(
          'INSERT INTO alerts(sub_id,seq) SELECT id,$2 FROM subscriptions WHERE match_id=$1',
          [id, b.seq],
        )
    }
    if (b.score.ended)
      await c.query("INSERT INTO jobs(match_id,seq,kind,backfill) VALUES($1,$2,'summary',$3)", [
        id,
        b.seq,
        b.timestamp < now - 300000,
      ])
  }
  const last = balls.at(-1)!
  if (last.score.result) {
    await c.query('UPDATE cycles SET result=$3 WHERE match_id=$1 AND cycle=$2', [
      id,
      last.cycle,
      last.score.result,
    ])
    if (room === 'demo') await finishMatch(c, last)
    else await finishCupMatch(c, last)
  }
}
// Called once under the broadcast lock. Retain all historical demo cursors.
async function splitRooms(c: Tx, scheduled: boolean) {
  const old = await state('demo', c, true)
  const s = old.state
  const active = !s.result && (s.started || s.legalBalls || s.first)
  const carried = active
    ? (
        await c.query("SELECT count(*)::int AS n FROM balls WHERE match_id='demo' AND cycle=$1", [
          s.cycle,
        ])
      ).rows[0].n
    : 0
  const copy = { ...s }
  if (carried && copy.openingSeq) copy.openingSeq = 1
  await c.query("INSERT INTO matches VALUES('bpl',$1,$2,$3)", [carried, copy, parked])
  await c.query("INSERT INTO cycles VALUES('bpl',$1,$2)", [s.cycle, s.result ?? null])
  if (carried) {
    await c.query(
      `INSERT INTO balls(match_id,seq,cycle,innings,over_no,body,commentary)
   SELECT 'bpl',seq-$2,cycle,innings,over_no,
    body || jsonb_build_object('matchId','bpl','seq',seq-$2,'score',
      CASE WHEN body->'score' ? 'openingSeq' THEN jsonb_set(body->'score','{openingSeq}','1') ELSE body->'score' END),commentary
   FROM balls WHERE match_id='demo' AND cycle=$1`,
      [s.cycle, old.seq - carried],
    )
  }
  if (scheduled || old.seq) {
    await c.query(
      "UPDATE predictions SET match_id='bpl' WHERE match_id='demo' AND cycle=$1 AND status IN ('picked','locked')",
      [s.cycle],
    )
  }
  const cycle = old.seq || scheduled ? s.cycle + 1 : s.cycle
  await c.query("INSERT INTO cycles VALUES('demo',$1,NULL) ON CONFLICT DO NOTHING", [cycle])
  await c.query("UPDATE matches SET state=$1,due=0 WHERE id='demo'", [
    { ...fresh(cycle, null, 1, 2, false), exhibition: true },
  ])
}
export async function initializeDemo() {
  if ((await db.query("SELECT 1 FROM matches WHERE id='bpl'")).rowCount) return
  await transaction(async (c) => {
    const {
      rows: [row],
    } = await c.query('SELECT body FROM broadcast WHERE id FOR UPDATE')
    if (!(await c.query("SELECT 1 FROM matches WHERE id='bpl'")).rowCount)
      await splitRooms(c, !!row.body)
  })
}
async function tick(c: Tx, now: number, config: Config) {
  const {
    rows: [stored],
  } = await c.query('SELECT * FROM broadcast WHERE id FOR UPDATE')
  const exists = (await c.query("SELECT 1 FROM matches WHERE id='bpl'")).rowCount
  if (!exists) await splitRooms(c, !!stored.body)
  if (stored.due > now) return stored.body as Clock
  const demo = await state('bpl', c, true)
  const k: Clock = stored.body ?? (await activate(c, now, config, demo))
  const rows = { demo, rsc: await state('rsc', c, true) }
  let completed = 0
  while (due(k) <= now) {
    if (k.nextBpl <= now && (!k.rsc || deadline(k.rsc) >= k.nextBpl) && k.active === 'rsc') {
      // Freeze the RSC virtual clock. An equal deadline belongs to BPL.
      if (k.rsc) k.rsc.origin += k.config.bplMs
      await begin(c, k, 'demo', demo, k.nextBpl)
    }
    const id = k.active,
      p = k[id]!,
      row = rows[id]
    const balls: Ball[] = []
    while (p.index < p.deliveries.length && deadline(p) <= now && deadline(p) < k.nextBpl) {
      const at = deadline(p)
      const b = deliver(row.state, p.deliveries[p.index++], ++row.seq, at, storageId(id))
      row.state = b.score
      balls.push(b)
    }
    if (!balls.length) throw Error('Clock failed to advance')
    await publish(c, id, row, balls, now)
    if (row.state.result) {
      const end = balls.at(-1)!.timestamp
      await reset(c, id, row, end)
      delete k[id]
      k.active = 'rsc'
      if (!k.rsc) await begin(c, k, 'rsc', rows.rsc, end)
      completed++
    } else if (completed >= 4) break
    if (completed >= 4 && due(k) < now - 60000) break
  }
  await c.query('UPDATE broadcast SET body=$1,due=$2 WHERE id', [k, due(k)])
  return k
}
// Polling replicas can sleep until the last committed deadline. An HTTP snapshot
// always rechecks PostgreSQL, even when a local process has a cached wake time.
let wake = 0
export async function pulse() {
  if (Date.now() >= wake) await syncClock()
}
export async function syncClock(at?: number, config = defaults) {
  let now = at ?? Date.now()
  const {
    rows: [stored],
  } = await db.query(
    "SELECT body,due,EXISTS(SELECT 1 FROM matches WHERE id='bpl') AS split FROM broadcast WHERE id",
  )
  let k: Clock = stored.body
  if (!stored.split || !k || Number(stored.due) <= now) {
    do {
      k = await transaction((c) => tick(c, now, config))
      now = at ?? Date.now()
    } while (due(k) <= now)
  }
  if (at === undefined) wake = due(k)
  return schedule(k, now)
}
