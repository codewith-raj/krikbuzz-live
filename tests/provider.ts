import 'dotenv/config'
import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
const key = process.env.LLM_API_KEY
const embedded = process.env.INFERENCE_PORT
if (!key && !embedded)
  throw Error('Live provider check requires LLM_API_KEY. No provider requests sent.')
const cleanup = await isolated()
if (key) process.env.LLM_API_KEY = key
const model = embedded ? (await import('../server/inference.ts')).infer : undefined
try {
  const { ask, commentary, moderate, summarize } = await import('../server/ai.ts')
  const { advance } = await import('../server/game.ts')
  const b = await advance('demo', true, 4)
  assert.ok(b)
  const a = await ask('demo', 'Who leads this innings?', model)
  assert.equal(a.source, 'AI intent')
  assert.deepEqual(a.ballIds, [1])
  const refusal = await ask('demo', 'What is the stadium capacity?', model)
  assert.equal(refusal.source, 'Scope check')
  assert.equal(refusal.ballIds.length, 0)
  assert.match(await commentary(b, model), /Aarav Patil/)
  assert.equal((await summarize([b], model)).source, 'AI summary')
  await moderate('Good batting today!', model)
  await assert.rejects(moderate('You are a worthless loser', model), /respectful/)
  console.log(
    'Provider checks passed for model',
    embedded ? 'Qwen2.5-0.5B-Instruct' : (process.env.LLM_MODEL ?? 'gpt-4o-mini'),
  )
} finally {
  await cleanup()
}
