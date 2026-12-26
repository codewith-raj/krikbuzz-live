import { regions, rscFixture, rscGames } from './rsc.ts'
import type { Reaction } from './fans.ts'
import { clubs, fixture, leagueGames } from './bpl.ts'
const legacyTeams = ['Mumbai Tide', 'Jaipur Kites']
export const lineups = [
  [
    'Aarav Patil',
    'Ishan Shah',
    'Ritik Raj',
    'Ayaan Khan',
    'Yash More',
    'Neel Gupta',
    'Arjun Kale',
    'Ravi Jain',
    'Neil Batra',
    'Ram Kapoor',
    'Om Bhatt',
  ],
  [
    'Kabir Sen',
    'Aman Roy',
    'Rishi Das',
    'Dhruv Rao',
    'Rahul Nath',
    'Sahil Mehta',
    'Arnav Ali',
    'Tejas Soni',
    'Ved Singh',
    'Rohan Joshi',
    'Jay Paul',
  ],
  [
    'Manav Rawat',
    'Deep Bisht',
    'Rohit Negi',
    'Himanshu Rana',
    'Anuj Pal',
    'Rajat Joshi',
    'Arvind Pant',
    'Nikhil Sati',
    'Varun Bist',
    'Alok Shah',
    'Adil Khan',
  ],
  [
    'Aditya Shinde',
    'Vir Kulkarni',
    'Soham Naik',
    'Nitin Desai',
    'Vivek Pawar',
    'Siddharth Rao',
    'Amol Mhatre',
    'Gaurav Jadhav',
    'Rohan Bhosle',
    'Atharv Gokhale',
    'Amit Kale',
  ],
  [
    'Abhay Rathore',
    'Harsh Jain',
    'Gopal Saini',
    'Karan Raj',
    'Aman Solanki',
    'Samar Chauhan',
    'Ravi Meena',
    'Arjun Sharma',
    'Aadesh Singh',
    'Nitin Malik',
    'Parth Dutt',
  ],
  [
    'Ankit Bora',
    'Rupam Deka',
    'Rohan Das',
    'Akash Saikia',
    'Ranjit Gogoi',
    'Manas Nath',
    'Arup Roy',
    'Rituraj Boro',
    'Nayan Kalita',
    'Vishal Baruah',
    'Ravi Hazarika',
  ],
  [
    'Sameer Kapoor',
    'Jay Khanna',
    'Nakul Sethi',
    'Shiv Malhotra',
    'Kunal Yadav',
    'Ajay Verma',
    'Sahil Gulati',
    'Aryan Bedi',
    'Mohit Garg',
    'Deepak Jha',
    'Laksh Kapoor',
  ],
  [
    'Sai Kumar',
    'Kiran Reddy',
    'Surya Raj',
    'Ajay Varma',
    'Vamsi Rao',
    'Rohan Ali',
    'Karthik Teja',
    'Arman Baig',
    'Harsha Goud',
    'Vijay Krishna',
    'Farhan Ahmed',
  ],
]

// Batting order also drives the simulation. The last five players rotate in order, up to four overs each.
const captains = [2, 0, 3, 1, 0, 2, 1, 3]
const keepers = [1, 3, 0, 2, 3, 1, 2, 0]
const roles = [
  'Batter',
  'Batter',
  'Batter',
  'Batter',
  'All-rounder',
  'All-rounder',
  'All-rounder',
  'Spin bowler',
  'Pace bowler',
  'Spin bowler',
  'Pace bowler',
]
export const squads = lineups.map((names, club) =>
  names.map((name, slot) => ({
    name,
    captain: captains[club] === slot,
    keeper: keepers[club] === slot,
    role: keepers[club] === slot ? 'Wicketkeeper' : roles[slot],
  })),
)
const firstNames =
  'Abir Advait Akhil Anirudh Ankit Anmol Arjun Ashwin Ayush Bhavik Chirag Daksh Darsh Dhruv Eshan Faiz Hiren Jai Keshav Kush Madhav Milan Naman Nikhil Nirav Pranav Raghav Rishi Rudra Shaan Shrey Tanish Tarun Uday Vinay Zain'.split(
    ' ',
  )
const surnames = 'Basu Menon Pandey Gill Naidu Dubey Anand Sarin Thakur Pillai Saha'.split(' ')
export const regionalSquads = regions.map((_, id) =>
  surnames.map((_, slot) => ({
    name: firstNames[(id + slot * 7) % 36] + ' ' + surnames[slot],
    captain: slot === 0,
    keeper: slot === 3,
    role: slot === 3 ? 'Wicketkeeper' : roles[slot],
    uncapped: [1, 2, 5, 7, 10].includes(slot),
  })),
)
export const regionalNames = regionalSquads.map((x) => x.map((p) => p.name))
export const allLineups = [...lineups, ...regionalNames]
export const playersByName = new Map([...squads, ...regionalSquads].flat().map((p) => [p.name, p]))
export function designation(name: string) {
  const player = playersByName.get(name)
  return player?.captain ? ' (C)' : player?.keeper ? ' (WK)' : ''
}

