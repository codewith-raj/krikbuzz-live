import assert from 'node:assert/strict'
import { isolated, until } from './fixture.ts'
const cleanup = await isolated()
const { advance } = await import('../server/game.ts')
const { work } = await import('../server/jobs.ts')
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
  console.log(
    'Nine canonical lines, one event each, stale lease recovery, invalid output and provider outage passed',
  )
} finally {
  await cleanup()
}
