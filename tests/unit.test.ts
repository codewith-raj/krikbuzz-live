import { annotationBuffer } from '../shared/annotations.ts'
import { estimate } from '../shared/estimate.ts'
import { matchReport } from '../server/match-report.ts'
import { writeBallLine } from '../server/ball-line.ts'
import { figures } from '../shared/figures.ts'
import {
  fixtures,
  bracket,
  leagueGames,
  fixture,
  standings,
  nrrBalls,
  playerLeaders,
  combinePlayers,
  matchPlayers,
} from '../shared/bpl.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  type Ball,
  matchLabel,
  squadsFor,
  ballsLeft,
  squads,
  deliver,
  fresh,
  award,
  bucket,
  buckets,
  overs,
  rate,
  required,
  rebuild,
  target,
} from '../shared/cricket.ts'
test('commentary uses only the delivery and rejects unknown names, numbers and events', async () => {
  const ball = deliver(fresh(), 6, 99, 0)
  const good = ball.striker + ' clears the rope for six off ' + ball.bowler + '!'
  let input: unknown
  assert.equal(
    await writeBallLine(ball, async (_, __, facts) => {
      input = facts
      return good
    }),
    good,
  )
  assert.deepEqual(input, { striker: ball.striker, bowler: ball.bowler, outcome: 'six', runs: 6 })
  for (const text of [
    'Unknown Player scores six.',
    ball.striker + ' hits six off Sam Jones!',
    ball.striker + ' hits a six to ' + ball.bowler + '.',
    ball.striker + ' strikes a six over the fence.',
    ball.striker + ' scores six six runs.',
    ball.striker + ' hits six off sam!',
    ball.striker + ' scores six for 99.',
    ball.striker + ' scores sixty runs.',
    ball.striker + ' scores 6.5 runs.',
    ball.striker + ' scores four!',
    ball.striker + ' scores six.\nAnother line.',
    '<b>' + good + '</b>',
  ])
    assert.equal(await writeBallLine(ball, async () => text), null, text)
  assert.equal(
    await writeBallLine(ball, async () => {
      throw Error('offline')
    }),
    null,
  )
  assert.equal(await writeBallLine(ball, () => new Promise(() => {}), 10), null)
})
test('reference over includes both extras', () => {
  let s = fresh()
  const balls = ([1, 'wide', 4, 'no-ball', 0, 'wicket', 2, 0] as const).map((outcome, i) => {
    const b = deliver(s, outcome, i + 1, 0)
    s = b.score
    return b
  })
  assert.equal(balls.length, 8)
  assert.deepEqual(
    [s.runs, s.wickets, s.legalBalls, overs(s.legalBalls), rate(s), bucket(s.overRuns)],
    [9, 1, 6, '1.0', 9, '6-10'],
  )
  assert.deepEqual(rebuild(balls), s)
  assert.equal(balls[0].striker, balls[1].nonStriker)
  assert.equal(target(s)?.over, 2)
})
test('commentary accepts a grounded line for every outcome', async () => {
  for (const [outcome, phrase] of [
    [0, 'bowls a dot ball'],
    [1, 'takes a single'],
    [2, 'scores 2 runs'],
    [3, 'picks up three runs'],
    [4, 'finds the boundary for four'],
    [6, 'hits a six'],
    ['wide', 'concedes a wide'],
    ['no-ball', 'bowls a no-ball'],
    ['wicket', 'bowls'],
  ] as const) {
    const ball = deliver(fresh(), outcome, 1, 0)
    const line =
      (ball.batRuns ? ball.striker : ball.bowler) +
      ' ' +
      phrase +
      (ball.wicket ? ' ' + ball.striker : '') +
      '.'
    assert.equal(await writeBallLine(ball, async () => line), line)
    if (ball.wicket)
      assert.equal(
        await writeBallLine(ball, async () => ball.bowler + ' bowls to ' + ball.striker + '.'),
        null,
      )
  }
})
test('buckets and awards', () => {
  assert.deepEqual([5, 6, 10, 11].map(bucket), ['0-5', '6-10', '6-10', '11+'])
  assert.deepEqual(
    buckets.flatMap((a) => buckets.map((b) => award(a, b))),
    [10, 3, 0, 3, 10, 3, 0, 3, 10],
  )
})
test('free hit and the first over of the next match', () => {
  const s = deliver(fresh(), 'no-ball', 1, 1).score
  assert.equal(s.freeHit, true)
  assert.throws(() => deliver(s, 'wicket', 2, 1))
  assert.equal(deliver(s, 'wide', 2, 1).score.freeHit, true)
  assert.equal(deliver(s, 1, 2, 1).score.freeHit, false)
  const twentieth = { ...fresh(4), legalBalls: 115, started: true }
  assert.deepEqual(target(twentieth), { cycle: 4, innings: 2, over: 1 })
  assert.deepEqual(target({ ...twentieth, innings: 2 }), { cycle: 5, innings: 1, over: 1 })
})
test('tie, reset, chase won on wide and all out', () => {
  const s = fresh(1, { runs: 20, wickets: 2, legalBalls: 120 })
  s.legalBalls = 119
  s.runs = 20
  assert.equal(required(s), 6)
  const end = deliver(s, 0, 61, 0)
  assert.equal(end.score.result, 'Match tied')
  assert.equal(deliver(end.score, 1, 62, 0).cycle, 2)
  assert.equal(required(deliver(s, 'wide', 61, 0).score), 0)
  assert.ok(deliver({ ...fresh(), wickets: 9 }, 'wicket', 10, 0).score.ended)
})

