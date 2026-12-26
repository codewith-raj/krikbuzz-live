import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
const cleanup = await isolated()
try {
  const { advance } = await import('../server/game.ts')
  const { syncClock } = await import('../server/scheduler.ts')
  const { tournaments } = await import('../server/tournaments.ts')
  const { state, db } = await import('../server/db.ts')
  const start = Date.parse('2026-12-23T00:00:00+05:30'),
    hour = 3600000
  // An old season with one completed match shifts its next final to the fifth slot.
  for (let i = 0; i < 20; i++) await advance('demo', true, 'wicket')
  await db.query(
    "UPDATE balls SET body=jsonb_set(body,'{timestamp}',to_jsonb($1::bigint)) WHERE match_id='demo'",
    [start - 4 * hour],
  )
  assert.equal(
    (
      await db.query("SELECT FROM balls WHERE match_id='demo' AND (body->>'timestamp')::bigint=$1", [
        start - 4 * hour,
      ])
    ).rowCount,
    20,
  )
  const rollout = await syncClock(start - 15000)
  assert.equal(rollout.nextBpl, start)
  assert.equal(rollout.active, 'rsc')
  const prior = await state('rsc')
  assert.equal(prior.seq, 1)
  assert.equal((await syncClock(start)).active, 'demo')
  assert.equal((await state('bpl')).state.bpl, 2)
  const paused = await state('rsc')
  assert.equal((await syncClock(start + hour / 2)).active, 'rsc')
  assert.deepEqual(await state('rsc'), paused)
  await assert.rejects(advance('rsc', true), /automatically/)
  const finalDay = start + 9 * 24 * hour
  const after = await syncClock(finalDay + 16.5 * hour)
  assert.equal(after.active, 'rsc')
  assert.equal(after.nextBpl, finalDay + 20 * hour)
  const view = await tournaments()
  assert.equal(view.demo.archives.length, 1)
  assert.equal(view.demo.results.length, 0)
  assert.ok(view.demo.tables[0].every((t) => t.points === 0))
  assert.equal((await syncClock(after.nextBpl)).active, 'demo')
  assert.equal((await state('bpl')).state.bpl, 1)
  assert.equal((await syncClock(finalDay + 24 * hour - 1)).active, 'rsc')
  assert.equal((await db.query('SELECT 1 FROM bpl_slots WHERE starts>=$1', [finalDay])).rowCount, 6)
  console.log('Short cutover, fifth-slot BPL final, fresh standings and same-day sixth slot passed')
} finally {
  await cleanup()
}
