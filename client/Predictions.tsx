import { sidesFor } from '../shared/cricket.ts'
import { rscStage, rscFinal } from '../shared/rsc.ts'
import { useState } from 'react'
import { finalGame, stage } from '../shared/bpl.ts'
import {
  buckets,
  gameForCycle,
  overs,
  score,
  rate,
  needed,
  ballsLeft,
  type Snapshot,
  type Bucket,
  type Target,
  type PickRow,
} from '../shared/cricket.ts'
import { Crest } from './League.tsx'
import { Icon } from './score.tsx'

type RunPick = Target & { bucket: Bucket }
type Props = {
  s: Snapshot
  picks: PickRow[]
  loggedIn: boolean
  online: boolean
  busy: boolean
  selection?: RunPick
  select: (p: RunPick) => void
  submit: (p: RunPick) => void
  login: () => void
  board: () => void
  error: string
}
function same(p: Target, t: Target | null) {
  return t && t.cycle === p.cycle && t.innings === p.innings && t.over === p.over
}
const range = (b: Bucket) => b.replace('-', '–')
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
  const points = settled.reduce((n, p) => n + (p.points ?? 0), 0)
  const exact = settled.filter((p) => p.points === 10).length
  const latest = picks.find((p) => p.status !== 'picked')
  const start = page * perPage
  return (
    <aside className="pick-history" aria-label="My predictions">
      <div className="between">
        <h3>Prediction history</h3>
        <button className="textbtn" onClick={board}>
          View ranks <Icon name="next" />
        </button>
      </div>
      <dl className="pick-stats">
        <div>
          <dt>Season points</dt>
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
      {!loggedIn ? (
        <div className="pick-intro">
          <Icon name="predict" />
          <strong>Track your picks</strong>
          <p>Sign in to earn points and one Krik token for every exact pick.</p>
          <button onClick={login}>
            Sign in to predict <Icon name="next" />
          </button>
        </div>
      ) : (
        <>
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
                  const game = gameForCycle(s, p.cycle) ?? p.cycle
                  const club = sidesFor(s, game)[p.innings - 1]
                  return (
                    <li
                      className={p === latest ? 'result' : ''}
                      key={[p.cycle, p.innings, p.over].join('-')}
                    >
                      <Crest name={club.name} />
                      <div>
                        <strong>
                          {club.code} · M{game} · Over {p.over}
                        </strong>
                        <span>
                          Pick {range(p.bucket)}
                          {p.actual
                            ? ' · Actual ' +
                              (p.runs == null
                                ? range(p.actual)
                                : p.runs + (p.runs === 1 ? ' run' : ' runs'))
                            : ''}
                        </span>
                      </div>
                      <b data-state={p.status}>
                        {p.points == null ? p.status : '+' + p.points + ' pts'}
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
        </>
      )}
    </aside>
  )
}
export function Predictions({
  s,
  picks,
  online,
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
  const saved = picks.find((p) => same(p, target))
  const chosen = selection && same(selection, target) ? selection : undefined
  const selectable = !!target && !saved && online && !busy
  const game = s.rsc ?? s.bpl ?? s.cycle
  const sides = sidesFor(s, game)
  const current = sides[s.innings - 1]
  const opponent = sides[2 - s.innings]
  const nextGame = target ? (gameForCycle(s, target.cycle) ?? game) : game
  const batting = target ? sidesFor(s, nextGame)[target.innings - 1] : undefined
  const ended = game === (s.rsc ? rscFinal : finalGame) && s.result
  const last = s.balls.at(-1)
  const legal = s.balls.filter(
    (b) => b.innings === s.innings && b.over === last?.over && b.legal,
  ).length
  return (
    <section id="pick" className="predict" aria-label={s.rsc ? 'RSC predictions' : 'BPL predictions'}>
      <div className="pick-card">
        <header className="pick-live">
          <div className="between">
            <h2>{s.rsc ? 'RSC' : 'BPL'} predictions</h2>
            <small>
              {online ? (s.result ? 'Final' : 'Live') : 'Paused'} ·{' '}
              {s.rsc ? rscStage(game) : stage(game)} · M{game}
            </small>
          </div>
          <div className="pick-match">
            <div>
              <Crest name={current.name} />
              <b>{current.code}</b>
            </div>
            <div>
              <strong>{score(s)}</strong>
              <span>
                {overs(s.legalBalls)} ov · CRR {rate(s).toFixed(2)}
              </span>
              <small>
                {s.result ??
                  (s.first
                    ? current.code + ' need ' + needed(s) + ' off ' + ballsLeft(s)
                    : s.ended
                      ? 'Target ' + (s.runs + 1)
                      : current.code + ' batting')}
              </small>
            </div>
            <div>
              <Crest name={opponent.name} />
              <b>{opponent.code}</b>
            </div>
          </div>
          <div className="between pick-pace">
            <span>
              Over {last?.over ?? 1} · {s.overRuns} {s.overRuns === 1 ? 'run' : 'runs'}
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
                ? (target.cycle > s.cycle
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
              {!online ? 'PAUSED' : saved ? 'PICKED' : target ? 'OPEN' : 'LOCKED'}
            </span>
          </div>
          {target && batting ? (
            <>
              <p>
                How many runs will <b>{batting.name}</b> score?
              </p>
              <div className="picks" role="group" aria-label="Predict runs including extras">
                {buckets.map((bucket) => (
                  <button
                    key={bucket}
                    aria-pressed={(saved ?? chosen)?.bucket === bucket}
                    disabled={!selectable}
                    onClick={() => select({ ...target, bucket })}
                  >
                    {range(bucket)}
                    <small>runs</small>
                  </button>
                ))}
              </div>
              <div className="pick-action">
                {saved ? (
                  <strong>Saved · {range(saved.bucket)} runs</strong>
                ) : (
                  <button
                    className="action"
                    disabled={!selectable || !chosen}
                    onClick={() => chosen && submit(chosen)}
                  >
                    Confirm pick <Icon name="next" />
                  </button>
                )}
                <span>
                  {!online
                    ? 'Reconnect to predict'
                    : saved
                      ? 'Scores when the over ends'
                      : 'Locks on the first delivery'}
                </span>
              </div>
            </>
          ) : (
            <p>
              {ended
                ? 'Check your season points and final ranking.'
                : 'Picks reopen when the next playoff starts.'}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="pick-rules">
            Exact <b>+10 pts &amp; 1 token</b> · Adjacent <b>+3</b> · Miss <b>0</b> · Extras count
          </div>
        </div>
      </div>
      <History key={s.cycle} s={s} picks={picks} loggedIn={loggedIn} login={login} board={board} />
    </section>
  )
}
