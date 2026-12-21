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
export function fixture(game: number) {
  const pair = fixtures[(game - 1) % fixtures.length]
  return Math.floor((game - 1) / fixtures.length) % 2 ? [...pair].reverse() : pair
}
export type GameResult = { game: number; first: number; second: number }
export function standings(results: GameResult[]) {
  const rows = clubs.map((club, id) => ({
    ...club,
    id,
    played: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    points: 0,
  }))
  for (const { game, first, second } of results) {
    const [a, b] = fixture(game).map((id) => rows[id])
    a.played++
    b.played++
    if (first === second) {
      a.ties++
      b.ties++
      a.points++
      b.points++
    } else {
      const [winner, loser] = first > second ? [a, b] : [b, a]
      winner.wins++
      winner.points += 2
      loser.losses++
    }
  }
  return rows.sort((a, b) => b.points - a.points || b.wins - a.wins || a.id - b.id)
}
export type League = { table: ReturnType<typeof standings>; recent: GameResult[] }
