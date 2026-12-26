import { matchLabel } from '../shared/cricket.ts'
import { markets, displayPick, type Prediction as Pick } from '../shared/predictions.ts'
import { Rewards } from './Rewards.tsx'
import { News } from './News.tsx'
import { Profile, Coin, Portrait, useProfile } from './Profile.tsx'
import { Broadcast, OnAir, TournamentBoard, RegionalHome, type Channel } from './Tournaments.tsx'
import { Footer } from './Footer.tsx'
import { Predictions, same } from './Predictions.tsx'
import { FanChat } from './FanChat.tsx'
import type { ChatAction, Reaction, FanActivity } from '../shared/fans.ts'
import { Home, useLeague } from './Home.tsx'
import { Squad, LeagueBoard } from './League.tsx'
import { GoogleSignIn, disableGoogleAutoSelect } from './GoogleSignIn.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Icons } from './icons.tsx'
import { Hero, Icon, Timeline, Recap, Feed, title } from './score.tsx'
import { Ask } from './Ask.tsx'
import { Failure, request, mergeReactions, mergeChat, explain, useLive, type Session } from './live.ts'
import {
  overs,
  score,
  teamsFor,
  gameForCycle,
  type Ball,
  type Chat,
  type Summary,
} from '../shared/cricket.ts'
import './reference.css'
import './style.css'
import './league.css'
import './home.css'
import './scorecard.css'
import './fan-chat.css'
import './ask.css'
import './predictions.css'
import './tournaments.css'
import './fan-zone.css'
import './rewards.css'
import { ResultCard } from './ResultCard.tsx'
import { Connection } from './Connection.tsx'
import { enabled, Optional } from './options.ts'
import './release.css'
import { Card } from './Scorecard.tsx'

if ('serviceWorker' in navigator && import.meta.env.PROD)
  void navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline shell unavailable'))
const names = {
  squad: 'Team squad',
  card: 'Scorecard',
  leaders: 'Leaderboard',
  chat: 'Fan chat',
  about: 'Connection',
  auth: 'Fan account',
  timeline: 'While you were away',
  result: 'Match result',
}
type Sheet = keyof typeof names

