import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
const cleanup = await isolated()
const { moderate } = await import('../server/ai.ts')
try {
  const blocked = [
    'you idiot',
    'i.d.i.o.t',
    'іdiot'.replace('і', 'i\u200b'),
    'ＦＵＣＫ',
    'f u c k',
    'kill yourself',
    'chutiya',
    'chut1ya',
    'bhEnch0d',
    'tu pagal hai',
    'तू गधा है',
    'मर जा',
    'मादरचोद',
    'चूतिया',
    'बहनचोद',
    'you are trash',
  ]
  const valid = [
    'What skill you have',
    'Classy shot',
    'What a killer yorker',
    'Not a great decision',
    'Nice bowling',
    'Pass the bat',
    'शानदार चौका',
    'क्या गेंद है',
    'Badiya shot bhai',
    'Not out!',
    'Very poor over',
    'SIX!!',
    'Great match 🏏',
  ]
  for (const text of blocked)
    await assert.rejects(
      moderate(text, async () => 'allow'),
      { status: 422 },
      text,
    )
  for (const text of valid) {
    let checked = false
    await moderate(text, async () => {
      checked = true
      return 'allow'
    })
    assert.ok(checked, text)
  }
  await assert.rejects(
    moderate('play', async () => 'block'),
    { status: 422 },
  )
  await assert.rejects(
    moderate('play', async () => 'uncertain'),
    { status: 503 },
  )
  await assert.rejects(
    moderate('play', async () => {
      throw Error('offline')
    }),
    { status: 503 },
  )
  console.log(
    blocked.length,
    'blocked and',
    valid.length,
    'benign rule checks, explicit verdict, unknown and outage passed',
  )
} finally {
  await cleanup()
}
