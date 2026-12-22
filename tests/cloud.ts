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
  console.log('Cloud tail from zero and overlapping publishers passed')
} finally {
  p.ws.terminate()
  close()
  server.close()
  await cleanup()
}
