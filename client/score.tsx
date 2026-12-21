import { useEffect, useState } from 'react'
import {
  batting,
  designation,
  squadsFor,
  needed,
  overs,
  rate,
  required,
  score,
  teamsFor,
  gameForCycle,
  type Ball,
  type Snapshot,
  type Summary,
} from '../shared/cricket.ts'
import { Crest } from './League.tsx'
import { fixture } from '../shared/bpl.ts'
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
const plural = (n: number, name: string) => n + ' ' + name + (n === 1 ? '' : 's')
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
  const teams = teamsFor(s.bpl),
    lineups = squadsFor(s.bpl, s.roster ?? 1)
  const current = s.balls.filter((b) => b.innings === s.innings)
  const last = current.at(-1),
    balls = current.filter((b) => b.over === last?.over)
  const players = [s.on, s.off].map((i) => batting(current, lineups[s.innings - 1][i]))
  function side(index: number) {
    const batting = index === s.innings - 1
    return (
      <button
        className={batting ? 'batting-side' : 'fielding-side'}
        disabled={!s.bpl}
        onClick={() => s.bpl && squad(fixture(s.bpl)[index])}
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
        <span className="live row">{status === 'Live' ? (s.result ? 'FINAL' : 'LIVE') : 'PAUSED'}</span>
        <span>
          Match {s.bpl ?? s.cycle} · {s.first ? '2nd' : '1st'} innings
        </span>
        <span>Simulated · 5 ov</span>
      </div>
      <div className="match-sides">
        {side(s.innings - 1)}
        <div className="live-total">
          <span className="score">{score(s)}</span>
          <span>
            {overs(s.legalBalls)} <small>/ 5 overs</small>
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
                (30 - s.legalBalls) +
                ' balls · Target ' +
                (s.first.runs + 1)
              : 30 - s.legalBalls + ' balls left')}
      </div>
      <div className="rail">
        <div className="row thisover">
          <span className="eyebrow">This over</span>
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
                    #{a.score.bpl ?? a.cycle} · {a.battingTeam} ·{' '}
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
          #{b.score.bpl ?? b.cycle} · {b.battingTeam} · {b.label} · {title(b)}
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
export function Card({
  s,
  summaries,
  show,
}: {
  s: Snapshot
  summaries: Summary[]
  show: (v: Summary, ids: number[]) => void
}) {
  return (
    <>
      {[s.innings, ...(s.first ? [1] : [])].map((n) => {
        const bs = s.balls.filter((b) => b.innings === n),
          total = n === s.innings ? s : s.first!
        const batters = squadsFor(s.bpl, s.roster ?? 1)[n - 1].filter((_, i) => i <= total.wickets + 1)
        return (
          <section className="innings" key={n}>
            <h3>
              {teamsFor(s.bpl)[n - 1]} · {score(total)} ({overs(total.legalBalls)})
            </h3>
            <table>
              <caption>Batting</caption>
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>R</th>
                  <th>B</th>
                  <th>4s</th>
                  <th>6s</th>
                </tr>
              </thead>
              <tbody>
                {batters.map((name) => {
                  const p = batting(bs, name)
                  return (
                    <tr key={name}>
                      <td>
                        {name}
                        {designation(name)}{' '}
                        {p.out ? <small> b {p.faced.at(-1)?.bowler}</small> : <b> *</b>}
                      </td>
                      <td>{p.runs}</td>
                      <td>{p.balls}</td>
                      <td>{p.faced.filter((b) => b.batRuns === 4).length}</td>
                      <td>{p.faced.filter((b) => b.batRuns === 6).length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="note">
              Extras {bs.filter((b) => !b.legal).length} · {bs.filter((b) => b.extra === 'wide').length}{' '}
              wides, {bs.filter((b) => b.extra === 'no-ball').length} no-balls · * not out
            </p>
            <table>
              <caption>Bowling</caption>
              <thead>
                <tr>
                  <th>Bowler</th>
                  <th>O</th>
                  <th>R</th>
                  <th>W</th>
                </tr>
              </thead>
              <tbody>
                {[...new Set(bs.map((b) => b.bowler))].map((name) => {
                  const deliveries = bs.filter((b) => b.bowler === name)
                  return (
                    <tr key={name}>
                      <td>
                        {name}
                        {designation(name)}
                      </td>
                      <td>{overs(deliveries.filter((b) => b.legal).length)}</td>
                      <td>{deliveries.reduce((n, b) => n + b.totalRuns, 0)}</td>
                      <td>{deliveries.filter((b) => b.wicket).length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )
      })}
      <h3>Innings reports</h3>
      {!summaries.length && <p className="note">Reports appear after each innings.</p>}
      {summaries.map((v) => (
        <details key={v.cycle + '-' + v.innings}>
          <summary>
            Match {gameForCycle(s, v.cycle) ?? v.cycle} ·{' '}
            {teamsFor(gameForCycle(s, v.cycle))[v.innings - 1]} · {v.source}
          </summary>
          <p>{v.summary}</p>
          {v.highlights.map((h) => (
            <button className="textbtn" key={h.text} onClick={() => show(v, h.ballIds)}>
              {h.text} <Icon name="next" />
            </button>
          ))}
        </details>
      ))}
    </>
  )
}
export function Feed({ s, reading }: { s: Snapshot; reading: boolean }) {
  const [anchor, setAnchor] = useState<Snapshot>(s)
  useEffect(() => {
    if (!reading) setAnchor(s)
  }, [s, reading])
  const pending = s.seq - anchor.seq
  const balls = reading ? anchor.balls : s.balls
  return (
    <section className="feed">
      <div className="between feedtop">
        <h2>Ball by ball</h2>
        <span className="row">
          <Icon name="clock" />
          Latest first
        </span>
      </div>
      {reading && pending > 0 && (
        <button
          className="action jump"
          onClick={() => {
            setAnchor(s)
            window.scrollTo({ top: 0 })
          }}
        >
          New balls · {pending} ↑
        </button>
      )}
      {!balls.length && <p className="note">Waiting for the first ball…</p>}
      {balls
        .slice()
        .reverse()
        .map((b) => (
          <article className="delivery" key={b.seq}>
            <span className="ballno">{b.label}</span>
            <Badge b={b} />
            <div className="copy">
              <strong className={b.wicket ? 'red' : ''}>
                {title(b)} · {b.bowler} to {b.striker.split(' ').at(-1)}
              </strong>
              <p>{b.commentary ?? b.description}</p>
              <small>
                {b.battingTeam} · {score(b.score)} · {b.commentary ? 'AI commentary' : 'Score feed'}
              </small>
            </div>
          </article>
        ))}
    </section>
  )
}
