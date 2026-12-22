import type { Ball } from '../shared/cricket.ts'
import type { Choose } from './ai.ts'

const scoring = 'hits adds scores takes gets picks up puts away sends smashes strikes collects earns'
const outcomes: Record<string, [string, string]> = {
  0: ['dot scoreless', 'bowls delivers sends down keeps quiet tight'],
  1: ['single one 1', scoring + ' run'],
  2: ['two 2', scoring + ' runs'],
  3: ['three 3', scoring + ' runs'],
  4: ['four 4', scoring + ' boundary rope fence finds runs reaches'],
  6: ['six 6', scoring + ' clears over rope fence maximum runs'],
  wide: ['wide', 'bowls delivers sends down concedes extra one 1 run'],
  'no-ball': ['no-ball', 'bowls delivers sends down concedes extra one 1 run'],
  bowled: ['bowls dismisses removes', 'out'],
}

function grounded(line: string, subject: string, other: string, markers: string[], vocabulary: string) {
  if (typeof line !== 'string' || line.length > 120 || /[\r\n]/.test(line)) return false
  if (!line.startsWith(subject + ' ')) return false
  const rest = line.slice(subject.length + 1).replace(/[.!]$/, '')
  const text = rest.endsWith(' ' + other) ? rest.slice(0, -(other.length + 1)) : rest
  const tokens = text.split(' ')
  const allowed = new Set([
    ...markers,
    ...('a an the for from off to with ball delivery this on ' + vocabulary).split(' '),
  ])
  if (tokens.length < 2 && !rest.endsWith(' ' + other)) return false
  if (!tokens.every((word) => allowed.has(word))) return false
  if (markers.includes('dismisses') && !rest.endsWith(' ' + other)) return false
  return tokens.filter((word) => markers.includes(word)).length === 1
}

export async function writeBallLine(b: Ball, model: Choose, timeout = 4800) {
  const [keywords, vocabulary] = outcomes[b.dismissal ?? b.extra ?? b.batRuns]
  const markers = keywords.split(' ')
  const [subject, other] = b.batRuns ? [b.striker, b.bowler] : [b.bowler, b.striker]
  const facts = {
    striker: b.striker,
    bowler: b.bowler,
    outcome: b.dismissal ?? markers[0],
    runs: b.totalRuns,
  }
  const instruction =
    'Write one short English cricket commentary line using only this ball. Start with ' +
    subject +
    ' followed by a verb. Include the word "' +
    markers[0] +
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
    return grounded(line, subject, other, markers, vocabulary) ? line : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
