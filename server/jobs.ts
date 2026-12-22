import * as push from 'web-push'
import { db, loop, transaction, history, cycleBalls, emit } from './db.ts'
import { choose, broadcastLine, summarize, type Choose } from './ai.ts'
import { trace } from './providers.ts'
import { score } from '../shared/cricket.ts'
import { pushReady } from './routes.ts'
type Kind = 'commentary' | 'summary'
export async function work(kind: Kind, model: Choose = choose) {
  // Lease work before calling the provider. A crashed worker cannot strand a job.
  const { rows } = await db.query(
    `WITH pending AS (SELECT match_id,seq FROM jobs WHERE kind=$1 AND available<=now() ORDER BY available LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE jobs j SET available=now()+interval '45 seconds',attempt=attempt+1 FROM pending p
 WHERE j.match_id=p.match_id AND j.seq=p.seq AND j.kind=$1 RETURNING j.*,greatest(0,extract(epoch FROM now()-queued_at)*1000)::bigint AS queue_ms`,
    [kind],
  )
  if (!rows.length) return false
  const { seq, match_id: id, attempt } = rows[0]
  const [b] = await history(id, seq - 1, seq)
  let retry = false
  try {
    const meta = { provider: 'local', attempts: 0, invalid: 0, generated: false }
    const started = performance.now()
    const line = kind === 'commentary' ? await trace.run(meta, () => broadcastLine(b, model)) : null
    const elapsed = Math.round(performance.now() - started)
    const summary =
      kind === 'summary'
        ? await summarize(
            (await cycleBalls(id, b.cycle, seq)).filter((x) => x.innings === b.innings),
            model,
          )
        : null
    retry = summary?.source === 'Score report'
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
            'INSERT INTO commentary_metrics(match_id,seq,provider,generated,latency_ms,queue_ms,validation_failures,retries) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING',
            [
              id,
              seq,
              meta.provider,
              meta.generated,
              elapsed,
              rows[0].queue_ms,
              meta.invalid,
              attempt - 1 + Math.max(0, meta.attempts - 1),
            ],
          )
          await emit(c, id, { type: 'commentary', seq, commentary: line })
        }
      }
      if (summary) {
        await c.query(
          'INSERT INTO summaries VALUES($1,$2,$3,$4) ON CONFLICT(match_id,cycle,innings) DO UPDATE SET body=excluded.body',
          [id, b.cycle, b.innings, summary],
        )
        await emit(c, id, { type: 'summary', summary })
      }
      if (!retry)
        await c.query('DELETE FROM jobs WHERE match_id=$1 AND seq=$2 AND kind=$3', [id, seq, kind])
    })
  } catch {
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
            text: b.striker + ' bowled by ' + b.bowler + ' · ' + score(b.score),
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
export function worker(model: Choose = choose) {
  const stops = [
    loop(() => work('summary', model), 1000),
    loop(() => db.query('DELETE FROM attempts WHERE at<=$1', [Date.now() - 120000]), 60000),
  ]
  if (pushReady()) stops.push(loop(() => notify(), 500))
  for (let i = 0; i < (process.env.VERCEL ? 2 : 4); i++)
    stops.push(loop(() => work('commentary', model), 450))
  return () => stops.forEach((stop) => stop())
}
