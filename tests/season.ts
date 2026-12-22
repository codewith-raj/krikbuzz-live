import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
import { finalGame, leagueGames, fixture, playerLeaders, clubs } from '../shared/bpl.ts'
import { rebuild, target } from '../shared/cricket.ts'

// Exercise all 60 matches through the production transaction and projection code.
const cleanup = await isolated()
try {
  const { advance, restartBpl } = await import('../server/game.ts')
  const { db, cycleBalls } = await import('../server/db.ts')
  const { league } = await import('../server/league.ts')
  await restartBpl(1)
  const first = await league()
  assert.equal(first.completed, 0)
  assert.equal(first.table[0].code, 'PTP')
  const pairs = new Map<string, number>()
  for (let game = 1; game <= finalGame; game++) {
    let b
    do {
      b = await advance('demo', true)
      assert.ok(b)
      assert.equal(b.score.bpl, game)
    } while (!b.score.result)
    const balls = await cycleBalls('demo', b.cycle, b.seq)
    assert.deepEqual(rebuild(balls), b.score)
    const stats = await league()
    assert.equal(stats.completed, game)
    assert.equal(stats.table[0].points, Math.max(...stats.table.map((t) => t.points)))
    assert.equal(
      playerLeaders(stats.players).scorers[0].runs,
      Math.max(...stats.players.map((t) => t.runs)),
    )
    if (game <= leagueGames) {
      const key = [...fixture(game)].sort().join('-')
      pairs.set(key, (pairs.get(key) ?? 0) + 1)
    } else {
      const match = stats.playoffs[game - leagueGames - 1]
      assert.deepEqual(match.sides, b.score.playoffs?.[game - leagueGames - 1])
      assert.equal(balls[0].battingTeam, clubs[match.sides![0]].name)
      assert.equal(b.battingTeam, clubs[match.sides![1]].name)
      assert.ok(stats.table.every((r) => r.played === 14))
      assert.equal(target(b.score), null)
    }
    if (game % 14 === 0 || game > leagueGames)
      console.log('Verified match', game, 'through delivery', b.seq)
  }
  assert.equal(pairs.size, 28)
  assert.ok([...pairs.values()].every((count) => count === 2))
  const { playoffs, table, players } = await league()
  const [semi, quarter, qualifier, final] = playoffs
  assert.deepEqual(
    semi.sides,
    table.slice(0, 2).map((t) => t.id),
  )
  assert.deepEqual(
    quarter.sides,
    table.slice(2, 4).map((t) => t.id),
  )
  assert.deepEqual(qualifier.sides, [semi.sides!.find((id) => id !== semi.winner), quarter.winner])
  assert.deepEqual(final.sides, [semi.winner, qualifier.winner])
  assert.ok(final.winner != null)
  await assert.rejects(advance('demo', true), /final is complete/)
  assert.equal(await advance('demo'), undefined)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM bpl_results')).rows[0].n, 60)
  console.log(
    'Champions',
    clubs[final.winner].name,
    'leading scorer',
    playerLeaders(players).scorers[0].name,
  )
  const { syncClock, calendar, defaults } = await import('../server/scheduler.ts')
  const { tournaments } = await import('../server/tournaments.ts')
  const now = Date.now()
  const schedule = await syncClock(now)
  assert.equal(schedule.active, 'rsc')
  assert.ok(schedule.nextBpl >= calendar(defaults).midnight(now) + 86400000)
  assert.equal((await league()).completed, 0)
  assert.equal((await tournaments()).demo.archives[0].champion, final.winner)
  await assert.rejects(restartBpl(first.startCycle + 60), /managed by broadcast/)
  console.log('Legacy final archived, daily cap preserved and RSC activated')
} finally {
  await cleanup()
}
