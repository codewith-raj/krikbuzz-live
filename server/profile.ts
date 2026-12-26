import type { FanProfile, FanStats } from '../shared/fanZone.ts'
import type { Room } from '../shared/schedule.ts'
import { transaction } from './db.ts'

export function profile(id: string) {
  return transaction(async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const {
      rows: [account],
    } = await c.query(
      'SELECT name,avatar,fan_team AS "bplTeam",rsc_team AS "rscTeam" FROM users WHERE id=$1',
      [id],
    )
    const { rows } = await c.query<FanStats & { room: Room; xp: number }>(
      `SELECT CASE WHEN match_id='bpl' THEN 'demo' ELSE match_id END AS room,
  COALESCE(sum(points) FILTER(WHERE status='settled'),0)::int AS points,
  COALESCE(sum(xp),0)::int AS xp,
  sum(tokens)::int AS tokens,count(*) FILTER(WHERE status='settled')::int AS settled,
  count(*) FILTER(WHERE status IN ('picked','locked'))::int AS pending
  FROM prediction_rewards WHERE user_id=$1 AND match_id IN ('demo','bpl','rsc') GROUP BY 1`,
      [id],
    )
    const empty = () => ({ tokens: 0, points: 0, settled: 0, pending: 0 })
    const byRoom = { demo: empty(), rsc: empty() },
      totals = empty()
    const rewards = {
      demo: { official: 0, xp: 0 },
      rsc: { official: 0, xp: 0 },
      all: { official: 0, xp: 0 },
    }
    for (const { room, xp, ...stats } of rows) {
      rewards[room] = { official: stats.points - xp, xp }
      rewards.all.official += stats.points - xp
      rewards.all.xp += xp
      byRoom[room] = stats
      for (const k of Object.keys(totals) as (keyof FanStats)[]) totals[k] += stats[k]
    }
    const { rows: recent } = await c.query<FanProfile['recent'][number]>(
      `
 WITH picks AS (
 (SELECT * FROM predictions WHERE user_id=$1 AND status='settled' AND match_id='bpl' ORDER BY cycle DESC,innings DESC,over_no DESC,question LIMIT 12) UNION ALL
 (SELECT * FROM predictions WHERE user_id=$1 AND status='settled' AND match_id='demo' ORDER BY cycle DESC,innings DESC,over_no DESC,question LIMIT 12)
 UNION ALL
 (SELECT * FROM predictions WHERE user_id=$1 AND status='settled' AND match_id='rsc' ORDER BY cycle DESC,innings DESC,over_no DESC,question LIMIT 12))
 SELECT CASE WHEN p.match_id='bpl' THEN 'demo' ELSE p.match_id END AS room,p.cycle,p.innings,p.over_no AS over,p.runs,p.question,p.actual,p.bucket,p.points,p.tokens,
 coalesce(b.body->'score'->>'bpl',b.body->'score'->>'rsc',p.cycle::text)::int AS game,
 (b.body->>'timestamp')::float8 AS at
 FROM picks p JOIN LATERAL (SELECT body FROM balls WHERE match_id=p.match_id AND cycle=p.cycle AND innings=p.innings AND over_no=p.over_no ORDER BY seq DESC LIMIT 1) b ON true
 ORDER BY at DESC,p.cycle DESC,p.innings DESC,p.over_no DESC,p.question LIMIT 12`,
      [id],
    )
    return { ...account, totals, byRoom, rewards, recent } as FanProfile
  })
}