test('BPL schedules every pairing once and reverses the return leg', () => {
  assert.equal(fixtures.length, 28)
  assert.equal(new Set(fixtures.map((pair) => [...pair].sort().join('-'))).size, 28)
  for (let i = 0; i < 28; i += 4) assert.equal(new Set(fixtures.slice(i, i + 4).flat()).size, 8)
  assert.deepEqual(fixture(29), [1, 0])
  const table = standings([{ game: 1, first: 20, second: 20, firstBalls: 120, secondBalls: 120 }])
  assert.equal(table[0].points, 1)
  assert.equal(table[1].ties, 1)
})
test('Pre-league scores retain their teams until rollover', () => {
  const legacy = fresh(89, null, null)
  const ball = deliver(legacy, 1, 1, 0)
  assert.equal(ball.battingTeam, 'Mumbai Tide')
  assert.deepEqual(rebuild([ball]), ball.score)
  const first = deliver({ ...ball.score, ended: true, first: legacy, innings: 2 }, 2, 2, 0)
  assert.equal(first.battingTeam, 'Patna Pirates')
  assert.equal(first.score.bpl, 1)
  assert.deepEqual(rebuild([first]), first.score)
})

test('BPL assigns one captain and keeper per XI and preserves earlier batting records', () => {
  assert.equal(squads.length, 8)
  for (const xi of squads) {
    assert.equal(xi.length, 11)
    assert.equal(xi.filter((p) => p.captain).length, 1)
    assert.equal(xi.filter((p) => p.keeper).length, 1)
    assert.ok(xi.every((p) => p.role))
  }
  assert.equal(squads[0][2].name, 'Ritik Raj')
  assert.ok(squads[0][2].captain)
  for (const version of [1, 2]) {
    const wicket = deliver(fresh(1, null, 1, version), 'wicket', 1, 0)
    const ball = deliver(wicket.score, 4, 2, 1)
    assert.equal(ball.striker, version === 1 ? 'Dev Naik' : 'Ritik Raj')
    assert.deepEqual(rebuild([wicket, ball]), ball.score)
  }
})

test('T20 limits, rotation, final over extras, complete match replay and historical five-over fixtures', () => {
  for (const t20 of [true, false]) {
    const limit = t20 ? 120 : 30
    let s = fresh(1, null, 1, 2, t20)
    const balls: Ball[] = []
    for (const innings of [1, 2]) {
      for (let i = 1; i <= limit; i++) {
        for (const outcome of i === limit ? (['wide', 'no-ball', 1] as const) : ([1] as const)) {
          const b = deliver(s, outcome, balls.length + 1, 0)
          s = b.score
          balls.push(b)
          assert.equal(b.innings, innings)
          assert.equal(s.ended, i === limit && b.legal)
          assert.ok(b.bowler)
          if (i === 30 && t20) assert.equal(target(s)?.over, 6)
          if (!b.legal) assert.equal(ballsLeft(s), 1)
        }
      }
      const stats = figures(
        balls.filter((b) => b.innings === innings),
        [],
      )
      assert.deepEqual(
        stats.bowlers.map((b) => b.legal),
        Array(5).fill(limit / 5),
      )
      assert.equal(stats.overs.length, limit / 6)
      assert.ok(stats.overs.every((o, i) => o.bowler !== stats.overs[i - 1]?.bowler))
    }
    assert.equal(s.result, 'Match tied')
    assert.deepEqual(rebuild(balls), s)
    assert.equal(deliver(s, 1, balls.length + 1, 0).score.format, 'T20')
  }
})
test('Scorecard counts maidens, wickets, dot balls, extras and boundaries', () => {
  let s = fresh()
  const balls = ([0, 0, 0, 0, 0, 0, 'wide', 'no-ball', 6, 4, 'wicket', 1] as const).map((o, i) => {
    const b = deliver(s, o, i + 1, 0)
    s = b.score
    return b
  })
  const stats = figures(balls, squadsFor(1)[0])
  assert.equal(stats.bowlers[0].maidens, 1)
  assert.equal(stats.bowlers[0].dots, 6)
  assert.deepEqual(stats.bowlers[1], {
    name: balls[6].bowler,
    legal: 4,
    runs: 13,
    wides: 1,
    noBalls: 1,
    wickets: 1,
    dots: 1,
    maidens: 0,
    economy: '19.50',
  })
  assert.deepEqual(stats.batters[1], {
    name: 'Ishan Shah',
    runs: 10,
    balls: 4,
    fours: 1,
    sixes: 1,
    strikeRate: '250.00',
    dismissedBy: balls[10].bowler,
  })
  assert.deepEqual(stats.partnership, { runs: 1, balls: 1 })
  assert.equal(figures(balls.slice(6, 7), []).bowlers[0].economy, '—')
})

