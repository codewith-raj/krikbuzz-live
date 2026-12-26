import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const base = new URL(process.argv[2]).origin
assert.ok(
  ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname) ||
    process.env.CLOCK_TARGET === base,
  'Set CLOCK_TARGET to the explicitly authorized origin',
)
async function latest() {
  const response = await fetch(base + '/api/matches', { signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200)
  return (await response.json()).matches.find((m) => m.id === 'demo').seq
}
let start = await latest()
if (!start) {
  await wait(3000)
  start = await latest()
}
assert.ok(start > 0, 'No preceding persisted delivery')
async function range(start, end) {
  const result = []
  while (start < end) {
    const res = await fetch(base + '/api/matches/demo/balls?since=' + start + '&through=' + end, {
      signal: AbortSignal.timeout(15000),
    })
    assert.equal(res.status, 200)
    const { balls } = await res.json()
    assert.ok(balls.length && balls.at(-1).seq > start)
    result.push(...balls)
    start = balls.at(-1).seq
  }
  return result
}
const status = async () => (await fetch(base + '/api/freshness')).json()
const [prior] = await range(start - 1, start)
const before = await status()
const initialAge = before.now - prior.timestamp
assert.ok(initialAge >= 0 && initialAge < 3000, 'Stale starting ball')
const observed = performance.now()
await wait(300000)
const end = await latest()
const quietMs = performance.now() - observed
const { timestamp } = await (await fetch(base + '/api/time')).json()
const after = await status()
const balls = await range(start - 1, end)
assert.equal(balls[0].timestamp, prior.timestamp)
const gaps = balls.slice(1).map((b, i) => b.timestamp - balls[i].timestamp)
const finalAge = timestamp - balls.at(-1).timestamp
console.log(
  JSON.stringify({
    start,
    end,
    initialAge,
    startStamp: prior.timestamp,
    endStamp: balls.at(-1).timestamp,
    viewers: 'unknown to HTTP probe',
    startWorker: before.worker,
    endWorker: after.worker,
    gaps,
    quietMs,
    finalAge,
    firstGap: gaps[0],
    maxGap: Math.max(...gaps),
    fixtures: new Set(balls.map((b) => b.cycle)).size,
  }),
)
assert.ok(
  before.worker === 'fresh' &&
    after.worker === 'fresh' &&
    before.producer === 'resident' &&
    after.producer === 'resident',
  'Resident ownership unverified',
)
assert.ok(quietMs >= 300000 && finalAge >= 0 && finalAge < 3000)
assert.equal(balls.shift().seq, start)
assert.ok(end - start >= 100)
assert.ok(end - start >= 6, 'The demo simulator stopped or fell behind without a socket')
assert.equal(balls.length, end - start)
assert.ok(balls.every((b, i) => b.seq === start + i + 1))
assert.ok(gaps.every((gap) => gap > 0 && gap < 3000))
