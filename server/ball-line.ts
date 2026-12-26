import { overLimit, type Ball } from '../shared/cricket.ts'
import type { Choose } from './ai.ts'

const outcomes: Record<string, [string, RegExp]> = {
  0: ['dot', /^(?:bowls|delivers|sends down) a (?:dot ball|scoreless delivery)$/],
  1: ['single', /^(?:scores|takes|adds|picks up|gets|collects) (?:a single|(?:one|1) run)$/],
  2: ['two', /^(?:scores|takes|adds|picks up|gets|collects) (?:two|2)(?: runs)?$/],
  3: ['three', /^(?:scores|takes|adds|picks up|gets|collects) (?:three|3)(?: runs)?$/],
  4: [
    'four',
    /^(?:hits|scores|smashes|strikes|adds|takes|finds the boundary for) (?:a four|(?:four|4)(?: runs)?)$/,
  ],
  6: [
    'six',
    /^(?:hits|scores|smashes|strikes|adds|clears the rope for) (?:a six|(?:six|6)(?: runs)?)$/,
  ],
  wide: ['wide', /^(?:concedes|delivers|bowls|sends down) a wide$/],
  'no-ball': ['no-ball', /^(?:concedes|delivers|bowls|sends down) a no-ball$/],
  bowled: ['dismisses', /^(?:dismisses|bowls|removes)$/],
}
function grounded(line: string, subject: string, other: string, pattern: RegExp, b: Ball) {
  if (
    typeof line !== 'string' ||
    line.length > 120 ||
    /[\r\n]/.test(line) ||
    !line.startsWith(subject + ' ')
  )
    return false
  const predicate = line.slice(subject.length + 1).replace(/[.!]$/, '')
  const suffix = (b.wicket ? ' ' : b.batRuns ? ' off ' : ' to ') + other
  if (predicate.endsWith(suffix)) return pattern.test(predicate.slice(0, -suffix.length))
  return !b.wicket && pattern.test(predicate)
}

export type LineFacts = { striker: string; bowler: string; outcome: string; runs: number }
export async function writeBallLine(
  b: Ball,
  model: Choose,
  timeout = 4800,
  invalid = () => {},
  expired = () => {},
) {
  const rules = outcomes[b.dismissal ?? b.extra ?? b.batRuns]
  const [keyword, pattern] = rules
  const [subject, other] = b.batRuns ? [b.striker, b.bowler] : [b.bowler, b.striker]
  const facts: LineFacts = {
    striker: b.striker,
    bowler: b.bowler,
    outcome: b.dismissal ?? keyword,
    runs: b.totalRuns,
  }
  const s = b.score
  const context = {
    bat: b.battingTeam,
    bowl: b.bowlingTeam,
    innings: b.innings,
    legal: b.legal,
    count: s.legalBalls,
    extras: b.extras,
    extra: b.extra,
    dismissal: b.dismissal,
    score: [s.runs, s.wickets],
    remaining: s.ended ? 0 : overLimit(s) * 6 - s.legalBalls,
    need: s.first ? Math.max(0, s.first.runs + 1 - s.runs) : undefined,
  }
  const instruction =
    'Write one short English cricket commentary line using only this ball. Start with ' +
    subject +
    ' followed by a verb. Include the word "' +
    (keyword === 'dot' ? 'dot ball' : keyword) +
    '". ' +
    (b.wicket ? 'End with the striker’s full name. ' : '') +
    'Lowercase except names. No other names, numbers, shot details or score. End with . or !\nContext: ' +
    JSON.stringify(context)
  const accepts = (line: string) => grounded(line, subject, other, pattern, b)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const line = await Promise.race([
      model('commentary', instruction, facts, [], accepts),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => {
          expired()
          resolve('')
        }, timeout)
      }),
    ])
    if (accepts(line)) return line
    if (line) invalid()
    return null
  } catch (e) {
    if (e instanceof Error && /timeout|timed out/i.test(e.name + e.message)) expired()
    return null
  } finally {
    clearTimeout(timer)
  }
}
