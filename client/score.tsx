import { rscFixture, rscStage } from '../shared/rsc.ts'
import { useEffect, useState } from 'react'
import {
  batting,
  designation,
  squadsFor,
  ballsLeft,
  overLimit,
  needed,
  overs,
  quantity as plural,
  rate,
  required,
  score,
  teamsFor,
  type Ball,
  type Snapshot,
} from '../shared/cricket.ts'
import { Crest } from './League.tsx'
import { fixture, leagueGames, stage } from '../shared/bpl.ts'
export function Icon({ name }: { name: string }) {
  return (
    <svg className="i" aria-hidden="true">
      <use href={'#' + name} />
    </svg>
  )
}
export function title(b: Ball) {
  return b.wicket
    ? 'Wicket'
    : b.extra === 'wide'
      ? 'Wide'
      : b.extra
        ? 'No-ball'
        : ['Dot ball', 'Single', 'Two', 'Three', 'Four', '', 'Six'][b.batRuns]
}
function line(b: Ball) {
  if (b.commentary) return b.commentary
  const lead = b.wicket
    ? 'Wicket! '
    : b.extra
      ? title(b) + ' · '
      : b.batRuns >= 4
        ? title(b) + '! '
        : b.batRuns === 0
          ? 'Dot · '
          : ''
  const chase =
    b.score.first && !b.score.ended
      ? ' ' + needed(b.score) + ' needed off ' + plural(ballsLeft(b.score), 'ball') + '.'
      : ''
  return lead + b.description.split('. ')[0] + '.' + chase
}
function source(b: Ball) {
  return b.commentarySource ?? (b.commentary ? 'Saved' : 'Instant')
}
export function Badge({ b }: { b?: Ball }) {
  return (
    <span
      aria-label={b ? title(b) : 'To bowl'}
      className={
        'outcome ' +
        (!b
          ? 'blank'
          : b.wicket
            ? 'wicket'
            : b.extra
              ? 'extra'
              : b.batRuns === 6
                ? 'six'
                : b.batRuns === 4
                  ? 'four'
                  : 'zero')
      }
    >
      {b && (b.wicket ? 'W' : b.extra === 'wide' ? 'Wd' : b.extra ? 'Nb' : b.batRuns || '•')}
    </span>
  )
}
export function Hero({
  s,
  status,
  squad,
  card,
  predict,
}: {
  s: Snapshot
  status: string
  squad: (id: number) => void
  card: () => void
  predict: () => void
}) {
  const teams = teamsFor(s.bpl, s.playoffs, s.rsc),
    lineups = squadsFor(s.bpl, s.roster ?? 1, s.playoffs, s.rsc)
  const current = s.balls.filter((b) => b.innings === s.innings)
  const last = current.at(-1),
    balls = current.filter((b) => b.over === last?.over)
  const players = [s.on, s.off].map((i) => batting(current, lineups[s.innings - 1][i]))
  function side(index: number) {
    const batting = index === s.innings - 1
    return (
      <button
        className={batting ? 'batting-side' : 'fielding-side'}
        disabled={!s.bpl && !s.rsc}
        onClick={() =>
          s.rsc
            ? squad(8 + rscFixture(s.rsc, s.playoffs)[index])
            : s.bpl && squad(fixture(s.bpl, s.playoffs)[index])
        }
      >
        <Crest name={teams[index]} />
        <strong>{teams[index]}</strong>
        <span>
          {batting
            ? s.ended
              ? 'Innings complete'
              : 'Batting'
            : s.first
              ? score(s.first) + ' · ' + overs(s.first.legalBalls) + ' ov'
              : 'Bowling'}
        </span>
      </button>
    )
  }
  return (
    <section className="hero match-card" aria-label="Live scoreboard">
      <div className="match-meta">
        <span className="live row">
          {status === 'Live'
            ? s.result
              ? 'FINAL'
              : 'LIVE'
            : status === 'Connecting'
              ? 'SYNCING'
              : 'PAUSED'}
        </span>
        <span>
          {s.rsc
            ? rscStage(s.rsc) + ' · M' + s.rsc
            : s.bpl && s.bpl > leagueGames
              ? stage(s.bpl)
              : 'Match ' + (s.rsc ?? s.bpl ?? s.cycle)}{' '}
          · {s.first ? '2nd' : '1st'} innings
        </span>
        <span>{s.format ?? '5 ov'}</span>
      </div>
      <div className="match-sides">
        {side(s.innings - 1)}
        <div className="live-total">
          <span className="score">{score(s)}</span>
          <span>
            {overs(s.legalBalls)} <small>/ {overLimit(s)} overs</small>
          </span>
          <p>
            CRR {rate(s).toFixed(2)}
            {s.first && !s.ended ? ' · RRR ' + required(s).toFixed(2) : ''}
          </p>
        </div>
        {side(2 - s.innings)}
      </div>
      <div className="match-state">
        {s.result ??
          (s.ended
            ? 'Target ' + (s.runs + 1)
            : s.first
              ? 'Need ' +
                needed(s) +
                ' off ' +
                plural(ballsLeft(s), 'ball') +
                ' · Target ' +
                (s.first.runs + 1)
              : plural(ballsLeft(s), 'ball') + ' left')}
      </div>
      <div className="rail">
        <div className="row thisover">
          <button
            className="eyebrow over-link"
            aria-label="View ball by ball commentary"
            onClick={() => {
              const feed = document.getElementById('commentary')
              feed?.focus({ preventScroll: true })
              feed?.scrollIntoView()
            }}
          >
            This over <Icon name="next" />
          </button>
          <div className="dots row">
            {balls.map((b) => (
              <Badge key={b.seq} b={b} />
            ))}
            {Array.from({ length: 6 - balls.filter((b) => b.legal).length }, (_, i) => (
              <Badge key={'slot' + i} />
            ))}
          </div>
          <span className="tally">{plural(s.overRuns, 'run')}</span>
        </div>
        <div className="players row">
          {players.map((p, i) => (
            <span key={p.name}>
              {p.name}
              {designation(p.name)}{' '}
              <b>
                {p.runs}
                {!i && !s.ended && <span className="star">*</span>}
              </b>{' '}
              ({p.balls})
            </span>
          ))}
        </div>
      </div>
      {last && (
        <div className="instant">
          <b>
            {source(last)} · {last.label}
          </b>{' '}
          {line(last)}
        </div>
      )}
      <div className="match-actions">
        <button onClick={card}>
          <Icon name="list" />
          Full scorecard
        </button>
        <button onClick={predict}>
          <Icon name="predict" />
          Predict an over
        </button>
      </div>
    </section>
  )
}
export function Recap({
  balls,
  open,
  dismiss,
}: {
  balls: Ball[]
  open: () => void
  dismiss: () => void
}) {
  if (!balls.length) return null
  const groups = Object.values(Object.groupBy(balls, (b) => b.cycle + '-' + b.innings))
  return (
    <section className="recap">
      <div className="iconbox">
        <Icon name="replay" />
      </div>
      <div>
        <h2>While you were away</h2>
        <div className="changes">
          {groups.map((group) => {
            const bs = group!,
              a = bs[0],
              z = bs.at(-1)!
            const runs = bs.reduce((n, b) => n + b.totalRuns, 0),
              wickets = bs.filter((b) => b.wicket).length,
              extras = bs.filter((b) => b.extra).length
            return (
              <p key={a.seq}>
                {groups.length > 1 && (
                  <>
                    #{a.score.rsc ?? a.score.bpl ?? a.cycle} · {a.battingTeam} ·{' '}
                  </>
                )}
                <b>
                  {a.score.runs - a.totalRuns}/{a.score.wickets - Number(a.wicket)} → {score(z.score)}
                </b>{' '}
                · {plural(runs, 'run')} · {plural(wickets, 'wicket')}
                {extras > 0 && ' · ' + plural(extras, 'extra')}
              </p>
            )
          })}
        </div>
      </div>
      <button className="action" onClick={open}>
        <Icon name="play" />
        Replay {plural(balls.length, 'ball')}
      </button>
      <button className="x" aria-label="Dismiss recap" onClick={dismiss}>
        <Icon name="close" />
      </button>
    </section>
  )
}
export function Timeline({ balls }: { balls: Ball[] }) {
  const [i, step] = useState(0),
    [play, setPlay] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (play && i < balls.length - 1) {
      const t = setTimeout(() => step(i + 1), 1700)
      return () => clearTimeout(t)
    }
  }, [i, balls, play])
  const b = balls[i]
  return (
    <>
      <div className="board">
        <div className="eyebrow">
          #{b.score.rsc ?? b.score.bpl ?? b.cycle} · {b.battingTeam} · {b.label} · {title(b)}
        </div>
        <strong>{score(b.score)}</strong>
        <p>{b.commentary ?? b.description}</p>
      </div>
      <div className="row playrow">
        {balls.map((ball, n) => (
          <button
            key={ball.seq}
            aria-pressed={i === n}
            onClick={() => {
              step(n)
              setPlay(false)
            }}
          >
            <small>{ball.label}</small>
            {title(ball)}
          </button>
        ))}
      </div>
      <button
        className="textbtn"
        onClick={() => {
          if (i === balls.length - 1) {
            step(0)
            setPlay(true)
          } else setPlay(!play)
        }}
      >
        {i === balls.length - 1 ? 'Replay again' : play ? 'Pause' : 'Resume'}
      </button>
    </>
  )
}

