import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { isolated, watch, until } from './fixture.ts'
const cleanup = await isolated()
const { realtime } = await import('../server/realtime.ts')
const { emit, transaction, db } = await import('../server/db.ts')
const server = createServer()
const close = realtime(server, undefined, true)
server.listen(3198, '127.0.0.1')
await once(server, 'listening')
const p = watch(3198)
try {
  await until(p.ready)
  // A fresh database with a zero outbox watermark must deliver the first event.
  await transaction((c) => emit(c, 'demo', { type: 'leaderboard' }))
  await until(() => p.events.some((e) => e.type === 'leaderboard'))
  // Hold the first publisher while the next tries to allocate an ID and commit.
  const c = await db.connect()
  try {
    await c.query('BEGIN')
    await emit(c, 'demo', { type: 'commentary', seq: 1, commentary: 'first' })
    const next = transaction((tx) =>
      emit(tx, 'demo', { type: 'commentary', seq: 2, commentary: 'second' }),
    )
    await delay(240)
    assert.equal(p.events.filter((e) => e.type === 'commentary').length, 0)
    await c.query('COMMIT')
    await next
  } finally {
    await c.query('ROLLBACK')
    c.release()
  }
  await until(() => p.events.filter((e) => e.type === 'commentary').length === 2)
  await delay(200)
  assert.deepEqual(
    p.events.filter((e) => e.type === 'commentary').map((e) => e.seq),
    [1, 2],
  )
  const { syncClock } = await import('../server/scheduler.ts')
  await syncClock()
  await db.query("UPDATE matches SET due=$1 WHERE id='demo'", [Date.now() - 200])
  await until(() => p.seqs().length > 0, 1800)
  await delay(400)
  assert.deepEqual(p.seqs(), [1])
  console.log('Overdue worker recovery and fan-out deduplication passed')
  console.log('Cloud tail from zero and overlapping publishers passed')
  const peers = Array.from({ length: 100 }, () => watch(3198))
  try {
    await until(() => peers.every((peer) => peer.ready()))
    // Hold the entire request pool while publishing from an existing connection.
    const held = await Promise.all(Array.from({ length: db.options.max }, () => db.connect()))
    try {
      await emit(held[0], 'demo', { type: 'leaderboard' })
      await until(() => peers.every((peer) => peer.events.some((e) => e.type === 'leaderboard')), 950)
      for (const peer of peers) assert.deepEqual(peer.seqs(), [1])
      console.log('100 concurrent replays and isolated live fan-out passed')
    } finally {
      for (const client of held) client.release()
    }
  } finally {
    for (const peer of peers) peer.ws.terminate()
  }
} finally {
  p.ws.terminate()
  close()
  server.close()
  await cleanup()
}
