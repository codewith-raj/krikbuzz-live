import { currentWindow } from './scheduler.ts'
import { profile } from './profile.ts'
import { avatars } from '../shared/fanZone.ts'
import { bulletin } from './news.ts'
import { regions } from '../shared/rsc.ts'
import { remember, questions, forget } from './ask-history.ts'
import { clubs } from '../shared/bpl.ts'
import { emojis } from '../shared/fans.ts'
import { activity, react } from './fans.ts'
import { league } from './league.ts'
import { googleFan } from './google.ts'
import { type Express, type Request } from 'express'
import { SignJWT, jwtVerify } from 'jose'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { db, transaction, Problem, state, emit } from './db.ts'
import { advance, predict } from './game.ts'
import { ask, moderate, choose, type Choose } from './ai.ts'
import { matchLabel, T20_OVERS, type Fan, type Chat } from '../shared/cricket.ts'
import { questionIds } from '../shared/predictions.ts'
const key = new TextEncoder().encode(process.env.JWT_SECRET)
const safe = 'id,name,role'
const login = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72),
})
const clean = (n: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .refine((s) => !/[\p{Cc}\p{Cf}]/u.test(s))
const signup = login.extend({ name: clean(40) })
export async function quota(scope: string, max: number, ms: number) {
  await transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [scope])
    const now = Date.now()
    await c.query('DELETE FROM attempts WHERE scope=$1 AND at<=$2', [scope, now - ms])
    const { rows } = await c.query('SELECT at FROM attempts WHERE scope=$1 ORDER BY at', [scope])
    if (rows.length >= max)
      throw new Problem(
        429,
        'Slow down and retry.',
        Math.max(1, Math.ceil((Number(rows[0].at) + ms - now) / 1000)),
      )
    await c.query('INSERT INTO attempts VALUES($1,$2)', [scope, now])
  })
}
const unauthorized = () => new Problem(401, 'Please sign in again.')
async function auth(req: Request): Promise<Fan> {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) throw unauthorized()
  const result = await jwtVerify(token, key, {
    algorithms: ['HS256'],
    issuer: 'krikbuzz',
    requiredClaims: ['sub', 'exp'],
  }).catch(() => {
    throw unauthorized()
  })
  const user = (await db.query('SELECT ' + safe + ' FROM users WHERE id=$1', [result.payload.sub]))
    .rows[0]
  if (!user) throw unauthorized()
  return user
}
async function sessionFor(user: Fan) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('krikbuzz')
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(key)
  return { token, user }
}
export const pushReady = () =>
  Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT)
