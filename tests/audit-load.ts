import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { watch, until } from './fixture.ts'
import { db, state } from '../server/db.ts'
import type { Ball } from '../shared/cricket.ts'
export async function load(base: string, port: number, run: (...args: string[]) => Promise<void>) {
  const dir = process.env.EVAL_DIRECTORY ?? '.local/fixes'
  mkdirSync(dir, { recursive: true })
  const start = (await state('demo')).seq
  const viewer = watch(port, start)
  const arrivals = new Map<number, number>()
  viewer.ws.on('message', (data) => {
    const e = JSON.parse(data.toString())
    if (e.type === 'commentary' && !arrivals.has(e.seq)) arrivals.set(e.seq, Date.now())
  })
  try {
    await until(viewer.ready)
    for (const n of ['50', '100']) await run('--import', 'tsx', 'tests/load.ts', base, n, '30')
    const soaks = await Promise.allSettled(
      ['50', '100'].map((n) =>
        run('tests/soak.mjs', base, dir + '/soak-' + n + '.json', n, '--quarter'),
      ),
    )
    const end = (await state('demo')).seq
    await until(() => arrivals.has(end), 12000)
    const { balls }: { balls: Ball[] } = await (
      await fetch(base + '/api/matches/demo/balls?since=' + start + '&through=' + end)
    ).json()
    const { rows } = await db.query(
      "select b.seq,b.producer,b.body->>'striker' AS striker,b.body->>'bowler' AS bowler,b.body->>'description' AS outcome,b.commentary,m.provider,m.generated,m.attempts,m.latency_ms,m.queue_ms,m.retries from balls b left join commentary_metrics m using(match_id,seq) where b.match_id='demo' and b.seq>$1 and b.seq<=$2 order by b.seq",
      [start, end],
    )
    const live = viewer.events
      .filter((e) => e.type === 'commentary')
      .filter((e) => e.seq > start && e.seq <= end)
    assert.equal(rows.length, end - start)
    assert.equal(live.length, end - start)
    assert.equal(balls.length, end - start)
    const trace = balls.map((b, i) => {
      const event = live.find((e) => e.seq === b.seq)
      assert.equal(b.seq, start + i + 1)
      assert.equal(rows[i].seq, b.seq)
      assert.ok(
        event &&
          event.commentary === b.commentary &&
          b.commentary === rows[i].commentary &&
          event.commentarySource === b.commentarySource,
      )
      assert.equal(b.commentarySource, rows[i].generated ? 'AI' : 'Template')
      const at = arrivals.get(b.seq)!
      return {
        ...rows[i],
        cycle: b.cycle,
        innings: b.innings,
        stamp: b.timestamp,
        liveMs: at - b.timestamp,
        beforeNext: i + 1 < balls.length ? at < balls[i + 1].timestamp : null,
      }
    })
    const stats = (key: string) => {
      const times = trace.map((t) => Number(t[key])).sort((a, b) => a - b)
      const q = (p: number) => times[Math.ceil(p * times.length) - 1]
      return { median: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }
    }
    const rooms = (
      await db.query(
        "select match_id,count(*)::int total,count(*) filter(where generated)::int generated,count(*) filter(where not generated)::int templates,count(*) filter(where commentary is null)::int pending,count(*) filter(where commentary is not null and generated is null)::int unknown from balls b left join commentary_metrics m using(match_id,seq) where (body->>'timestamp')::bigint between $1 and $2 group by match_id",
        [balls[0].timestamp, balls.at(-1)!.timestamp],
      )
    ).rows
    const reports = (
      await db.query(
        "SELECT body->>'source' AS source,count(*)::int AS total FROM summaries WHERE match_id='demo' GROUP BY 1",
      )
    ).rows
    const summary = {
      reports,
      rooms,
      start,
      end,
      elapsedMs: balls.at(-1)!.timestamp - balls[0].timestamp,
      generated: trace.filter((t) => t.generated).length,
      templates: trace.filter((t) => !t.generated).length,
      beforeNext: trace.filter((t) => t.beforeNext).length,
      afterNext: trace.filter((t) => t.beforeNext === false).length,
      queue: stats('queue_ms'),
      inference: stats('latency_ms'),
      live: stats('liveMs'),
      diagnostics: await (await fetch(base + '/api/freshness')).json(),
    }
    writeFileSync(dir + '/trace.json', JSON.stringify({ summary, trace }, null, 2) + '\n')
    console.log(summary)
    assert.ok(
      trace.length >= 100 &&
        new Set(trace.map((t) => t.cycle)).size >= 2 &&
        trace.every((t) => t.producer === 'resident'),
    )
    assert.ok(summary.generated >= 100)
    assert.ok(reports.some((r) => r.source === 'AI summary'))
    for (const room of rooms)
      assert.equal(room.total, room.generated + room.templates + room.pending + room.unknown)
    for (const result of soaks) if (result.status === 'rejected') throw result.reason
  } finally {
    viewer.ws.terminate()
  }
}
