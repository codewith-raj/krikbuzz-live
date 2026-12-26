import { WebSocket } from 'ws'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
const { openFeed } = await tsImport('../shared/feed.ts', import.meta.url)
const base = process.argv[2],
  file = process.argv[3]
assert.ok(base && file)
const api = async (path) => {
  const res = await fetch(base + '/api/' + path, { signal: AbortSignal.timeout(12000) })
  assert.equal(res.status, 200)
  return res.json()
}
const head = async () => (await api('matches')).matches.find((m) => m.id === 'demo').seq
const clocks = []
async function clock() {
  const samples = []
  for (let i = 0; i < 8; i++) {
    const t = Date.now(),
      server = (await api('time')).timestamp,
      end = Date.now()
    samples.push({ at: end, offset: server - (t + end) / 2, error: (end - t) / 2 + 1 })
  }
  clocks.push(samples.sort((a, b) => a.error - b.error)[0])
}
await clock()
const initial = await head()
let stopping = false
let minuteMax = 0
const issues = [],
  renewals = [],
  drops = []
function makePeer(i) {
  const p = { i, last: initial, frames: [], ready: false, restarts: 0, forced: false }
  function connect() {
    if (stopping) return
    p.feed = openFeed(p.last, {
      open: (seq) =>
        new WebSocket(base.replace(/^http/, 'ws') + '/ws?matchId=demo&since=' + seq, {
          handshakeTimeout: 12000,
        }),
      renewal(status, seq) {
        renewals.push({ i, status, seq, at: Date.now() })
        if (status !== 'ready' || p.last !== seq) issues.push({ i, status, seq, last: p.last })
      },
      message(b, time) {
        if (b.type === 'replay-complete') {
          if (b.cutoff !== p.last || p.ready) issues.push({ i, cutoff: b.cutoff, last: p.last })
          p.ready = true
        }
        if (b.type !== 'ball') return
        if (p.ready) minuteMax = Math.max(minuteMax, time - b.timestamp + clocks.at(-1).offset)
        if (b.seq !== p.last + 1 || b.matchId !== 'demo' || !Number.isSafeInteger(b.seq))
          issues.push({ i, last: p.last, seq: b.seq })
        p.frames.push({ seq: b.seq, time, stamp: b.timestamp, replay: !p.ready, epoch: p.restarts })
        p.last = b.seq
      },
      error(e) {
        if (!stopping) drops.push({ i, error: e.error?.code ?? e.message, at: Date.now() })
      },
      close(code) {
        if (stopping) return
        drops.push({ i, code, seq: p.last, forced: p.forced, at: Date.now() })
        p.ready = false
        p.restarts++
        setTimeout(connect, p.forced ? 7200 : 300)
        p.forced = false
      },
    })
  }
  connect()
  return p
}
const quarter = process.argv[5] === '--quarter'
const fixtureRun = process.argv[5] === '--fixture'
const clients = Number(process.argv[4] ?? 50)
assert.ok(Number.isInteger(clients) && clients >= 10 && clients <= 100)
const peers = Array.from({ length: clients }, (_, i) => makePeer(i))
async function until(f) {
  const until = Date.now() + 90000
  while (!f()) {
    if (Date.now() > until) throw Error('Timeout waiting for all peers')
    await sleep(100)
  }
}
await until(() => peers.every((p) => p.ready))
const start = Math.max(...peers.map((p) => p.last)),
  began = Date.now()
let minute = 0
console.log({ start, began })
while (Date.now() - began < (fixtureRun ? 360000 : quarter ? 900000 : 1800000)) {
  await sleep(500)
  const elapsed = Math.floor((Date.now() - began) / 60000)
  if (elapsed <= minute) continue
  minute = elapsed
  console.log({
    minute,
    minuteMax,
    live: peers.filter((p) => p.ready).length,
    minSeq: Math.min(...peers.map((p) => p.last)),
    issues: issues.length,
    disconnects: drops.length,
    renewals: renewals.length,
  })
  minuteMax = 0
  if ([3, 11, 19, 27].includes(minute)) {
    for (let i = 0; i < 5; i++) {
      const p = peers[(minute + i) % clients]
      p.forced = true
      p.feed.socket.terminate()
    }
  }
  if (minute % 5 === 0)
    try {
      await clock()
    } catch {
      issues.push({ minute, clock: 'unavailable' })
    }
}
const end = await head()
await until(() => peers.every((p) => p.ready && p.last >= end))
stopping = true
const elapsedMs = Date.now() - began
for (const p of peers) p.feed.close()
const balls = (await api('matches/demo/balls?since=' + start + '&through=' + end)).balls
const count = end - start,
  expected = Array.from({ length: count }, (_, i) => start + 1 + i)