test('Net run rate uses aggregate runs and legal balls, full all-out quotas and latest five results', () => {
  assert.equal(nrrBalls({ runs: 81, wickets: 10, legalBalls: 74 }, 20), 120)
  assert.equal(nrrBalls({ runs: 82, wickets: 2, legalBalls: 75 }, 20), 75)
  const match = { game: 1, first: 120, second: 100, firstBalls: 120, secondBalls: 120 }
  const table = standings([match, { ...match, game: 29, first: 150, second: 151, secondBalls: 91 }])
  const ptp = table.find((r) => r.code === 'PTP')!
  assert.equal(ptp.nrr, (6 * 271) / 211 - (6 * 250) / 240)
  assert.equal(ptp.points, 4)
  assert.equal(table.find((r) => r.code === 'RJR')!.nrr, null)
  const recent = standings([
    match,
    match,
    { ...match, first: 10 },
    match,
    { ...match, first: 100 },
    match,
  ])
  assert.deepEqual(recent[0].form, ['W', 'L', 'W', 'T', 'W'])
  const tied = standings([match, { ...match, game: 2, first: 170 }])
  assert.equal(tied[0].nrr, 3.5)
})
test('Player totals follow batting and bowling sides and count both innings only once', () => {
  let s = fresh()
  const balls = ([4, 'wide', 'wicket', 6] as const).map((outcome, i) => {
    const b = deliver(s, outcome, i + 1, 0)
    s = b.score
    return b
  })
  const innings = matchPlayers(1, balls)
  const board = playerLeaders(combinePlayers([innings, innings]))
  assert.equal(board.scorers[0].name, 'Ritik Raj')
  assert.equal(board.scorers[0].runs, 12)
  assert.equal(board.scorers[0].team, 0)
  assert.equal(board.takers[0].wickets, 2)
  assert.equal(board.takers[0].team, 1)
  assert.equal(board.takers[0].bowled, 6)
  assert.equal(board.takers[0].conceded, 22)
  assert.equal(board.scorers[1].faced, 4)
})

test('Playoff ties use the higher seed and the semifinal loser has a second route to the final', () => {
  const table = standings([])
  const results = [
    { game: leagueGames, first: 1, second: 2 },
    { game: 57, first: 90, second: 120 },
    { game: 58, first: 110, second: 110 },
    { game: 59, first: 100, second: 99 },
    { game: 60, first: 110, second: 110 },
  ]
  assert.ok(bracket(table, []).every((slot) => !slot.sides))
  const [semi, quarter, qualifier, final] = bracket(table, results)
  assert.equal(semi.winner, 1)
  assert.equal(quarter.winner, 2)
  assert.deepEqual(qualifier.sides, [0, 2])
  assert.deepEqual(final.sides, [1, 0])
  assert.equal(final.winner, 0)
  assert.equal(
    target({ ...fresh(60, { runs: 91, legalBalls: 120, wickets: 5 }), started: true, legalBalls: 115 }),
    null,
  )
})

