import type { Ball, Total } from './cricket.ts'
export const clubs = [
  { code: 'PTP', name: 'Patna Pirates', region: 'Bihar · East India' },
  { code: 'PPK', name: 'Punjabi Patakhas', region: 'Punjab · North India' },
  { code: 'DDF', name: 'Dehradun Defenders', region: 'Uttarakhand · North India' },
  { code: 'MUM', name: 'Mumbai Mavericks', region: 'Maharashtra · West India' },
  { code: 'RJR', name: 'Rajputana Rebels', region: 'Rajasthan · North-West India' },
  { code: 'BMB', name: 'Brahmaputra Bandits', region: 'Assam · North-East India' },
  { code: 'DDB', name: 'Delhi Dabangs', region: 'Delhi · North India' },
  { code: 'DCD', name: 'Deccan Demons', region: 'Telangana · South India' },
]
export const fixtures: number[][] = []
const order = [0, 2, 3, 4, 5, 6, 7, 1]
for (let round = 0; round < 7; round++) {
  for (let i = 0; i < 4; i++) {
    const pair = [order[i], order[7 - i]]
    fixtures.push((i === 0 ? round : i) % 2 ? pair.reverse() : pair)
  }
  order.splice(1, 0, order.pop()!)
}
export const leagueGames = fixtures.length * 2
export const stages = ['Semifinal', 'Quarterfinal', 'Qualifier', 'Final']
export const finalGame = leagueGames + stages.length
export function stage(game: number) {
  return stages[game - leagueGames - 1] ?? 'League'
}
export function fixture(game: number, playoffs?: number[][]) {
  const pairInBracket = playoffs?.[game - leagueGames - 1]
  if (pairInBracket) return pairInBracket
  const pair = fixtures[(game - 1) % fixtures.length]
  return Math.floor((game - 1) / fixtures.length) % 2 ? [...pair].reverse() : pair
}

export type GameResult = { game: number; first: number; second: number; noResult?: boolean }
type Form = 'W' | 'T' | 'L'
export type PlayerStats = {
  name: string
  team: number
  runs: number
  faced: number
  wickets: number
  bowled: number
  conceded: number
}

export function matchPlayers(
  game: number,
  balls: Ball[],
  sides = fixture(game, balls[0]?.score.playoffs),
) {
  const stats = new Map<string, PlayerStats>()
  function player(name: string, team: number) {
    const p = stats.get(name) ?? { name, team, runs: 0, faced: 0, wickets: 0, bowled: 0, conceded: 0 }
    stats.set(name, p)
    return p
  }
  for (const b of balls) {
    const bat = player(b.striker, sides[b.innings - 1])
    bat.runs += b.batRuns
    bat.faced += Number(b.extra !== 'wide')
    const bowl = player(b.bowler, sides[2 - b.innings])
    bowl.wickets += Number(b.wicket)
    bowl.bowled += Number(b.legal)
    bowl.conceded += b.totalRuns
  }
  return [...stats.values()]
}
export function combinePlayers(groups: PlayerStats[][]) {
  const players = new Map<string, PlayerStats>()
  for (const group of groups)
    for (const p of group) {
      const key = p.team + '-' + p.name
      const existing = players.get(key)
      if (!existing) players.set(key, { ...p })
      else {
        existing.runs += p.runs
        existing.faced += p.faced
        existing.wickets += p.wickets
        existing.bowled += p.bowled
        existing.conceded += p.conceded
      }
    }
  return [...players.values()]
}
export const strikeRate = (p: PlayerStats) => (p.faced ? (100 * p.runs) / p.faced : 0)
export const economy = (p: PlayerStats) => (p.bowled ? (6 * p.conceded) / p.bowled : 0)
export function playerLeaders(players: PlayerStats[]) {
  return {
    scorers: players
      .filter((p) => p.runs > 0)
      .sort((a, b) => b.runs - a.runs || strikeRate(b) - strikeRate(a) || a.name.localeCompare(b.name)),
    takers: players
      .filter((p) => p.wickets > 0)
      .sort((a, b) => b.wickets - a.wickets || economy(a) - economy(b) || a.name.localeCompare(b.name)),
  }
}

