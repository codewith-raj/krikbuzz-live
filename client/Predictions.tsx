import {
  markets,
  questionIds,
  displayPick as range,
  type Question,
  type Prediction as RunPick,
} from '../shared/predictions.ts'
import { sidesFor } from '../shared/cricket.ts'
import { rscStage, rscFinal } from '../shared/rsc.ts'
import { request } from './live.ts'
import { useEffect, useState, type ReactNode } from 'react'
import { finalGame, stage } from '../shared/bpl.ts'
import { gameForCycle, type Snapshot, type Target, type PickRow } from '../shared/cricket.ts'
import { Crest } from './League.tsx'
import { Icon } from './score.tsx'

type Props = {
  children: ReactNode
  s: Snapshot
  picks: PickRow[]
  loggedIn: boolean
  online: boolean
  scheduled: boolean
  busy: boolean
  selection?: RunPick
  select: (p: RunPick) => void
  submit: (p: RunPick) => void
  login: () => void
  board: () => void
  error: string
}
export function same(p: Target, t: Target | null) {
  return t && t.cycle === p.cycle && t.innings === p.innings && t.over === p.over
}
type LockWindow = { target: Target; closesAt: number; now: number; pausing: boolean }
function useLockClock(room: string, active: boolean, target: Target | null, revision: number) {
  const key = active && target ? [room, target.cycle, target.innings, target.over].join('/') : ''
  const [clock, set] = useState<{ key: string; left: number; pausing: boolean; closed?: boolean }>()
  useEffect(() => {
    if (!key) {
      set(undefined)
      return
    }
    let disposed = false
    let timer: number, retry: number
    let version = 0
    async function sync() {
      const run = ++version
      clearTimeout(retry)
      const started = performance.now()
      try {
        const windowData = await request<LockWindow | null>('/matches/' + room + '/prediction-window')
        if (disposed || version !== run) return
        if (!windowData || !same(windowData.target, target)) {
          clearTimeout(timer)
          set({ key, left: 0, pausing: false, closed: true })
          return
        }
        clearTimeout(timer)
        const { closesAt, now, pausing } = windowData
        // Estimate response transit time and use a monotonic clock between syncs.
        const end = (started + performance.now()) / 2 + closesAt - now
        function tick() {
          const delta = end - performance.now()
          const left = Math.max(0, Math.ceil(delta / 1000))
          set({ key, left, pausing })
          if (!left) retry = window.setTimeout(sync, 750)
          if (left) timer = window.setTimeout(tick, delta - (left - 1) * 1000 + 5)
        }
        tick()
      } catch {
        if (!disposed && version === run) retry = window.setTimeout(sync, 2000)
      }
    }
    const wake = () => {
      if (!document.hidden) void sync()
    }
    void sync()
    document.addEventListener('visibilitychange', wake)
    return () => {
      disposed = true
      clearTimeout(retry)
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [room, key, revision])
  return clock?.key === key ? clock : undefined
}
function LockClock({
  left,
  pausing,
  estimate,
}: {
  left: number
  pausing: boolean
  estimate?: boolean
}) {
  const time = [Math.floor(left / 60), left % 60].map((n) => String(n).padStart(2, '0')).join(':')
  return (
    <div className="pick-clock" data-urgent={left <= 3 && !estimate}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <circle cx="12" cy="14" r="8" />
        <path d="M12 14V9M9 2h6M12 2v4M18 8l2-2" />
      </svg>
      <div>
        {estimate
          ? 'Est. lock'
          : left
            ? pausing
              ? 'Pauses in'
              : 'Locks in'
            : pausing
              ? 'Paused'
              : 'Locked'}
        <time role="timer" aria-label="Prediction countdown">
          {time}
        </time>
      </div>
    </div>
  )
}

const perPage = 4
function History({
  s,
  picks,
  loggedIn,
  board,
  login,
}: Pick<Props, 's' | 'picks' | 'loggedIn' | 'board' | 'login'>) {
  const [current, filter] = useState(false)
  const [page, jump] = useState(0)
  const filtered = current ? picks.filter((p) => p.cycle === s.cycle) : picks
  const settled = picks.filter((p) => p.status === 'settled')
  const points = settled.reduce((n, p) => n + (p.question === 'runs' ? (p.points ?? 0) : 0), 0)
  const xp = settled.reduce((n, p) => n + (p.question === 'runs' ? 0 : (p.points ?? 0)), 0)
  const exact = settled.filter((p) => p.points === 10).length
  const latest = picks.find((p) => p.status !== 'picked')
  const start = page * perPage
  return (
    <aside className="pick-history" aria-label="My predictions">
      <div className="history-summary">
        <div className="between">
          <h3>Prediction history</h3>
          <button className="textbtn" onClick={board}>
            View ranks <Icon name="next" />
          </button>
        </div>
        <dl className="pick-stats">
          <div>
            <dt>Official pts</dt>
            <dd>{loggedIn ? points : '—'}</dd>
          </div>
          <div>
            <dt>Settled</dt>
            <dd>{loggedIn ? settled.length : '—'}</dd>
          </div>
          <div>
            <dt>Exact picks</dt>
            <dd>{loggedIn ? exact : '—'}</dd>
          </div>
        </dl>
        {loggedIn && <p className="bonus-summary">Optional challenges · {xp} XP</p>}
      </div>
      {!loggedIn ? (
        <div className="pick-intro">
          <Icon name="predict" />

          <p>Sign in to earn points and one Krik token for every exact pick.</p>
          <button onClick={login}>
            Sign in to predict <Icon name="next" />
          </button>
        </div>
      ) : (
        <div className="history-results">
          <div className="pick-filter">
            {['Season', 'This match'].map((label, i) => (
              <button
                key={label}
                aria-pressed={current === !!i}
                onClick={() => {
                  filter(!!i)
                  jump(0)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {!filtered.length ? (
            <p className="pick-placeholder">
              {current
                ? 'No picks for this match.'
                : 'Your first confirmed prediction will appear here.'}
            </p>
          ) : (
            <>
              <ol className="pick-log">
                {filtered.slice(start, start + perPage).map((p) => {
                  const game = gameForCycle(s, p.cycle)
                  const club = sidesFor(s, game)[p.innings - 1]
                  return (
                    <li
                      className={p === latest ? 'result' : ''}
                      key={[p.cycle, p.innings, p.over, p.question].join('-')}
                    >
                      <Crest name={club.name} />
                      <div>
                        <strong>
                          {club.code} · {game ? 'M' + game + ' · ' : ''}Over {p.over}
                        </strong>
                        <span>
                          {markets[p.question].label} · Pick {range(p.bucket)}
                          {p.actual
                            ? ' · Actual ' +
                              (p.question !== 'runs' || p.runs == null
                                ? range(p.actual)
                                : p.runs + (p.runs === 1 ? ' run' : ' runs'))
                            : ''}
                        </span>
                      </div>
                      <b data-state={p.status}>
                        {p.points == null
                          ? p.status
                          : '+' + p.points + (p.question === 'runs' ? ' pts' : ' XP')}
                        {p.status === 'settled' && p.actual === p.bucket && (
                          <small className="token-won">+1 token</small>
                        )}
                      </b>
                    </li>
                  )
                })}
              </ol>
              {filtered.length > perPage && (
                <div className="between pick-pages">
                  <button disabled={!page} onClick={() => jump(page - 1)}>
                    Newer
                  </button>
                  <small>
                    {start + 1}–{Math.min(start + perPage, filtered.length)} of {filtered.length}
                  </small>
                  <button disabled={start + perPage >= filtered.length} onClick={() => jump(page + 1)}>
                    Older
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  )
}
export function Predictions({
  children,
  s,
  picks,
  online,
  scheduled,
  busy,
  selection,
  select,
  submit,
  loggedIn,
  board,
  login,
  error,
}: Props) {
  const target = s.nextPrediction
  const [question, change] = useState<Question>('runs')
  const market = markets[question]
  const answered = picks.filter((p) => same(p, target))
  const saved = answered.find((p) => p.question === question)
  const remaining = questionIds.filter((q) => !answered.some((p) => p.question === q))
  const next =
    remaining.find((q) => questionIds.indexOf(q) > questionIds.indexOf(question)) ?? remaining[0]
  const chosen = selection?.question === question && same(selection, target) ? selection : undefined
  const clock = useLockClock(
    s.id,
    (scheduled || !!s.exhibition) && online,
    target,
    s.exhibition ? s.seq : 0,
  )
  const locked = clock?.closed
  const selectable = !!target && !saved && online && !busy && !locked
  const game = s.rsc ?? s.bpl
  const sides = sidesFor(s, game)
  const current = sides[s.innings - 1]
  const nextGame = target ? (gameForCycle(s, target.cycle) ?? game) : game
  const batting = target ? sidesFor(s, nextGame)[target.innings - 1] : undefined
  const ended = game === (s.rsc ? rscFinal : finalGame) && s.result
  const last = s.balls.at(-1)
  const legal = s.balls.filter(
    (b) => b.innings === s.innings && b.over === last?.over && b.legal,
  ).length
  return (
    <div className="predict">
      {children}
      <section
        id="pick"
        tabIndex={-1}
        className="pick-card"
        aria-label={s.exhibition ? 'Demo predictions' : s.rsc ? 'RSC predictions' : 'BPL predictions'}
      >
        <header className="pick-live">
          <div className="between">
            <h2>{s.exhibition ? 'Demo' : s.rsc ? 'RSC' : 'BPL'} predictions</h2>
            {clock && online ? (
              <LockClock {...clock} estimate={s.exhibition && !clock.closed} />
            ) : (
              <small>
                {online ? (s.result ? 'Final' : 'Live') : 'Paused'} ·{' '}
                {game && (s.rsc ? rscStage(game) : stage(game))}
                {game && ' · M' + game}
              </small>
            )}
          </div>
          <div className="between pick-pace">
            <span>
              {current.code} · Over {last?.over ?? 1} · {s.overRuns} {s.overRuns === 1 ? 'run' : 'runs'}
            </span>
            <div aria-label={legal + ' of 6 legal balls'}>
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} data-bowled={i < legal} />
              ))}
            </div>
            <span>{legal} / 6 balls</span>
          </div>
        </header>
        <div className="pick-entry panel">
          <div className="between">
            <h3>
              {target
                ? (nextGame && target.cycle > s.cycle
                    ? 'Match ' + nextGame + ' · '
                    : target.innings !== s.innings
                      ? 'Chase · '
                      : '') +
                  'Predict over ' +
                  target.over
                : ended
                  ? 'Season complete'
                  : 'Predictions closed'}
            </h3>
            <span className="tag" aria-live="polite">
              {!online ? 'PAUSED' : saved ? 'PICKED' : target && !locked ? 'OPEN' : 'LOCKED'}
            </span>
          </div>
          {target && batting ? (
            <>
              <div className="pick-types" role="group" aria-label="Prediction categories">
                {questionIds.map((q) => {
                  const done = answered.some((p) => p.question === q)
                  return (
                    <button
                      key={q}
                      aria-pressed={q === question}
                      disabled={busy}
                      onClick={() => change(q)}
                      data-done={done}
                      aria-label={markets[q].label + (done ? ', saved' : '')}
                    >
                      {done && <span aria-hidden="true">✓</span>}
                      {markets[q].label}
                    </button>
                  )
                })}
              </div>
              <p className="pick-question" aria-live="polite">
                <Crest name={batting.name} />
                <span>
                  <b>
                    {question === 'runs' ? 'Official pick' : 'Optional bonus'} · {batting.name} ·
                    Innings {target.innings}
                  </b>{' '}
                  · {market.prompt}
                </span>
              </p>
              <div className="picks" role="group" aria-label={market.prompt}>
                {market.options.map((bucket) => (
                  <button
                    key={bucket}
                    aria-pressed={(saved ?? chosen)?.bucket === bucket}
                    disabled={!selectable}
                    onClick={() => select({ ...target, question, bucket })}
                  >
                    {range(bucket)}
                    {(question === 'runs' || question === 'first') && <small>runs</small>}
                  </button>
                ))}
              </div>
              <div className="pick-action">
                {saved ? (
                  <>
                    <strong role="status">
                      Saved {answered.length}/{questionIds.length}
                    </strong>
                    {next && online && !locked && (
                      <button className="action" onClick={() => change(next)}>
                        Next question <Icon name="next" />
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    className="action"
                    disabled={!selectable || !chosen}
                    onClick={() => chosen && submit(chosen)}
                  >
                    {busy ? 'Saving…' : 'Confirm pick'} <Icon name="next" />
                  </button>
                )}
                {(!saved || !next || locked || !online) && (
                  <span>
                    {!online
                      ? 'Reconnect to predict'
                      : saved
                        ? 'Scores when the over ends'
                        : (loggedIn ? '' : 'Sign in to confirm · ') + 'Locks on the first delivery'}
                  </span>
                )}
              </div>
            </>
          ) : (
            <p>
              {ended
                ? 'Check your season points and final ranking.'
                : 'Picks reopen when the next playoff starts.'}
            </p>
          )}
          {saved && <small>Locks on the first delivery</small>}
          {error && <p role="alert">{error}</p>}
          <div className="pick-rules">
            {question === 'runs' ? (
              <>
                Exact <b>+10 pts &amp; 1 token</b> · Adjacent range +3 pts
              </>
            ) : (
              <>
                Exact <b>+10 XP &amp; 1 token</b> · No ranking points
              </>
            )}
          </div>
        </div>
      </section>
      <History key={s.cycle} s={s} picks={picks} loggedIn={loggedIn} login={login} board={board} />
    </div>
  )
}
