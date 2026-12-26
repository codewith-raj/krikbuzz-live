import { openFeed } from '../shared/feed.ts'
import type { Reaction } from '../shared/fans.ts'
import { useEffect, useRef, useState } from 'react'
import { get, update } from 'idb-keyval'
import {
  target,
  overLimit,
  over,
  type Ball,
  type Snapshot,
  type Chat,
  type Summary,
  type Rank,
  type PickRow,
  type Fan,
} from '../shared/cricket.ts'

export type Session = { user: Fan; token: string }
export class Failure extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter?: number,
  ) {
    super(message)
  }
}
export async function request<T>(
  url: string,
  body?: unknown,
  session?: Session,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const res = await fetch('/api' + url, {
    method,
    signal: AbortSignal.timeout(16000),
    headers: {
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Failure(data.error, res.status, data.retryAfter)
  return data
}
export const explain = (e: unknown) =>
  e instanceof Failure ? e.message : 'Connection failed. Please retry.'
export function mergeChat(messages: Chat[], m: Chat) {
  return [...messages.filter((x) => x.id !== m.id), m]
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-60)
}
export function mergeReactions(old: Record<string, Reaction>, incoming: Reaction[]) {
  const merged = { ...old }
  for (const { target, counts, revision } of incoming) {
    if ((merged[target]?.revision ?? 0) < revision) merged[target] = { target, counts, revision }
  }
  // Bound the in-memory history even when a tab stays open across many matches.
  if (Object.keys(merged).length > 180) {
    return Object.fromEntries(
      Object.entries(merged)
        .sort(([, a], [, b]) => b.revision - a.revision)
        .slice(0, 120),
    )
  }
  return merged
}
function apply(s: Snapshot, b: Ball): Snapshot {
  return {
    ...b.score,
    id: s.id,
    seq: b.seq,
    over: Math.min(over(b.score), overLimit(b.score)),
    nextPrediction: target(b.score),
    balls: s.cycle === b.cycle ? [...s.balls, b] : [b],
  }
}
export function useLive(session: Session | undefined, room: string, initial?: Snapshot) {
  const path = '/matches/' + room
  const [snapshot, setSnapshot] = useState<Snapshot | undefined>(initial)
  const [status, setStatus] = useState('Connecting')
  const [previous, setPrevious] = useState<Ball>()
  const [metrics, measure] = useState({
    recovered: 0,
    reconnects: 0,
    gaps: 0,
    latency: null as number | null,
    rtt: null as number | null,
  })
  const [missed, setMissed] = useState<Ball[]>([])
  const [reactions, setReactions] = useState<Record<string, Reaction>>({})
  const [messages, setMessages] = useState<Chat[]>([])
  const [history, setHistory] = useState<{ owner?: string; rows: PickRow[] }>()
  const [leaders, setLeaders] = useState<Rank[]>([])
  const [summaries, setSummaries] = useState<Summary[]>([])
  const [syncError, setSyncError] = useState('')
  const [settlement, wallet] = useState(0)
  const [revision, refresh] = useState(0)
  const annotations = useRef<(bs: Ball[]) => void>(() => {})
  const retry = useRef<(test?: boolean) => void>(() => {})
  useEffect(() => {
    let data: Snapshot | undefined = initial,
      ws: ReturnType<typeof openFeed> | undefined,
      stopped = false,
      testing = false,
      tries = 0,
      epoch = 0,
      dialed = false,
      established = false
    let timer: number, watch: number
    const key = 'public:' + room
    function save(s: Snapshot) {
      if (data && s.cycle !== data.cycle) setMissed([])
      data = s
      setSnapshot(s)
      void update<Snapshot>(key, (old) => (old && old.seq > s.seq ? old : s)).catch(() =>
        setSyncError('Offline storage unavailable.'),
      )
    }
    annotations.current = (bs) => {
      if (!data || testing) return
      const lines = new Map(
        bs
          .filter((b) => b.commentary)
          .map((b) => [b.seq, { commentary: b.commentary, commentarySource: b.commentarySource }]),
      )
      if (lines.size)
        save({
          ...data,
          balls: data.balls.map((b) => (lines.has(b.seq) ? { ...b, ...lines.get(b.seq) } : b)),
        })
    }
    function retryLater() {
      if (stopped || testing) return
      clearTimeout(timer)
      clearTimeout(watch)
      setStatus(navigator.onLine ? 'Reconnecting' : 'Offline')
      timer = window.setTimeout(
        connect,
        Math.min(10000, 450 * 2 ** Math.min(tries++, 5)) * (0.75 + Math.random() * 0.5),
      )
    }
    function reset() {
      epoch++
      ws?.close()
      clearTimeout(timer)
      clearTimeout(watch)
    }
    async function connect() {
      if (stopped || testing) return
      reset()
      const run = epoch
      if (!navigator.onLine) {
        retryLater()
        return
      }
      try {
        if (!data) {
          const snapshot = (await request<{ matches: Snapshot[] }>('/matches')).matches.find(
            (x) => x.id === room,
          )!
          if (run !== epoch) return
          save(snapshot)
        }
        // Stage catch-up locally. If the socket dies before the cutoff, retry the whole gap from the saved cursor.
        let staged = data!
        let stagedResult: Ball | undefined
        const gap: Ball[] = []
        let catching = true,
          queue = Promise.resolve()
        let offset: number | undefined
        const started = Date.now()
        void request<{ timestamp: number }>('/time')
          .then(({ timestamp }) => {
            if (run !== epoch) return
            const end = Date.now()
            offset = timestamp - (started + end) / 2
            measure((m) => ({ ...m, rtt: end - started, latency: null }))
          })
          .catch(() => {})
        if (dialed)
          measure((m) => ({ ...m, reconnects: m.reconnects + 1, latency: null, rtt: null }))
        dialed = true
        function dial(since: number) {
          return new WebSocket(
            (location.protocol === 'https:' ? 'wss:' : 'ws:') +
              '//' +
              location.host +
              '/ws?matchId=' +
              room +
              '&since=' +
              since,
          )
        }
        function lost() {
          if (run !== epoch) return
          reset()
          retryLater()
        }
        function arm() {
          clearTimeout(watch)
          watch = window.setTimeout(lost, catching ? 15000 : room === 'demo' ? 12000 : 60000)
        }
        arm()
        ws = openFeed(staged.seq, {
          open: dial,
          close: lost,
          message(item, received) {
            if (run !== epoch) return
            arm()
            queue = queue
              .then(async () => {
                if (run !== epoch || !data) return
                if (item.type === 'ball') {
                  let working = catching ? staged : data
                  if (item.seq <= working.seq) return
                  let batch = [item]
                  if (item.seq !== working.seq + 1) {
                    const missing = item.seq - working.seq - 1
                    measure((m) => ({ ...m, gaps: missing }))
                    batch = (
                      await request<{ balls: Ball[] }>(path + '/balls?since=' + working.seq)
                    ).balls.filter((b) => b.seq <= item.seq)
                  }
                  if (run !== epoch) return
                  for (const b of batch) {
                    if (b.seq !== working.seq + 1) throw Error('Gap')
                    if (b.score.result) {
                      if (catching) stagedResult = b
                      else setPrevious(b)
                    }
                    working = apply(working, b)
                    if (catching && established) gap.push(b)
                  }
                  if (working.seq !== item.seq) throw Error('Missing ball')
                  if (catching) staged = working
                  else {
                    const delay =
                      offset === undefined ? null : Math.round(received + offset - item.timestamp)
                    measure((m) => ({
                      ...m,
                      gaps: 0,
                      recovered: m.recovered + batch.length - 1,
                      latency: batch.length === 1 && delay !== null && delay >= 0 ? delay : null,
                    }))
                    save(working)
                    if (item.score.ended || !item.score.started || item.label.endsWith('.1'))
                      refresh((n) => n + 1)
                  }
                } else if (item.type === 'replay-complete') {
                  if (item.cutoff !== staged.seq) throw Error('Cutoff mismatch')
                  catching = false
                  established = true
                  tries = 0
                  save(staged)
                  if (stagedResult) setPrevious(stagedResult)
                  measure((m) => ({ ...m, gaps: 0, recovered: m.recovered + gap.length }))
                  setMissed(gap.filter((b) => b.cycle === staged.cycle))
                  setStatus('Live')
                  refresh((n) => n + 1)
                  // Only merge annotations for already applied IDs. This request never advances the cursor.
                  void request<{ matches: Snapshot[] }>(initial ? '/matches?active=1' : '/matches')
                    .then((res) => {
                      if (run === epoch)
                        annotations.current(res.matches.find((s) => s.id === room)?.balls ?? [])
                    })
                    .catch(() => {})
                } else if (item.type === 'commentary') {
                  save({
                    ...data,
                    balls: data.balls.map((b) =>
                      b.seq === item.seq
                        ? { ...b, commentary: item.commentary, commentarySource: item.commentarySource }
                        : b,
                    ),
                  })
                } else if (item.type === 'chat') setMessages((ms) => mergeChat(ms, item.message))
                else if (item.type === 'reaction')
                  setReactions((old) => mergeReactions(old, [item.reaction]))
                else {
                  if (item.type === 'leaderboard') wallet((n) => n + 1)
                  refresh((n) => n + 1)
                }
              })
              .catch(lost)
          },
        })
      } catch {
        if (run === epoch) retryLater()
      }
    }
    function reconnect(test = false) {
      reset()
      testing = test
      if (test) {
        setStatus('Test offline')
        timer = window.setTimeout(() => reconnect(), 10000)
      } else {
        setStatus('Reconnecting')
        void connect()
      }
    }
    retry.current = reconnect
    const online = () => {
      if (!testing) reconnect()
    }
    const offline = () => {
      if (!testing) {
        reset()
        retryLater()
      }
    }
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    void get<Snapshot>(key)
      .catch(() => undefined)
      .then((stored) => {
        if (stopped) return
        if (
          stored &&
          stored.id === room &&
          (!initial || (stored.seq <= initial.seq && initial.seq - stored.seq <= 512))
        ) {
          data = stored
          established = true
          setSnapshot(stored)
        }
        void connect()
      })
    return () => {
      stopped = true
      reset()
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])
  useEffect(() => {
    if (status !== 'Live') return
    let cancelled = false
    async function sync() {
      try {
        const [chat, board, wrap, mine] = await Promise.all([
          request<{ messages: Chat[] }>(path + '/chat'),
          request<{ leaderboard: Rank[] }>(path + '/leaderboard'),
          request<{ summaries: Summary[] }>(path + '/summaries'),
          session
            ? request<{ predictions: PickRow[] }>(
                path + '/predictions?season=current&questions=all',
                undefined,
                session,
              )
            : Promise.resolve({ predictions: [] }),
        ])
        if (cancelled) return
        setMessages((old) => old.reduce(mergeChat, chat.messages))
        setLeaders(board.leaderboard)
        setSummaries(wrap.summaries)
        setHistory({ owner: session?.user.id, rows: mine.predictions })
        setSyncError('')
      } catch (e) {
        if (!cancelled) setSyncError(explain(e))
      }
    }
    void sync()
    return () => {
      cancelled = true
    }
  }, [status, revision, session])
  return {
    snapshot,
    previous,
    metrics,
    settlement,
    status,
    missed,
    messages,
    reactions,
    setReactions,
    picks: session && history?.owner === session.user.id ? history.rows : [],
    recordPick: (owner: string, row: PickRow) =>
      setHistory((h) => ({
        owner,
        rows: [
          row,
          ...(h?.owner === owner ? h.rows : []).filter(
            (p) =>
              p.cycle !== row.cycle ||
              p.innings !== row.innings ||
              p.over !== row.over ||
              p.question !== row.question,
          ),
        ],
      })),
    leaders,
    summaries,
    syncError,
    setMessages,
    retry: retry.current,
    refresh: () => refresh((n) => n + 1),
    dismiss: () => setMissed([]),
  }
}
