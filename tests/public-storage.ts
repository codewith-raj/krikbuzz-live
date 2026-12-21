import assert from 'node:assert/strict'
import pg from 'pg'
import { rebuild } from '../shared/cricket.ts'

const database = process.env.POSTGRES_URL
if (!database) throw Error('Supply the deployment POSTGRES_URL')
const db = new pg.Client({
  connectionString: database.replace('sslmode=require', 'sslmode=verify-full'),
  connectionTimeoutMillis: 8000,
})
await db.connect()
try {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const { seq, state } = (await db.query("SELECT seq,state FROM matches WHERE id='demo'")).rows[0]
  const totals = (
    await db.query(`SELECT min(seq) AS first, max(seq) AS last, count(*)::int AS balls,
    count(commentary)::int AS annotated, (SELECT count(*)::int FROM summaries WHERE match_id='demo') AS reports
    FROM balls WHERE match_id='demo'`)
  ).rows[0]
  assert.equal(totals.first, 1)
  assert.equal(totals.last, seq)
  assert.equal(totals.balls, seq)
  const { rows } = await db.query(
    "SELECT body FROM balls WHERE match_id='demo' AND cycle=$1 ORDER BY seq",
    [state.cycle],
  )
  assert.deepEqual(rebuild(rows.map((r) => r.body)), state)
  console.log(
    'Continuous history and current score projection verified',
    JSON.stringify(totals),
    'cycle',
    state.cycle,
  )
  await db.query('COMMIT')
} finally {
  await db.end()
}
