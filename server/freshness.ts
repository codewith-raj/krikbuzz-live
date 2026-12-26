import { db } from './db.ts'
export async function freshness() {
  const {
    rows: [r],
  } = await db.query(`
    WITH recent AS (
      SELECT generated, validation_failures, timed_out FROM commentary_metrics
      WHERE match_id='demo' ORDER BY seq DESC LIMIT 100
    )
    SELECT m.seq, b.body->>'timestamp' AS stamp,
      (SELECT extract(epoch FROM clock_timestamp()-beat)*1000 FROM demo_heartbeat) AS heartbeat,
      (SELECT count(*)::int FROM jobs WHERE match_id='demo' AND kind='commentary') AS pending,
      (SELECT count(*)::int FROM recent WHERE generated) AS generated,
      (SELECT count(*)::int FROM recent WHERE NOT generated) AS fallback,
      (SELECT count(*)::int FROM recent WHERE validation_failures>0) AS rejected,
      (SELECT count(*)::int FROM recent WHERE timed_out) AS timed_out,
      (SELECT count(*)::int FROM recent WHERE timed_out IS NULL) AS unknown
    FROM matches m LEFT JOIN balls b ON b.match_id=m.id AND b.seq=m.seq WHERE m.id='demo'
  `)
  const now = Date.now()
  const ageMs = r.stamp === null ? null : now - Number(r.stamp)
  const status = (age: number | null, limit: number) =>
    age === null || age < 0 ? 'unknown' : age < limit ? 'fresh' : 'stale'
  return {
    now,
    seq: r.seq,
    ageMs,
    score: status(ageMs, 3000),
    worker: status(r.heartbeat === null ? null : Number(r.heartbeat), 7000),
    pending: r.pending,
    generated: r.generated,
    fallback: r.fallback,
    rejected: r.rejected,
    timedOut: r.timed_out,
    unknown: r.unknown,
  }
}
