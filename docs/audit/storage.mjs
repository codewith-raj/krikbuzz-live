// DATABASE_URL must point to the release database. Read-only verification, no credentials emitted.
import pg from 'pg'
import assert from 'node:assert/strict'
import { rebuild } from '../../shared/cricket.ts'
const c = new pg.Client({
  connectionString: process.env.DATABASE_URL.replace('sslmode=require', 'sslmode=verify-full'),
})
await c.connect()
try {
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const report = (
    await c.query(`SELECT now() as checked_utc, pg_database_size(current_database()) AS database_bytes,
(SELECT count(*) from jobs) AS pending_jobs, (SELECT count(*) FROM jobs WHERE attempt>=3) AS retried,
(SELECT count(*) FROM predictions WHERE status='settled' AND (points<>case when bucket=actual then 10 when bucket='6-10' OR actual='6-10' then 3 else 0 end OR tokens<>case when bucket=actual THEN 1 ELSE 0 END)) AS settlement_mismatches,
(SELECT count(*) FROM messages WHERE body->>'name'='Krikbuzz QA' AND body->>'text'='Great shot!') AS approved_qa_messages,
(SELECT count(*) FROM users WHERE name='Operator check' AND role='admin' AND email like '%@example.invalid') AS audit_admins`)
  ).rows[0]
  console.log(JSON.stringify(report))
  assert.equal(Number(report.audit_admins), 0)
  assert.equal(Number(report.settlement_mismatches), 0)
  const rooms = (
    await c.query("SELECT id,state,seq FROM matches WHERE id IN ('demo','rsc','bpl') ORDER BY id")
  ).rows
  for (const { id, seq, state } of rooms) {
    const totals = (
      await c.query(
        `SELECT min(seq) first, max(seq) last, count(*)::int deliveries, count(commentary)::int annotated FROM balls where match_id=$1`,
        [id],
      )
    ).rows[0]
    assert.equal(totals.deliveries, seq)
    if (seq) {
      assert.equal(totals.first, 1)
      assert.equal(totals.last, seq)
    }
    const cycle = (
      await c.query('SELECT body FROM balls WHERE match_id=$1 and cycle=$2 ORDER BY seq', [
        id,
        state.cycle,
      ])
    ).rows
    if (cycle.length) assert.deepEqual(rebuild(cycle.map((b) => b.body)), state)
    console.log(
      JSON.stringify({ id, seq, cycle: state.cycle, ...totals, reconstructed: cycle.length > 0 }),
    )
  }
  for (const [first, last] of [
    [22360, 22375],
    [22450, 22465],
    [22485, 22515],
    [22512, 23284],
    [23285, 23733],
    [23752, 2147483647],
  ]) {
    const row = (
      await c.query(
        `WITH records AS (
 SELECT seq,commentary,(body->>'timestamp')::bigint AS stamp, (body->>'timestamp')::bigint-lag((body->>'timestamp')::bigint) over(order by seq) AS gap FROM balls
 WHERE match_id='demo' AND seq BETWEEN $1 AND $2)
 SELECT min(seq) AS first,max(seq) AS last,count(*) AS total,count(commentary) AS annotated, to_timestamp(min(stamp)/1000.0) AS start_time,
 to_timestamp(max(stamp)/1000.0) AS end_time, max(gap) AS max_gap_ms, count(*) FILTER (WHERE gap>3000) AS over_3s FROM records`,
        [first, last],
      )
    ).rows[0]
    console.log(JSON.stringify(row))
  }
  await c.query('COMMIT')
} finally {
  await c.end()
}
