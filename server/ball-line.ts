import type { Ball } from '../shared/cricket.ts'
import type { Choose } from './ai.ts'

const scoring = 'hits adds scores takes gets picks puts sends smashes strikes collects earns'
const bowling = 'bowls delivers sends'
const outcomes: Record<string, [string, string, string]> = {
  0: ['dot scoreless', bowling, 'down tight'],
  1: ['single one 1', scoring, 'run'],
  2: ['two 2', scoring, 'runs'],
  3: ['three 3', scoring, 'runs'],
  4: ['four 4', scoring + ' finds reaches', 'boundary rope fence runs'],
  6: ['six 6', scoring + ' clears', 'over rope fence maximum runs'],
  wide: ['wide', bowling + ' concedes', 'down extra one 1 run'],
  'no-ball': ['no-ball', bowling + ' concedes', 'down extra one 1 run'],
  bowled: ['dismisses bowls removes', '', ''],
}

function grounded(line: string, subject: string, other: string, rules: string[]) {
  if (typeof line !== 'string' || line.length > 120 || /[\r\n]/.test(line)) return false
  if (!line.startsWith(subject + ' ')) return false
  const [keywords, actions, vocabulary] = rules
  const markers = keywords.split(' ')
  const rest = line.slice(subject.length + 1).replace(/[.!]$/, '')
  const named = rest.endsWith(' ' + other)
  const text = named ? rest.slice(0, -(other.length + 1)) : rest
  if (!actions) return named && markers.includes(text)
  const [verb, ...tokens] = text.split(' ')
  if (!actions.split(' ').includes(verb)) return false
  const allowed = new Set([
    ...markers,
    ...('a an the for from off to with ball delivery this on up away ' + vocabulary).split(' '),
  ])
  if (!tokens.every((word) => allowed.has(word))) return false
  if (markers.includes('dot') && !text.includes('dot ball') && !text.includes('scoreless delivery'))
    return false
  return tokens.filter((word) => markers.includes(word)).length === 1
}

export type LineFacts = { striker: string; bowler: string; outcome: string; runs: number }
export async function writeBallLine(b: Ball, model: Choose, timeout = 4800) {
  const rules = outcomes[b.dismissal ?? b.extra ?? b.batRuns]
  const keyword = rules[0].split(' ')[0]
  const [subject, other] = b.batRuns ? [b.striker, b.bowler] : [b.bowler, b.striker]
  const facts: LineFacts = {
    striker: b.striker,
    bowler: b.bowler,
    outcome: b.dismissal ?? keyword,
    runs: b.totalRuns,
  }
  const instruction =
    'Write one short English cricket commentary line using only this ball. Start with ' +
    subject +
    ' followed by a verb. Include the word "' +
    (keyword === 'dot' ? 'dot ball' : keyword) +
    '". ' +
    (b.wicket ? 'End with the striker’s full name. ' : '') +
    'Lowercase except names. No other names, numbers, shot details or score. End with . or !'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const line = await Promise.race([
      model('commentary', instruction, facts, []),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve(''), timeout)
      }),
    ])
    return grounded(line, subject, other, rules) ? line : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