test('Report joins a bowler’s consecutive wickets across overs and respects intervening deliveries', () => {
  const delivery = {
    innings: 1,
    battingTeam: 'Bat',
    bowlingTeam: 'Bowl',
    striker: 'Raj',
    bowler: 'Rao',
    label: '0.6',
    wicket: true,
    batRuns: 0,
  }
  const breakOver = { ...delivery, bowler: 'Kumar', wicket: false, batRuns: 6, label: '1.1' }
  const first = [delivery, delivery, breakOver]
  const third = { ...delivery, label: '2.1' }
  const report = matchReport(4, [...first, third], 'Tie', 6, 6)
  assert.deepEqual(report.tricks, [{ name: 'Rao', team: 'Bowl', game: 4, label: '2.1', value: 3 }])
  assert.equal(report.longest, undefined)
  assert.equal(report.sixes, 1)
  assert.equal(
    matchReport(4, [...first, { ...delivery, wicket: false }, third], 'Tie', 6, 6).tricks.length,
    0,
  )
  const six = { ...breakOver, sixMetres: 96 }
  assert.equal(matchReport(4, [six, { ...six, sixMetres: 78 }], 'Tie', 12, 12).longest?.value, 96)
  assert.equal(matchReport(4, [...first, { ...third, innings: 2 }], 'Tie', 6, 6).tricks.length, 0)
})
test('Chase estimates are bounded, deterministic and isolated from scoring', () => {
  const first = fresh()
  assert.equal(estimate(first), null)
  const chase = { ...fresh(2, { runs: 175, wickets: 6, legalBalls: 120 }), legalBalls: 51, runs: 65 }
  const original = structuredClone(chase)
  const start = performance.now()
  const answer = estimate(chase)!
  console.log('Estimate ms', performance.now() - start)
  assert.deepEqual(estimate(chase), answer)
  assert.deepEqual(chase, original)
  assert.equal(answer.chase + answer.defend + answer.tied, 100)
  assert.equal(estimate({ ...chase, ended: true }), null)
  assert.equal(estimate({ ...chase, legalBalls: 119, wickets: 9 })?.defend, 100)
})

test('Public fixture labels are independent of storage cycles', () => {
  const rsc = { ...fresh(107, null, null, 2, true), rsc: 6 }
  const demo = { ...fresh(500, null, 32, 2, false), exhibition: true as const }
  assert.equal(matchLabel(rsc), 'RSC · Match 6')
  assert.equal(matchLabel(demo), 'Demo · Match 32')
  const laterSeason = { ...rsc, cycle: 208 }
  assert.notEqual(laterSeason.cycle, rsc.cycle)
  assert.equal(matchLabel(laterSeason), matchLabel(rsc))
  assert.equal(matchLabel({}), 'Match')
})
test('Annotations upgrade once, tolerate reordered frames and stay inside the room', () => {
  const b = deliver(fresh(), 4, 7, 10)
  const s = { ...b.score, seq: 6, balls: [], id: 'demo', over: 1, nextPrediction: null }
  const line = { seq: 7, commentary: 'Verified', commentarySource: 'AI' as const }
  const fallback = { ...line, commentary: 'Fallback', commentarySource: 'Template' as const }
  const buffer = annotationBuffer('demo')
  assert.equal(buffer.merge(s, [line, fallback]), s)
  const saved = buffer.consume(b)
  assert.equal(saved.commentarySource, 'AI')
  const live = { ...s, seq: 7, balls: [saved] }
  assert.equal(buffer.merge(live, [fallback, line]), live)
  const previous = { ...line, seq: 6 }
  assert.equal(buffer.merge(live, [previous]), live)
  assert.throws(() => buffer.consume({ ...b, matchId: 'rsc' }))
  const initial = { ...live, balls: [b] }
  assert.equal(buffer.merge(initial, [{ ...b, ...line, matchId: 'rsc' } as Ball]), initial)
  assert.deepEqual(buffer.merge(initial, [fallback, line]).balls, [saved])
})
test('Commentary context pins extras, legal balls and the chase without accepting speculative details', async () => {
  const chase = fresh(500, { runs: 21, legalBalls: 30, wickets: 1 }, 32, 2, false)
  const b = deliver(chase, 'no-ball', 1, 1)
  const good = b.bowler + ' bowls a no-ball.'
  assert.equal(
    await writeBallLine(b, async (_, prompt) => {
      const facts = JSON.parse(prompt.split('\nContext: ')[1])
      assert.equal(facts.bat, b.battingTeam)
      assert.equal(facts.bowl, b.bowlingTeam)
      assert.equal(facts.need, 21)
      assert.equal(facts.remaining, 30)
      assert.equal(facts.count, 0)
      assert.equal(facts.extras, 1)
      assert.deepEqual(facts.score, [1, 0])
      return good
    }),
    good,
  )
  assert.throws(() => deliver(b.score, 'wicket', 2, 2))
  const six = deliver(b.score, 6, 2, 2)
  for (const phrase of [
    ' hits a six over midwicket.',
    ' hits a six for his fifty.',
    ' hits a six at 140 kph.',
    ' hits a six off a stranger.',
    ' hits a six! 27/0.',
  ]) {
    assert.equal(await writeBallLine(six, async () => six.striker + phrase), null)
  }
})
