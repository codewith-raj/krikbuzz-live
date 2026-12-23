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
} finally {
  await cleanup()
}
