import { advance } from './game.ts'
import { gatewayJobs } from './jobs.ts'
import type { Choose } from './ai.ts'
import { WebSocketServer, WebSocket } from 'ws'
import { Redis } from 'ioredis'
import type { Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { type Event } from '../shared/cricket.ts'
import { pulse } from './scheduler.ts'
import { createPool, db, history, loop, Problem } from './db.ts'

// Share only concurrent reads. A later connection always gets a fresh snapshot.
function inFlight<T>() {
  const pending = new Map<string, Promise<T>>()
  return (key: string, read: () => Promise<T>) => {
    const existing = pending.get(key)
    if (existing) return existing
    const result = read().finally(() => pending.delete(key))
    pending.set(key, result)
    return result
  }
}
export function cursor(value: unknown) {
  if (value === undefined || value === null) return 0
  if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) > 2147483647)
    throw new Problem(400, 'Invalid cursor')
  return Number(value)
}
type Peer = {
  ws: WebSocket
  last: number
  lastPong: number
  buffer: Map<number, string>
  replaying: boolean
}
const budget = 256 * 1024
function send(peer: Peer, frame: string) {
  if (peer.ws.bufferedAmount > budget) {
    peer.ws.terminate()
    return false
  }
  if (peer.ws.readyState !== WebSocket.OPEN) return false
  peer.ws.send(frame)
  return true
}
function drain(p: Peer) {
  const previous = p.last
  while (!p.replaying && p.buffer.has(p.last + 1)) {
    if (!send(p, p.buffer.get(p.last + 1)!)) return
    p.buffer.delete(++p.last)
  }
  if (p.last !== previous) {
    // Sparse streams can leave a lost final TCP segment unobserved until the
    // next delivery. Follow live bursts with a small control frame so the peer
    // can signal a gap sooner, without retransmitting application events.
    const sent = p.last
    setTimeout(() => {
      if (p.last === sent && p.ws.readyState === WebSocket.OPEN && !p.ws.bufferedAmount) p.ws.ping()
    }, 100).unref()
  }
}
export function realtime(
  server: Server,
  afterCutoff?: (id: string, h: number) => Promise<void>,
  cloud = false,
  heartbeatMs = 15000,
  model?: Choose,
) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  const rooms = new Map<string, Set<Peer>>()
  const source = randomUUID(),
    channel = process.env.REDIS_CHANNEL ?? 'krikbuzz'
  function publishLocal(id: string, event: Event) {
    // Peers joining after a broadcast cannot reuse a pre-broadcast cutoff.
    if (event.type === 'ball') snapshotEpoch++
    const frame = JSON.stringify(event)
    for (const p of rooms.get(id) ?? []) {
      if (event.type !== 'ball') {
        if (!p.replaying) send(p, frame)
        continue
      }
      if (event.seq <= p.last) continue
      if (p.buffer.size >= 512) {
        p.ws.terminate()
        continue
      }
      p.buffer.set(event.seq, frame)
      drain(p)
    }
  }
  const redis = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false })
    : null
  const sub = redis?.duplicate({ enableOfflineQueue: true })
  for (const r of [redis, sub])
    r?.on('error', () => console.warn('Redis unavailable. Using durable recovery.'))
  sub?.on('message', (_, message) => {
    try {
      const packet = JSON.parse(message)
      if (packet.source !== source) publishLocal(packet.id, packet.event)
    } catch {
      console.warn('Invalid event')
    }
  })
  void sub?.subscribe(channel).catch(() => console.warn('Redis subscription pending'))
  // Each Fluid instance tails a short outbox window. The independent scan repairs delayed commits.
  let lastId: number | undefined
  const tail = cloud ? createPool(1) : undefined
  const watermark = inFlight<number>()
  const snapshot = inFlight<number>()
  let snapshotEpoch = 0
  const pages = inFlight<Awaited<ReturnType<typeof history>>>()

  const stopOut = loop(
    async () => {
      if (tail) {
        if (!rooms.size || lastId === undefined) return
        const rows = (
          await tail.query('SELECT id,match_id,body FROM outbox WHERE id>$1 ORDER BY id LIMIT 128', [
            lastId,
          ])
        ).rows
        for (const row of rows) {
          if (lastId === undefined) return
          if (Number(row.id) <= lastId) continue
          lastId = Number(row.id)
          publishLocal(row.match_id, row.body)
        }

        return
      }
      const { rows } = await db.query(
        "WITH batch AS (SELECT id FROM outbox WHERE reserved_until IS NULL OR reserved_until<=now() ORDER BY id LIMIT 64 FOR UPDATE SKIP LOCKED), claimed AS (UPDATE outbox SET reserved_until=now()+interval '5 seconds' FROM batch WHERE outbox.id=batch.id RETURNING outbox.*) SELECT * FROM claimed ORDER BY id",
      )
      for (const r of rows) {
        if (redis)
          await redis.publish(channel, JSON.stringify({ source, id: r.match_id, event: r.body }))
        publishLocal(r.match_id, r.body)
      }
      if (rows.length)
        await db.query('DELETE FROM outbox WHERE id=ANY($1::bigint[])', [rows.map((r) => r.id)])
    },
    cloud ? 75 : 55,
  )
  let joined = false
  function resumeJobs(seq?: number) {
    if (!cloud || !model) return
    void gatewayJobs(model, seq).catch((e) =>
      console.warn('Gateway annotation failed', e.code ?? e.name),
    )
  }
  let unstartedSince: number | undefined
  const stopTournament = cloud
    ? loop(async () => {
        if (rooms.has('bpl') || rooms.has('rsc')) await pulse()
      }, 320)
    : undefined
  async function reconcile(id: string, peers?: Set<Peer>) {
    let low = Infinity
    if (peers) {
      for (const p of peers) if (!p.replaying) low = Math.min(low, p.last)
      if (!Number.isFinite(low)) return
    }
    if (tail) {
      const current = (
        await tail.query(
          "SELECT seq,due,state->>'exhibition' AS demo,floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS dbnow FROM matches WHERE id=$1",
          [id],
        )
      ).rows[0]
      if (id === 'demo') {
        if (current.demo && Number(current.due) === 0) unstartedSince ??= Date.now()
        else unstartedSince = undefined
      }
      // Rescue an overdue demo after abrupt worker loss. The resident daemon
      // owns normal cadence, even with no sockets. Recheck due under lock.
      if (
        id === 'demo' &&
        (Number(current.due) > 0 ||
          (unstartedSince !== undefined && Date.now() - unstartedSince > 1000)) &&
        Number(current.due) + 120 <= Number(current.dbnow)
      ) {
        const rescued = await advance(id, false, undefined, 'gateway')
        if (rescued) {
          publishLocal(id, rescued)
          resumeJobs(rescued.seq)
        }
      }
      if (!peers || current.seq === low) return
    }
    for (const b of await history(id, low, 2147483647)) publishLocal(id, b)
  }
  const stopDemo = cloud
    ? loop(async () => {
        if (joined) await reconcile('demo', rooms.get('demo'))
        else unstartedSince = undefined
      }, 180)
    : undefined
  const repair = loop(async () => {
    for (const [id, peers] of rooms) if (!cloud || id !== 'demo') await reconcile(id, peers)
  }, 320)
  const heartbeat = setInterval(() => {
    const now = Date.now()
    let expired = 0
    for (const peers of rooms.values())
      for (const p of peers) {
        if (p.ws.readyState !== WebSocket.OPEN) continue
        if (now - p.lastPong >= heartbeatMs * 3) {
          expired++
          p.ws.terminate()
        } else if (p.ws.bufferedAmount > budget) p.ws.terminate()
        else p.ws.ping()
      }
    if (expired && cloud) console.warn('WebSocket heartbeat expired', expired)
  }, heartbeatMs)
  async function connect(ws: WebSocket, id: string, since: number) {
    const peers = rooms.get(id) ?? new Set<Peer>()
    rooms.set(id, peers)
    const p: Peer = { ws, last: since, replaying: true, lastPong: Date.now(), buffer: new Map() }
    peers.add(p)
    ws.on('pong', () => {
      p.lastPong = Date.now()
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      peers.delete(p)
      if (!peers.size) rooms.delete(id)
      if (!rooms.size) {
        lastId = undefined
        joined = false
      }
    })
    try {
      if (tail && lastId === undefined) {
        // Establish the tail before signalling replay-complete, including an empty outbox.
        const cursor = await watermark('tail', async () =>
          Number((await tail.query('SELECT coalesce(max(id),0) AS id FROM outbox')).rows[0].id),
        )
        if (ws.readyState !== WebSocket.OPEN) return
        lastId ??= cursor
      }
      const cutoff = await snapshot(snapshotEpoch + ':' + id, async () => {
        const row = (await db.query('SELECT seq FROM matches WHERE id=$1', [id])).rows[0]
        if (!row) throw new Problem(404, 'Match not found')
        return row.seq
      })
      await afterCutoff?.(id, cutoff)
      if (since > cutoff) return ws.close(1008, 'Cursor ahead')
      while (p.last < cutoff && ws.readyState === WebSocket.OPEN) {
        const page = await pages(JSON.stringify([id, p.last, cutoff]), () =>
          history(id, p.last, cutoff, 128),
        )
        if (!page.length) throw Error('Missing history')
        for (const b of page) {
          const deadline = Date.now() + 5000
          while (ws.bufferedAmount > budget / 2 && Date.now() < deadline) await pause(15)
          if (b.seq !== p.last + 1 || !send(p, JSON.stringify(b))) return ws.terminate()
          p.last = b.seq
        }
        await pause(0)
      }
      for (const n of p.buffer.keys()) if (n <= cutoff) p.buffer.delete(n)
      send(p, JSON.stringify({ type: 'replay-complete', cutoff }))
      p.replaying = false
      drain(p)
      if (!joined && ws.readyState === WebSocket.OPEN) {
        joined = true
        resumeJobs()
      }
    } catch (e) {
      ws.close(e instanceof Problem ? 1008 : 1011, 'Replay unavailable')
    }
  }
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    try {
      const url = new URL(req.url ?? '', 'http://localhost')
      if (url.pathname !== '/ws' && !(cloud && url.pathname === '/api/live')) return socket.destroy()
      const id = url.searchParams.get('matchId'),
        since = cursor(url.searchParams.get('since'))
      if (!id || id.length > 80) throw Error()
      wss.handleUpgrade(req, socket, head, (ws) => void connect(ws, id, since))
    } catch {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
    }
  })
  return () => {
    stopOut()
    stopDemo?.()
    stopTournament?.()
    void tail?.end()
    repair()
    clearInterval(heartbeat)
    redis?.disconnect()
    sub?.disconnect()
    for (const ws of wss.clients) ws.terminate()
    wss.close()
  }
}