export function sidesFor(s: State, game = s.rsc ?? s.bpl ?? s.cycle) {
  return s.rsc
    ? rscFixture(game, s.playoffs).map((id) => regions[id])
    : fixture(game, s.playoffs).map((id) => clubs[id])
}
export function teamsFor(game?: number, playoffs?: number[][], rsc?: number) {
  if (rsc) return rscFixture(rsc, playoffs).map((id) => regions[id].name)
  return game ? fixture(game, playoffs).map((id) => clubs[id].name) : legacyTeams
}
export function squadsFor(game?: number, roster = 2, playoffs?: number[][], rsc?: number) {
  if (rsc) return rscFixture(rsc, playoffs).map((id) => regionalNames[id])
  const ids = game ? fixture(game, playoffs) : [0, 1]
  return ids.map((id) =>
    id === 0 && (!game || roster === 1)
      ? lineups[id].map((name, i) => (i === 2 ? 'Dev Naik' : name))
      : lineups[id],
  )
}
export function gameForCycle(s: State, cycle: number) {
  const game = (s.rsc ?? s.bpl ?? 0) + cycle - s.cycle
  if (s.exhibition) return ((((game - 1) % leagueGames) + leagueGames) % leagueGames) + 1
  return game > 0 ? game : undefined
}
export const buckets = ['0-5', '6-10', '11+'] as const
export type Bucket = (typeof buckets)[number]
export function bucket(r: number) {
  return buckets[r <= 5 ? 0 : r <= 10 ? 1 : 2]
}
export function award(a: Bucket, b: Bucket) {
  return [10, 3, 0][Math.abs(buckets.indexOf(a) - buckets.indexOf(b))]
}
export type Total = { runs: number; wickets: number; legalBalls: number }
export const T20_OVERS = 20
// Original persisted snapshots have no format. Both innings must use the same limit.
export type State = Total & {
  exhibition?: true
  format?: 'T20'
  rsc?: number
  bpl?: number
  roster?: number
  openingSeq?: number
  playoffs?: number[][]
  cycle: number
  innings: number
  first: Total | null
  on: number
  off: number
  ended: boolean
  result: string | null
  freeHit: boolean
  overRuns: number
  started: boolean
}
export type Outcome = 0 | 1 | 2 | 3 | 4 | 6 | 'wide' | 'no-ball' | 'wicket'
export type Ball = {
  type: 'ball'
  matchId: string
  seq: number
  cycle: number
  innings: number
  over: number
  label: string
  timestamp: number
  striker: string
  nonStriker: string
  bowler: string
  battingTeam: string
  bowlingTeam: string
  sixMetres?: number
  batRuns: number
  extra: 'wide' | 'no-ball' | null
  extras: number
  totalRuns: number
  legal: boolean
  wicket: boolean
  dismissal: 'bowled' | null
  score: State
  description: string
  commentary?: string
  commentarySource?: 'AI' | 'Template'
}
export function fresh(
  cycle = 1,
  first: Total | null = null,
  bpl: number | null = cycle,
  roster = 2,
  t20 = !!bpl,
): State {
  return {
    cycle,
    ...(t20 ? { format: 'T20' as const } : {}),
    ...(bpl ? { bpl } : {}),
    ...(bpl && roster === 2 ? { roster } : {}),
    first,
    innings: first ? 2 : 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    on: 0,
    off: 1,
    ended: false,
    result: null,
    freeHit: false,
    overRuns: 0,
    started: false,
  }
}
export function next(s: State) {
  if (!s.ended) return s
  if (s.first && s.bpl && s.exhibition)
    return {
      ...fresh(s.cycle + 1, null, (s.bpl % leagueGames) + 1, 2, false),
      exhibition: true as const,
    }
  if (s.first && s.rsc) return { ...fresh(s.cycle + 1, null, null, 2, true), rsc: s.rsc + 1 }
  if (s.first) return fresh(s.cycle + 1, null, (s.bpl ?? 0) + 1)
  const { runs, wickets, legalBalls } = s
  return {
    ...fresh(s.cycle, { runs, wickets, legalBalls }, s.bpl ?? null, s.roster ?? 1, s.format === 'T20'),
    ...(s.exhibition ? { exhibition: s.exhibition } : {}),
    ...(s.rsc ? { rsc: s.rsc } : {}),
    ...(s.openingSeq ? { openingSeq: s.openingSeq } : {}),
    ...(s.playoffs ? { playoffs: s.playoffs } : {}),
  }
}
export const overs = (n: number) => Math.floor(n / 6) + '.' + (n % 6)
export const quantity = (n: number, unit: string, plural = unit + 's') =>
  n + ' ' + (n === 1 ? unit : plural)
