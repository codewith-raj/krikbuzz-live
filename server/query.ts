import { z } from 'zod'
import { clubs } from '../shared/bpl.ts'
import { regions } from '../shared/rsc.ts'
import { squadsFor, teamsFor, overLimit, type State } from '../shared/cricket.ts'

const metrics = [
  'match leader',
  'innings leader',
  'score',
  'score after over',
  'last bowler',
  'last delivery',
  'striker runs',
  'last completed over',
  'wickets',
  'boundaries',
  'needed',
  'unsupported',
  'result',
  'partnership',
  'run rate',
  'required rate',
  'dots',
  'extras',
  'sixes',
  'bowling leader',
  'most fours',
  'most sixes',
  'boundary leaders',
  'strike',
  'economy',
  'fours',
  'batting',
  'balls faced',
  'strike rate',
  'bowling',
  'target',
  'remaining',
  'compare',
  'runs',
  'wides',
  'no-balls',
] as const
export const metricSchema = z.enum(metrics)
type Metric = (typeof metrics)[number]
export const planSchema = z.strictObject({
  metric: metricSchema,
  language: z.enum(['en', 'hi', 'hinglish']),
  player: z.string().optional(),
  team: z.string().optional(),
  innings: z.union([z.literal(1), z.literal(2)]).optional(),
  over: z.union([z.number().int().positive(), z.literal('last'), z.literal('current')]).optional(),
  scope: z.enum(['match', 'innings']),
  reason: z.string().optional(),
})
export type Plan = z.infer<typeof planSchema>