assert.deepEqual(
  balls.map((b) => b.seq),
  expected,
)
const gaps = balls.slice(1).map((b, i) => b.timestamp - balls[i].timestamp)
const deliveries = balls.map(({ seq, timestamp, cycle, innings }) => ({
  seq,
  timestamp,
  cycle,
  innings,
  minMs: null,
  maxMs: null,
  replayed: 0,
}))
const latency = []
let maxArrivalGap = 0,
  maxContinuousGap = 0
const stats = peers.map((p) => {
  const frames = p.frames.filter((f) => f.seq > start && f.seq <= end)
  const live = []
  let replay = 0
  for (const [i, f] of frames.entries()) {
    const delivery = deliveries[f.seq - start - 1]
    if (f.seq !== expected[i] || f.stamp !== delivery.timestamp)
      issues.push({ client: p.i, index: i, seq: f.seq })
    if (i) {
      const gap = f.time - frames[i - 1].time
      maxArrivalGap = Math.max(maxArrivalGap, gap)
      if (f.epoch === frames[i - 1].epoch && !f.replay && !frames[i - 1].replay)
        maxContinuousGap = Math.max(maxContinuousGap, gap)
    }
    if (f.replay) {
      replay++
      delivery.replayed++
      continue
    }
    const closest = clocks.reduce((a, b) => (Math.abs(f.time - b.at) < Math.abs(f.time - a.at) ? b : a))
    const ms = f.time - f.stamp + closest.offset
    delivery.minMs = Math.min(delivery.minMs ?? Infinity, ms)
    delivery.maxMs = Math.max(delivery.maxMs ?? -Infinity, ms)
    live.push(ms)
    latency.push(ms)
  }
  return {
    client: p.i,
    missing: count - new Set(frames.map((f) => f.seq)).size,
    duplicates: frames.length - new Set(frames.map((f) => f.seq)).size,
    replay,
    live: live.length,
    max: Math.max(...live),
    restarts: p.restarts,
  }
})
latency.sort((a, b) => a - b)
const q = (p) => latency[Math.ceil(latency.length * p) - 1]
const offsets = clocks.map((t) => t.offset)
const uncertainty =
  Math.max(...clocks.map((t) => t.error)) + Math.max(...offsets) - Math.min(...offsets)
const summary = {
  base,
  room: 'demo',
  began: new Date(began).toISOString(),
  elapsedMs,
  clients: peers.length,
  commit: process.env.GITHUB_SHA,
  run: process.env.GITHUB_RUN_ID,
  renewals: renewals.filter((r) => r.status === 'ready').length,
  forced: drops.filter((d) => d.forced).length,
  unexpected: drops.filter((d) => !d.forced).length,
  startExclusive: start,
  end,
  count,
  inningsChanges: balls.slice(1).filter((b, i) => b.innings !== balls[i].innings).length,
  fixtures: new Set(balls.map((b) => b.cycle)).size,
  annotatedAtEnd: balls.filter((b) => b.commentary).length,
  missing: stats.reduce((a, b) => a + b.missing, 0),
  duplicates: stats.reduce((a, b) => a + b.duplicates, 0),
  issues: issues.length,
  live: latency.length,
  replay: stats.reduce((a, b) => a + b.replay, 0),
  p50: q(0.5),
  p95: q(0.95),
  p99: q(0.99),
  max: q(1),
  lateLiveFrames: latency.filter((ms) => ms >= 1000).length,
  lateDeliveries: deliveries.filter((d) => d.maxMs >= 1000).length,
  allClientsLate: deliveries.filter((d) => d.minMs >= 1000 && !d.replayed).length,
  uncertainty,
  upper: q(1) + uncertainty,
  maxInterBall: Math.max(...gaps),
  maxArrivalGap,
  maxContinuousGap,
}
if (summary.annotatedAtEnd < count) await sleep(12000)
const checked = (await api('matches/demo/balls?since=' + start + '&through=' + end)).balls
assert.deepEqual(
  checked.map((b) => b.seq),
  expected,
)
Object.assign(summary, {
  annotatedOnRecheck: checked.filter((b) => b.commentary).length,
  generated: checked.filter((b) => b.commentarySource === 'AI').length,
  templates: checked.filter((b) => b.commentarySource === 'Template').length,
})
console.log(summary)
writeFileSync(
  file,
  JSON.stringify({ summary, clocks, issues, drops, renewals, stats, deliveries }, null, 2) + '\n',
)
assert.ok(
  !summary.missing &&
    !summary.duplicates &&
    !summary.unexpected &&
    summary.forced === (fixtureRun ? 5 : quarter ? 10 : 20) &&
    summary.renewals >= peers.length - (fixtureRun ? 5 : 0) &&
    summary.fixtures >= 2 &&
    !issues.length &&
    summary.inningsChanges > 0 &&
    summary.live > 0 &&
    summary.replay > 0 &&
    summary.upper < 1000 &&
    latency[0] >= -uncertainty &&
    checked.every((b) => b.commentary?.trim()) &&
    summary.maxInterBall < 3000,
)