export const overCount = (balls: number) => overs(balls) + (balls === 6 ? ' over' : ' overs')
export const score = (s: Total) => s.runs + '/' + s.wickets
export const rate = (s: Total) => (s.legalBalls ? (6 * s.runs) / s.legalBalls : 0)
export const needed = (s: State) => (s.first ? Math.max(0, s.first.runs + 1 - s.runs) : 0)
export const overLimit = (s: State) => (s.format === 'T20' ? T20_OVERS : 5)
export const ballsLeft = (s: State) => Math.max(0, 6 * overLimit(s) - s.legalBalls)
export const required = (s: State) => (s.ended || !ballsLeft(s) ? 0 : (6 * needed(s)) / ballsLeft(s))
export const over = (s: State) => Math.floor(s.legalBalls / 6) + 1
export function target(s: State) {
  if (
    !s.exhibition &&
    ((s.bpl ?? 0) >= leagueGames || (s.rsc ?? 0) >= rscGames) &&
    s.first &&
    (s.ended || (s.started && over(s) >= overLimit(s)))
  )
    return null
  const t = next(s)
  const n = over(t) + Number(t.started)
  if (n > overLimit(t))
    return t.innings === 1
      ? { cycle: t.cycle, innings: 2, over: 1 }
      : { cycle: t.cycle + 1, innings: 1, over: 1 }
  return { cycle: t.cycle, innings: t.innings, over: n }
}
export type Target = NonNullable<ReturnType<typeof target>>
export type Snapshot = State & {
  id: string
  seq: number
  over: number
  nextPrediction: Target | null
  balls: Ball[]
}
export type Fan = { id: string; name: string; role: 'admin' | 'fan' }
export type Chat = {
  team?: string
  game?: number
  cycle?: number
  id: string
  userId: string
  name: string
  text: string
  timestamp: number
}
export type PickRow = import('./predictions.ts').Prediction & {
  runs?: number | null
  points: number | null
  actual: string | null
  status: 'picked' | 'locked' | 'settled' | 'void'
}
export type Rank = { id: string; name: string; points: number; rank: number }
export type Evidence = {
  matchId?: string
  metric?: string
  language?: string
  player?: string
  team?: string
  scope?: string
  over?: number
  answer: string
  asOfSeq: number
  innings: number
  cycle: number
  ballIds: number[]
  balls: Ball[]
  source: string
}
export const askLimit = 30
export type AskEntry = Omit<Evidence, 'balls'> & { question: string; at: number; game?: number }
export function matchLabel(s: Pick<State, 'rsc' | 'bpl' | 'exhibition'>, game = s.rsc ?? s.bpl) {
  const competition = s.rsc ? 'RSC' : s.exhibition ? 'Demo' : s.bpl ? 'BPL' : ''
  return [competition, game ? 'Match ' + game : ''].filter(Boolean).join(' · ') || 'Match'
}
export type Summary = {
  label?: string
  team?: string
  innings: number
  cycle: number
  summary: string
  highlights: { text: string; ballIds: number[] }[]
  source: string
}
export type Event =
  | Ball
  | { type: 'replay-complete'; cutoff: number }
  | { type: 'commentary'; seq: number; commentary: string; commentarySource?: Ball['commentarySource'] }
  | { type: 'summary'; summary: Summary }
  | { type: 'chat'; message: Chat }
  | { type: 'reaction'; reaction: Reaction }
  | { type: 'leaderboard' }
