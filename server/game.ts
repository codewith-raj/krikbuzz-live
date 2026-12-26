import { initializeDemo } from './scheduler.ts'
export const demoInterval = 2250
import {
  award,
  bucket,
  buckets,
  deliver,
  fresh,
  next,
  type State,
  simulate,
  target,
  type Outcome,
  type Ball,
  type Target,
} from '../shared/cricket.ts'
import { finalGame, leagueGames } from '../shared/bpl.ts'
import { seasonDelivery } from './season.ts'
import { finishMatch, league } from './league.ts'
import { transaction, state, Problem, emit, type Tx } from './db.ts'
import { markets, results, type Question } from '../shared/predictions.ts'
const lockPicks =
  "UPDATE predictions SET status='locked' WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND over_no=$4 AND status='picked'"
export async function settle(c: Tx, b: Ball, locked = false) {
  const { matchId: id, cycle, innings, over, score: s } = b
  const key = [id, cycle, innings, over]
  if (!locked) await c.query(lockPicks, key)
  if (!s.started || s.ended) {
    const actual = bucket(s.overRuns)
    const { rows } = await c.query<{ body: Ball }>(
      'SELECT body FROM balls WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND over_no=$4 AND seq<=$5 ORDER BY seq',
      [...key, b.seq],
    )
    const answers = results(rows.map((r) => r.body))
    if (answers.runs !== actual) throw Error('Over score disagrees with deliveries')
    const { rowCount } = await c.query(
      `UPDATE predictions SET status='settled',actual=($5::jsonb ->> question),runs=$9,
      points=CASE WHEN question='runs' THEN CASE bucket WHEN '0-5' THEN $6::int WHEN '6-10' THEN $7::int ELSE $8::int END
      WHEN bucket=($5::jsonb ->> question) THEN 10 ELSE 0 END
 WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND over_no=$4 AND status='locked'`,
      [...key, answers, ...buckets.map((x) => award(x, actual)), s.overRuns],
    )
    if (s.ended)
      await c.query(
        "UPDATE predictions SET status='void' WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND status='picked'",
        key.slice(0, 3),
      )
    if (rowCount) await emit(c, id, { type: 'leaderboard' })
  }
}
// Independent of the broadcast scheduler, viewers and inference. PostgreSQL
// serializes replica wakeups. Only the winner moves the persisted deadline.
export function runDemo() {
  let stopped = false,
    ready = false,
    owned = false,
    failures = 0
  let timer: NodeJS.Timeout | undefined
  async function tick() {
    let delay = demoInterval
    try {
      if (!ready) {
        await initializeDemo()
        ready = true
        console.info('Match clock online')
      }
      if (stopped) return
      const started = performance.now()
      const b = await advance('demo', false, undefined, 'resident', (remaining) => {
        delay = remaining
      })
      delay = Math.max(20, Math.min(demoInterval, delay) - (performance.now() - started))
      if (b && (failures || !owned)) {
        owned = true
        console.info('Resident committed', b.seq)
      }
      failures = 0
    } catch (e) {
      if (!stopped) console.warn('Resident clock retry', e instanceof Error ? e.name : 'error')
      delay = Math.min(500, 50 * 2 ** Math.min(4, failures++)) + Math.random() * 40
    }
    if (!stopped) timer = setTimeout(tick, delay)
  }
  void tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
type Producer = 'resident' | 'gateway' | 'admin' | 'manual'
export async function advance(
  id: string,
  force = false,
  outcome?: Outcome,
  producer: Producer = force ? 'admin' : 'manual',
  sleepUntil?: (ms: number) => void,
) {
  return transaction(async (c) => {
    const row = await state(id, c, true)
    if (
      (id === 'bpl' || id === 'rsc') &&
      (await c.query('SELECT 1 FROM broadcast WHERE body IS NOT NULL')).rowCount
    ) {
      if (force) throw new Problem(409, 'Scheduled matches advance automatically.')
      return
    }
    const now = Number(
      (await c.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0]
        .ms,
    )
    if (id === 'demo' && row.state.result && row.state.bpl === finalGame) {
      if (force) throw new Problem(409, 'The BPL final is complete.')
      return
    }
    const remaining = Number(row.due) - now
    if (!force && remaining > 0) {
      sleepUntil?.(remaining)
      return
    }
    if (!force && id === 'demo' && Number(row.due) > 0 && remaining < -(3000 - demoInterval))
      console.warn('Overdue demo', row.seq, -remaining, producer)
    return appendBall(c, id, row, now, outcome, producer)
  })
}

export async function restartBpl(expectedStart: number) {
  return transaction(async (c) => {
    const row = await state('demo', c, true)
    if ((await c.query('SELECT 1 FROM broadcast WHERE body IS NOT NULL')).rowCount)
      throw Error('Scheduled season is managed by broadcast clock')
    const current = row.state.cycle - (row.state.bpl ?? 0) + 1
    if (expectedStart !== current)
      throw Error('Season already changed or missing expected season start')
    // A first-over pick can reserve the next cycle before the fixture begins.
    const { rows } = await c.query("SELECT max(cycle)+1 AS start FROM cycles WHERE match_id='demo'")
    const start = rows[0].start
    await c.query(
      "UPDATE predictions SET status='void' WHERE match_id='demo' AND cycle >= $1 AND status IN ('picked','locked')",
      [row.state.cycle],
    )
    await c.query("INSERT INTO cycles VALUES('demo',$1,NULL)", [start])
    const first = await appendBall(
      c,
      'demo',
      { seq: row.seq, state: fresh(start, null, 1) },
      Date.now(),
    )
    return { startCycle: start, game: first.score.bpl, seq: first.seq }
  })
}

async function appendBall(
  c: Tx,
  id: string,
  row: { seq: number; state: State },
  now: number,
  outcome?: Outcome,
  producer: Producer = 'admin',
) {
  const seq = row.seq + 1
  const current = next(row.state)
  if (
    id === 'demo' &&
    current.format &&
    current.bpl &&
    !current.first &&
    !current.started &&
    !current.legalBalls
  ) {
    current.openingSeq = seq
    if (current.bpl > leagueGames) {
      const { playoffs } = await league(c)
      current.playoffs = playoffs.flatMap((slot) => (slot.sides ? [slot.sides] : []))
      if (!current.playoffs[current.bpl - leagueGames - 1]) throw Error('Unresolved BPL bracket')
    }
  }
  const value =
    outcome ??
    (current.openingSeq
      ? seasonDelivery(seq, current)
      : simulate(seq, Number(process.env.SEED ?? 719), current))
  const b = deliver(current, value, seq, now, id)
  const { rows } = await c.query<{ pending: boolean }>(
    `WITH fixture AS (
      INSERT INTO cycles(match_id,cycle) SELECT $1,$2 WHERE $2::int<>$10
      ON CONFLICT DO NOTHING
    ), delivery AS (
      INSERT INTO balls(match_id,seq,cycle,innings,over_no,body,producer) VALUES($1,$5,$2,$3,$4,$6,$12)
    ), ownership AS (
      INSERT INTO demo_heartbeat(singleton,beat) SELECT true,clock_timestamp() WHERE $12='resident' AND $1='demo'
      ON CONFLICT(singleton) DO UPDATE SET beat=excluded.beat
    ), snapshot AS (
      UPDATE matches SET seq=$5,state=$6::jsonb->'score',due=$7 WHERE id=$1
    ), result AS (
      UPDATE cycles SET result=$11 WHERE match_id=$1 AND cycle=$2 AND $11::text IS NOT NULL
    ), jobs_added AS (
      INSERT INTO jobs(match_id,seq,kind) SELECT $1,$5,unnest($8::text[])
    ), notifications AS (
      INSERT INTO alerts(sub_id,seq) SELECT id,$5 FROM subscriptions WHERE match_id=$1 AND $9::boolean
    ), locked AS (
      ${lockPicks}
    ), published AS (
      INSERT INTO outbox(match_id,body) SELECT $1,$6 FROM pg_advisory_xact_lock(37022)
    )
    SELECT EXISTS(SELECT 1 FROM predictions WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND status IN ('picked','locked')) AS pending`,
    [
      id,
      b.cycle,
      b.innings,
      b.over,
      seq,
      b,
      now + demoInterval,
      b.score.ended ? ['commentary', 'summary'] : ['commentary'],
      Boolean(b.wicket),
      row.state.cycle,
      b.score.result ?? null,
      producer,
    ],
  )
  if (id === 'demo' && b.score.format && b.score.result && b.score.bpl && b.score.first)
    await finishMatch(c, b)
  if (rows[0].pending && (!b.score.started || b.score.ended)) await settle(c, b, true)
  return b
}
export async function predict(
  id: string,
  user: string,
  t: Omit<Target, 'cycle'> & { cycle?: number; bucket: string; question?: Question },
) {
  const question = t.question ?? 'runs'
  if (!markets[question].options.some((option) => option === t.bucket))
    throw new Problem(400, 'Choose a valid answer for this question.')
  return transaction(async (c) => {
    const row = await state(id, c, true)
    if (id === 'bpl' || id === 'rsc') {
      const {
        rows: [clock],
      } = await c.query("SELECT body->>'active' AS active,due FROM broadcast WHERE body IS NOT NULL")
      if (clock && (clock.active !== (id === 'bpl' ? 'demo' : id) || Number(clock.due) <= Date.now()))
        throw new Problem(409, 'Refresh the live match before picking.')
    }
    const eligible = target(row.state)
    if (
      !eligible ||
      eligible.innings !== t.innings ||
      eligible.over !== t.over ||
      (t.cycle !== undefined && t.cycle !== eligible.cycle)
    )
      throw new Problem(409, 'This over is closed. Check the live target.')
    if (eligible.over === 1 && eligible.innings === 1)
      await c.query('INSERT INTO cycles VALUES($1,$2,NULL) ON CONFLICT DO NOTHING', [
        id,
        eligible.cycle,
      ])
    const res = await c.query(
      'INSERT INTO predictions(match_id,cycle,innings,over_no,user_id,bucket,question) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
      [id, eligible.cycle, t.innings, t.over, user, t.bucket, question],
    )
    if (!res.rowCount) throw new Problem(409, 'You already answered this question for this over.')
    return { ...eligible, ...(t.question ? { question } : {}), bucket: t.bucket, status: 'picked' }
  })
}
