import assert from 'node:assert/strict'
import { isolated, until } from './fixture.ts'
import { setTimeout as wait } from 'node:timers/promises'
const clean = await isolated()
const { runDemo, advance } = await import('../server/game.ts')
const { state, db, history } = await import('../server/db.ts')
const { currentWindow } = await import('../server/scheduler.ts')
const { createApp } = await import('../server/app.ts')
const { server } = await createApp(false, async () => '', false)
server.listen(3290, '127.0.0.1')
const stop = async () => {
  server.close()
}
const one = runDemo(),
  two = runDemo()
try {
  await until(async () => (await state('demo')).seq === 1, 2000)
  one()
  const first = await state('demo')
  assert.ok(first.state.exhibition)
  assert.ok(await currentWindow('demo'))
  await until(async () => (await state('demo')).seq === 2, 3000)
  two()
  const api = async () => (await fetch('http://127.0.0.1:3290/api/freshness')).json()
  const data = await api()
  assert.equal(data.seq, 2)
  assert.equal(data.worker, 'fresh')
  assert.equal(data.pending, 2)
  const bs = await history('demo', 0, 2)
  assert.ok(bs[1].timestamp - bs[0].timestamp < 3000)
  await wait(3600)
  await api()
  await fetch('http://127.0.0.1:3290/api/matches')
  assert.equal((await state('demo')).seq, 2)
  const restarted = runDemo()
  try {
    await until(async () => (await state('demo')).seq === 3)
    const gap = (await history('demo', 2, 3))[0].timestamp - bs[1].timestamp
    console.log({ forcedRestartGap: gap })
    assert.ok(gap > 3000)
    await Promise.all(Array.from({ length: 8 }, () => advance('demo')))
    assert.equal((await state('demo')).seq, 3)
    assert.equal(
      (await db.query("SELECT FROM outbox WHERE match_id='demo' AND body->>'type'='ball'")).rowCount,
      3,
    )
  } finally {
    restarted()
  }
} finally {
  one()
  two()
  await stop()
  await clean()
}
