import { matchReport, type ReportBall } from './match-report.ts'
import { combinePlayers, finalGame, playerLeaders, type MatchStats } from '../shared/bpl.ts'
import { rscFinal } from '../shared/rsc.ts'
import type { Room } from '../shared/schedule.ts'
import type { Ball } from '../shared/cricket.ts'
import type { GameFacts, Bulletin } from '../shared/fanZone.ts'
import { db, type Tx } from './db.ts'

export async function recordReport(c: Tx, balls: Ball[]) {
  const b = balls.at(-1)!,
    s = b.score
  const facts = matchReport(s.rsc ?? s.bpl!, balls, s.result!, s.first!.runs, s.runs)
  await c.query('INSERT INTO match_reports VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
    b.matchId,
    b.cycle,
    facts,
  ])
}
type Result = {
  storage: string
  cycle: number
  game: number
  stats: MatchStats | null
  facts: GameFacts | null
  first: number
  second: number
  result: string
}
// Backfill only completed, pre-migration matches. Older balls have no distance measurements.
async function legacy(room: string, missing: Result[]) {
  if (!missing.length) return
  const { rows } = await db.query<ReportBall & { cycle: number }>(
    `SELECT cycle, innings, body->>'bowler' AS bowler,
 body->>'label' AS label,body->>'striker' AS striker,body->>'battingTeam' AS "battingTeam",
 body->>'bowlingTeam' AS "bowlingTeam",(body->>'wicket')::boolean AS wicket,
 (body->>'batRuns')::int AS "batRuns",(body->>'sixMetres')::int AS "sixMetres"
 FROM balls WHERE match_id=$1 AND cycle=ANY($2::int[]) ORDER BY cycle,seq`,
    [room, missing.map((m) => m.cycle)],
  )
  const byGame = Object.groupBy(rows, (b) => b.cycle)
  for (const r of missing) {
    const balls = byGame[r.cycle]
    if (balls?.length) r.facts = matchReport(r.game, balls, r.result, r.first, r.second)
  }
  await db.query(
    `INSERT INTO match_reports SELECT $1,cycle,facts FROM jsonb_to_recordset($2::jsonb)
 AS missing(cycle int,facts jsonb) WHERE facts IS NOT NULL ON CONFLICT DO NOTHING`,
    [room, JSON.stringify(missing.map(({ cycle, facts }) => ({ cycle, facts })))],
  )
}
// A completed cycle is immutable. Keep at most one public report per room per process.
const published = new Map<Room, { cycle: number; report: Bulletin }>()
export async function bulletin(room: Room): Promise<Bulletin> {
  const final = room === 'demo' ? finalGame : rscFinal
  const table = room === 'demo' ? 'bpl_results' : 'rsc_results'
  const source = room === 'demo' ? 'r.storage' : "'rsc'"
  const cached = published.get(room)
  if (cached) {
    const { rows } = await db.query<{ cycle: number | null }>(
      `SELECT m.cycle FROM ${table} r
       LEFT JOIN match_reports m ON m.match_id=${source} AND m.cycle=r.cycle
       ORDER BY r.cycle DESC LIMIT 1`,
      [],
    )
    if (rows[0]?.cycle === cached.cycle) return cached.report
  }
  const { rows: current } = await db.query<Result>(
    `SELECT r.*,${source} AS storage,m.facts,c.result FROM ${table} r
 JOIN cycles c ON c.match_id=${source} AND c.cycle=r.cycle
 LEFT JOIN match_reports m ON m.match_id=${source} AND m.cycle=r.cycle
 WHERE c.result IS NOT NULL AND r.cycle >= (SELECT cycle-game+1 FROM ${table} ORDER BY cycle DESC LIMIT 1) ORDER BY r.cycle DESC LIMIT $1`,
    [final],
  )
  const last = current[0]
  for (const [id, missing] of Object.entries(
    Object.groupBy(
      current.filter((r) => !r.facts),
      (r) => r.storage,
    ),
  ))
    await legacy(id, missing!)
  const all = current.flatMap((r) => (r.facts ? [r.facts] : []))
  const { scorers, takers } = playerLeaders(combinePlayers(current.map((r) => r.stats?.players ?? [])))
  function best(field: 'high' | 'longest') {
    return all
      .flatMap((g) => (g[field] ? [g[field]] : []))
      .sort((a, b) => b.value - a.value || a.game - b.game)[0]
  }
  const report: Bulletin = {
    room,
    final,
    completed: current.length,
    archived: last?.game === final,
    latest: all[0],
    scorer: scorers[0],
    taker: takers[0],
    high: best('high'),
    longest: best('longest'),
    tricks: all.flatMap((g) => g.tricks),
    fours: all.reduce((sum, g) => sum + g.fours, 0),
    sixes: all.reduce((sum, g) => sum + g.sixes, 0),
  }
  if (last && all.length === current.length) published.set(room, { cycle: last.cycle, report })
  return report
}
