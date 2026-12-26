import { freshness } from './freshness.ts'
import { runDemo } from './game.ts'
import { tournaments } from './tournaments.ts'
import { routes } from './routes.ts'
import { worker } from './jobs.ts'
import { choose, type Choose } from './ai.ts'
import express from 'express'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { ZodError } from 'zod'
import { overLimit, over, target } from '../shared/cricket.ts'
import { db, state, history, cycleBalls, Problem, loop } from './db.ts'
import { storageId, syncClock, pulse } from './scheduler.ts'
import { cursor, realtime } from './realtime.ts'

export async function createApp(dev: boolean, model: Choose, scheduled = true) {
  const app = express(),
    server = createServer(app)
  app.disable('x-powered-by')
  app.use((_, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    if (!dev)
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' ws: wss: https://accounts.google.com/gsi/; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      )
    next()
  })
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(express.json({ limit: '8kb' }))
  app.get('/api/health', (_, res) => res.json({ status: 'ok' }))
  app.get('/api/freshness', async (_, res) => res.json(await freshness()))
  app.get('/api/time', async (_, res) =>
    res.json({
      timestamp: Number(
        (await db.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms'))
          .rows[0].ms,
      ),
    }),
  )
  app.get('/api/schedule', async (_, res) => res.json(scheduled ? await syncClock() : null))
  app.get('/api/tournaments', async (_, res) => {
    if (scheduled) await syncClock()
    res.json(await tournaments())
  })
  app.get('/api/matches', async (req, res) => {
    let schedule = scheduled
      ? await syncClock().catch((e) => {
          if (req.query.active === '1') throw e
          console.error('Tournament clock unavailable')
          return undefined
        })
      : undefined
    const readRows = async (id: string) =>
      (
        await db.query(
          "SELECT * FROM matches WHERE NOT $2::boolean OR id=$1 ORDER BY (id='demo') DESC,(id=$1) DESC,id",
          [schedule ? storageId(schedule.active) : id, req.query.active === '1'],
        )
      ).rows
    let rows = await readRows(schedule?.active ?? 'demo')
    if (schedule && Date.now() >= schedule.changeAt) {
      schedule = await syncClock()
      rows = await readRows(schedule.active)
    }
    const id = schedule && storageId(schedule.active)
    res.json({
      schedule,
      matches: await Promise.all(
        rows.map(async (r) => ({
          id: r.id,
          seq: r.seq,
          active: r.id === 'demo' || r.id === id,
          ...r.state,
          over: Math.min(overLimit(r.state), over(r.state)),
          nextPrediction: schedule && r.id !== 'demo' && r.id !== id ? null : target(r.state),
          balls: await cycleBalls(r.id, r.state.cycle, r.seq),
        })),
      ),
    })
  })
  app.get('/api/matches/:id/balls', async (req, res) => {
    const id = req.params.id,
      { seq } = await state(id)
    const h = req.query.through === undefined ? seq : Math.min(seq, cursor(req.query.through))
    let since = cursor(req.query.since)
    res.type('json').write('{"balls":[')
    let first = true
    while (since < h && !res.destroyed) {
      const page = await history(id, since, h)
      if (!page.length) throw Error('History gap')
      const chunk = JSON.stringify(page).slice(1, -1)
      if (!res.write((first ? '' : ',') + chunk))
        await new Promise<void>((resolve) => {
          function done() {
            res.off('drain', done)
            res.off('close', done)
            resolve()
          }
          res.once('drain', done)
          res.once('close', done)
        })
      first = false
      since = page.at(-1)!.seq
    }
    res.end(']}')
  })
  if (scheduled)
    app.use(['/api/bpl', '/api/matches/:id'], async (req, _res, next) => {
      if (req.baseUrl !== '/api/matches/demo') await pulse()
      next()
    })
  routes(app, model)
  app.use('/api', (_, res) => res.status(404).json({ error: 'Unknown route' }))
  if (dev) {
    const vite = await import('vite')
    app.use((await vite.createServer({ server: { middlewareMode: true, hmr: false } })).middlewares)
  } else {
    app.use(express.static('dist'))
    app.get('/', (_, res) => res.sendFile(resolve('dist/index.html')))
  }
  const errors: express.ErrorRequestHandler = (e, _req, res, _next) => {
    if (res.headersSent) {
      res.destroy()
      return
    }
    if (e instanceof Problem) {
      if (e.retry) res.set('Retry-After', String(e.retry))
      res.status(e.status).json({ error: e.message, retryAfter: e.retry })
      return
    }
    if (e instanceof ZodError || e.status === 400 || e.status === 413) {
      res.status(e.status ?? 400).json({ error: 'Invalid request. Check your inputs.' })
      return
    }
    console.error('Request failed', e.code ?? e.name)
    res.status(500).json({ error: 'Server error. Please retry.' })
  }
  app.use(errors)
  return { app, server }
}
export async function start(
  port = Number(process.env.PORT ?? 3000),
  dev = false,
  auto = true,
  model: Choose = choose,
  afterCutoff?: (id: string, h: number) => Promise<void>,
) {
  const { server } = await createApp(dev, model, auto)
  const close = realtime(server, afterCutoff)
  await new Promise<void>((resolve) => server.listen(port, resolve))
  const stopWorker = process.env.WORKER === 'external' ? () => {} : worker(model)
  const stopDemo = auto ? runDemo() : () => {}
  const stop = auto ? loop(pulse, 200) : () => {}
  console.log('Krikbuzz listening', port)
  return async () => {
    stop()
    stopDemo()
    stopWorker()
    close()
    server.closeAllConnections()
    await new Promise<void>((r) => server.close(() => r()))
  }
}