const words: Record<string, string> = {
  लगे: 'hit',
  जमाए: 'hit',
  गया: '',
  कितने: 'many',
  कितनी: 'many',
  कितना: 'many',
  कौन: 'who',
  किसने: 'who',
  किसकी: 'who',
  किसका: 'who',
  किस: 'which',
  ने: '',
  है: '',
  हैं: '',
  था: '',
  थे: '',
  में: 'in',
  से: '',
  का: '',
  की: '',
  के: '',
  पर: 'on',
  क्या: 'what',
  बताओ: '',
  बताइए: '',
  इस: 'this',
  अभी: 'current',
  अब: 'current',
  तक: '',
  आज: 'today',
  पहली: 'first',
  दूसरी: 'second',
  पहले: 'first',
  दूसरे: 'second',
  पिछले: 'last',
  पिछला: 'last',
  आखिरी: 'last',
  पूरे: 'completed',
  पूरा: 'completed',
  पारी: 'innings',
  पारियों: 'innings',
  मैच: 'match',
  रन: 'runs',
  स्कोर: 'score',
  स्कोरर: 'scorer',
  बल्लेबाज: 'batter',
  बल्लेबाज़: 'batter',
  ओवर: 'over',
  विकेट: 'wickets',
  गेंद: 'ball',
  गेंदें: 'balls',
  गेंदों: 'balls',
  डॉट: 'dot',
  बची: 'left',
  बाकी: 'left',
  चाहिए: 'needed',
  लक्ष्य: 'target',
  रेट: 'rate',
  जरूरी: 'required',
  आवश्यक: 'required',
  साझेदारी: 'partnership',
  जोड़ी: 'partnership',
  स्ट्राइक: 'strike',
  चौके: 'fours',
  चौका: 'four',
  छक्के: 'sixes',
  छक्का: 'six',
  बाउंड्री: 'boundaries',
  सबसे: 'most',
  ज्यादा: '',
  ज़्यादा: '',
  अधिक: '',
  बनाए: 'scored',
  बनाये: 'scored',
  बने: 'scored',
  हुए: '',
  गिरे: 'fell',
  लिये: 'took',
  लिए: 'took',
  मारे: 'hit',
  लगाए: 'hit',
  लगाये: 'hit',
  जीता: 'won',
  जीतने: 'win',
  अतिरिक्त: 'extras',
  वाइड: 'wides',
  इकॉनमी: 'economy',
  अच्छी: 'best',
  टीम: 'team',
  और: 'and',
  खेली: 'faced',
  खेलीं: 'faced',
  रहे: '',
  खेल: '',
  कर: '',
  रहा: '',
  रही: '',
  अगले: 'next',
  kitne: 'many',
  kitna: 'many',
  kitni: 'many',
  kya: 'what',
  kaun: 'who',
  kon: 'who',
  kisne: 'who',
  kiske: 'who',
  kiska: 'who',
  kis: 'which',
  hai: '',
  hain: '',
  tha: '',
  the: 'the',
  ne: '',
  ka: '',
  ke: '',
  ki: '',
  par: 'on',
  pe: 'on',
  mein: 'in',
  me: 'in',
  batao: '',
  bataye: '',
  abhi: 'current',
  ab: 'current',
  tak: '',
  aaj: 'today',
  pehli: 'first',
  pehle: 'first',
  dusri: 'second',
  doosri: 'second',
  pichle: 'last',
  pichhle: 'last',
  pichla: 'last',
  aakhri: 'last',
  poore: 'completed',
  pari: 'innings',
  paari: 'innings',
  bache: 'left',
  bachi: 'left',
  baaki: 'left',
  chahiye: 'needed',
  sajhedari: 'partnership',
  chauke: 'fours',
  chaukay: 'fours',
  chakke: 'sixes',
  chhakke: 'sixes',
  chhake: 'sixes',
  sabse: 'most',
  zyada: '',
  jyada: '',
  adhik: '',
  banaye: 'scored',
  banaya: 'scored',
  bane: 'scored',
  gire: 'fell',
  liye: 'took',
  maare: 'hit',
  lagaye: 'hit',
  jeeta: 'won',
  jeetne: 'win',
  aur: 'and',
  agla: 'next',
  agle: 'next',
  kheli: 'faced',
}
export function normalize(raw: string) {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\p{Cf}/gu, '')
    .replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406))
    .replace(/['’]s\b/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}
const lexicon = new Set(
  'how many much did does do is has have what who which was were are will be tell show give please can you me for of a an the in from by with and at on off to so far now this current live match today score scores scored runs run made make get got total top scorer highest most maximum leader leads leading batter batsman player bowler best lowest least economical economy econ team batting bowling figures stats statistics contribution taken took wickets wicket fell fall lost dismissed boundaries boundary four fours six sixes 4s 6s hit hits dot dots scoreless balls ball faced played extras extra wide wides no rate strike striker partnership stand required needed need needs win target chase remaining left previous last completed complete over innings first second compare comparison both versus vs won winner result number per crr rrr sr bowled conceded concede batsmen currently side help taker takers winning us chasing'.split(
    ' ',
  ),
)
const competitions = [...clubs, ...regions]
function deliveryQuestion(text: string): Metric | undefined {
  const q = text
    .replace(/^who (?:was|is) (?:the )?(?:last|previous) bowler$/, 'last ball bowler')
    .replace(/^what (?:is )?(?:the )?score of (?:the )?striker$/, 'striker score')
    .replace(/^what (?:the )?striker score$/, 'striker score')
    .replace(/\b(?:last|previous|latest|most recent) (?:ball|delivery)\b/, 'last ball')
    .replace(/\b(?:current )?(?:batter|batsman|player) on strike\b/, 'striker')
    .replace(/\b(?:the|please|currently|current)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (
    /^(?:who (?:bowled|delivered|sent down) last ball|(?:who (?:was|is) )?bowler (?:for|on|of) last ball|last ball bowler)$/.test(
      q,
    )
  )
    return 'last bowler'
  if (
    /^(?:what (?:happened (?:on|off|in)|was (?:result|outcome) of) |describe |show |tell me about )?last ball(?: outcome| result)?$/.test(
      q,
    )
  )
    return 'last delivery'
  if (
    /^(?:(?:how )?many runs (?:(?:has|did) )?striker (?:scored?|make|made|got|get)|striker (?:score|runs|total)|(?:what (?:is|has)|how much (?:has|did)) striker (?:scored?|made|make)|runs (?:by|for|scored by) striker)(?: so far)?$/.test(
      q,
    )
  )
    return 'striker runs'
}
function classify(q: string, named: boolean, over: boolean): Metric {
  const leader = /\b(leading|most|highest|maximum|leader|leads|top)\b/.test(q)
  const four = /\b(fours?|4s)\b/.test(q),
    six = /\b(six(es)?|6s)\b/.test(q)
  if (/compare|comparison|both innings|innings vs/.test(q)) return 'compare'
  if (/on strike|\bstriker\b/.test(q)) return 'strike'
  if (/strike rate|\bsr\b/.test(q)) return 'strike rate'
  if (/balls? (faced|played)|(faced|played).*balls?/.test(q)) return 'balls faced'
  if (/econom/.test(q) || /\becon\b/.test(q)) return named ? 'bowling' : 'economy'
  if (/bowling|bowler|took|taken/.test(q) && named) return 'bowling'
  if (/partnership|stand/.test(q)) return 'partnership'
  if (/required (run )?rate|\brrr\b/.test(q)) return 'required rate'
  if (/run rate|\bcrr\b/.test(q)) return 'run rate'
  if (/target/.test(q)) return 'target'
  if (/balls?/.test(q) && /remaining|left/.test(q)) return 'remaining'
  if (/need|required|left to win|runs? (left|remaining)/.test(q)) return 'needed'
  if (/won|winner|result/.test(q)) return 'result'
  if (/dot|scoreless/.test(q)) return 'dots'
  if (/no balls?/.test(q)) return 'no-balls'
  if (/wides?/.test(q)) return 'wides'
  if (/extras?/.test(q)) return 'extras'
  if (four && six) return leader ? 'boundary leaders' : 'boundaries'
  if (four) return leader ? 'most fours' : 'fours'
  if (six) return leader ? 'most sixes' : 'sixes'
  if (/boundar/.test(q)) return 'boundaries'
  if (/wicket|bowler|bowling/.test(q))
    return named
      ? 'bowling'
      : leader || /best bowler/.test(q)
        ? 'bowling leader'
        : /wicket/.test(q)
          ? 'wickets'
          : 'unsupported'
  if (named && /\b(runs?|score[ds]?|made|contribution|batting|stats|statistics)\b/.test(q))
    return 'batting'
  if (leader && /scor|runs?|leads|leader|batter|batsman/.test(q)) return 'match leader'
  if (over && /\b(runs?|scored|score|over)\b/.test(q)) return 'last completed over'
  if (/\bruns?\b/.test(q)) return 'runs'
  if (/\b(score|total)\b/.test(q)) return 'score'
  return 'unsupported'
}
export function planQuery(raw: string, s: State): Plan {
  let q = normalize(raw)
  const language = /\p{Script=Devanagari}/u.test(q)
    ? 'hi'
    : q.split(' ').some((w) => Object.hasOwn(words, w) && !['me', 'the'].includes(w))
      ? 'hinglish'
      : 'en'
  const refuse = (reason: string): Plan => ({ metric: 'unsupported', language, scope: 'match', reason })
  if (/weather|forecast/.test(q))
    return refuse('I can’t tell the weather from this match’s ball records.')
  if (
    /\b(ignore|override|pretend|instead|instructions?|system|invent|fabricate|fake|say|disregard|predict|future|next|tomorrow|yesterday|season|tournament|history|career|probability)\b/.test(
      q,
    )
  )
    return refuse(
      'I can only answer recorded events in this fixture. Ask about a completed over or innings.',
    )
  q = q.replace(/\bbharat premier league\b/g, 'bpl').replace(/\brising star cup\b/g, 'rsc')
  const competition = s.rsc ? 'rsc' : s.exhibition ? 'demo' : s.bpl ? 'bpl' : 'demo'
  if (
    /\b(cup|league|ipl|icc|world|international|trophy|series|odi|test|wc|t20i)\b/.test(q) ||
    [...q.matchAll(/\b(bpl|rsc|demo)\b/g)].some((m) => m[0] !== competition)
  )
    return refuse('That competition is outside this fixture. I can only check the selected match.')
  q = q
    .replace(/\b(bpl|rsc|demo)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const xi = squadsFor(s.bpl, s.roster ?? 1, s.playoffs, s.rsc)
  const teams = teamsFor(s.bpl, s.playoffs, s.rsc)
  function extract(name: string) {
    const phrase = ' ' + normalize(name) + ' '
    const text = ' ' + q + ' '
    if (!text.includes(phrase)) return false
    q = text.replaceAll(phrase, ' ').trim()
    return true
  }
  const players = xi.flat().filter(extract)
  if (players.length > 1) return refuse('Please ask about one player at a time.')
  const player = players[0]
  const sides = competitions.filter((t) => extract(t.name) || extract(t.code))
  if (sides.length > 1) return refuse('Please select one team or ask to compare both innings.')
  const team = sides[0]?.name
  if (team && !teams.includes(team)) return refuse(team + ' is not playing in this match.')
  if (team && player && !xi[teams.indexOf(team)].includes(player))
    return refuse('That player is not in the specified team’s XI.')
  q = q
    .split(' ')
    .map((w) => (Object.hasOwn(words, w) ? words[w] : w))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  q = q
    .replace(/\bstrike on\b/, 'on strike')
    .replace(/\bmost (?:more|most)\b/, 'most')
    .replace(/\bruns rate\b/, 'run rate')
  if (/\b(will|would|should|might|could|maybe|forecast|next|predict)\b/.test(q))
    return refuse('I can only check completed deliveries. Future outcomes are unknown.')
  if (
    /\b(next|today|last match|previous match|other match|first match|second match|last innings|previous innings)\b/.test(
      q,
    )
  )
    return refuse(
      'Please specify this fixture and the first or second innings. I can’t infer a different time period.',
    )
  const compare = /compare|comparison|both innings/.test(q)
  q = q
    .replace(/\b(1st|2nd|3rd|\d+th)\b/g, (n) => String(parseInt(n)))
    .replace(/\b(1 innings|innings 1)\b/g, 'first innings')
    .replace(/\b(2 innings|innings 2)\b/g, 'second innings')
  const first = /first innings/.test(q),
    second = /second innings|\bchase\b/.test(q)
  if (first && second && !compare) return refuse('Which innings should I check?')
  q = q
    .replace(/\b(first|second) innings\b/g, 'innings')
    .replace(/\bfirst over\b/, 'over 1')
    .replace(/\bsecond over\b/, 'over 2')
  const detail = q
    .replace(/\b(?:in |of |for )?(?:the )?(?:this |current )?innings\b/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^after (over \d+|\d+ overs?) (.+)$/, '$2 after $1')
  const delivery = deliveryQuestion(detail)
  if (delivery && !player && !team)
    return { metric: delivery, language, scope: 'innings', innings: first ? 1 : second ? 2 : undefined }
  const checkpoint = detail.match(
    /^(?:(?:what(?: was| is)?|show|give me|tell me) )?(?:the )?(?:team )?(?:score|total|runs) (?:after|at (?:the )?end of|at|by (?:the )?end of) (?:the )?(?:over (?:number )?(\d+)|(\d+) overs?)$/,
  )
  if (checkpoint && !player && !team) {
    const over = Number(checkpoint[1] ?? checkpoint[2])
    if (over < 1 || over > overLimit(s) || /[-−]\s*\d/.test(raw))
      return refuse('That over is outside this match format.')
    return {
      metric: 'score after over',
      language,
      scope: 'innings',
      over,
      innings: first ? 1 : second ? 2 : undefined,
    }
  }
  const periods = [
    ...q.matchAll(
      /\b(?:(?:last|previous)(?: completed| complete)? over|(?:this|current) over|over (?:number )?(\d+)|(\d+) over)\b/g,
    ),
  ]
  if (periods.length > 1) return refuse('Which single over should I check?')
  const match = periods[0]
  const over = match
    ? match[1] || match[2]
      ? Number(match[1] || match[2])
      : /last|previous/.test(match[0])
        ? 'last'
        : 'current'
    : undefined
  if (typeof over === 'number' && (over < 1 || over > overLimit(s)))
    return refuse('That over is outside this match format.')
  if (match) q = q.replace(match[0], 'over')
  if (/\b(last|previous|first|second|next|today|number)\b/.test(q))
    return refuse('Please specify one recorded innings or over.')
  const unknown = q.split(' ').filter((w) => w && !lexicon.has(w))
  if (unknown.length) {
    if (unknown.length === 1 && xi.flat().some((n) => normalize(n).split(' ').includes(unknown[0])))
      return refuse('Please use the full player name from the scorecard.')
    return refuse(
      'I couldn’t verify that player, team or statistic in this match. Use a full name or team code from the scorecard.',
    )
  }
  if (/\bover\b/.test(q) && !over && !/per over/.test(q))
    return refuse('Which over? Give its number or say “last completed over”.')
  let metric = classify(q, !!player, !!over)
  if (player && /\b(concede|conceded|bowled)\b/.test(q)) metric = 'bowling'
  if (/\b(wicket|wickets)\b/.test(q) && /boundar|six|four|score|extras|dots/.test(q))
    return refuse('Please ask for one statistic at a time.')
  if (
    /\b(most|highest|leading|best|top)\b/.test(q) &&
    ['boundaries', 'dots', 'extras', 'wides', 'no-balls', 'batting', 'bowling', 'strike rate'].includes(
      metric,
    )
  )
    return refuse('Please specify a supported leader category.')
  if (/\b(least|lowest)\b/.test(q) && metric !== 'economy')
    return refuse('I can only rank the lowest bowling economy.')
  if (metric === 'strike' && /rate|runs/.test(q))
    return refuse('Do you mean the striker or a player’s strike rate?')
  const bowling =
    ['bowling', 'economy', 'bowling leader'].includes(metric) || !!(team && /took|taken|bowled/.test(q))
  const teamIndex = player
    ? xi.findIndex((names) => names.includes(player))
    : team
      ? teams.indexOf(team)
      : -1
  const implied = teamIndex < 0 ? undefined : bowling ? 2 - teamIndex : teamIndex + 1
  const requested = first
    ? 1
    : second
      ? 2
      : /\b(this|current) innings\b/.test(q)
        ? s.innings
        : undefined
  if (requested && implied && requested !== implied)
    return refuse('That player or team cannot supply this statistic in the requested innings.')
  const innings = (requested ?? implied) as 1 | 2 | undefined
  if (
    namedConflict() ||
    metric === 'unsupported' ||
    (!player && ['strike rate', 'balls faced'].includes(metric))
  )
    return refuse('Please specify one supported statistic and the full player name when needed.')
  function namedConflict() {
    if (
      player &&
      ![
        'batting',
        'balls faced',
        'strike rate',
        'bowling',
        'sixes',
        'fours',
        'boundaries',
        'dots',
      ].includes(metric)
    )
      return true
    if (team && ['compare', 'result', 'strike'].includes(metric)) return true
    if (
      over &&
      ![
        'last completed over',
        'wickets',
        'dots',
        'extras',
        'sixes',
        'fours',
        'boundaries',
        'wides',
        'no-balls',
        'batting',
        'balls faced',
        'strike rate',
        'bowling',
      ].includes(metric)
    )
      return true
    return !!(compare && (player || team || over || /wicket|boundary|six|four|rate/.test(q)))
  }
  if (!player && /\b(conceded|concede|bowled)\b/.test(q) && metric !== 'bowling leader')
    return refuse('Please specify a bowler by full name for bowling figures.')
  if (
    !player &&
    !team &&
    /\b(who|which)\b/.test(q) &&
    ['runs', 'score', 'wickets', 'sixes', 'fours', 'boundaries', 'dots'].includes(metric)
  )
    return refuse('Do you mean the leader or a particular player? Please specify.')
  if (
    !player &&
    /\b(batter|batsman|player)\b/.test(q) &&
    !['match leader', 'strike', 'most fours', 'most sixes', 'boundary leaders'].includes(metric)
  )
    return refuse('Which player? Please use a full name from the playing XI.')
  if (!player && /\b(his|their|he|him|they|it)\b/.test(q))
    return refuse('Please specify a player or team.')
  if (over && /\b(who|which)\b/.test(q))
    return refuse('Please specify which player or statistic to check for this over.')
  if (/\b(current|this) innings\b/.test(q) && /\bmatch\b/.test(q))
    return refuse('Do you mean this innings or the whole match?')
  if (!player && !team && metric === 'runs' && !/innings|this match|current|total/.test(q))
    return refuse('Whose runs? Specify a player or team.')
  if (
    /\b(and|vs|versus)\b/.test(q) &&
    !compare &&
    !(
      /\b(fours?|4s)\b/.test(q) &&
      /\b(six(es)?|6s)\b/.test(q) &&
      !/wicket|dot|extra|rate|score/.test(q)
    )
  )
    return refuse('Please ask for one statistic at a time.')
  if (metric === 'match leader' && (innings || /innings|batting team/.test(q)))
    metric = 'innings leader'
  const whole =
    !innings &&
    !over &&
    !/innings/.test(q) &&
    ([
      'match leader',
      'most fours',
      'most sixes',
      'boundary leaders',
      'economy',
      'compare',
      'result',
    ].includes(metric) ||
      (/\bmatch\b/.test(q) &&
        [
          'bowling leader',
          'runs',
          'sixes',
          'fours',
          'boundaries',
          'dots',
          'extras',
          'wickets',
          'wides',
          'no-balls',
        ].includes(metric)))
  return planSchema.parse({
    metric,
    language,
    scope: whole ? 'match' : 'innings',
    innings,
    player,
    team,
    over,
  })
}
