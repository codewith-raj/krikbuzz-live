import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { isolated, watch, until } from './fixture.ts'
import { WebSocket as Socket } from 'ws'
import { openFeed } from '../shared/feed.ts'
const cleanup = await isolated()
const { realtime } = await import('../server/realtime.ts')
const { emit, transaction, db } = await import('../server/db.ts')
const server = createServer()
const close = realtime(server, undefined, true, 200)
server.listen(3198, '127.0.0.1')
await once(server, 'listening')
const p = watch(3198)
try {
  await until(p.ready)
  const slowPong = new Socket('ws://127.0.0.1:3198/ws?matchId=demo&since=0', { autoPong: false })
  try {
    let pings = 0
    slowPong.on('ping', (payload) => {
      if (++pings >= 2) slowPong.pong(payload)
    })
    await until(() => pings >= 4, 1800)
    assert.equal(slowPong.readyState, Socket.OPEN)
    slowPong.removeAllListeners('ping')
    await until(() => slowPong.readyState === Socket.CLOSED, 1600)
    console.log('One missed heartbeat preserved the socket. Sustained silence closed it.')
  } finally {
    slowPong.terminate()
  }
  // A fresh database with a zero outbox watermark must deliver the first event.
  await transaction((c) => emit(c, 'demo', { type: 'leaderboard' }))
  await until(() => p.events.some((e) => e.type === 'leaderboard'))
  // Hold the first publisher while the next tries to allocate an ID and commit.
  const c = await db.connect()
  try {
    await c.query('BEGIN')
    await emit(c, 'demo', { type: 'commentary', seq: 1, commentary: 'first' })
    const next = transaction((tx) =>
      emit(tx, 'demo', { type: 'commentary', seq: 2, commentary: 'second' }),
    )
    await delay(240)
    assert.equal(p.events.filter((e) => e.type === 'commentary').length, 0)
    await c.query('COMMIT')
    await next
  } finally {
    await c.query('ROLLBACK')
    c.release()
  }
  await until(() => p.events.filter((e) => e.type === 'commentary').length === 2)
  await delay(200)
  assert.deepEqual(
    p.events.filter((e) => e.type === 'commentary').map((e) => e.seq),
    [1, 2],
  )
  const suspended = transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(37022)')
    await delay(3500)
  })
  await assert.rejects(suspended)
  await transaction((tx) => emit(tx, 'demo', { type: 'leaderboard' }))
  console.log('Stalled transaction released the publication lock and the pool recovered')
  const { syncClock } = await import('../server/scheduler.ts')
  await syncClock()
  await db.query("UPDATE matches SET due=$1 WHERE id='demo'", [Date.now() - 200])
  await until(() => p.seqs().length > 0, 1800)
  await delay(400)
  assert.deepEqual(p.seqs(), [1])
  console.log('Overdue worker recovery and fan-out deduplication passed')
  console.log('Cloud tail from zero and overlapping publishers passed')
  const { advance } = await import('../server/game.ts')
  const received: number[] = []
  const rotations: string[] = []
  const opened: Socket[] = []
  let closes = 0
  const stream = openFeed(
    0,
    {
      open(seq) {
        const since = opened.length === 1 ? seq + 1 : seq
        const socket = new Socket('ws://127.0.0.1:3198/ws?matchId=demo&since=' + since)
        opened.push(socket)
        return socket as unknown as WebSocket
      },
      message(event) {
        if (event.type === 'ball') received.push(event.seq)
      },
      close() {
        closes++
      },
      renewal(status) {
        rotations.push(status)
      },
    },
    () => 10,
  )
  try {
    await until(() => received.length === 1)
    await delay(40)
    await advance('demo', true, 1)
    await until(() => rotations.length === 1)
    assert.equal(rotations[0], 'failed')
    assert.equal(opened[0].readyState, Socket.OPEN)
    await delay(1050)
    for (let i = 1; i <= 3; i++) {
      await delay(40)
      await advance('demo', true, 1)
      await until(() => rotations.length === i + 1)
      await until(() => opened[i === 1 ? 0 : i].readyState === Socket.CLOSED)
      assert.equal(opened[i + 1].readyState, Socket.OPEN)
    }
    assert.deepEqual(received, [1, 2, 3, 4, 5])
    assert.deepEqual(rotations, ['failed', 'ready', 'ready', 'ready'])
    assert.equal(closes, 0)
    console.log(
      'Three overlapping WebSocket renewals, one replay and uninterrupted live sequence passed',
    )
  } finally {
    stream.close()
  }
  const peers = Array.from({ length: 100 }, () => watch(3198))
  try {
    await until(() => peers.every((peer) => peer.ready()))
    // Hold the entire request pool while publishing from an existing connection.
    const held = await Promise.all(Array.from({ length: db.options.max }, () => db.connect()))
    try {
      await emit(held[0], 'demo', { type: 'leaderboard' })
      await until(() => peers.every((peer) => peer.events.some((e) => e.type === 'leaderboard')), 950)
      for (const peer of peers) assert.deepEqual(peer.seqs(), [1, 2, 3, 4, 5])
      console.log('100 concurrent replays and isolated live fan-out passed')
    } finally {
      for (const client of held) client.release()
    }
  } finally {
    for (const peer of peers) peer.ws.terminate()
  }
} finally {
  p.ws.terminate()
  close()
  server.close()
  await cleanup()
}