export function routes(app: Express, model: Choose = choose) {
  if (key.length < 32) throw Error('JWT_SECRET needs at least 32 bytes')
  const cookie = {
    httpOnly: true,
    secure: !!process.env.VERCEL || process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/api/auth/google',
  }
  const nonceFrom = (req: Request) =>
    req.headers.cookie?.match(/(?:^|; *)krikGoogle=([a-f0-9-]{36})(?:;|$)/)?.[1]
  app.get('/api/auth/google/config', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID
    if (!clientId) return res.json({ clientId: null })
    const nonce = nonceFrom(req) ?? randomUUID()
    res.cookie('krikGoogle', nonce, { ...cookie, maxAge: 600000 })
    res.json({ clientId, nonce })
  })
  app.post('/api/auth/google', async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID) throw new Problem(503, 'Google sign-in is unavailable.')
    await quota('auth:' + req.ip, 20, 60000)
    const nonce = nonceFrom(req)
    if (!nonce) throw new Problem(401, 'Reopen the sign-in form to continue with Google.')
    const { credential } = z.object({ credential: z.string().min(1).max(7168) }).parse(req.body)
    const fan = await googleFan(credential, process.env.GOOGLE_CLIENT_ID, nonce)
    res.clearCookie('krikGoogle', cookie)
    res.json(await sessionFor(fan))
  })
  for (const path of ['signup', 'login']) {
    app.post('/api/auth/' + path, async (req, res) => {
      await quota('auth:' + req.ip, 20, 60000)
      let user: Fan
      if (path === 'signup') {
        const { email, password, name } = signup.parse(req.body)
        user = (
          await db.query(
            'INSERT INTO users(email,name,hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING ' +
              safe,
            [email, name, await bcrypt.hash(password, 11)],
          )
        ).rows[0]
        if (!user) throw new Problem(409, 'Email already registered. Please sign in.')
      } else {
        const { email, password } = login.parse(req.body)
        const row = (await db.query('SELECT ' + safe + ',hash FROM users WHERE email=$1', [email]))
          .rows[0]
        if (!row?.hash || !(await bcrypt.compare(password, row.hash)))
          throw new Problem(401, 'Email or password incorrect.')
        user = { id: row.id, name: row.name, role: row.role }
      }
      res.json(await sessionFor(user))
    })
  }
  app.get('/api/profile', async (req, res) => {
    res.json(await profile((await auth(req)).id))
  })
  app.patch('/api/profile', async (req, res) => {
    const fan = await auth(req)
    const data = z
      .object({
        name: clean(40),
        avatar: z.enum(avatars).nullable().optional(),
        bplTeam: z.enum(clubs.map((t) => t.code)).nullable(),
        rscTeam: z.enum(regions.map((t) => t.code)).nullable(),
      })
      .strict()
      .parse(req.body)
    await quota('profile:' + fan.id, 10, 60000)
    await db.query(
      'UPDATE users SET name=$2,fan_team=$3,rsc_team=$4,avatar=CASE WHEN $5 THEN $6 ELSE avatar END WHERE id=$1',
      [fan.id, data.name, data.bplTeam, data.rscTeam, data.avatar !== undefined, data.avatar],
    )
    res.json(await profile(fan.id))
  })
  app.get('/api/news/:room', async (req, res) => {
    const room = z.enum(['demo', 'rsc']).parse(req.params.room)
    res.json(await bulletin(room))
  })
  app.get('/api/bpl', async (_req, res) => res.json(await league()))
  const root = '/api/matches/:id'
  app.use(root, async (req, _res, next) => {
    await state(String(req.params.id))
    next()
  })
  app.post(root + '/simulate', async (req, res) => {
    if ((await auth(req)).role !== 'admin') throw new Problem(403, 'Admin only.')
    res.json({ ball: await advance(String(req.params.id), true) })
  })
  app.get(root + '/prediction-window', async (req, res) => {
    res.json(await currentWindow(String(req.params.id)))
  })
  app.post(root + '/predictions', async (req, res) => {
    const user = await auth(req)
    const body = z
      .object({
        innings: z.int().min(1).max(2),
        over: z.int().min(1).max(T20_OVERS),
        question: z.enum(questionIds).optional(),
        bucket: z.string().max(8),
        cycle: z.int().positive().optional(),
      })
      .parse(req.body)
    res.json({ prediction: await predict(String(req.params.id), user.id, body) })
  })
  app.get(root + '/predictions', async (req, res) => {
    const user = await auth(req)
    const season = req.query.season === 'current'
    const all = req.query.questions === 'all'
    res.json({
      predictions: (
        await db.query(
          `SELECT cycle,innings,over_no AS over,bucket,status,actual,points${season ? ',runs' : ''}${all ? ',question' : ''} FROM predictions WHERE match_id=$1 AND user_id=$2
          ${all ? '' : "AND question='runs'"}
          ${season ? "AND cycle >= (SELECT (state->>'cycle')::int - coalesce((state->>'bpl')::int,(state->>'rsc')::int,1) + 1 FROM matches WHERE id=$1)" : ''}
          ORDER BY cycle DESC,innings DESC,over_no DESC,question LIMIT ${season ? (all ? 24000 : 2400) : 20}`,
          [String(req.params.id), user.id],
        )
      ).rows,
    })
  })
  app.get(root + '/leaderboard', async (req, res) => {
    const { rows } = await db.query(
      "SELECT u.id,u.name,coalesce(sum(p.points),0)::int AS points FROM predictions p JOIN users u ON u.id=p.user_id WHERE p.match_id=$1 AND p.question='runs' AND p.status='settled' AND NOT u.is_qa GROUP BY u.id ORDER BY points DESC,u.id",
      [String(req.params.id)],
    )
    res.json({ leaderboard: rows.map((r, i) => ({ ...r, rank: i + 1 })) })
  })
  app.get(root + '/chat/activity', async (req, res) => {
    const fan = req.headers.authorization ? await auth(req) : undefined
    res.json(await activity(String(req.params.id), fan?.id))
  })
  app.post(root + '/chat/badge', async (req, res) => {
    const fan = await auth(req)
    const { team } = z
      .object({
        team: z.enum((req.params.id === 'rsc' ? regions : clubs).map((club) => club.code)).nullable(),
      })
      .parse(req.body)
    await quota('badge:' + fan.id, 12, 10000)
    await db.query(
      req.params.id === 'rsc'
        ? 'UPDATE users SET rsc_team=$1 WHERE id=$2'
        : 'UPDATE users SET fan_team=$1 WHERE id=$2',
      [team, fan.id],
    )
    res.json({ team })
  })
  app.post(root + '/chat/reactions', async (req, res) => {
    const fan = await auth(req),
      id = String(req.params.id)
    const { target, emoji } = z
      .object({
        target: z.union([z.uuid().toLowerCase(), z.string().regex(/^match-[1-9][0-9]{0,9}$/)]),
        emoji: z.enum(emojis).nullable(),
      })
      .parse(req.body)
    await quota('react:' + fan.id + ':' + id, 20, 10000)
    res.json({ reaction: await react(id, fan.id, target, emoji) })
  })
  app.get(root + '/chat', async (req, res) => {
    res.json({
      messages: (
        await db.query(
          'SELECT m.body FROM messages m JOIN users u ON u.id=m.user_id WHERE m.match_id=$1 AND NOT u.is_qa ORDER BY m.at DESC,m.id DESC LIMIT 60',
          [String(req.params.id)],
        )
      ).rows
        .map((r) => r.body)
        .reverse(),
    })
  })
  app.post(root + '/chat', async (req, res) => {
    const user = await auth(req),
      id = String(req.params.id)
    const { text, id: messageId } = z
      .object({
        text: z
          .string()
          .trim()
          .min(1)
          .max(320)
          .refine((s) => !/\p{Cc}/u.test(s) && /[^\p{Cf}\s]/u.test(s)),
        id: z.uuid().optional(),
      })
      .parse(req.body)
    await quota('chat:' + user.id + ':' + id, 5, 10000)
    await moderate(text, model)
    const {
      rows: [meta],
    } = await db.query(
      "SELECT CASE WHEN m.id='rsc' THEN u.rsc_team ELSE u.fan_team END AS fan_team, (m.state->>'cycle')::int AS cycle,coalesce(m.state->>'bpl',m.state->>'rsc')::int AS game FROM matches m JOIN users u ON u.id=$2 WHERE m.id=$1",
      [id, user.id],
    )
    const message: Chat = {
      ...(meta.fan_team ? { team: meta.fan_team } : {}),
      ...(meta.game ? { cycle: meta.cycle, game: meta.game } : {}),
      text,
      id: messageId ?? randomUUID(),
      userId: user.id,
      name: user.name,
      timestamp: Date.now(),
    }
    await transaction(async (c) => {
      const insert = await c.query(
        'INSERT INTO messages VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [id, message.id, user.id, message, message.timestamp],
      )
      if (!insert.rowCount) throw new Problem(409, 'Already sent.')
      await emit(c, id, { type: 'chat', message })
    })
    res.json({ message })
  })
  app.post(root + '/ask', async (req, res) => {
    const { question } = z.object({ question: clean(300) }).parse(req.body)
    await quota('ask:' + req.ip, 30, 60000)
    const id = String(req.params.id)
    const user = req.headers.authorization ? await auth(req) : undefined
    const result = await ask(id, question, model)
    if (user) await remember(id, user.id, question, result)
    res.json(result)
  })
  app.get(root + '/ask/history', async (req, res) => {
    const user = await auth(req)
    res.json({ history: await questions(String(req.params.id), user.id) })
  })
  app.delete(root + '/ask/history', async (req, res) => {
    const user = await auth(req)
    await forget(String(req.params.id), user.id)
    res.json({ cleared: true })
  })
  app.get(root + '/summaries', async (req, res) => {
    const { rows } = await db.query(
      `SELECT s.body,ball.body AS delivery FROM summaries s LEFT JOIN LATERAL (SELECT body FROM balls b WHERE b.match_id=s.match_id AND b.cycle=s.cycle AND b.innings=s.innings ORDER BY seq DESC LIMIT 1) ball ON true WHERE s.match_id=$1 ORDER BY s.cycle DESC,s.innings DESC LIMIT 8`,
      [String(req.params.id)],
    )
    res.json({
      summaries: rows.map((r) =>
        r.delivery
          ? { ...r.body, label: matchLabel(r.delivery.score), team: r.delivery.battingTeam }
          : r.body,
      ),
    })
  })
  app.get(root + '/push', (_, res) =>
    res.json({ key: pushReady() ? process.env.VAPID_PUBLIC_KEY : null }),
  )
  const endpoint = z
    .url()
    .max(2048)
    .refine((value) => {
      const u = new URL(value)
      return (
        u.protocol === 'https:' &&
        !u.port &&
        !u.username &&
        !u.password &&
        /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|[\w-]+\.notify\.windows\.com)$/.test(
          u.hostname,
        )
      )
    })
  app.post(root + '/push', async (req, res) => {
    const user = await auth(req)
    const body = z
      .object({ endpoint, keys: z.object({ auth: z.base64url(), p256dh: z.base64url() }) })
      .parse(req.body)
    if (!pushReady()) throw new Problem(503, 'Wicket alerts are not configured.')
    const saved = await db.query(
      `INSERT INTO subscriptions(user_id,match_id,endpoint,body) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET body=excluded.body WHERE subscriptions.user_id=excluded.user_id AND subscriptions.match_id=excluded.match_id`,
      [user.id, String(req.params.id), body.endpoint, body],
    )
    if (!saved.rowCount) throw new Problem(409, 'This browser already has another subscription.')
    res.json({ subscribed: true })
  })
  app.delete(root + '/push', async (req, res) => {
    const user = await auth(req)
    await db.query('DELETE FROM subscriptions WHERE endpoint=$1 AND user_id=$2 AND match_id=$3', [
      endpoint.parse(req.body?.endpoint),
      user.id,
      String(req.params.id),
    ])
    res.json({ subscribed: false })
  })
}