export function simulate(seq: number, seed: number, s: State): Outcome {
  let x = Math.imul(seq + seed, 0x9e3779b9)
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad)
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
  const roll = ((x ^ (x >>> 15)) >>> 0) % 100
  return roll < 4
    ? 'wide'
    : roll < 6
      ? 'no-ball'
      : roll < 14 && !s.freeHit
        ? 'wicket'
        : roll < 36
          ? 0
          : roll < 65
            ? 1
            : roll < 78
              ? 2
              : roll < 80
                ? 3
                : roll < 94
                  ? 4
                  : 6
}
// Simulated horizontal range from a seeded launch speed and elevation.
function simulatedCarry(seq: number, cycle: number) {
  const seed = Math.imul(seq + 31 * cycle, 0x9e3779b9) >>> 0
  const speed = 28 + (seed % 601) / 100
  const angle = ((32 + ((seed >>> 16) % 17)) * Math.PI) / 180
  return Math.round((speed * speed * Math.sin(2 * angle)) / 9.81)
}
export function deliver(
  prior: State,
  outcome: Outcome,
  seq: number,
  timestamp: number,
  matchId = 'demo',
): Ball {
  const s = next(prior),
    { cycle, innings } = s,
    n = over(s)
  const teams = teamsFor(s.bpl, s.playoffs, s.rsc),
    squads = squadsFor(s.bpl, s.roster ?? 1, s.playoffs, s.rsc)
  const [striker, nonStriker] = [s.on, s.off].map((i) => squads[innings - 1][i])
  const bowler = squads[2 - innings][6 + ((n - 1) % 5)]
  const extra = outcome === 'wide' || outcome === 'no-ball' ? outcome : null
  const legal = !extra,
    wicket = outcome === 'wicket',
    batRuns = typeof outcome === 'number' ? outcome : 0
  if (wicket && s.freeHit) throw Error('Invalid dismissal')
  const extras = Number(!legal),
    totalRuns = batRuns + extras
  const legalBalls = s.legalBalls + Number(legal),
    runs = s.runs + totalRuns,
    wickets = s.wickets + Number(wicket)
  const complete = legal && legalBalls % 6 === 0
  let { on, off } = s
  if (wicket && wickets < 10) on = wickets + 1
  if (batRuns % 2) [on, off] = [off, on]
  if (complete) [on, off] = [off, on]
  const ended = legalBalls === 6 * overLimit(s) || wickets === 10 || !!(s.first && runs > s.first.runs)
  const result =
    ended && s.first
      ? runs > s.first.runs
        ? (s.rsc ? teams[1] : teams[1].split(' ')[0]) + ' won by ' + quantity(10 - wickets, 'wicket')
        : runs === s.first.runs
          ? 'Match tied'
          : (s.rsc ? teams[0] : teams[0].split(' ')[0]) +
            ' won by ' +
            quantity(s.first.runs - runs, 'run')
      : null
  const post: State = {
    ...s,
    runs,
    wickets,
    legalBalls,
    on,
    off,
    ended,
    result,
    freeHit: extra === 'no-ball' || (!legal && s.freeHit),
    overRuns: (s.started ? s.overRuns : 0) + totalRuns,
    started: !complete,
  }
  const description =
    (wicket
      ? striker + ' bowled by ' + bowler
      : extra
        ? bowler + ' concedes a ' + extra
        : batRuns
          ? striker + ' adds ' + batRuns + (batRuns === 1 ? ' run' : ' runs')
          : 'No run for ' + striker) +
    '. ' +
    teams[innings - 1] +
    ' ' +
    score(post) +
    '.'
  return {
    type: 'ball',
    matchId,
    cycle,
    innings,
    seq,
    over: n,
    label: n - 1 + '.' + ((s.legalBalls % 6) + 1),
    timestamp,
    striker,
    nonStriker,
    bowler,
    battingTeam: teams[innings - 1],
    bowlingTeam: teams[2 - innings],
    batRuns,
    ...(batRuns === 6 ? { sixMetres: simulatedCarry(seq, cycle) } : {}),
    extra,
    extras,
    totalRuns,
    legal,
    wicket,
    dismissal: wicket ? 'bowled' : null,
    score: post,
    description,
  }
}
export function rebuild(balls: Ball[]) {
  return balls.reduce(
    (s, b) =>
      deliver(s, b.extra ?? (b.wicket ? 'wicket' : (b.batRuns as Outcome)), b.seq, b.timestamp).score,
    {
      ...fresh(
        balls[0]?.cycle,
        null,
        balls.length ? (balls[0].score.bpl ?? null) : 1,
        balls.length ? (balls[0].score.roster ?? 1) : 2,
        !balls.length || balls[0].score.format === 'T20',
      ),
      ...(balls[0]?.score.exhibition ? { exhibition: true as const } : {}),
      ...(balls[0]?.score.rsc ? { rsc: balls[0].score.rsc } : {}),
      ...(balls[0]?.score.openingSeq ? { openingSeq: balls[0].score.openingSeq } : {}),
      ...(balls[0]?.score.playoffs ? { playoffs: balls[0].score.playoffs } : {}),
    },
  )
}
export function batting(bs: Ball[], name: string) {
  const faced = bs.filter((b) => b.striker === name && b.extra !== 'wide')
  return {
    name,
    balls: faced.length,
    runs: faced.reduce((r, b) => r + b.batRuns, 0),
    out: faced.some((b) => b.wicket),
    faced,
  }
}
