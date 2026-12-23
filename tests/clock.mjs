import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const base = process.argv[2] ?? 'https://krikbuzz-live-eight.vercel.app'
async function latest() {
  const response = await fetch(base + '/api/matches', { signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200)
  return (await response.json()).matches.find((m) => m.id === 'demo').seq
}
const start = await latest()
await wait(18000)
const end = await latest()
const { balls } = await (
  await fetch(base + '/api/matches/demo/balls?since=' + start + '&through=' + end)
).json()
const gaps = balls.slice(1).map((b, i) => b.timestamp - balls[i].timestamp)
console.log({ start, end, gaps })
assert.ok(end - start >= 6, 'The demo simulator stopped or fell behind without a socket')
assert.equal(balls.length, end - start)
assert.ok(balls.every((b, i) => b.seq === start + i + 1))
assert.ok(gaps.every((gap) => gap > 0 && gap < 3000))
