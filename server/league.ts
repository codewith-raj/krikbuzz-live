import { fixtures, standings, type GameResult } from '../shared/bpl.ts'
import { deliver, fresh, simulate } from '../shared/cricket.ts'
import { db, type Tx } from './db.ts'

// Reproduce the historical five-over opening round on new installations.
export function openingRound(seed: number) {
  const results: GameResult[] = []
  let seq = 0
  for (let game = 1; game <= fixtures.length; game++) {
    let s = fresh(game, null, game, 2, false)
    while (!s.result) {
      seq++
      s = deliver(s, simulate(seq, seed, s), seq, 0).score
    }
    results.push({ game, first: s.first!.runs, second: s.runs })
  }
  return results
}

export async function seedLeague(c: Tx) {
  if ((await c.query('SELECT 1 FROM bpl_results WHERE cycle=0 LIMIT 1')).rowCount) return
  const results = openingRound(3111)
  await c.query(
    'INSERT INTO bpl_results(cycle,game,first,second) SELECT 0,* FROM jsonb_to_recordset($1::jsonb) AS r(game int,first int,second int) ON CONFLICT DO NOTHING',
    [JSON.stringify(results)],
  )
}

export async function league() {
  const { rows } = await db.query<GameResult>(
    'SELECT game,first,second FROM bpl_results ORDER BY cycle DESC, game DESC',
  )
  return { table: standings(rows), recent: rows.slice(0, 4) }
}
