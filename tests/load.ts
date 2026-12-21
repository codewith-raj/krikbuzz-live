import { WebSocket } from 'ws'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Ball } from '../shared/cricket.ts'
function option(key: string, fallback: string) {
  const i = process.argv.indexOf('--' + key)
  return i < 0 ? fallback : process.argv[i + 1]
}
const args = process.argv.slice(2)
const positional = args[0]?.startsWith('http')
const base = option('base-url', positional ? args[0] : 'http://localhost:3000').replace(/\/$/, '')
const clients = Number(option('clients', (positional && args[1]) || '50')),
  count = Number(option('balls', (positional && args[2]) || '30'))
assert.ok(Number.isInteger(clients) && clients > 0 && Number.isInteger(count) && count > 0)
const timeout = setTimeout(
  () => {
    console.error('Timeout or stalled simulator')
    process.exit(1)
  },
  (count + 16) * 4000,
)
async function api(path: string) {
  const res = await fetch(base + '/api/' + path, { signal: AbortSignal.timeout(8000) })
  assert.equal(res.status, 200)
  return res.json()
}
async function estimate() {
  if (['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname))
    return { offset: 0, uncertainty: 0 }
  const bounds = []
  for (let i = 0; i < 8; i++) {
    const sent = Date.now(),
      server = (await api('time')).timestamp,
      received = Date.now()
    bounds.push({ offset: server - (sent + received) / 2, uncertainty: (received - sent) / 2 + 1 })
  }
  return bounds.sort((a, b) => a.uncertainty - b.uncertainty)[0]
}
const initial = await estimate()
const head = async () =>
  Number((await api('matches')).matches.find((m: { id: string }) => m.id === 'demo').seq)
const from = await head()
function connect(since: number) {
  const ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws?matchId=demo&since=' + since)
  const frames: { seq: number; latency: number; bytes: number; historical: boolean }[] = []
  const peer = { ws, frames, last: since, ready: false, closing: false, cutoff: 0 }
  ws.on('close', () => {
    if (!peer.closing) throw Error('Unexpected close')
  })
  ws.on('message', (raw) => {
    const received = Date.now(),
      e = JSON.parse(raw.toString())
    if (e.type === 'replay-complete') {
      assert.equal(e.cutoff, peer.last)
      peer.ready = true
      peer.cutoff = e.cutoff
    }
    if (e.type !== 'ball') return
    assert.equal(e.seq, peer.last + 1, 'Gap, duplicate or out-of-order frame')
    assert.equal(e.matchId, 'demo')
    frames.push({
      seq: e.seq,
      latency: received - e.timestamp,
      bytes: Buffer.byteLength(raw.toString()),
      historical: !peer.ready,
    })
    peer.last = e.seq
  })
  return peer
}
async function until(check: () => boolean) {
  while (!check()) await sleep(25)
}
const peers = Array.from({ length: clients }, () => connect(from))
await until(() => peers.every((p) => p.ready))
const start = Math.max(...peers.map((p) => p.last), await head())
console.log('Common live range', start + 1, start + count)
await until(() => peers.every((p) => p.last >= start + count))
const finish = await estimate(),
  drift = Math.abs(finish.offset - initial.offset)
const rest: Ball[] = (await api('matches/demo/balls?since=' + start)).balls.slice(0, count)
const expected = Array.from({ length: count }, (_, i) => start + i + 1)
assert.deepEqual(
  rest.map((b) => b.seq),
  expected,
)
const samples = peers.map((p) =>
  p.frames.filter((f) => !f.historical && f.seq > start && f.seq <= start + count),
)
const misses = samples.map((group) => count - group.length)
for (const group of samples)
  assert.deepEqual(
    group.map((f) => f.seq),
    expected,
  )
const delays = samples
  .flat()
  .map((f) => f.latency + initial.offset)
  .sort((a, b) => a - b)
const q = (v: number) => delays[Math.ceil(delays.length * v) - 1]
const gaps = rest.slice(1).map((b, i) => b.timestamp - rest[i].timestamp)
const uncertainty = Math.max(initial.uncertainty, finish.uncertainty) + drift
const result = {
  base,
  clients,
  start: start + 1,
  end: start + count,
  samples: delays.length,
  misses,
  clientMax: samples.map((group) => Math.max(...group.map((f) => f.latency + initial.offset))),
  ballMax: expected.map((_, i) =>
    Math.max(...samples.map((group) => group[i].latency + initial.offset)),
  ),
  p50: q(0.5),
  p95: q(0.95),
  p99: q(0.99),
  max: q(1),
  clock: initial,
  uncertainty,
  gaps,
  meanBytes: Math.round(samples.flat().reduce((n, f) => n + f.bytes, 0) / delays.length),
}
console.log(JSON.stringify(result))
assert.ok(Math.max(...gaps) < 3000, 'Cadence exceeded 3s')
const cut = peers.slice(0, Math.min(5, clients - 1))
for (const p of cut) {
  p.closing = true
  p.ws.terminate()
}
if (cut.length) {
  await until(() => peers.at(-1)!.last >= start + count + 3)
  const resumed = cut.map((p) => connect(p.last))
  await until(() => resumed.every((p) => p.ready && p.last > p.cutoff))
  for (const [i, p] of resumed.entries()) {
    const actual = p.frames.filter((f) => f.historical).map((f) => f.seq)
    const ids = (await api('matches/demo/balls?since=' + cut[i].last)).balls
      .map((b: Ball) => b.seq)
      .filter((n: number) => n <= p.cutoff)
    assert.ok(actual.length >= 2)
    assert.deepEqual(actual, ids)
  }
  console.log(
    'Recovered',
    resumed.map((p) => p.frames.filter((f) => f.historical).length),
    'then received live',
  )
  peers.push(...resumed)
}
for (const p of peers) {
  p.closing = true
  p.ws.close()
}
clearTimeout(timeout)
assert.ok(
  q(1) + uncertainty < 1000 && delays[0] >= -uncertainty,
  'Latency failed or timing inconclusive',
)
