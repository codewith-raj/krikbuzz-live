import 'dotenv/config'
import pg from 'pg'
import type { Ball, State, Event } from '../shared/cricket.ts'
const url = process.env.NODE_ENV === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL
if (
  !url ||
  (process.env.NODE_ENV === 'test' &&
    (!new URL(url).pathname.endsWith('_test') || url === process.env.DATABASE_URL))
)
  throw Error('Configure a dedicated database. Test database name must end with _test.')
const connectionString = url.replace(/([?&])sslmode=require(&|$)/, '$1sslmode=verify-full$2')
export function createPool(max: number) {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 5000,
  })
  pool.on('error', () => console.error('Lost idle database connection'))
  return pool
}
// Keep the existing eight-connection ceiling including the cloud event reader.
export const db = createPool(process.env.VERCEL ? 7 : 20)
export type Tx = pg.PoolClient
export async function transaction<T>(work: (c: Tx) => Promise<T>) {
  const c = await db.connect()
  let failed = false
  const disconnected = () => {
    failed = true
  }
  c.on('error', disconnected)
  try {
    await c.query("BEGIN; SET LOCAL idle_in_transaction_session_timeout = '450ms'")
    const result = await work(c)
    await c.query('COMMIT')
    return result
  } catch (e) {
    await c.query('ROLLBACK').catch(disconnected)
    throw e
  } finally {
    c.off('error', disconnected)
    c.release(failed)
  }
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public retry?: number,
  ) {
    super(message)
  }
}
export async function state(id: string, c: Tx | pg.Pool = db, lock = false) {
  const row = (
    await c.query<{ seq: number; state: State; due: string }>(
      'SELECT * FROM matches WHERE id=$1' + (lock ? ' FOR UPDATE' : ''),
      [id],
    )
  ).rows[0]
  if (!row) throw new Problem(404, 'Match not found')
  return row
}
export async function history(id: string, since: number, h: number, limit = 256, cycle?: number) {
  const { rows } = await db.query<{ body: Ball; commentary: string | null; generated: boolean | null }>(
    'SELECT b.body,b.commentary,m.generated FROM balls b LEFT JOIN commentary_metrics m USING(match_id,seq) WHERE b.match_id=$1 AND b.seq>$2 AND b.seq<=$3 AND ($5::int IS NULL OR b.cycle=$5) ORDER BY b.seq LIMIT $4',
    [id, since, h, limit, cycle],
  )
  return rows.map(({ body, commentary, generated }): Ball => {
    if (!commentary) return body
    if (generated === null) return { ...body, commentary }
    return { ...body, commentary, commentarySource: generated ? 'AI' : 'Template' }
  })
}
export async function cycleBalls(id: string, cycle: number, h: number) {
  const balls: Ball[] = []
  for (;;) {
    const page = await history(id, balls.at(-1)?.seq ?? 0, h, 256, cycle)
    balls.push(...page)
    if (page.length < 256) return balls
  }
}
export async function emit(c: Tx, id: string, event: Event) {
  // BIGSERIAL alone orders allocation, not commits. Acquire a short publication
  // fence before allocating the ID so the cloud cursor cannot skip a late commit.
  await c.query('INSERT INTO outbox(match_id,body) SELECT $1,$2 FROM pg_advisory_xact_lock(37022)', [
    id,
    event,
  ])
}
export function loop(task: () => Promise<unknown>, ms: number) {
  let stopped = false,
    timer: NodeJS.Timeout | undefined
  async function run() {
    if (stopped) return
    try {
      await task()
    } catch (e) {
      if (!stopped) console.error('Background task failed:', e instanceof Error ? e.name : 'error')
    } finally {
      if (!stopped) timer = setTimeout(run, ms)
    }
  }
  void run()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
