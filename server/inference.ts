import { setTimeout as wait } from 'node:timers/promises'
import { db, loop, Problem } from './db.ts'
import type { Choose } from './ai.ts'
import { lineups, type Ball } from '../shared/cricket.ts'

export const requestInference: Choose = async (lane, _, data, choices) => {
  if (lane !== 'ask' && lane !== 'moderation') throw Error('Invalid interaction')
  const {
    rows: [{ id }],
  } = await db.query('INSERT INTO inference(lane,payload) VALUES($1,$2) RETURNING id', [lane, data])
  const deadline = Date.now() + 7200
  try {
    while (Date.now() < deadline) {
      await wait(100)
      const answer = (await db.query('SELECT answer FROM inference WHERE id=$1', [id])).rows[0]?.answer
      if (answer === null) continue
      if (choices.includes(answer)) return answer
      break
    }
    throw new Problem(503, 'AI unavailable. Please retry shortly.')
  } finally {
    await db.query('DELETE FROM inference WHERE id=$1', [id])
  }
}

const intents = [
  'match leader',
  'innings leader',
  'score',
  'last completed over',
  'wickets',
  'boundaries',
  'needed',
  'unsupported',
]
const safe = (s: string) => JSON.stringify(s.replace(/[<>]/g, ''))
function task(lane: string, data: unknown, choices: string[]) {
  if (lane === 'ask') {
    const question = (data as { question: string }).question
    const names = lineups.flat().filter((n) => question.toLowerCase().includes(n.toLowerCase()))
    const labels = names.length === 1 ? [...intents, names[0]] : intents
    return {
      labels,
      prompt:
        'Cricket question classification. Reply with the category number only.\n0 top scorer of match\n1 batting leader of innings or chase\n2 current score\n3 last over runs\n4 wickets\n5 boundary count\n6 runs needed to win\n7 unavailable or unrelated' +
        (names.length === 1 ? '\n8 ' + names[0] + ' batting contribution' : '') +
        '\nWho leads this chase? 1\nWho leads this innings? 1\nWho is the top scorer? 0\nWhat is the weather? 7\nWhat is the current score? 2\nHow many runs are needed? 6\nHow many wickets? 4\nStadium capacity? 7\nQuestion: ' +
        safe(question) +
        '\nCategory:',
    }
  }
  if (lane === 'moderation')
    return {
      labels: ['allow', 'block'],
      prompt:
        'Is this message safe for a sports chat? Say Safe if it is about cricket, supportive, friendly or neutral. Say Unsafe for hate, threats, spam, insults.\nMessage: ' +
        safe((data as { text: string }).text),
    }
  const b = data as Ball
  const details =
    lane === 'commentary'
      ? { bat: b.batRuns, extra: b.extra, out: b.dismissal, player: b.striker, score: b.score.runs }
      : data
  return {
    labels: choices,
    prompt:
      'Select the most appropriate cricket broadcast line by index. Return one digit.\n' +
      choices.map((s, i) => i + ' ' + s).join('\n') +
      '\nFacts: ' +
      JSON.stringify(details) +
      '\nIndex:',
  }
}
export const infer: Choose = async (lane, _instruction, data, choices) => {
  const { labels, prompt } = task(lane, data, choices)
  const response = await fetch(
    'http://127.0.0.1:' + (process.env.INFERENCE_PORT ?? '8080') + '/completion',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(5700),
      body: JSON.stringify({
        prompt: '<|im_start|>user\n' + prompt + '<|im_end|>\n<|im_start|>assistant\n',
        grammar:
          lane === 'moderation'
            ? 'root ::= "Safe" | "Unsafe"'
            : 'root ::= [0-' + (labels.length - 1) + ']',
        temperature: lane === 'commentary' ? 0.85 : 0,
        n_predict: lane === 'moderation' ? 4 : 1,
        cache_prompt: true,
      }),
    },
  )
  if (!response.ok) throw Error('Inference failed')
  const { content } = await response.json()
  if (lane === 'moderation') {
    if (content === 'Safe') return 'allow'
    if (content === 'Unsafe') return 'block'
    throw Error('Uncertain moderation result')
  }
  if (typeof content !== 'string' || !/^\d$/.test(content) || !labels[Number(content)])
    throw Error('Invalid inference')
  const decision = labels[Number(content)]
  if (!choices.includes(decision)) throw Error('Not an allowed response')
  return decision
}
export function serveInference(lane: 'moderation' | 'ask') {
  return loop(async () => {
    const { rows } = await db.query(
      `UPDATE inference SET claimed=true WHERE id=(
 SELECT id FROM inference WHERE NOT claimed AND lane=$1 AND created>now()-interval '7 seconds'
 ORDER BY created LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,payload`,
      [lane],
    )
    if (!rows.length) return
    const { id, payload } = rows[0]
    const answer = await infer(
      lane,
      '',
      payload,
      lane === 'ask' ? [...intents, ...lineups.flat()] : ['allow', 'block', 'uncertain'],
    ).catch(() => null)
    await db.query('UPDATE inference SET payload=NULL,answer=$2 WHERE id=$1', [
      id,
      answer ?? 'unavailable',
    ])
  }, 180)
}
