import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { isolated, until } from './fixture.ts'
const done = await isolated()
const { state, history, db } = await import('../server/db.ts')
const children = new Set<ChildProcess>()
async function start() {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/daemon.ts'], {
    windowsHide: true,
    env: { ...process.env, INFERENCE_EXTERNAL: '1', INFERENCE_PORT: '18998' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  children.add(child)
  let started = false
  child.stdout!.on('data', (chunk) => {
    if (String(chunk).includes('Match clock online')) started = true
  })
  await until(() => started)
  return child
}
async function stop(child: ChildProcess) {
  if (child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit')
    child.kill()
    await exit
  }
  children.delete(child)
}
try {
  const first = await start()
  await until(async () => (await state('demo')).seq >= 1)
  const second = await start()
  await until(async () => (await state('demo')).seq >= 2)
  await stop(first)
  await until(async () => (await state('demo')).seq >= 4, 8000)
  await stop(second)
  const balls = await history('demo', 0, 4)
  const gaps = balls.slice(1).map((b, i) => b.timestamp - balls[i].timestamp)
  assert.deepEqual(
    balls.map((b) => b.seq),
    [1, 2, 3, 4],
  )
  assert.ok(gaps.every((n) => n >= 2250 && n < 3000))
  await wait(3300)
  const restart = await start()
  await until(async () => (await state('demo')).seq >= 5)
  const next = (await history('demo', 4, 5))[0]
  const forcedGap = next.timestamp - balls[3].timestamp
  await until(async () => (await state('demo')).seq >= 6)
  await stop(restart)
  console.log({
    gaps,
    forcedGap,
    afterRestart: (await history('demo', 5, 6))[0].timestamp - next.timestamp,
  })
  assert.equal(
    (await db.query("SELECT FROM outbox WHERE match_id='demo' AND body->>'type'='ball'")).rowCount,
    6,
  )
} finally {
  for (const c of children) await stop(c)
  await done()
}
