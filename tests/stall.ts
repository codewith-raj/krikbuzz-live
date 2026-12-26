import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { isolated, until, watch } from './fixture.ts'
const done = await isolated()
const { start } = await import('../server/app.ts')
const { transaction } = await import('../server/db.ts')
const { advance } = await import('../server/game.ts')
const stop = await start(3293, false, false)
const peer = watch(3293)
try {
  await until(peer.ready)
  let locked = false
  const stalled = assert.rejects(
    transaction(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(37022)')
      locked = true
      await wait(3500)
    }),
  )
  await until(() => locked)
  const ball = await advance('demo', true, 1)
  await until(() => peer.seqs().includes(1))
  const latency = Date.now() - ball!.timestamp
  console.log({ latency })
  await stalled
  assert.ok(latency < 1000)
} finally {
  peer.ws.terminate()
  await stop()
  await done()
}
