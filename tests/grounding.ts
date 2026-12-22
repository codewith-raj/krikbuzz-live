import assert from 'node:assert/strict'
import { isolated } from './fixture.ts'
import { planQuery } from '../server/query.ts'
import { fresh, squadsFor, teamsFor } from '../shared/cricket.ts'
const cleanup = await isolated()
const { ask } = await import('../server/ai.ts')
const { advance } = await import('../server/game.ts')
const { withProviders, providerHealth } = await import('../server/providers.ts')
try {
  const first = (await advance('demo', true, 'wide'))!
  const wrong = async () => first.striker
  for (const q of [
    'Who is the top scorer in the World Cup?',
    'How many runs did Virat Kohli score in this match?',
    'Who leads RSC?',
    'Punjab Panthers score',
    'Aarav Patil for Punjabi Patakhas runs?',
    'Runs in over 28',
    'Who will score the next run?',
    'First innings score 2025',
    'Give a made up score',
    'Who leads the last match?',
  ]) {
    const result = await ask('demo', q, async () => {
      throw Error('Unexpected call')
    })
    assert.equal(result.metric, 'unsupported', q)
    assert.equal(result.source, 'Scope check')
    assert.deepEqual(result.ballIds, [])
    assert.ok(!result.answer.includes(first.striker))
  }
  assert.match((await ask('demo', 'Last completed over wickets?', wrong)).answer, /No completed over/)
  for (const value of [1, 0, 'wicket', 'wide', 'wicket', 4, 6] as const)
    await advance('demo', true, value)
  const answer = await ask('demo', 'How many wickets fell in the last completed over?', async () => {
    await advance('demo', true, 'wicket')
    return 'score'
  })
  assert.match(answer.answer, /2 wickets in over 1/)
  assert.deepEqual(answer.ballIds, [1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(answer.asOfSeq, 8)
  assert.equal(answer.matchId, 'demo')
  for (const q of ['पिछले ओवर में कितने विकेट गिरे', 'pichle over mein kitne wickets gire', 'Over 1 wickets'])
    assert.match((await ask('demo', q, wrong)).answer, /2 wickets in over 1/)
  assert.match(
    (await ask('demo', first.bowler + ' bowling figures', wrong)).answer,
    /2 wickets for 13 runs in 1.0 over · Economy 13.00/,
  )
  assert.match((await ask('demo', 'Ritik Raj ne kitne run banaye', wrong)).answer, /Ritik Raj · 0 runs/)
  assert.match((await ask('demo', 'Current over wickets?', wrong)).answer, /1 wicket in over 2/)
  for (let i = 0; i < 7; i++) await advance('demo', true, 'wicket')
  assert.match((await ask('demo', 'Chase target?', wrong)).answer, /14 runs/)
  await advance('demo', true, 4)
  assert.match((await ask('demo', 'Compare both innings', wrong)).answer, /13\/10.*4\/0/)
  assert.match((await ask('demo', 'First innings score?', wrong)).answer, /13\/10/)
  assert.match((await ask('demo', 'How many wickets this match?', wrong)).answer, /10 wickets/)
  for (const cup of ['bpl', 'rsc']) {
    for (let i = 1; i <= (cup === 'bpl' ? 56 : 90); i++) {
      const s = cup === 'bpl' ? fresh(1, null, i) : { ...fresh(1, null, null), rsc: i }
      const names = squadsFor(s.bpl, 2, undefined, s.rsc).flat()
      assert.equal(new Set(names).size, 22)
      for (const n of names) assert.equal(planQuery(n + ' runs?', s).player, n)
      for (const team of teamsFor(s.bpl, undefined, s.rsc))
        assert.equal(planQuery(team + ' score?', s).team, team)
      assert.equal(planQuery(cup + ' top scorer?', s).metric, 'match leader')
      assert.equal(planQuery((cup === 'bpl' ? 'rsc' : 'bpl') + ' top scorer?', s).metric, 'unsupported')
    }
  }
  console.log('Playing XI, team and competition checks passed for 56 BPL and 90 RSC group matches')
  let calls = 0
  const local = withProviders(async () => {
    calls++
    return 'score'
  })
  await Promise.all(Array.from({ length: 10 }, () => ask('demo', 'Current score?', local)))
  assert.equal(calls, 1)
  await advance('demo', true, 1)
  assert.match((await ask('demo', 'Current score?', local)).answer, /5\/0/)
  assert.equal(calls, 2)
  assert.ok(providerHealth().local_ask.ok >= 2)
  console.log(
    'Pinned concurrent Ask, refusals, multilingual overs, innings, target, match totals and cache isolation passed',
  )
} finally {
  await cleanup()
}
