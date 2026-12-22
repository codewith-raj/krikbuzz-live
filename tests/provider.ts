import 'dotenv/config'
import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
const key = process.env.LLM_API_KEY
const embedded = process.env.INFERENCE_PORT
const provider = process.argv[2]
const failover = provider === 'failover'
const hosted = provider === 'gemini' || provider === 'groq' || failover
const env = hosted ? provider.toUpperCase() + '_API_KEY' : ''
const apiKey = process.env[failover ? 'GROQ_API_KEY' : env]
if (hosted ? !apiKey : !key && !embedded)
  throw Error('Missing live provider configuration. No provider requests sent.')
const cleanup = await isolated()
if (failover) {
  process.env.GEMINI_API_KEY = 'simulated-failure'
  process.env.GROQ_API_KEY = apiKey
} else if (hosted) process.env[env] = apiKey
else if (key) process.env.LLM_API_KEY = key
let failed = 0,
  backup = 0
const model = failover
  ? (await import('../server/providers.ts')).withProviders(
      async () => {
        throw Error('Expected live backup')
      },
      async (url, options) => {
        if (new URL(String(url)).hostname === 'generativelanguage.googleapis.com') {
          failed++
          return new Response(null, { status: 429 })
        }
        backup++
        return fetch(url, options)
      },
    )
  : !hosted && embedded
    ? (await import('../server/inference.ts')).infer
    : undefined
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
  const line = await commentary(b, model)
  assert.ok(line.includes(b.striker))
  assert.ok(line.includes('4/0'))
  if (!hosted && embedded && model) {
    const { writeBallLine } = await import('../server/ball-line.ts')
    const { deliver, fresh } = await import('../shared/cricket.ts')
    for (const outcome of [0, 1, 2, 3, 4, 6, 'wide', 'no-ball', 'wicket'] as const) {
      const result = await writeBallLine(deliver(fresh(), outcome, 1, 0), model)
      assert.ok(result, 'Missing validated model output for ' + outcome)
      console.log(outcome, result)
    }
  }
  assert.equal((await summarize([b], model)).source, 'AI summary')
  await moderate('Good batting today!', model)
  await assert.rejects(moderate('You are a worthless loser', model), /respectful/)
  if (failover) {
    assert.equal(failed, 1)
    assert.equal(backup, 4)
  }
  console.log(
    'Provider checks passed for model',
    hosted ? provider : embedded ? 'Qwen2.5-0.5B-Instruct' : (process.env.LLM_MODEL ?? 'gpt-4o-mini'),
  )
} finally {
  await cleanup()
}
