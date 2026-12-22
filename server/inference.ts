import { setTimeout as wait } from 'node:timers/promises'
import { db, loop, Problem } from './db.ts'
import { askLabels, type Choose } from './ai.ts'
import type { LineFacts } from './ball-line.ts'
import { allLineups as lineups, type Ball } from '../shared/cricket.ts'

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

const intents = Object.keys(askLabels)
const safe = (s: string) => JSON.stringify(s.replace(/[<>]/g, ''))
function task(lane: string, data: unknown, choices: string[]) {
  if (lane === 'ask') {
    const question = (data as { question: string }).question
    const names = lineups.flat().filter((n) => question.toLowerCase().includes(n.toLowerCase()))
    const labels = names.length === 1 ? [...intents, names[0]] : intents
    return {
      labels,
      prompt:
        'Cricket question classification. Reply with the category number only.\n' +
        labels
          .map((name, i) => i + ' ' + (askLabels[name] ?? name + ' batting contribution'))
          .join('\n') +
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
const predicates: Record<string, string> = {
  dot: '(" bowls a" | " delivers a" | " sends down a") (" dot ball" | " scoreless delivery")',
  bowled: '(" dismisses" | " bowls" | " removes")',
  wide: '(" concedes" | " delivers" | " bowls") " a wide"',
  'no-ball': '(" concedes" | " delivers" | " bowls") " a no-ball"',
  single: '(" takes" | " adds" | " picks up" | " collects") " a single"',
  four: '(" hits" | " smashes" | " strikes" | " finds the boundary for") (" four" | " four runs")',
  six: '(" hits a" | " smashes a" | " strikes a" | " clears the rope for") " six"',
}
function linePrompt({ striker, bowler, outcome, runs }: LineFacts) {
  const batting = runs > 0 && outcome !== 'wide' && outcome !== 'no-ball'
  const prefix = batting ? striker : bowler
  const predicate =
    predicates[outcome] ??
    '(" adds" | " takes" | " picks up" | " collects") ' + JSON.stringify(' ' + outcome) + ' " runs"?'
  const opponent =
    outcome === 'bowled'
      ? JSON.stringify(' ' + striker)
      : '(' + JSON.stringify(batting ? ' off ' + bowler : ' to ' + striker) + ')?'
  const grammar = 'root ::= ' + predicate + ' ' + opponent + ' ("." | "!")'
  return {
    labels: [],
    prefix,
    grammar,
    prompt:
      'Write live cricket commentary for this delivery. ' +
      JSON.stringify({ striker, bowler, outcome }),
  }
}
export const infer: Choose = async (lane, _, data, choices) => {
  const writing = lane === 'commentary' && choices.length === 0
  const { labels, prompt, prefix, grammar } = writing
    ? linePrompt(data as LineFacts)
    : { ...task(lane, data, choices), prefix: '', grammar: undefined }
  const response = await fetch(
    'http://127.0.0.1:' + (process.env.INFERENCE_PORT ?? '8080') + '/completion',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(writing ? 1600 : 5700),
      body: JSON.stringify({
        prompt: '<|im_start|>user\n' + prompt + '<|im_end|>\n<|im_start|>assistant\n' + prefix,
        stop: writing ? ['\n', '<|im_end|>'] : undefined,
        grammar:
          grammar ??
          (lane === 'moderation'
            ? 'root ::= "Safe" | "Unsafe"'
            : 'root ::= ' + labels.map((_, i) => JSON.stringify(String(i))).join(' | ')),
        temperature: lane === 'commentary' ? 0.85 : 0,
        n_predict: writing ? 28 : lane === 'moderation' ? 4 : String(labels.length - 1).length,
        cache_prompt: true,
      }),
    },
  )
  if (!response.ok) throw Error('Inference failed')
  const { content } = await response.json()
  if (writing && typeof content === 'string') return prefix + content
  if (lane === 'moderation') {
    if (content === 'Safe') return 'allow'
    if (content === 'Unsafe') return 'block'
    throw Error('Uncertain moderation result')
  }
  if (typeof content !== 'string' || !/^\d{1,2}$/.test(content) || !labels[Number(content)])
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
