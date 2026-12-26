import { db } from './db.ts'

export async function freshness() {
  const {
    rows: [r],
  } = await db.query(`
  WITH recent AS (
    SELECT generated,validation_failures,timed_out,created_at,provider,attempts
    FROM commentary_metrics WHERE match_id='demo' ORDER BY seq DESC LIMIT 100
  ), last_balls AS (
    SELECT b.seq,b.producer,b.commentary,m.generated FROM balls b
    LEFT JOIN commentary_metrics m USING(match_id,seq)
    WHERE b.match_id='demo' ORDER BY b.seq DESC LIMIT 100
  )
  SELECT m.seq,b.body->>'timestamp' AS stamp,b.producer,
    floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms,
    (b.body->>'timestamp')::bigint-(p.body->>'timestamp')::bigint AS gap,
    (SELECT extract(epoch FROM beat)*1000 FROM demo_heartbeat) AS heartbeat,
    (SELECT extract(epoch FROM beat)*1000 FROM resident_process) AS process,
    (SELECT count(*)::int FROM jobs WHERE match_id='demo' AND kind='commentary') AS pending,
    (SELECT extract(epoch FROM min(queued_at))*1000 FROM jobs WHERE match_id='demo' AND kind='commentary') AS oldest,
    (SELECT count(*)::int FROM jobs WHERE match_id='demo' AND kind='commentary' AND attempt>1) AS retried,
    (SELECT count(*)::int FROM jobs WHERE match_id='demo' AND attempt>=4) AS failed,
(SELECT count(*)::int FROM recent WHERE generated) AS generated,
    (SELECT count(*)::int FROM recent WHERE NOT generated) AS fallback,
    (SELECT count(*)::int FROM recent WHERE validation_failures>0) AS rejected,
    (SELECT count(*)::int FROM recent WHERE timed_out) AS timed_out,
    (SELECT count(*)::int FROM recent WHERE timed_out IS NULL) AS unknown,
    (SELECT extract(epoch FROM max(created_at))*1000 FROM recent) AS annotated,
    (SELECT extract(epoch FROM created_at)*1000 FROM commentary_metrics WHERE match_id='demo' AND generated ORDER BY seq DESC LIMIT 1) AS ai,
    (SELECT jsonb_object_agg(reason,amount) FROM (
       SELECT key AS reason,sum(value::int) AS amount FROM recent CROSS JOIN LATERAL jsonb_each_text(attempts) GROUP BY key
    ) counts) AS attempts,
    (SELECT jsonb_build_object('total',count(*),'generated',count(*) FILTER(WHERE generated AND commentary IS NOT NULL),
      'templates',count(*) FILTER(WHERE NOT generated AND commentary IS NOT NULL),
      'pending',count(*) FILTER(WHERE commentary IS NULL),
      'unknown',count(*) FILTER(WHERE commentary IS NOT NULL AND generated IS NULL),
      'rescues',count(*) FILTER(WHERE producer='gateway')) FROM last_balls) AS deliveries
  FROM matches m LEFT JOIN balls b ON b.match_id=m.id AND b.seq=m.seq
  LEFT JOIN balls p ON p.match_id=m.id AND p.seq=m.seq-1 WHERE m.id='demo'`)
  const now = Number(r.ms)
  const age = (stamp: string | null) => (stamp === null ? null : Math.round(now - Number(stamp)))
  const status = (age: number | null, limit: number) =>
    age === null || age < 0 ? 'unknown' : age < limit ? 'fresh' : 'stale'
  return {
    now,
    seq: r.seq,
    ageMs: age(r.stamp),
    score: status(age(r.stamp), 3000),
    worker: status(age(r.heartbeat), 7000),
    pending: r.pending,
    generated: r.generated,
    fallback: r.fallback,
    rejected: r.rejected,
    timedOut: r.timed_out,
    unknown: r.unknown,
    process: status(age(r.process), 9000),
    residentAgeMs: age(r.heartbeat),
    processAgeMs: age(r.process),
    producer: r.producer,
    lastGapMs: r.gap === null ? null : Number(r.gap),
    annotationAgeMs: age(r.annotated),
    generatedAgeMs: age(r.ai),
    oldestPendingMs: age(r.oldest),
    retriedJobs: r.retried,
    exhaustedJobs: r.failed,
    attempts: r.attempts,
    deliveries: r.deliveries,
  }
}
