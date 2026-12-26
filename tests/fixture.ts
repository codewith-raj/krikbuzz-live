import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { WebSocket } from 'ws'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Event } from '../shared/cricket.ts'
import type { Choose } from '../server/ai.ts'
export const mock: Choose = async (lane, _, data, choices) => {
  if (lane === 'moderation') return JSON.stringify(data).includes('loser') ? 'block' : 'allow'
  if (lane === 'ask') return /leads/i.test(JSON.stringify(data)) ? 'innings leader' : 'unsupported'
  return choices[0]
}
export async function isolated(prepare?: (client: pg.Client) => Promise<void>) {
  process.env.NODE_ENV = 'test'
  process.env.JWT_SECRET = randomUUID()
  process.env.WORKER = 'external'
  delete process.env.LLM_API_KEY
  delete process.env.GEMINI_API_KEY
  delete process.env.GROQ_API_KEY
  delete process.env.REDIS_URL
  const url = new URL(process.env.TEST_DATABASE_URL!)
  if (!url.pathname.endsWith('_test') || url.href === process.env.DATABASE_URL)
    throw Error('Use a separate *_test database')
  const admin = new pg.Client({ connectionString: url.href })
  await admin.connect()
  const schema = 'test_' + randomUUID().replaceAll('-', '')
  await admin.query('CREATE SCHEMA ' + schema)
  url.searchParams.set('options', '-c search_path=' + schema)
  process.env.TEST_DATABASE_URL = url.href
  const { migrate } = await import('../server/manage.ts')
  try {
    if (prepare) {
      await admin.query('SET search_path=' + schema)
      await prepare(admin)
    }
    await migrate()
  } catch (error) {
    await admin.query('DROP SCHEMA ' + schema + ' CASCADE')
    await admin.end()
    throw error
  }
  const { db } = await import('../server/db.ts')
  return async () => {
    await db.end()
    await admin.query('DROP SCHEMA ' + schema + ' CASCADE')
    await admin.end()
  }
}
export async function until(fn: () => boolean | Promise<boolean>, ms = 6000) {
  const end = Date.now() + ms
  while (!(await fn())) {
    if (Date.now() > end) throw Error('Timeout: ' + String(fn))
    await sleep(30)
  }
}
export function watch(port: number, since = 0, id = 'demo') {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws?matchId=' + id + '&since=' + since)
  const events: Event[] = []
  ws.on('message', (m) => events.push(JSON.parse(m.toString())))
  return {
    ws,
    events,
    seqs: () => events.filter((e) => e.type === 'ball').map((e) => e.seq),
    ready: () => events.some((e) => e.type === 'replay-complete'),
  }
}
