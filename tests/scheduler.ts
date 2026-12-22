import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
import { groupFixtures, regions, cup, rscFixture } from '../shared/rsc.ts'
import { allLineups, regionalSquads, rebuild, target, type Outcome } from '../shared/cricket.ts'
const cleanup = await isolated()
try {
  const { db, state, cycleBalls } = await import('../server/db.ts')
  const { syncClock, calendar, defaults, predictionWindow, currentWindow } =
    await import('../server/scheduler.ts')
  const { tournaments } = await import('../server/tournaments.ts')
  const start = Date.parse('2026-12-22T00:00:00+05:30')
  const minute = 60000,
    hour = 60 * minute
  const { midnight } = calendar(defaults)
  assert.equal(midnight(start + hour), start)
  assert.equal(
    calendar({ ...defaults, offsetMinutes: 0, resetMinute: 120 }).midnight(start),
    Date.parse('2026-12-21T02:00:00Z'),
  )
  assert.throws(() => calendar({ ...defaults, gapMs: 4 * hour }))
  assert.equal(new Set(allLineups.flat()).size, 44 * 11)
  assert.equal(new Set(regions.map((r) => r.code)).size, 36)
  assert.ok(regions.every((r) => r.name && /^[A-Z]{3}$/.test(r.code)))
  assert.ok(regionalSquads.every((x) => x.filter((p) => p.uncapped).length === 5))
  assert.equal(new Set(groupFixtures.map((x) => [...x].sort().join('-'))).size, 90)
  assert.ok(groupFixtures.every(([a, b]) => regions[a].group === regions[b].group && a !== b))
  assert.ok(regions.every((_, i) => groupFixtures.filter((x) => x.includes(i)).length === 5))
  const tie = cup([{ game: 1, first: 100, second: 100, firstBalls: 120, secondBalls: 120 }])
  assert.equal(tie.tables[0][0].points, 2)
  const washed = cup([
    { game: 1, noResult: true, first: 80, second: 0, firstBalls: 60, secondBalls: 0 },
  ])
  assert.equal(washed.tables[0][0].points, 2)
  assert.equal(washed.tables[0][0].nrr, null)
  assert.equal(washed.tables[0][1].points, 2)
  assert.equal((await syncClock(start)).active, 'demo')
  const { advance } = await import('../server/game.ts')
  const races = await Promise.all(Array.from({ length: 8 }, () => advance('demo')))
  assert.equal(races.filter(Boolean).length, 1)
  const first = races.find(Boolean)!
  assert.ok(first.score.exhibition)
  assert.deepEqual(rebuild([first]), first.score)
  for (let i = 0; i < 100; i++) await advance('demo', true)
  const demo = await state('demo')
  assert.equal(demo.seq, 101)
  assert.ok(demo.state.cycle > 1 && demo.state.exhibition)
  assert.deepEqual(rebuild(await cycleBalls('demo', demo.state.cycle, demo.seq)), demo.state)
  assert.equal((await tournaments()).demo.results.length, 0)
  const opener = await state('bpl')
  assert.equal(opener.seq, 1)
  const openingWindow = await currentWindow('bpl')
  assert.ok(openingWindow && openingWindow.closesAt > start)
  assert.equal(await currentWindow('rsc'), null)
  const deliveries: Outcome[] = [0, 'wide', 'no-ball', 0, 0, 0, 0, 0, 'wide', 1]
  const clock = {
    active: 'demo' as const,
    nextBpl: start + 4 * hour,
    config: defaults,
    demo: { origin: start, duration: 9000, deliveries, index: 1 },
  }
  // Two extras in the current over. The predicted over starts on a wide.
  assert.equal(predictionWindow(clock, opener, start)?.closesAt, start + 8000)
  await syncClock(openingWindow.closesAt - 1)
  assert.deepEqual(target((await state('bpl')).state), openingWindow.target)
  assert.equal((await currentWindow('bpl'))?.closesAt, openingWindow.closesAt)
  await syncClock(openingWindow.closesAt)
  assert.notDeepEqual(target((await state('bpl')).state), openingWindow.target)
  console.log('Prediction clock, extras and precise first-delivery lock passed')
  assert.equal((await syncClock(start + 30 * minute)).active, 'rsc')
  assert.equal((await state('rsc')).seq, 1)
  const slot = start + 4 * hour
  await syncClock(slot - 1)
  const paused = await state('rsc')
  assert.equal(paused.state.rsc, 5)
  const cutoff = await currentWindow('rsc')
  assert.ok(cutoff?.pausing && cutoff.closesAt === slot)
  await Promise.all(Array.from({ length: 6 }, () => syncClock(slot)))
  assert.equal((await syncClock(slot + minute)).active, 'demo')
  assert.equal((await state('bpl')).state.bpl, 2)
  assert.equal(await currentWindow('rsc'), null)
  assert.deepEqual(await state('rsc'), paused)
  assert.equal((await syncClock(slot + 30 * minute)).active, 'rsc')
  assert.deepEqual(await state('rsc'), paused)
  const resumedWindow = await currentWindow('rsc')
  assert.ok(resumedWindow && !resumedWindow.pausing && resumedWindow.closesAt > slot + 30 * minute)
  assert.deepEqual(resumedWindow.target, cutoff.target)
  await syncClock(slot + 31 * minute)
  const resumed = await state('rsc')
  assert.ok(resumed.seq > paused.seq)
  assert.deepEqual(rebuild(await cycleBalls('rsc', resumed.state.cycle, resumed.seq)), resumed.state)
  await syncClock(start + 24 * hour - 1)
  assert.equal((await db.query('SELECT * FROM bpl_slots')).rowCount, 6)
  assert.equal((await syncClock(start + 24 * hour)).active, 'demo')
  assert.equal((await state('bpl')).state.bpl, 7)
  console.log('Roster, groups, midnight, concurrent writers, pause/resume, replay passed')
  await syncClock(start + 9 * 24 * hour + 20.5 * hour)
  const data = await tournaments()
  assert.equal(data.demo.results.length, 0)
  assert.equal(data.demo.archives.length, 1)
  const { bulletin } = await import('../server/news.ts')
  const bpl = await bulletin('demo')
  assert.equal(bpl.completed, 60)
  assert.equal(bpl.archived, true)
  assert.equal(bpl.scorer?.name, data.demo.archives[0].awards.scorer?.name)
  assert.equal(bpl.taker?.wickets, data.demo.archives[0].awards.taker?.wickets)
  assert.ok(bpl.sixes > 0 && bpl.fours > 0 && bpl.longest && bpl.longest.value > 60)
  await db.query("DELETE FROM match_reports WHERE match_id='bpl' AND cycle=60")
  assert.deepEqual(await bulletin('demo'), bpl)
  assert.equal(
    (await db.query("SELECT cycle FROM match_reports WHERE match_id='bpl' AND cycle=60")).rowCount,
    1,
  )
  assert.deepEqual(await bulletin('demo'), bpl)
  const rsc = await bulletin('rsc')
  assert.equal(rsc.completed, data.rsc.results.length)
  assert.ok(rsc.high && rsc.high.value > 0)
  assert.equal(rsc.archived, false)
  console.log('BPL and RSC news, archive fallback and report reconstruction passed')
  assert.equal(data.demo.startCycle, 61)
  assert.equal(data.rsc.archives.length, 2)
  assert.equal(data.rsc.startCycle, 203)
  assert.ok(data.rsc.archives.every((a) => a.awards.scorer && a.awards.taker))
  assert.ok(data.rsc.tables.flat().every((r) => r.played <= 5))
  assert.equal((await db.query('SELECT * FROM bpl_slots')).rowCount, 60)
  const slots = await db.query('SELECT day,count(*)::int n FROM bpl_slots GROUP BY day')
  assert.ok(slots.rows.every((r) => r.n === 6))
  const { rows } = await db.query('SELECT * FROM rsc_results WHERE cycle<=101 ORDER BY cycle')
  const season = cup(rows.map((r) => ({ ...r, ...r.stats })))
  assert.equal(season.seeds.length, 12)
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(season.playoffs[i].sides, [season.seeds[4 + i], season.seeds[11 - i]])
    assert.deepEqual(season.playoffs[i].labels, ['Seed ' + (5 + i), 'Seed ' + (12 - i)])
  }
  assert.equal(season.playoffs.at(-1)?.winner, data.rsc.archives.at(-1)?.champion)
  assert.deepEqual(
    rscFixture(
      91,
      season.playoffs.map((p) => p.sides!),
    ),
    [season.seeds[4], season.seeds[11]],
  )
  assert.equal((await syncClock(start + 240 * hour - 1)).active, 'rsc')
  assert.equal((await syncClock(start + 240 * hour)).active, 'demo')
  assert.equal((await state('bpl')).state.bpl, 1)
  assert.equal((await state('bpl')).state.cycle, 61)
  console.log('Delayed catch-up, 60 BPL slots, 2 RSC finals, archives and restarts passed')
} finally {
  await cleanup()
}