export function Feed({ s, reading }: { s: Snapshot; reading: boolean }) {
  const [anchor, setAnchor] = useState(s)
  const [chosen, choose] = useState('')
  useEffect(() => {
    if (!reading) setAnchor(s)
  }, [s, reading])
  const snapshot = reading ? { ...anchor, balls: s.balls.filter((b) => b.seq <= anchor.seq) } : s
  const pending = s.seq - snapshot.seq
  const groups = Object.entries(
    Object.groupBy(snapshot.balls, (b) => [b.cycle, b.innings, b.over].join('-')),
  ).reverse()
  const index = Math.max(
    0,
    groups.findIndex(([id]) => id === chosen),
  )
  const balls = groups[index]?.[1] ?? []
  const last = balls.at(-1)
  const key = groups[index]?.[0] ?? ''
  function latest() {
    setAnchor(s)
    choose('')
  }
  return (
    <section id="commentary" tabIndex={-1} className="feed">
      <div className="between feedtop">
        <h2>Ball by ball</h2>
        {last && (
          <div className="over-picker">
            <button
              disabled={index + 1 >= groups.length}
              aria-label="Previous over"
              onClick={() => choose(groups[index + 1][0])}
            >
              <Icon name="next" />
            </button>
            <select
              aria-label="Commentary over"
              value={key}
              onChange={(e) => (e.target.value === groups[0][0] ? latest() : choose(e.target.value))}
            >
              {groups.map(([id, bs]) => (
                <option key={id} value={id}>
                  {bs![0].innings === 1 ? '1st' : '2nd'} · Over {bs![0].over}
                </option>
              ))}
            </select>
            <button
              disabled={!index}
              aria-label="Next over"
              onClick={() => (index === 1 ? latest() : choose(groups[index - 1][0]))}
            >
              <Icon name="next" />
            </button>
          </div>
        )}
      </div>
      {pending > 0 && (
        <button
          className="action jump"
          onClick={() => {
            latest()
            document.querySelector('.feed')?.scrollIntoView({ block: 'center' })
          }}
        >
          New balls · {pending} ↑
        </button>
      )}
      {!last ? (
        <p className="note">Waiting for the first ball…</p>
      ) : (
        <>
          <div className="over-line">
            <strong>
              {last.battingTeam} · {score(last.score)}
            </strong>
            <span>
              {plural(last.score.overRuns, 'run')} ·{' '}
              {plural(balls.filter((b) => b.wicket).length, 'wicket')}
            </span>
          </div>
          {balls
            .slice()
            .reverse()
            .map((b) => (
              <article className="delivery" key={b.seq}>
                <span className="ballno">{b.label}</span>
                <Badge b={b} />
                <div className="ball-text">
                  <strong>
                    {b.bowler} to {b.striker}
                  </strong>
                  <p>
                    {line(b)}
                    {b.sixMetres && <small> · {b.sixMetres} m (simulated)</small>}
                  </p>
                </div>
                <span className="ball-score">
                  {score(b.score)}
                  <small>{source(b)}</small>
                </span>
              </article>
            ))}
          {!!index && (
            <button className="textbtn" onClick={latest}>
              Latest over <Icon name="next" />
            </button>
          )}
        </>
      )}
    </section>
  )
}