export type MatchStats = { firstBalls: number; secondBalls: number; players: PlayerStats[] }
export const nrrBalls = (innings: Total, limit: number) =>
  innings.wickets === 10 ? limit * 6 : innings.legalBalls
type RankedResult = GameResult & Pick<MatchStats, 'firstBalls' | 'secondBalls'>
export function standings(
  results: RankedResult[],
  teams = clubs,
  resolve: (game: number) => number[] = fixture,
  winPoints = 2,
) {
  const rows = teams.map((club, id) => ({
    ...club,
    id,
    played: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    points: 0,
    runsFor: 0,
    ballsFor: 0,
    runsAgainst: 0,
    ballsAgainst: 0,
    nrr: null as number | null,
    form: [] as Form[],
  }))
  for (const { game, first, second, firstBalls, secondBalls, noResult } of results) {
    const [a, b] = resolve(game)
    function record(id: number, scored: number, faced: number, conceded: number, bowled: number) {
      const r = rows[id]
      r.played++
      r.runsFor += scored
      r.ballsFor += faced
      r.runsAgainst += conceded
      r.ballsAgainst += bowled
      const outcome = scored === conceded ? 'T' : scored > conceded ? 'W' : 'L'
      r.form.push(outcome)
      if (r.form.length > 5) r.form.shift()
      if (outcome === 'T') {
        r.ties++
        r.points += winPoints / 2
      } else if (outcome === 'W') {
        r.wins++
        r.points += winPoints
      } else r.losses++
    }
    if (noResult) {
      record(a, 0, 0, 0, 0)
      record(b, 0, 0, 0, 0)
      continue
    }
    record(a, first, firstBalls, second, secondBalls)
    record(b, second, secondBalls, first, firstBalls)
  }
  for (const r of rows) {
    if (r.ballsFor && r.ballsAgainst)
      r.nrr = (6 * r.runsFor) / r.ballsFor - (6 * r.runsAgainst) / r.ballsAgainst
  }
  return rows.sort(
    (a, b) => b.points - a.points || (b.nrr ?? 0) - (a.nrr ?? 0) || b.wins - a.wins || a.id - b.id,
  )
}
export type Playoff = {
  game: number
  labels: [string, string]
  sides?: number[]
  winner?: number
  result?: GameResult
}

// Seeds are frozen once the last return fixture is complete. The top two get a second chance.
export function bracket(table: ReturnType<typeof standings>, results: GameResult[]): Playoff[] {
  const seeds = table.slice(0, 4).map((row) => row.id)
  const qualified = results.some((r) => r.game === leagueGames)
  function slot(index: number, labels: [string, string], a?: number, b?: number): Playoff {
    const game = leagueGames + 1 + index
    if (!qualified || a == null || b == null) return { game, labels }
    const result = results.find((r) => r.game === game)
    const winner = !result
      ? undefined
      : result.first === result.second
        ? seeds.indexOf(a) < seeds.indexOf(b)
          ? a
          : b
        : result.first > result.second
          ? a
          : b
    return { game, labels, sides: [a, b], result, winner }
  }
  const semi = slot(0, ['1st', '2nd'], seeds[0], seeds[1])
  const quarter = slot(1, ['3rd', '4th'], seeds[2], seeds[3])
  const loser = semi.winner == null ? undefined : semi.sides!.find((id) => id !== semi.winner)
  const qualifier = slot(2, ['Semifinal loser', 'Quarterfinal winner'], loser, quarter.winner)
  return [
    semi,
    quarter,
    qualifier,
    slot(3, ['Semifinal winner', 'Qualifier winner'], semi.winner, qualifier.winner),
  ]
}
export type League = {
  playoffs: Playoff[]
  startCycle: number
  completed: number
  table: ReturnType<typeof standings>
  recent: GameResult[]
  players: PlayerStats[]
}
