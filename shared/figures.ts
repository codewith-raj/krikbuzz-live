import { batting, type Ball } from './cricket.ts'

// A wide does not count as a ball faced. Neither extra uses a legal delivery.
export function figures(balls: Ball[], lineup: string[]) {
  const wickets = balls.filter((b) => b.wicket)
  const lastWicket = balls.findLastIndex((b) => b.wicket)
  const stand = balls.slice(lastWicket + 1)
  const sum = (bs: Ball[]) => bs.reduce((n, b) => n + b.totalRuns, 0)
  const legal = (bs: Ball[]) => bs.filter((b) => b.legal).length
  const extras = (bs: Ball[]) => ({
    wides: bs.filter((b) => b.extra === 'wide').length,
    noBalls: bs.filter((b) => b.extra === 'no-ball').length,
  })
  const overs = Object.values(Object.groupBy(balls, (b) => b.over)).map((group) => {
    const bs = group!
    return {
      over: bs[0].over,
      bowler: bs[0].bowler,
      runs: sum(bs),
      legal: legal(bs),
      wickets: bs.filter((b) => b.wicket).length,
    }
  })
  const batters = lineup.map((name) => {
    const p = batting(balls, name)
    return {
      name,
      runs: p.runs,
      balls: p.balls,
      dismissedBy: p.faced.find((b) => b.wicket)?.bowler,
      fours: p.faced.filter((b) => b.batRuns === 4).length,
      sixes: p.faced.filter((b) => b.batRuns === 6).length,
      strikeRate: p.balls ? ((100 * p.runs) / p.balls).toFixed(2) : '—',
    }
  })
  const bowlers = Array.from(new Set(balls.map((b) => b.bowler)), (name) => {
    const bs = balls.filter((b) => b.bowler === name)
    const runs = sum(bs),
      count = legal(bs)
    return {
      name,
      runs,
      legal: count,
      maidens: overs.filter((o) => o.bowler === name && o.legal === 6 && o.runs === 0).length,
      wickets: bs.filter((b) => b.wicket).length,
      dots: bs.filter((b) => b.legal && !b.totalRuns).length,
      ...extras(bs),
      economy: count ? ((6 * runs) / count).toFixed(2) : '—',
    }
  })
  return {
    batters,
    bowlers,
    wickets,
    overs,
    ...extras(balls),
    partnership: { runs: sum(stand), balls: legal(stand) },
  }
}
