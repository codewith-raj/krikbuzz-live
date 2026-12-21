import { fixtures, fixture, standings } from '../shared/bpl.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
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
  const fifth = { ...fresh(4), legalBalls: 25, started: true }
  assert.deepEqual(target(fifth), { cycle: 4, innings: 2, over: 1 })
  assert.deepEqual(target({ ...fifth, innings: 2 }), { cycle: 5, innings: 1, over: 1 })
})
test('tie, reset, chase won on wide and all out', () => {
  const s = fresh(1, { runs: 20, wickets: 2, legalBalls: 30 })
  s.legalBalls = 29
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
  const table = standings([{ game: 1, first: 20, second: 20 }])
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
