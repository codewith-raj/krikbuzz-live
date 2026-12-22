import { recordReport } from './news.ts'
import {
  bracket,
  leagueGames,
  combinePlayers,
  matchPlayers,
  nrrBalls,
  standings,
  type League,
  type GameResult,
  type MatchStats,
} from '../shared/bpl.ts'
import { overLimit, type Ball } from '../shared/cricket.ts'
import { db, type Tx } from './db.ts'

function summary(balls: Ball[]): MatchStats {
  const s = balls.at(-1)?.score
  if (!s?.result || !s.first || !s.bpl) throw Error('Missing BPL result')
  return {
    firstBalls: nrrBalls(s.first, overLimit(s)),
    secondBalls: nrrBalls(s, overLimit(s)),
    players: matchPlayers(s.bpl, balls),
  }
}

// Persist a single projection on the winning/tied delivery, inside its transaction.
export async function finishMatch(c: Tx, b: Ball) {
  const { rows } = await c.query<{ body: Ball }>(
    'SELECT body FROM balls WHERE match_id=$1 AND cycle=$2 ORDER BY seq',
    [b.matchId, b.cycle],
  )
  const stats = summary(rows.map((r) => r.body))
  await recordReport(
    c,
    rows.map((r) => r.body),
  )
  await c.query(
    'INSERT INTO bpl_results(cycle,game,first,second,stats,storage) VALUES($1,$2,$3,$4,$5,$6)',
    [b.cycle, b.score.bpl, b.score.first!.runs, b.score.runs, stats, b.matchId],
  )
}

type Result = GameResult & { cycle: number; stats: MatchStats | null }
export async function league(c: Tx | typeof db = db): Promise<League> {
  // Public match numbers restart at one. Storage cycles and replay cursors never rewind.
  const { rows } = await c.query<Result & { start_cycle: number }>(`
    WITH season AS (
      SELECT (state->>'cycle')::int - coalesce((state->>'bpl')::int,0) + 1 AS start_cycle
      FROM matches WHERE id IN ('bpl','demo') ORDER BY id LIMIT 1
    )
    SELECT start_cycle,r.* FROM season LEFT JOIN bpl_results r ON r.cycle>=start_cycle
    ORDER BY r.cycle`)
  const startCycle = rows[0].start_cycle
  const finished = rows.filter((r) => r.cycle != null)
  const missing = finished.filter((r) => !r.stats).map((r) => r.cycle)
  // A rollout can briefly include results written by the preceding simulator.
  if (missing.length) {
    const legacy = await c.query<{ body: Ball }>(
      "SELECT body FROM balls WHERE match_id='demo' AND cycle=ANY($1::int[]) ORDER BY seq",
      [missing],
    )
    const groups = Object.groupBy(legacy.rows, (r) => r.body.cycle)
    for (const r of finished) if (!r.stats) r.stats = summary(groups[r.cycle]!.map((item) => item.body))
  }
  const table = standings(
    finished.filter((r) => r.game <= leagueGames).map((r) => ({ ...r, ...r.stats! })),
  )
  const results = finished.map(({ game, first, second }) => ({ game, first, second }))
  return {
    table,
    playoffs: bracket(table, results),
    startCycle,
    completed: finished.length,
    recent: results.slice(-4).reverse(),
    players: combinePlayers(finished.map((r) => r.stats!.players)),
  }
}
