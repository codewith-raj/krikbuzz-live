import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { isolated, until } from './fixture.ts'
import { deliver, fresh, matchLabel, type Ball } from '../shared/cricket.ts'

const old = deliver(fresh(), 1, 1, 1, 'archive')
const clean = await isolated(async (c) => {
  await c.query('CREATE TABLE migrations(file text PRIMARY KEY)')
  for (const file of (await readdir('migrations'))
    .filter((f) => f.endsWith('.sql') && f < '017.sql')
    .sort()) {
    await c.query(await readFile('migrations/' + file, 'utf8'))
    await c.query('INSERT INTO migrations VALUES($1)', [file])
  }
  await c.query(
    "INSERT INTO users(email,name,hash,avatar) VALUES('old@example.test','Older','unused','tiger')",
  )
  await c.query("INSERT INTO matches(id,seq,state) VALUES('archive',1,$1)", [old.score])
  await c.query("INSERT INTO cycles VALUES('archive',1,NULL)")
  await c.query(
    "INSERT INTO balls(match_id,seq,cycle,innings,over_no,body,commentary) VALUES('archive',1,1,1,1,$1,'Saved line')",
    [old],
  )
})
try {
  const { db, state, history } = await import('../server/db.ts')
  const { migrate } = await import('../server/manage.ts')
  const { advance } = await import('../server/game.ts')
  const { initializeDemo } = await import('../server/scheduler.ts')
  const { ask, summarize, broadcastLine } = await import('../server/ai.ts')
  const { work, recoverCommentary } = await import('../server/jobs.ts')
  const { withProviders } = await import('../server/providers.ts')
  await migrate()
  assert.equal((await db.query("SELECT avatar FROM users WHERE name='Older'")).rows[0].avatar, 'tiger')
  assert.deepEqual(await history('archive', 0, 1), [{ ...old, commentary: 'Saved line' }])
  console.log('Schema 016 upgrade and repeat migration preserved avatar, history and legacy source')
  await initializeDemo()
  for (const outcome of [0, 'no-ball', 6, 0, 0, 'wicket', 1] as const)
    await advance('demo', true, outcome)
  const over = await ask('demo', 'Last completed over runs?', async () => 'score')
  assert.match(over.answer, /scored 8 in over 1/)
  assert.deepEqual(over.ballIds, [1, 2, 3, 4, 5, 6, 7])
  const pinned = await ask('demo', 'Who bowled the last ball?', async () => {
    await advance('demo', true, 0)
    return 'last bowler'
  })
  assert.equal(pinned.asOfSeq, 7)
  assert.equal((await state('demo')).seq, 8)
  assert.deepEqual(pinned.ballIds, [7])
  assert.equal(pinned.answer, over.balls[6].bowler + ' bowled the last ball.')
  assert.notEqual(over.balls[6].bowler, (await history('demo', 7, 8))[0].bowler)
  assert.deepEqual(
    (await ask('demo', 'How many runs did Virat Kohli score?', async () => 'score')).ballIds,
    [],
  )
  console.log('Seven deliveries, eight runs, next over raced Ask and outside-XI refusal passed')
  const sample = over.balls[2]
  const grounded = sample.striker + ' hits a six!'
  let hosted = 0
  process.env.GEMINI_API_KEY = 'fixture'
  process.env.GROQ_API_KEY = 'fixture'
  const send: typeof fetch = async (url) => {
    hosted++
    if (String(url).includes('googleapis'))
      return new Response(null, { status: 429, headers: { 'Retry-After': '90' } })
    return Response.json({ choices: [{ message: { content: JSON.stringify({ choice: grounded }) } }] })
  }
  const local = withProviders(
    async () => grounded,
    send,
    async () => true,
    true,
  )
  assert.equal(await broadcastLine(sample, local), grounded)
  assert.equal(hosted, 0)
  const down = withProviders(
    async () => {
      throw Error('Offline')
    },
    send,
    async () => true,
    true,
  )
  assert.equal(await broadcastLine(sample, down), grounded)
  assert.equal(hosted, 2)
  assert.equal(await broadcastLine(sample, down), grounded)
  assert.equal(hosted, 3)
  delete process.env.GEMINI_API_KEY
  delete process.env.GROQ_API_KEY
  await db.query('update jobs set backfill=true where seq<7')
  let calls = 0
  await work(
    'commentary',
    async () => {
      calls++
      return over.balls[6].striker + ' takes a single.'
    },
    true,
  )
  assert.equal((await history('demo', 6, 7))[0].commentarySource, 'AI')
  assert.equal(await recoverCommentary(), 6)
  assert.equal(calls, 1)
  console.log('Local preference, 429 backup, cooldown and backfill isolation passed')
  for (let n = 0; n < 23; n++) await advance('demo', true, 0)
  const release = Promise.withResolvers<void>()
  const slow = work('summary', async (_lane, _task, _data, choices) => {
    await release.promise
    return choices[0]
  })
  const reports = async () => (await db.query("SELECT body FROM summaries WHERE match_id='demo'")).rows
  await until(async () => (await reports()).length === 1)
  const report = (await reports())[0].body
  assert.equal(report.source, 'Score report')
  assert.equal(report.highlights.length, 3)
  assert.deepEqual(report.highlights[0].ballIds, [1, 2, 3, 4, 5, 6, 7])
  await advance('demo', true, 6)
  await advance('demo', true, 6)
  const rollover = await advance('demo', true, 0)
  assert.equal(rollover!.cycle, 2)
  release.resolve()
  await slow
  const updated = await reports()
  assert.equal(updated.length, 1)
  assert.equal(updated[0].body.source, 'AI summary')
  assert.equal(updated[0].body.label, 'Demo · Match 1')
  assert.deepEqual(updated[0].body.highlights, report.highlights)
  const chase = fresh(500, { runs: 0, wickets: 0, legalBalls: 30 }, 32, 2, false)
  const win = deliver({ ...chase, exhibition: true }, 'wide', 61, 0)
  const wrap = await summarize([win], null)
  assert.equal(wrap.label, 'Demo · Match 32')
  assert.match(wrap.highlights[0].text, /30 balls left/)
  assert.deepEqual(wrap.highlights[0].ballIds, [61])
  const tie = deliver({ ...chase, legalBalls: 29 }, 0, 61, 0)
  assert.match((await summarize([tie], null)).highlights[0].text, /Match tied/)
  const wickets: Ball[] = []
  for (let i = 0; i < 10; i++)
    wickets.push(deliver(wickets.at(-1)?.score ?? fresh(), 'wicket', i + 1, i))
  assert.equal(wickets[9].score.ended, true)
  const allOut = await summarize(wickets, null)
  assert.match(allOut.highlights[0].text, /10 wickets in consecutive deliveries/)
  assert.equal(allOut.highlights[0].ballIds.length, 10)
  console.log(
    'Reports persisted before provider, rollover upgrade, chase, tie and all-out evidence passed',
  )
  const final = { ...win.score, bpl: 56, cycle: 56 }
  await db.query("INSERT INTO cycles VALUES('demo',56,$1)", [final.result])
  await db.query("UPDATE matches SET state=$1,due=0 WHERE id='demo'", [final])
  const before = await state('demo')
  const race = await Promise.all([
    advance('demo', false, 0, 'resident'),
    advance('demo', false, 0, 'gateway'),
    advance('demo', true, 1),
  ])
  const after = await state('demo')
  const saved = await history('demo', before.seq, after.seq)
  assert.equal(matchLabel(after.state), 'Demo · Match 1')
  assert.equal(after.state.cycle, 57)
  assert.equal(saved.length, race.filter(Boolean).length)
  assert.ok(saved.length === 1 || saved.length === 2)
  assert.ok(saved.every((b, i) => b.seq === before.seq + i + 1))
  assert.equal(
    (await db.query("select count(*)::int n from jobs where match_id='demo' and seq>$1", [before.seq]))
      .rows[0].n,
    saved.length,
  )
  console.log('Zero deadline, exhibition wrap and administrator race passed')
} finally {
  await clean()
}
