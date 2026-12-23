import { db, emit, Problem, state, transaction } from './db.ts'
import type { Emoji, FanActivity, Reaction } from '../shared/fans.ts'

// Keep a revision even when the last reaction is cleared. Clients may receive
// older snapshots after a newer broadcast during reconnect or sign-in.
const totals = `
 SELECT target,max(revision)::float8 AS revision,
   jsonb_build_object(
     '🔥',count(*) FILTER (WHERE emoji='🔥'),
     '👏',count(*) FILTER (WHERE emoji='👏'),
     '❤️',count(*) FILTER (WHERE emoji='❤️'),
     '😂',count(*) FILTER (WHERE emoji='😂'),
     '😮',count(*) FILTER (WHERE emoji='😮'),
     '🏏',count(*) FILTER (WHERE emoji='🏏')
   ) AS counts`

export async function activity(id: string, userId?: string): Promise<FanActivity> {
  const { rows } = await db.query<FanActivity['reactions'][number]>(
    totals +
      `,
    max(emoji) FILTER (WHERE user_id=$2) AS mine
    FROM fan_reactions WHERE match_id=$1 AND target IN (
      SELECT 'match-' || (state->>'cycle') FROM matches WHERE id=$1
      UNION ALL
      (SELECT m.id::text FROM messages m JOIN users u ON u.id=m.user_id WHERE m.match_id=$1 AND NOT u.is_qa ORDER BY m.at DESC,m.id DESC LIMIT 60)
    ) GROUP BY target`,
    [id, userId ?? null],
  )
  const team = userId
    ? (
        await db.query(
          "SELECT CASE WHEN $2='rsc' THEN rsc_team ELSE fan_team END AS fan_team FROM users WHERE id=$1",
          [userId, id],
        )
      ).rows[0]?.fan_team
    : null
  return { team: team ?? null, reactions: rows }
}

export async function react(id: string, userId: string, target: string, emoji: Emoji | null) {
  return transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['reaction:' + id + ':' + target])
    if (target.startsWith('match-')) {
      if (target !== 'match-' + (await state(id, c)).state.cycle)
        throw new Problem(409, 'A new match has started. React to the current match.')
    } else if (
      !(
        await c.query(
          'SELECT 1 FROM messages m JOIN users u ON u.id=m.user_id WHERE m.match_id=$1 AND m.id=$2 AND NOT u.is_qa',
          [id, target],
        )
      ).rowCount
    ) {
      throw new Problem(404, 'Message unavailable.')
    }
    await c.query(
      `INSERT INTO fan_reactions(match_id,target,user_id,emoji) VALUES($1,$2,$3,$4)
      ON CONFLICT(match_id,target,user_id) DO UPDATE SET emoji=excluded.emoji,revision=excluded.revision`,
      [id, target, userId, emoji],
    )
    const {
      rows: [reaction],
    } = await c.query<Reaction>(
      totals + ' FROM fan_reactions WHERE match_id=$1 AND target=$2 GROUP BY target',
      [id, target],
    )
    await emit(c, id, { type: 'reaction', reaction })
    return reaction
  })
}
