import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { Redis } from 'ioredis'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { isolated, until, watch } from './fixture.ts'
const cleanup = await isolated()
const { db, state, history } = await import('../server/db.ts')
const { predict } = await import('../server/game.ts')
const redis = process.env.TEST_REDIS_URL
if (!redis) throw Error('Set TEST_REDIS_URL for dual verification.')
const channel = 'test-' + randomUUID()
const observer = new Redis(redis)
const seen: number[] = []
observer.on('message', (_, message) => {
  const { event } = JSON.parse(message)
  if (event.type === 'ball' && event.matchId === 'demo') seen.push(event.seq)
})
const children: ChildProcess[] = []
async function run(port: number) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, REDIS_CHANNEL: channel, REDIS_URL: redis, PORT: String(port) },
    stdio: 'inherit',
    windowsHide: true,
  })
  children.push(child)
  await until(
    async () =>
      fetch('http://127.0.0.1:' + port + '/api/health')
        .then((r) => r.ok)
        .catch(() => false),
    10000,
  )
  return child
}
async function kill(p: ChildProcess) {
  if (p.exitCode !== null || p.signalCode) return
  const ended = once(p, 'exit')
  p.kill()
  await ended
}
try {
  await observer.subscribe(channel)
  const fan = (
    await db.query(
      "INSERT INTO users(name,email,hash) VALUES('Dual','dual@example.org','none') RETURNING id",
    )
  ).rows[0]
  await predict('demo', fan.id, { innings: 1, over: 1, bucket: '6-10' })
  const leader = await run(3193)
  await until(() => seen.includes(1))
  const a = watch(3193)
  await run(3194)
  const b = watch(3194)
  await until(() => a.seqs().length >= 3 && b.seqs().length >= 3, 10000)
  assert.deepEqual(a.seqs(), b.seqs())
  const last = a.seqs().at(-1)!
  a.ws.close()
  await kill(leader)
  await until(() => b.seqs().length >= last + 2, 8000)
  const switched = watch(3194, last)
  await until(switched.ready)
  assert.deepEqual(switched.seqs(), b.seqs().slice(last))
  await run(3193)
  const restarted = watch(3193, last)
  await until(async () => (await state('demo')).state.legalBalls >= 7, 23000)
  const h = (await state('demo')).seq
  await until(() => restarted.seqs().includes(h) && b.seqs().includes(h) && seen.includes(h))
  const balls = await history('demo', 0, h)
  assert.deepEqual(
    b.seqs(),
    balls.map((b) => b.seq),
  )
  assert.deepEqual(restarted.seqs(), b.seqs().slice(last))
  assert.deepEqual(switched.seqs(), restarted.seqs())
  assert.deepEqual(seen, b.seqs())
  const gaps = balls.slice(1).map((b, i) => b.timestamp - balls[i].timestamp)
  assert.ok(gaps.every((g) => g >= 2250 && g < 3000))
  const rows = (await db.query('SELECT * FROM predictions')).rows
  assert.equal(rows.length, 1)
  assert.equal(rows[0].status, 'settled')
  console.log(
    'Dual instance Redis, restart, switch, single settlement and failover passed',
    seen,
    'gaps',
    gaps,
  )
  for (const p of [b, restarted, switched]) p.ws.close()
} finally {
  observer.disconnect()
  await Promise.all(children.map(kill))
  await cleanup()
}