type Intent = ChatAction | { action: 'pick'; pick: Pick } | { action: 'push' }
function App({ room, initial, schedule, offset, offlineId }: Channel) {
  const matchId = offlineId ?? (schedule && room === 'demo' ? 'bpl' : room)
  const path = '/matches/' + matchId
  const [session, login] = useState<Session | undefined>(
    () => JSON.parse(sessionStorage.getItem('fan') ?? 'null') ?? undefined,
  )
  const live = useLive(session, matchId, initial),
    { snapshot: s, status, leaders, messages } = live
  const startCycle = s ? s.cycle - (s.rsc ?? s.bpl ?? 0) + 1 : 0
  const picks = live.picks.filter((p) => p.cycle >= startCycle)
  const summaries = live.summaries
  const missed = live.missed.filter((p) => p.cycle === s?.cycle)
  const [expired, expire] = useState<number>()
  useEffect(() => {
    if (status !== 'Live' || !s?.exhibition) return
    const timer = setTimeout(() => expire(s.seq), 5500)
    return () => clearTimeout(timer)
  }, [s?.seq, s?.exhibition, status])
  const stale = !!s && expired === s.seq && status === 'Live'
  const online = status === 'Live' && !stale
  const displayStatus = stale ? 'Stale' : status
  const current = useRef(s)
  current.current = s
  const leagueData = useLeague(s?.bpl, !!s?.result, online, startCycle)
  function squad(id: number) {
    setBoard(id)
    show('squad')
  }
  const [board, setBoard] = useState<number | 'fans'>()
  const [fixtures, showFixtures] = useState(false)
  function leaderboard(team?: number | 'fans', list = false) {
    showFixtures(list)
    setBoard(team)
    show('leaders')
  }
  const [sheet, open] = useState<Sheet>(),
    [signup, register] = useState(false),
    [visiblePassword, revealPassword] = useState(false),
    [selection, pick] = useState<Pick>()
  const account = useProfile(
    session,
    [
      room,
      s?.cycle,
      live.settlement,
      picks.length,
      picks[0]?.status,
      picks[1]?.status,
      sheet === 'auth',
      online,
    ].join('-'),
  )
  const [preferences, setPreferences] = useState<{ userId?: string; data: FanActivity }>()
  const [chatError, chatFailed] = useState('')
  const [retryChat, reloadChat] = useState(0)
  const { setReactions } = live
  const activity = preferences?.userId === session?.user.id ? preferences?.data : undefined
  const [result, pinResult] = useState<Ball>()
  async function openResult(ball?: Ball) {
    const seq = (s?.balls[0]?.seq ?? 1) - 1
    try {
      const last =
        ball ??
        (await request<{ balls: Ball[] }>(path + '/balls?since=' + (seq - 1) + '&through=' + seq))
          .balls[0]
      if (!last?.score.first || !last.score.result) throw Error()
      if (enabled('sharing')) {
        pinResult(last)
        show('result')
      } else review([last], 'Previous result', last.score.result, true)
    } catch {
      warn('Previous result unavailable. Reconnect and try again.')
    }
  }
  const pinnedReview = useRef(false)
  const [timeline, replay] = useState<{ title: string; balls: Ball[]; info: string }>()
  const [draft, write] = useState(''),
    [notice, warn] = useState(''),
    [busy, wait] = useState(false),
    [pending, optimistic] = useState<Chat>()
  const [scoreAbove, pinScore] = useState(false)
  const [reading, read] = useState(false),
    [cooldown, cool] = useState(0),
    [subscribed, subscribe] = useState(false),
    [pushKey, key] = useState('')
  useEffect(() => {
    if (sheet !== 'chat' || !online || busy) return
    let active = true
    chatFailed('')
    void request<FanActivity>(path + '/chat/activity', undefined, session)
      .then((data) => {
        if (!active) return
        setPreferences({ userId: session?.user.id, data })
        setReactions((old) => mergeReactions(old, data.reactions))
      })
      .catch((e) => {
        if (active) chatFailed(explain(e))
      })
    return () => {
      active = false
    }
  }, [sheet, online, session, busy, s?.cycle, retryChat, setReactions])
  const dialog = useRef<HTMLDialogElement>(null),
    intent = useRef<Intent | null>(null),
    connected = useRef(online)
  connected.current = online
  useEffect(() => {
    const scroll = () => read((document.querySelector('.feed')?.getBoundingClientRect().top ?? 1) < 0)
    scroll()
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  useEffect(() => {
    const d = dialog.current
    if (sheet && d) {
      if (!d.open) d.showModal()
      d.scrollTop = 0
      d.querySelector<HTMLElement>(':scope > .between .x')?.focus()
    } else d?.close()
  }, [sheet])
  useEffect(() => {
    if (cooldown > 0) {
      const t = setTimeout(() => cool(cooldown - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [cooldown])
  useEffect(() => {
    if (!online || !window.PushManager || !('serviceWorker' in navigator)) return
    void request<{ key: string | null }>(path + '/push')
      .then((r) => key(r.key ?? ''))
      .catch(() => {})
    void navigator.serviceWorker
      .getRegistration()
      .then((r) => r?.pushManager.getSubscription())
      .then((s) => subscribe(!!s))
      .catch(() => {})
  }, [online, sheet])
  function show(name?: Sheet) {
    warn('')
    register(false)
    revealPassword(false)
    open(name)
    intent.current = null
  }
  useEffect(() => {
    pick(undefined)
    if (!pinnedReview.current) {
      replay(undefined)
      open((old) => (old === 'timeline' ? undefined : old))
    }
    warn('')
  }, [s?.cycle])
  function store(v?: Session) {
    login(v)
    if (v) sessionStorage.setItem('fan', JSON.stringify(v))
    else {
      sessionStorage.removeItem('fan')
      sessionStorage.removeItem('reward-progress')
    }
  }
  function needs(i: Intent) {
    intent.current = i
    open('auth')
    register(false)
  }
  function review(balls: Ball[], title: string, info: string, pinned = false) {
    if (!balls.length) return
    pinnedReview.current = pinned
    replay({ balls, title, info })
    show('timeline')
  }
  async function highlights(v: Summary, ids: number[]) {
    try {
      const values = s!.balls.filter((b) => ids.includes(b.seq))
      const balls =
        values.length === ids.length
          ? values
          : (
              await request<{ balls: Ball[] }>(
                path + '/balls?since=' + (Math.min(...ids) - 1) + '&through=' + Math.max(...ids),
              )
            ).balls.filter((b) => ids.includes(b.seq))
      if (
        current.current?.id !== s?.id ||
        balls.length !== ids.length ||
        balls.some((b) => b.cycle !== v.cycle || b.innings !== v.innings)
      )
        return
      review(
        balls,
        'Innings highlights',
        matchLabel(balls[0].score) + ' · ' + (balls[0]?.battingTeam ?? 'Highlights'),
        true,
      )
    } catch {
      warn('Connect to view archived deliveries.')
    }
  }
  async function act(i: Intent, account = session) {
    if (!account) {
      needs(i)
      return
    }
    if (!connected.current) {
      warn('Reconnect before submitting.')
      return
    }
    if (i.action === 'pick' && !same(i.pick, current.current?.nextPrediction ?? null)) {
      pick(undefined)
      warn('The prediction window changed. Choose again for the new target.')
      return
    }
    wait(true)
    warn('')
    try {
      if (i.action === 'pick') {
        await request(path + '/predictions', i.pick, account)
        if (s?.cycle !== current.current?.cycle) {
          live.refresh()
          return
        }
        live.recordPick(account.user.id, { ...i.pick, points: null, actual: null, status: 'picked' })
        live.refresh()
        pick(undefined)
      } else if (i.action === 'badge') {
        await request(path + '/chat/badge', { team: i.team }, account)
        setPreferences({
          userId: account.user.id,
          data: { team: i.team, reactions: activity?.reactions ?? [] },
        })
      } else if (i.action === 'react') {
        const { reaction } = await request<{ reaction: Reaction }>(
          path + '/chat/reactions',
          { target: i.target, emoji: i.emoji },
          account,
        )
        setReactions((old) => mergeReactions(old, [reaction]))
        setPreferences({
          userId: account.user.id,
          data: {
            team: activity?.team ?? null,
            reactions: [
              ...(activity?.reactions ?? []).filter((r) => r.target !== reaction.target),
              { ...reaction, mine: i.emoji },
            ],
          },
        })
      } else if (i.action === 'chat') {
        const m = {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          userId: account.user.id,
          name: account.user.name,
          text: i.text,
          team: activity?.team ?? undefined,
        }
        optimistic(m)
        const sent = await request<{ message: Chat }>(
          path + '/chat',
          { id: m.id, text: m.text },
          account,
        )
        live.setMessages((ms) => mergeChat(ms, sent.message))
        write('')
      } else {
        const reg = await navigator.serviceWorker.getRegistration()
        if (!reg) throw new Failure('Open the installed production app to enable alerts.', 400)
        const sub = await reg.pushManager.getSubscription()
        if (sub) {
          await request(path + '/push', { endpoint: sub.endpoint }, account, 'DELETE')
          await sub.unsubscribe()
          subscribe(false)
        } else {
          const pending = reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: pushKey,
          })
          const timeout = AbortSignal.timeout(60000)
          const next = await Promise.race([
            pending,
            new Promise<never>((_, reject) => {
              timeout.onabort = () => {
                void pending.then((sub) => sub.unsubscribe()).catch(() => {})
                reject(new Failure('The browser push service timed out. Please retry later.', 503))
              }
            }),
          ]).finally(() => {
            timeout.onabort = null
          })
          try {
            await request(path + '/push', next.toJSON(), account)
            subscribe(true)
          } catch (e) {
            await next.unsubscribe()
            throw e
          }
        }
      }
    } catch (e) {
      if (i.action === 'pick' && e instanceof Failure && e.status === 409) {
        pick(undefined)
        live.refresh()
        live.retry()
      }
      if (e instanceof Failure && e.status === 401) {
        store()
        needs(i)
      }
      if (e instanceof Failure && e.retryAfter) cool(e.retryAfter)
      warn(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Notifications blocked in browser settings.'
          : explain(e),
      )
    } finally {
      wait(false)
      optimistic(undefined)
    }
  }
  async function completeSignIn(account: Session) {
    store(account)
    const task = intent.current
    show(task?.action === 'push' ? 'about' : task && task.action !== 'pick' ? 'chat' : undefined)
    if (task) await act(task, account)
  }
  async function sign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    warn('')
    const data = Object.fromEntries(new FormData(e.currentTarget))
    try {
      const account = await request<Session>('/auth/' + (signup ? 'signup' : 'login'), data)
      await completeSignIn(account)
    } catch (e) {
      warn(explain(e))
    } finally {
      wait(false)
    }
  }
  function go(id: string) {
    if (id === 'top') {
      window.scrollTo({ top: 0 })
      return
    }
    const section = document.getElementById(id)
    const mobilePick = id === 'pick' && window.matchMedia('(max-width: 800px)').matches
    const anchor = mobilePick ? (section?.querySelector('.pick-action') ?? section) : section
    anchor?.scrollIntoView({
      block:
        id === 'pick' && window.matchMedia('(max-width: 800px)').matches
          ? 'end'
          : id === 'news' || id === 'ask'
            ? 'start'
            : 'center',
    })
    if (id === 'ask' || id === 'news') {
      section?.focus({ preventScroll: true })
      return
    }
    const first = section?.querySelector<HTMLElement>(
      id === 'pick'
        ? '.picks button:not(:disabled),.pick-action button:not(:disabled)'
        : 'input,button:not(:disabled)',
    )
    const destination = first ?? section
    destination?.focus({ preventScroll: true })
  }
  const hasMatch = !!s
  useEffect(() => {
    if (!hasMatch) return
    const score = document.querySelector('.live-total .score')
    if (!score) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        pinScore(entry.boundingClientRect.top < 0 && entry.intersectionRatio < 0.95)
      },
      { threshold: [0, 0.95, 1] },
    )
    observer.observe(score)
    return () => observer.disconnect()
  }, [hasMatch])
  useEffect(() => {
    if (hasMatch && ['#ask', '#news', '#pick'].includes(location.hash)) go(location.hash.slice(1))
  }, [hasMatch])
  if (!s)
    return (
      <main className="page loading">
        <h2>Krikbuzz Live</h2>
        <div className="skeleton" />
        <p role="status" aria-atomic="true">
          {status === 'Offline'
            ? 'Offline. Visit once online to save a scorecard.'
            : status + ' to the match…'}
        </p>
        <button className="textbtn" onClick={() => live.retry()}>
          Retry connection
        </button>
      </main>
    )
  const latest = s.balls.at(-1)
  const error = notice && <p role="alert">{notice}</p>
  const matchCentre = (
    <>
      <Predictions
        scheduled={!!schedule}
        s={s}
        online={online}
        busy={busy}
        picks={picks}
        selection={selection}
        select={(v) => {
          pick(v)
          warn('')
        }}
        submit={(v) => void act({ action: 'pick', pick: v })}
        loggedIn={!!session}
        board={() => leaderboard('fans')}
        login={() => show('auth')}
        error={!sheet ? notice : ''}
      >
        <Hero
          s={s}
          status={displayStatus}
          squad={squad}
          card={() => show('card')}
          predict={() => go('pick')}
        />
      </Predictions>
      <Recap
        balls={missed}
        open={() => review(missed, 'While you were away', 'Tap any delivery to review its score.')}
        dismiss={live.dismiss}
      />
    </>
  )
  const preview = (
    <button className="preview" aria-label="Connection details" onClick={() => show('about')}>
      <Icon name="signal" />
      {displayStatus}
    </button>
  )
  return (
    <>
      <Icons />
      <header>
        <div className="page top">
          <div className="brand">
            <img className="mark" alt="" src="/mark.svg" />
            <strong>Krikbuzz</strong>
            <small>LIVE</small>
          </div>
          <nav className="nav" aria-label="Main">
            <button className="active" onClick={() => go('top')}>
              Match centre
            </button>
            <button onClick={() => show('card')}>Scorecard</button>
            <button className="predict-nav" onClick={() => go('pick')}>
              Predict
            </button>
            <button onClick={() => leaderboard()}>Leaderboard</button>
            <button onClick={() => show('chat')}>Fan chat</button>
            <button className="news-nav" onClick={() => go('news')}>
              News
            </button>
            <button className="ask-nav" aria-label="Match AI" onClick={() => go('ask')}>
              <Icon name="spark" />
              <span>
                <span>Match </span>AI
              </span>
            </button>
          </nav>
          <div className="profile row">
            {preview}
            <button
              className="account"
              aria-label={session ? 'Account ' + (account.data?.name ?? session.user.name) : undefined}
              onClick={() => show('auth')}
            >
              {session ? (
                <>
                  <span className="avatar" aria-hidden="true">
                    <Portrait
                      name={account.data?.name ?? session.user.name}
                      avatar={account.data?.avatar}
                    />
                  </span>
                  {account.data && (
                    <span className="token-count" key={account.data.totals.tokens} title="Krik tokens">
                      <Coin />
                      {account.data.totals.tokens}
                    </span>
                  )}
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <span className="sr" aria-live="polite" aria-atomic="true">
          {latest &&
            teamsFor(s.bpl, s.playoffs, s.rsc)[s.innings - 1] +
              ' ' +
              score(s) +
              ' · ' +
              overs(s.legalBalls) +
              ' · ' +
              title(latest)}
        </span>
        {(scoreAbove || reading) && (
          <div className="ticker">
            <button onClick={() => go('top')}>
              {teamsFor(s.bpl, s.playoffs, s.rsc)[s.innings - 1]} · {score(s)} ({overs(s.legalBalls)}) ·{' '}
              {status} ↑
            </button>
          </div>
        )}
        {!online && (
          <div className="between pause">
            <span>
              {displayStatus} · Last updated{' '}
              {latest ? new Date(latest.timestamp).toLocaleTimeString() : '—'}
            </span>
            <button className="textbtn" onClick={() => live.retry()}>
              Reconnect now
            </button>
          </div>
        )}
        {live.syncError && (
          <div className="between pause">
            {live.syncError}
            <button
              className="textbtn"
              onClick={() => (session && live.syncError.includes('sign in') ? store() : live.refresh())}
            >
              Retry
            </button>
          </div>
        )}
        {s.exhibition && (
          <div className="row">
            <a className="textbtn" href="/">
              Watch BPL & Rising Star Cup
            </a>
          </div>
        )}
        {schedule && (
          <OnAir schedule={schedule} offset={offset} online={online} board={() => leaderboard()} />
        )}
        {(s.result || live.previous || (s.balls[0]?.seq ?? 0) > 1) && (
          <div className="new-fixture" role="status">
            {s.result ??
              (live.previous
                ? 'New match · ' + teamsFor(s.bpl, s.playoffs, s.rsc).join(' vs ')
                : 'Match archive')}
            <button
              className="textbtn"
              onClick={() => void openResult(s.result ? latest : live.previous)}
            >
              {s.result ? 'View result' : 'Previous result'}
            </button>
          </div>
        )}
        {s.exhibition ? (
          <section aria-label="Live demo">
            <h2>Simulated demo · 5 overs per side</h2>
            <p className="note">Fast play · A delivery about every 2–3 seconds while running.</p>
            {matchCentre}
          </section>
        ) : s.rsc ? (
          <RegionalHome
            s={s}
            schedule={schedule}
            board={(list) => leaderboard(undefined, list)}
            open={squad}
          >
            {matchCentre}
          </RegionalHome>
        ) : (
          <Home
            game={s.bpl ?? 0}
            open={squad}
            online={online}
            data={leagueData}
            board={() => leaderboard()}
          >
            {matchCentre}
          </Home>
        )}

        <div className="layout">
          <Feed key={s.cycle} s={s} reading={reading} />
          <Ask
            key={session?.user.id ?? 'guest'}
            s={s}
            session={session}
            online={online}
            show={(v) =>
              review(v.balls, 'Supporting deliveries', v.answer + ' · Through #' + v.asOfSeq, true)
            }
          />
        </div>
        <News active={room} />
      </main>
      <Footer
        columns={[
          {
            title: 'Match',
            links: [
              { label: 'Match centre', action: () => go('top') },
              { label: 'View scorecard', action: () => show('card') },
            ],
          },
          {
            title: 'Tournaments',
            links: [
              { label: 'Tournament news', action: () => go('news') },
              { label: 'League table', action: () => leaderboard() },
              { label: 'Fan rankings', action: () => leaderboard('fans') },
            ],
          },
          {
            title: 'Play',
            links: [
              { label: 'Predictions', action: () => go('pick') },
              { label: 'Join the chat', action: () => show('chat') },
            ],
          },
          {
            title: 'Explore',
            links: [
              { label: 'Ask the match', action: () => go('ask') },
              { label: 'My account', action: () => show('auth') },
            ],
          },
        ]}
      />
      <nav className="mobile bottombar" aria-label="Match navigation">
        {[
          ['signal', 'Live', 'top'],
          ['list', 'Scorecard', 'card'],
          ['predict', 'Predict', 'pick'],
          ['chat', 'Chat', 'chat'],
          ['spark', 'Ask', 'ask'],
        ].map(([icon, name, id]) => (
          <button
            key={id}
            className={id === 'top' ? 'active' : ''}
            onClick={() => (id === 'card' || id === 'chat' ? show(id) : go(id))}
          >
            <Icon name={icon} />
            {name}
          </button>
        ))}
      </nav>
      {session && (
        <Rewards key={session.user.id} user={session.user.id} profile={account.data} paused={!!sheet} />
      )}
      <dialog
        className={
          sheet === 'chat'
            ? 'fan-dialog'
            : sheet === 'card'
              ? 'sc-dialog'
              : sheet === 'leaders'
                ? 'rank-dialog'
                : sheet === 'squad'
                  ? 'league-dialog'
                  : sheet === 'auth' && !session
                    ? 'auth-dialog'
                    : sheet === 'auth'
                      ? 'profile-dialog'
                      : undefined
        }
        ref={dialog}
        aria-labelledby="modalTitle"
        onCancel={() => show()}
      >
        <div className="between">
          <h2 id="modalTitle">
            {sheet === 'auth' && !session
              ? signup
                ? 'Join Krikbuzz'
                : 'Welcome back'
              : sheet === 'timeline'
                ? timeline?.title
                : sheet && names[sheet]}
          </h2>
          {sheet === 'card' && (
            <div className="sc-jump">
              {['Batting', 'Bowling'].map((label) => (
                <button
                  key={label}
                  onClick={() => {
                    const table = document.getElementById(label.toLowerCase() + '-stats')
                    table?.focus({ preventScroll: true })
                    table?.scrollIntoView({ block: 'start' })
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <button className="x" aria-label="Close" onClick={() => show()}>
            <Icon name="close" />
          </button>
        </div>
        <div id="dialogBody">
          {sheet === 'result' && result && (
            <Optional label="Result preview">
              <ResultCard ball={result} />
            </Optional>
          )}
          {sheet === 'timeline' && timeline && (
            <>
              <p className="note">{timeline.info}</p>
              <Timeline balls={timeline.balls} />
              <small>
                {status} · {matchLabel(s)} · {teamsFor(s.bpl, s.playoffs, s.rsc)[s.innings - 1]}{' '}
                {score(s)} ({overs(s.legalBalls)})
              </small>
            </>
          )}
          {sheet === 'squad' && typeof board === 'number' && <Squad id={board} />}
          {sheet === 'card' && (
            <Card
              review={(ids) =>
                review(
                  s.balls.filter((b) => ids.includes(b.seq)),
                  'Over details',
                  matchLabel(s),
                )
              }
              key={s.cycle}
              status={displayStatus}
              s={s}
              summaries={summaries}
              show={highlights}
            />
          )}
          {sheet === 'about' && (
            <>
              <p className="note">
                {status} · Delivery #{s.seq} · {matchLabel(s)}
              </p>
              <p>
                Disconnect this tab for ten seconds. Other fans keep watching. Rejoin to replay every
                missed delivery.
              </p>
              <button
                className="textbtn"
                onClick={() => {
                  live.retry(online)
                  show()
                  go('top')
                }}
              >
                {online ? 'Test reconnect' : 'Reconnect now'}
              </button>
              {enabled('diagnostics') && (
                <Optional label="Timing">
                  <Connection live={live} />
                </Optional>
              )}
              <h3>Wicket alerts</h3>
              {pushKey ? (
                <button
                  className="textbtn"
                  disabled={!online || busy}
                  onClick={() => act({ action: 'push' })}
                >
                  {busy ? 'Updating alerts…' : subscribed ? 'Disable alerts' : 'Enable alerts'}
                </button>
              ) : (
                <p className="note">Notifications unavailable on this browser or server.</p>
              )}
            </>
          )}
          {sheet === 'auth' &&
            (session ? (
              <Profile
                account={account}
                session={session}
                save={store}
                predict={() => {
                  show()
                  go('pick')
                }}
                signOut={() => {
                  disableGoogleAutoSelect()
                  store()
                  show()
                }}
              />
            ) : (
              <form className="login" onSubmit={sign}>
                <p className="auth-intro">
                  {signup
                    ? 'Create your fan account to predict overs and join the conversation.'
                    : 'Sign in to make your next pick and join the fan chat.'}
                </p>
                <GoogleSignIn online={online} onSuccess={completeSignIn} />
                {signup && (
                  <label>
                    Display name
                    <input
                      name="name"
                      placeholder="Your name in fan chat"
                      autoComplete="nickname"
                      maxLength={40}
                      required
                    />
                  </label>
                )}
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type={visiblePassword ? 'text' : 'password'}
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    placeholder={signup ? 'At least 8 characters' : 'Enter your password'}
                    minLength={8}
                    required
                  />
                </label>
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={visiblePassword}
                  onClick={() => revealPassword(!visiblePassword)}
                >
                  {visiblePassword ? 'Hide password' : 'Show password'}
                </button>
                <button className="action" disabled={!online || busy}>
                  {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
                </button>
                <button
                  type="button"
                  className="textbtn"
                  onClick={() => {
                    revealPassword(false)
                    register(!signup)
                    warn('')
                  }}
                >
                  {signup ? 'Already registered? Sign in' : 'Create an account'}
                </button>
              </form>
            ))}
          {sheet === 'leaders' && (
            <TournamentBoard
              key={startCycle}
              s={s}
              schedule={schedule}
              fans={board === 'fans'}
              fixtures={fixtures}
              bpl={(children) => (
                <LeagueBoard snapshot={s} online={online} {...leagueData} initial={board}>
                  {children}
                </LeagueBoard>
              )}
            >
              <p className="note">
                Official runs picks only · All seasons · Exact +10, adjacent +3 · Ties by fan ID
              </p>
              {!leaders.length && <p>No picks yet. Be first to predict an over.</p>}
              {leaders.map((p) => (
                <div className="evidence between" key={p.id}>
                  <span>
                    #{p.rank} · {p.name}
                    {p.id === session?.user.id ? ' · You' : ''}
                  </span>
                  <b>{p.points} pts</b>
                </div>
              ))}
              {!!picks.length && (
                <>
                  <h3>Recent season predictions</h3>
                  {picks.slice(0, 20).map((p) => (
                    <div
                      className="evidence between"
                      key={p.cycle + '-' + p.innings + '-' + p.over + '-' + p.question}
                    >
                      <span>
                        #{gameForCycle(s, p.cycle) ?? '–'} ·{' '}
                        {
                          teamsFor(
                            gameForCycle(s, p.cycle),
                            s.playoffs,
                            s.rsc ? gameForCycle(s, p.cycle) : undefined,
                          )[p.innings - 1]
                        }{' '}
                        · Over {p.over}
                        <br />
                        {markets[p.question].label} · {displayPick(p.bucket)} · {p.status}{' '}
                        {p.actual && '· Actual ' + displayPick(p.actual)}
                      </span>
                      <b>
                        {p.points === null
                          ? '—'
                          : '+' + p.points + (p.question === 'runs' ? ' pts' : ' XP')}
                      </b>
                    </div>
                  ))}
                </>
              )}
            </TournamentBoard>
          )}
          {sheet === 'chat' && (
            <FanChat
              s={s}
              status={status}
              messages={pending ? mergeChat(messages, pending) : messages}
              pending={pending?.id}
              userId={session?.user.id}
              activity={activity}
              reactions={live.reactions}
              draft={draft}
              write={write}
              act={act}
              busy={busy}
              cooldown={cooldown}
              notice={notice}
              syncError={chatError || live.syncError}
              retry={() => {
                reloadChat((n) => n + 1)
                live.refresh()
              }}
            />
          )}
          {sheet && sheet !== 'chat' && error}
        </div>
        {sheet !== 'chat' && sheet !== 'auth' && (
          <button
            className="action"
            onClick={() => {
              show()
              go('top')
            }}
          >
            Back to live
          </button>
        )}
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  new URLSearchParams(location.search).get('matchId') === 'demo' ? (
    <App room="demo" offset={0} />
  ) : (
    <Broadcast>
      {(c) => <App key={c.offlineId ?? (c.schedule && c.room === 'demo' ? 'bpl' : c.room)} {...c} />}
    </Broadcast>
  ),
)
