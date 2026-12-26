import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { isolated, until, watch } from './fixture.ts'
import type { Choose } from '../server/ai.ts'

const clean = await isolated()
const { db, history } = await import('../server/db.ts')
const { initializeDemo } = await import('../server/scheduler.ts')
const { advance } = await import('../server/game.ts')
const { realtime } = await import('../server/realtime.ts')
await initializeDemo()
const b = (await advance('demo', true, 4))!
const held = await db.connect()
await held.query('BEGIN')
await held.query('SELECT id FROM broadcast FOR UPDATE')
let resolve!: (line: string) => void
let calls = 0
const model: Choose = async (_lane, _task, data) => {
  calls++
  if ((data as { outcome: string }).outcome === 'four')
    return new Promise<string>((done) => (resolve = done))
  throw Error('Provider unavailable')
}
const servers = [3295, 3296].map((port) => {
  const server = createServer()
  const stop = realtime(server, undefined, true, 15000, model)
  server.listen(port, '127.0.0.1')
  return { server, stop, ready: once(server, 'listening') }
})
await Promise.all(servers.map((s) => s.ready))
const peers: ReturnType<typeof watch>[] = []
try {
  for (const port of [3295, 3296]) {
    const tournament = watch(port, 0, 'bpl')
    peers.push(tournament)
    await until(tournament.ready)
  }
  await wait(400)
  const demos = [watch(3295), watch(3296)]
  peers.push(...demos)
  await until(() => demos.every((p) => p.ready()))
  await until(() => !!resolve, 1500)
  await until(() => demos.every((p) => p.seqs().length >= 2), 3000)
  assert.ok(resolve)
  assert.equal((await history('demo', 0, 1))[0].commentary, undefined)
  resolve(b.striker + ' hits four runs.')
  await until(() => demos.every((p) => p.events.filter((e) => e.type === 'commentary').length >= 2))
  const balls = await history('demo', 0, 2)
  assert.ok(balls[1].timestamp - b.timestamp < 3000)
  assert.deepEqual(
    balls.map((ball) => ball.commentarySource),
    ['AI', 'Template'],
  )
  for (const p of demos) {
    assert.deepEqual(p.seqs(), [1, 2])
    assert.equal(p.events.filter((e) => e.type === 'commentary').length, 2)
  }
  assert.equal(calls, 2)
  assert.equal((await db.query('SELECT * FROM demo_heartbeat')).rowCount, 0)
  const { freshness } = await import('../server/freshness.ts')
  const report = await freshness()
  assert.equal(report.worker, 'unknown')
  assert.equal(report.process, 'unknown')
  assert.equal(report.producer, 'gateway')
  assert.equal(report.deliveries.rescues, 1)
  await db.query("UPDATE matches SET due=$1 WHERE id='demo'", [Date.now() + 30000])
  await wait(300)
  let loans = 0
  const count = () => loans++
  db.on('acquire', count)
  await wait(1650)
  db.off('acquire', count)
  assert.equal(loans, 0, 'Idle recovery must leave the request pool free')
  console.log(
    'Two gateways served ordered balls and persisted AI and fallback despite a stalled tournament',
  )
} finally {
  resolve?.('')
  for (const p of peers) p.ws.terminate()
  for (const { server, stop } of servers) {
    stop()
    server.close()
  }
  await held.query('ROLLBACK')
  held.release()
  await wait(300)
  await clean()
}
