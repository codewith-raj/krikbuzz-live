import { setTimeout as wait } from 'node:timers/promises'
import * as push from 'web-push'
import { db, loop, transaction, history, cycleBalls, emit } from './db.ts'
import { choose, broadcastLine, templateLine, summarize, type Choose } from './ai.ts'
import { trace } from './providers.ts'
import { matchLabel, score, overLimit, type Ball } from '../shared/cricket.ts'
import { pushReady } from './routes.ts'
type Kind = 'commentary' | 'summary'
export async function recoverCommentary(currentOnly = false) {
  return transaction(async (c) => {
    const { rows } = await c.query<{ body: Ball; attempt: number; queue_ms: string }>(
      `SELECT b.body,j.attempt, (extract(epoch FROM now()-j.queued_at)*1000)::bigint AS queue_ms
       FROM jobs j JOIN balls b USING(match_id,seq)
       WHERE j.kind='commentary' AND j.available<=now()
         AND (j.backfill OR j.queued_at < now()-interval '30 seconds')
       ORDER BY j.queued_at,j.match_id,j.seq LIMIT $1 FOR UPDATE OF j SKIP LOCKED`,
      [currentOnly ? 48 : 24],
    )
    if (!rows.length) return 0
    const updates = await Promise.all(
      rows.map(async ({ body: b, attempt, queue_ms }) => ({
        room: b.matchId,
        seq: b.seq,
        line: await templateLine(b),
        attempt,
        queue_ms,
      })),
    )
    const { rows: written } = await c.query(
      `WITH batch AS (
        SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(room text,seq int,line text,attempt int,queue_ms bigint)
      ), completed AS (
        UPDATE balls b SET commentary=x.line FROM batch x
        WHERE b.match_id=x.room AND b.seq=x.seq AND b.commentary IS NULL
        RETURNING b.match_id,b.seq,b.commentary,x.attempt,x.queue_ms
      ), metrics AS (
        INSERT INTO commentary_metrics(match_id,seq,provider,generated,latency_ms,queue_ms,validation_failures,retries,attempts)
        SELECT match_id,seq,'recovery',false,0,queue_ms,0,attempt,'{"stale":1}' FROM completed
      ), cleared AS (
        DELETE FROM jobs j USING batch x WHERE j.kind='commentary' AND j.match_id=x.room AND j.seq=x.seq
      )
      SELECT match_id,seq,commentary FROM completed ORDER BY match_id,seq`,
      [JSON.stringify(updates)],
    )
    if (written.length) {
      await c.query('SELECT pg_advisory_xact_lock(37022)')
      await c.query(
        `INSERT INTO outbox(match_id,body)
        SELECT match_id,jsonb_build_object('type','commentary','seq',seq,'commentary',commentary,'commentarySource','Template')
        FROM jsonb_to_recordset($1::jsonb) AS x(match_id text,seq int,commentary text)
        WHERE NOT $2::boolean OR EXISTS (
          SELECT FROM balls b JOIN matches m ON m.id=b.match_id
          WHERE b.match_id=x.match_id AND b.seq=x.seq AND b.cycle=(m.state->>'cycle')::int
        ) ORDER BY match_id,seq`,
        [JSON.stringify(written), currentOnly],
      )
    }
    return written.length
  })
}
export async function work(kind: Kind, model: Choose = choose, freshOnly = false) {
  // Lease work before calling the provider. A crashed worker cannot strand a job.
  const { rows } = await db.query(
    `WITH pending AS (SELECT match_id,seq FROM jobs WHERE kind=$1 AND available<=now()
     AND (NOT $2::boolean OR (NOT backfill AND queued_at>=now()-interval '30 seconds'))
     ORDER BY backfill, CASE WHEN kind='commentary' AND queued_at<now()-interval '30 seconds' THEN 1 ELSE 0 END,available LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE jobs j SET available=now()+interval '45 seconds',attempt=attempt+1 FROM pending p
 WHERE j.match_id=p.match_id AND j.seq=p.seq AND j.kind=$1 RETURNING j.*,floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS claimed_ms,greatest(0,extract(epoch FROM now()-queued_at)*1000)::bigint AS queue_ms`,
    [kind, freshOnly],
  )
  if (!rows.length) return false
  const { seq, match_id: id, attempt } = rows[0]
  const [b] = await history(id, seq - 1, seq)
  let retry = false
  try {
    const historical = rows[0].backfill || Number(rows[0].claimed_ms) - b.timestamp > 30000
    const stale = historical || Number(rows[0].queue_ms) >= 30000 || attempt > 3
    const priority =
      b.wicket ||
      b.batRuns >= 4 ||
      b.score.ended ||
      b.over >= overLimit(b.score) - 1 ||
      !!(b.score.first && b.score.first.runs - b.score.runs < 10)
    const meta = {
      seq,
      provider: stale ? 'recovery' : 'local',
      priority,
      counts: (stale ? { stale: 1 } : {}) as Record<string, number>,
      attempts: 0,
      invalid: 0,
      generated: false,
      timedOut: false,
    }
    const started = performance.now()
    const line =
      kind === 'commentary'
        ? stale
          ? await templateLine(b)
          : await trace.run(meta, () => broadcastLine(b, model))
        : null
    const elapsed = Math.round(performance.now() - started)
    const innings =
      kind === 'summary'
        ? (await cycleBalls(id, b.cycle, seq)).filter((x) => x.innings === b.innings)
        : null
    if (innings) {
      const report = await summarize(innings, null)
      const pending = await transaction(async (c) => {
        const saved = await c.query(
          "INSERT INTO summaries SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT FROM jobs WHERE match_id=$1 AND seq=$5 AND kind='summary' AND attempt=$6) ON CONFLICT DO NOTHING RETURNING EXISTS (SELECT 1 FROM jobs WHERE match_id=$1 AND seq=$5 AND kind='commentary' AND NOT backfill) AS pending",
          [id, b.cycle, b.innings, report, seq, attempt],
        )
        if (saved.rowCount) await emit(c, id, { type: 'summary', summary: report })
        return saved.rows[0]?.pending
      })
      if (pending && !historical) await wait(1100)
    }
    const summary =
      innings && !rows[0].backfill && Number(rows[0].claimed_ms) - b.timestamp < 300000 && attempt <= 4
        ? await summarize(innings, model)
        : null
    retry = summary?.source === 'Score report' && attempt < 4
    await transaction(async (c) => {
      const job = await c.query(
        'SELECT FROM jobs WHERE match_id=$1 AND seq=$2 AND kind=$3 AND attempt=$4 FOR UPDATE',
        [id, seq, kind, attempt],
      )
      if (!job.rowCount) return
      if (line) {
        const updated = await c.query(
          'UPDATE balls SET commentary=$3 WHERE match_id=$1 AND seq=$2 AND commentary IS NULL',
          [id, seq, line],
        )
        if (updated.rowCount) {
          await c.query(
            'INSERT INTO commentary_metrics(match_id,seq,provider,generated,latency_ms,queue_ms,validation_failures,retries,timed_out,attempts) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING',
            [
              id,
              seq,
              meta.provider,
              meta.generated,
              elapsed,
              rows[0].queue_ms,
              meta.invalid,
              attempt - 1 + Math.max(0, meta.attempts - 1),
              meta.timedOut,
              meta.counts,
            ],
          )
          await emit(c, id, {
            type: 'commentary',
            seq,
            commentary: line,
            commentarySource: meta.generated ? 'AI' : 'Template',
          })
        }
      }
      if (summary?.source === 'AI summary') {
        const saved = await c.query(
          "INSERT INTO summaries VALUES($1,$2,$3,$4) ON CONFLICT(match_id,cycle,innings) DO UPDATE SET body=excluded.body WHERE summaries.body->>'source'='Score report' AND excluded.body->>'source'='AI summary'",
          [id, b.cycle, b.innings, summary],
        )
        if (saved.rowCount) await emit(c, id, { type: 'summary', summary })
      }
      if (!retry)
        await c.query('DELETE FROM jobs WHERE match_id=$1 AND seq=$2 AND kind=$3', [id, seq, kind])
    })
  } catch (error) {
    console.warn('Job failed', kind, id, seq, attempt, error instanceof Error ? error.name : 'unknown')
    retry = true
  }
  if (retry)
    await db.query(
      "UPDATE jobs SET available=now()+$4::int*interval '1 second' WHERE match_id=$1 AND seq=$2 AND kind=$3 AND attempt=$5",
      [id, seq, kind, Math.min(3600, 2 ** Math.min(12, attempt + 2)), attempt],
    )
  return true
}
export async function notify(send: typeof push.sendNotification = push.sendNotification) {
  const { rows } =
    await db.query(`WITH batch AS (DELETE FROM alerts WHERE (sub_id,seq) IN (SELECT sub_id,seq FROM alerts ORDER BY created LIMIT 16 FOR UPDATE SKIP LOCKED) RETURNING *)
 SELECT s.id,s.body,b.body AS ball FROM batch a JOIN subscriptions s ON a.sub_id=s.id JOIN balls b ON b.match_id=s.match_id AND b.seq=a.seq WHERE a.created>now()-interval '30 seconds'`)
  await Promise.allSettled(
    rows.map(async (r) => {
      const b = r.ball
      try {
        await send(
          r.body,
          JSON.stringify({
            seq: b.seq,
            text:
              matchLabel(b.score) +
              ' · ' +
              b.striker +
              ' bowled by ' +
              b.bowler +
              ' · ' +
              score(b.score),
          }),
          {
            TTL: 30,
            timeout: 5000,
            vapidDetails: {
              subject: process.env.VAPID_SUBJECT!,
              publicKey: process.env.VAPID_PUBLIC_KEY!,
              privateKey: process.env.VAPID_PRIVATE_KEY!,
            },
          },
        )
      } catch (e) {
        if (e instanceof push.WebPushError && [404, 410].includes(e.statusCode))
          await db.query('DELETE FROM subscriptions WHERE id=$1', [r.id])
        else console.warn('Wicket notification failed')
      }
    }),
  )
}
export async function gatewayJobs(model: Choose, tick?: number) {
  const resident = await db.query(
    "SELECT FROM demo_heartbeat WHERE beat > clock_timestamp()-interval '7 seconds'",
  )
  if (resident.rowCount) return
  await work('commentary', model, true)
  if (tick === undefined) return
  await recoverCommentary(true)
  await work('commentary', model, true)
  if (tick % 12 === 0) await db.query("DELETE FROM outbox WHERE at<now()-interval '90 seconds'")
  if (tick % 2 === 0) await work('summary', model)
}
export function worker(model: Choose = choose) {
  const stops = [
    loop(() => recoverCommentary(true), 850),
    loop(() => work('summary', model), 1000),
    loop(() => db.query('DELETE FROM attempts WHERE at<=$1', [Date.now() - 120000]), 60000),
  ]
  if (pushReady()) stops.push(loop(() => notify(), 500))
  for (let i = 0; i < (process.env.VERCEL ? 2 : 4); i++)
    stops.push(loop(() => work('commentary', model, true), 350))
  return () => stops.forEach((stop) => stop())
}
