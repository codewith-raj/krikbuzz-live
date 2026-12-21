import 'dotenv/config'
import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
const key = process.env.LLM_API_KEY
if (!key) throw Error('Live provider check requires LLM_API_KEY. No provider requests sent.')
const cleanup = await isolated()
process.env.LLM_API_KEY = key
try {
  const { ask, commentary, moderate, summarize } = await import('../server/ai.ts')
  const { advance } = await import('../server/game.ts')
  const b = await advance('demo', true, 4)
  assert.ok(b)
  const a = await ask('demo', 'Who leads this innings?')
  assert.equal(a.source, 'AI intent')
  assert.deepEqual(a.ballIds, [1])
  const refusal = await ask('demo', 'What is the stadium capacity?')
  assert.equal(refusal.source, 'AI intent')
  assert.equal(refusal.ballIds.length, 0)
  assert.match(await commentary(b), /Aarav Patil/)
  assert.equal((await summarize([b])).source, 'AI summary')
  await moderate('Good batting today!')
  await assert.rejects(moderate('You are a worthless loser'), /respectful/)
  console.log('Provider checks passed for model', process.env.LLM_MODEL ?? 'gpt-4o-mini')
} finally {
  await cleanup()
}
