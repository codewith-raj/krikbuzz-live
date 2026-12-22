import { recordReport } from './news.ts'
import {
  combinePlayers,
  matchPlayers,
  nrrBalls,
  playerLeaders,
  type GameResult,
  type MatchStats,
} from '../shared/bpl.ts'
import type { Ball } from '../shared/cricket.ts'
import { cup, rscFixture } from '../shared/rsc.ts'
import type { Archive, Room, Tournament } from '../shared/schedule.ts'
import { transaction, type Tx } from './db.ts'
import { league } from './league.ts'

export async function finishCupMatch(c: Tx, b: Ball) {
  const { rows } = await c.query<{ body: Ball }>(
    "SELECT body FROM balls WHERE match_id='rsc' AND cycle=$1 ORDER BY seq",
    [b.cycle],
  )
  const s = b.score
  const stats: MatchStats = {
    firstBalls: nrrBalls(s.first!, 20),
    secondBalls: nrrBalls(s, 20),
    players: matchPlayers(
      s.rsc!,
      rows.map((r) => r.body),
      rscFixture(s.rsc!, s.playoffs),
    ),
  }
  await recordReport(
    c,
    rows.map((r) => r.body),
  )
  await c.query('INSERT INTO rsc_results VALUES($1,$2,$3,$4,$5)', [
    s.cycle,
    s.rsc,
    s.first!.runs,
    s.runs,
    stats,
  ])
}
export async function rising(c: Tx) {
  const { rows } = await c.query<GameResult & { stats: MatchStats; cycle: number }>(
    'SELECT * FROM rsc_results ORDER BY cycle DESC LIMIT 101',
  )
  const latest = rows[0]
  const startCycle = latest ? latest.cycle - latest.game + 1 : 1
  const current = rows.filter((r) => r.cycle >= startCycle).reverse()
  return {
    ...cup(current.map((r) => ({ ...r, ...r.stats }))),
    startCycle,
    players: combinePlayers(current.map((r) => r.stats.players)),
    results: current.map(({ game, first, second }) => ({ game, first, second })),
  }
}
export async function archive(c: Tx, room: Room, at: number) {
  const { startCycle, playoffs, players } = room === 'demo' ? await league(c) : await rising(c)
  const { scorers, takers } = playerLeaders(players)
  await c.query('INSERT INTO season_archive VALUES($1,$2,$3,$4,$5)', [
    room,
    startCycle,
    at,
    playoffs.at(-1)!.winner,
    { scorer: scorers[0], taker: takers[0] },
  ])
}
async function view(c: Tx, room: Room): Promise<Tournament> {
  const { rows: archives } = await c.query<Archive>(
    'SELECT start_cycle,finished_at::float8,champion,awards FROM season_archive WHERE room=$1 ORDER BY start_cycle DESC LIMIT 5',
    [room],
  )
  if (room === 'demo') {
    const { table, startCycle, playoffs, players } = await league(c)
    const { rows: results } = await c.query<GameResult>(
      'SELECT game,first,second FROM bpl_results WHERE cycle>=$1 ORDER BY cycle',
      [startCycle],
    )
    return { tables: [table], startCycle, playoffs, players, results, archives }
  }
  const current = await rising(c)
  if (current.results.length === 101)
    return { ...cup([]), results: [], players: [], archives, startCycle: current.startCycle + 101 }
  return { ...current, archives }
}
export function tournaments() {
  return transaction(async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    return { demo: await view(c, 'demo'), rsc: await view(c, 'rsc') }
  })
}
