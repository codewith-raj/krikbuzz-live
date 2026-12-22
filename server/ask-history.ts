import { db, transaction } from './db.ts'
import { askLimit, type AskEntry, type Evidence } from '../shared/cricket.ts'

// Only retain the pinned sequence IDs. Delivery records already live in balls.
export async function remember(match: string, user: string, question: string, evidence: Evidence) {
  const { balls, ...facts } = evidence
  const entry: AskEntry = {
    ...facts,
    question,
    at: Date.now(),
    game: balls[0]?.score.rsc ?? balls[0]?.score.bpl,
  }
  await transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['ask:' + user + ':' + match])
    await c.query('INSERT INTO ask_history(match_id,user_id,body) VALUES($1,$2,$3)', [
      match,
      user,
      entry,
    ])
    await c.query(
      `DELETE FROM ask_history WHERE id IN (
      SELECT id FROM ask_history WHERE match_id=$1 AND user_id=$2 ORDER BY id DESC OFFSET $3
    )`,
      [match, user, askLimit],
    )
  })
}
export async function questions(match: string, user: string) {
  const { rows } = await db.query<{ body: AskEntry; game: number | null }>(
    `
  SELECT a.body,coalesce(b.body->'score'->>'bpl',b.body->'score'->>'rsc')::int AS game FROM ask_history a
  LEFT JOIN balls b ON b.match_id=a.match_id AND b.seq=(a.body->>'asOfSeq')::int
    AND b.cycle=(a.body->>'cycle')::int
  WHERE a.match_id=$1 AND a.user_id=$2 ORDER BY a.id DESC LIMIT $3`,
    [match, user, askLimit],
  )
  return rows.map(({ body, game }) => ({ ...body, game: body.game ?? game ?? undefined }))
}
export async function forget(match: string, user: string) {
  await db.query('DELETE FROM ask_history WHERE match_id=$1 AND user_id=$2', [match, user])
}
