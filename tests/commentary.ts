import assert from 'node:assert/strict'
import { isolated, until } from './fixture.ts'
const cleanup = await isolated()
const { advance } = await import('../server/game.ts')
const { work, recoverCommentary } = await import('../server/jobs.ts')
const { db } = await import('../server/db.ts')
try {
  const b = (await advance('demo', true, 4))!
  let release!: (text: string) => void
  const slow = work(
    'commentary',
    async () =>
      new Promise<string>((resolve) => {
        release = resolve
      }),
  )
  await until(() => !!release)
  await advance('demo', true, 'wide')
  await db.query("UPDATE jobs SET available=now()-interval '1 minute' WHERE seq=1")
  const line = b.striker + ' hits four runs.'
  await work('commentary', async () => line)
  release(b.striker + ' takes four.')
  await slow
  await work('commentary', async () => b.bowler + ' concedes a wide for 500 runs.')
  for (const value of [1, 2, 3, 'wicket', 0, 'no-ball', 6] as const) await advance('demo', true, value)
  await Promise.all(
    Array.from({ length: 12 }, () =>
      work('commentary', async () => {
        throw Error('Offline')
      }),
    ),
  )
  const rows = (await db.query('SELECT * FROM commentary_metrics ORDER BY seq')).rows
  const { history } = await import('../server/db.ts')
  const replay = await history('demo', 0, 9)
  const labels = (
    await db.query(
      "SELECT body->>'commentarySource' AS label FROM outbox WHERE body->>'type'='commentary' ORDER BY (body->>'seq')::int",
    )
  ).rows
  assert.deepEqual(
    replay.map((b) => b.commentarySource),
    ['AI', ...Array(8).fill('Template')],
  )
  assert.deepEqual(
    labels.map((r) => r.label),
    replay.map((b) => b.commentarySource),
  )
  assert.equal(rows.length, 9)
  assert.equal(rows[0].retries, 1)
  assert.equal(rows[0].generated, true)
  assert.equal(rows[1].validation_failures, 1)
  assert.ok(rows.slice(1).every((r) => !r.generated))
  const balls = (await db.query('SELECT commentary FROM balls ORDER BY seq')).rows
  assert.equal(balls[0].commentary, line)
  assert.ok(balls.every((r) => r.commentary && !r.commentary.includes('500')))
  assert.equal((await db.query("SELECT FROM outbox WHERE body->>'type'='commentary'")).rowCount, 9)
  assert.equal((await db.query("SELECT FROM jobs WHERE kind='commentary'")).rowCount, 0)
  assert.equal(
    Number(
      (await db.query("SELECT pending FROM commentary_coverage WHERE match_id='demo'")).rows[0].pending,
    ),
    0,
  )
  for (let i = 0; i < 28; i++) await advance('demo', true, 0)
  await db.query("UPDATE jobs SET queued_at=now()-interval '1 minute' WHERE kind='commentary'")
  await db.query("UPDATE jobs SET available=now()+interval '10 minutes' WHERE seq=10")
  await advance('demo', true, 4)
  await work('commentary', async () => {
    throw Error('Offline')
  })
  assert.ok((await history('demo', 37, 38))[0].commentary)
  const counts = await Promise.all([recoverCommentary(), recoverCommentary()])
  assert.equal(
    counts.reduce((a, b) => a + b, 0),
    27,
  )
  assert.equal(await recoverCommentary(), 0)
  assert.equal((await history('demo', 9, 10))[0].commentary, undefined)
  await db.query('UPDATE jobs SET available=now() WHERE seq=10')
  assert.equal(await recoverCommentary(), 1)
  assert.equal(
    (await db.query("SELECT FROM commentary_metrics WHERE provider='recovery'")).rowCount,
    28,
  )
  assert.equal((await db.query("SELECT FROM outbox WHERE body->>'type'='commentary'")).rowCount, 38)
  console.log(
    'Recovery skipped active leases, prioritized the new delivery and emitted once per expired job',
  )
  console.log(
    'Nine canonical lines, one event each, stale lease recovery, invalid output and provider outage passed',
  )
  const { withProviders } = await import('../server/providers.ts')
  const { broadcastLine, templateLine } = await import('../server/ai.ts')
  process.env.GEMINI_API_KEY = 'mock-primary'
  process.env.GROQ_API_KEY = 'mock-backup'
  const offline = async () => {
    throw Error('Offline')
  }
  const ball = (await advance('demo', true, 6))!
  const good = ball.striker + ' hits a six!'
  const bad = ball.striker + ' scores six for 99.'
  const gemini = (choice: string) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ choice }) }] } }] })
  const groq = (choice: string) =>
    Response.json({ choices: [{ message: { content: JSON.stringify({ choice }) } }] })
  const backup = withProviders(offline, async (url) =>
    String(url).includes('googleapis') ? gemini(bad) : groq(good),
  )
  await work('commentary', backup)
  assert.equal((await history('demo', 38, 39))[0].commentary, good)
  const metric = await db.query(
    'SELECT provider,generated,validation_failures,retries FROM commentary_metrics WHERE seq=39',
  )
  assert.deepEqual(metric.rows, [
    { provider: 'groq', generated: true, validation_failures: 1, retries: 1 },
  ])
  const invalid = withProviders(
    offline,
    async (url) => (String(url).includes('googleapis') ? gemini(bad) : groq('Nobody hits a six.')),
    async () => true,
  )
  assert.equal(await broadcastLine(ball, invalid), await templateLine(ball))
  const hosts: string[] = []
  const limited = withProviders(
    offline,
    async (url) => {
      hosts.push(new URL(String(url)).hostname)
      return String(url).includes('googleapis') ? gemini(good) : groq(good)
    },
    async () => true,
  )
  for (let i = 0; i < 4; i++) assert.equal(await broadcastLine(ball, limited), good)
  assert.equal(await broadcastLine(ball, limited), await templateLine(ball))
  assert.deepEqual(hosts, [
    'generativelanguage.googleapis.com',
    'generativelanguage.googleapis.com',
    'api.groq.com',
    'api.groq.com',
  ])
  process.env.MAX_GEMINI_COMMENTARY = '2'
  process.env.MAX_GROQ_COMMENTARY = '0'
  const racing = await Promise.all(
    Array.from({ length: 8 }, () =>
      broadcastLine(
        ball,
        withProviders(offline, async () => gemini(good)),
      ),
    ),
  )
  assert.equal(racing.filter((result) => result === good).length, 1)
  console.log('Grounded failover, double rejection, burst limits and shared daily cap passed')
} finally {
  await cleanup()
}
