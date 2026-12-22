import type { Ball } from '../shared/cricket.ts'
import type { Feat, GameFacts } from '../shared/fanZone.ts'
export type ReportBall = Pick<
  Ball,
  | 'innings'
  | 'bowler'
  | 'battingTeam'
  | 'bowlingTeam'
  | 'wicket'
  | 'striker'
  | 'label'
  | 'batRuns'
  | 'sixMetres'
>
export function matchReport(
  game: number,
  balls: ReportBall[],
  result: string,
  first: number,
  second: number,
): GameFacts {
  const sides = [balls[0].battingTeam, balls[0].bowlingTeam]
  const runs = new Map<string, Feat>()
  const streaks = new Map<string, number>()
  const tricks: Feat[] = []
  let longest: Feat | undefined,
    sixes = 0,
    fours = 0
  for (const b of balls) {
    const key = b.innings + '-' + b.striker
    const entry = runs.get(key) ?? { name: b.striker, team: b.battingTeam, game, value: 0 }
    entry.value += b.batRuns
    runs.set(key, entry)
    if (b.batRuns === 4) fours++
    if (b.batRuns === 6) {
      sixes++
      if (b.sixMetres && b.sixMetres > (longest?.value ?? 0))
        longest = { name: b.striker, team: b.battingTeam, value: b.sixMetres, game, label: b.label }
    }
    // The next over can be bowled by someone else. Only this bowler's own deliveries count.
    const bowlingKey = b.innings + '-' + b.bowler
    const streak = b.wicket ? (streaks.get(bowlingKey) ?? 0) + 1 : 0
    streaks.set(bowlingKey, streak)
    if (streak === 3)
      tricks.push({ name: b.bowler, team: b.bowlingTeam, game, value: 3, label: b.label })
  }
  const high = [...runs.values()].sort((a, b) => b.value - a.value)[0]
  return { game, sides, result, first, second, high, tricks, longest, fours, sixes }
}
