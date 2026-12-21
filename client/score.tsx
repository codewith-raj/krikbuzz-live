import { useEffect, useState } from 'react'
import {
  batting,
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
import { Team } from './icons.tsx'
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
export function Hero({ s, status }: { s: Snapshot; status: string }) {
  const teams = teamsFor(s.bpl),
    lineups = squadsFor(s.bpl)
  const current = s.balls.filter((b) => b.innings === s.innings)
  const last = current.at(-1),
    balls = current.filter((b) => b.over === last?.over)
  const players = [s.on, s.off].map((i) => batting(current, lineups[s.innings - 1][i]))
  const opponent = teams[2 - s.innings]
  return (
    <section className="hero" aria-label="Live scoreboard">
      <img src="/stadium.svg" className="art" alt="" />
      <div className="heroMain">
        <div>
          <div className="eyeline row">
            <span className="live row">{status === 'Live' ? 'LIVE' : 'PAUSED'}</span>
            <span className="rule" />
            <span className="eyebrow">{s.first ? '2nd' : '1st'} innings</span>
            <span className="rule" />
            <span className="eyebrow">Simulated</span>
          </div>
          <div className="team row">
            {s.bpl ? <Crest name={teams[s.innings - 1]} /> : <Team kites={!!s.first} />}
            {teams[s.innings - 1]}
          </div>
          <div className="figures">
            <span className="score">{score(s)}</span>
            <span className="overs">
              <b>{overs(s.legalBalls)}</b> / 5 ov
            </span>
          </div>
          <div className="opponent row">
            {s.bpl ? <Crest name={opponent} /> : <Team kites={!s.first} />}
            {s.first ? (
              <>
                {opponent} <b>{score(s.first)}</b> ({overs(s.first.legalBalls)} ov){' '}
                <span className="mobile">· Target {s.first.runs + 1}</span>
              </>
            ) : (
              <>vs {opponent}</>
            )}
          </div>
        </div>
        <div className="chase">
          <div className="eyebrow desktop">
            {s.first ? 'Target ' + (s.first.runs + 1) : 'First innings · 5 overs'}
          </div>
          <div className={'equation ' + (s.ended ? 'finished' : '')}>
            {s.result ??
              (s.ended ? (
                <>
                  Target <span>{s.runs + 1}</span>
                </>
              ) : s.first ? (
                <>
                  Need <span>{needed(s)}</span> off <span>{30 - s.legalBalls}</span>
                </>
              ) : (
                <>
                  Run rate <span>{rate(s).toFixed(2)}</span>
                </>
              ))}
          </div>
          <div className="rates row">
            {s.first ? (
              <>
                <span>
                  <small>CRR</small> {rate(s).toFixed(2)}
                </span>
                <span className="rule" />
                <span>
                  <small>RRR</small> {required(s).toFixed(2)}
                </span>
              </>
            ) : (
              <span>
                <small>BALLS LEFT</small> {s.ended ? 0 : 30 - s.legalBalls}
              </span>
            )}
          </div>
        </div>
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
              {p.name}{' '}
              <b>
                {p.runs}
                {!i && !s.ended && <span className="star">*</span>}
              </b>{' '}
              ({p.balls})
            </span>
          ))}
        </div>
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
                    #{a.cycle} · {a.battingTeam} ·{' '}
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
          #{b.cycle} · {b.battingTeam} · {b.label} · {title(b)}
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
        const batters = squadsFor(s.bpl)[n - 1].filter((_, i) => i <= total.wickets + 1)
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
                        {name} {p.out ? <small> b {p.faced.at(-1)?.bowler}</small> : <b> *</b>}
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
                      <td>{name}</td>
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
            Match {v.cycle} · {teamsFor(gameForCycle(s, v.cycle))[v.innings - 1]} · {v.source}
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
