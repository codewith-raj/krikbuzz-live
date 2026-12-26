import { useState } from 'react'
import {
  ballsLeft,
  gameForCycle,
  needed,
  overLimit,
  overs,
  playersByName,
  quantity,
  rate,
  required,
  score,
  squadsFor,
  teamsFor,
  type Snapshot,
  type Summary,
} from '../shared/cricket.ts'
import { figures } from '../shared/figures.ts'
import { Crest } from './League.tsx'
import { Icon } from './score.tsx'

function Player({ name, detail }: { name: string; detail?: string }) {
  const p = playersByName.get(name)
  return (
    <div className="sc-player">
      <strong>{name}</strong>
      {p?.captain && (
        <b aria-label="Captain" title="Captain">
          C
        </b>
      )}
      {p?.keeper && (
        <b aria-label="Wicketkeeper" title="Wicketkeeper">
          WK
        </b>
      )}
      <small>
        {p?.role ?? 'Batter'}
        {detail && (
          <>
            {' '}
            <span>· {detail}</span>
          </>
        )}
      </small>
    </div>
  )
}

function Headers({ labels }: { labels: string[][] }) {
  return (
    <thead>
      <tr>
        {labels.map(([label, full]) => (
          <th key={label} scope="col" title={full} aria-label={full}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  )
}

import { Momentum } from './Momentum.tsx'
import { enabled, Optional } from './options.ts'
export function Card({
  s,
  summaries,
  review,
  show,
  status,
}: {
  s: Snapshot
  review: (ids: number[]) => void
  summaries: Summary[]
  show: (v: Summary, ids: number[]) => void
  status: string
}) {
  const [first, selectFirst] = useState(false)
  const innings = first ? 1 : s.innings
  const active = innings === s.innings && !s.ended
  const total = innings === s.innings ? s : s.first!
  const teams = teamsFor(s.bpl, s.playoffs, s.rsc)
  const xi = squadsFor(s.bpl, s.roster ?? 1, s.playoffs, s.rsc)
  const batting = xi[innings - 1],
    fielding = xi[2 - innings]
  const bs = s.balls.filter((b) => b.innings === innings)
  const f = figures(bs, batting)
  const peak = Math.max(6, ...f.overs.map((o) => o.runs))
  const nextUp = Math.min(
    11,
    total.wickets + 2 - Number(!active && bs.at(-1)?.wicket && total.wickets < 10),
  )
  const equation =
    s.result ??
    (s.first
      ? 'Target ' +
        (s.first.runs + 1) +
        ' · Need ' +
        needed(s) +
        ' from ' +
        ballsLeft(s) +
        (ballsLeft(s) === 1 ? ' ball · RRR ' : ' balls · RRR ') +
        required(s).toFixed(2)
      : s.ended
        ? 'Target ' + (s.runs + 1)
        : ballsLeft(s) + (ballsLeft(s) === 1 ? ' ball left' : ' balls left'))
  return (
    <>
      <section className="sc-hero">
        <div className="sc-meta">
          {s.rsc ? 'RSC' : 'BPL'} · Match {s.rsc ?? s.bpl ?? s.cycle} · {s.format ?? '5 overs'}{' '}
          <span>{s.result ? 'Final' : s.ended ? 'Innings break' : status}</span>
        </div>
        <div className="sc-sides">
          {teams.map((name, i) => {
            const t = i === 0 ? (s.first ?? s) : s.first ? s : null
            const selected = i === innings - 1
            return (
              <button
                key={name}
                disabled={!s.first}
                aria-pressed={selected}
                aria-label={name + ' innings'}
                onClick={() => selectFirst(i === 0)}
              >
                <Crest name={name} />
                <span>
                  <strong>{name}</strong>
                  <b>{t ? score(t) : 'Yet to bat'}</b>
                  <small>
                    {t ? overs(t.legalBalls) + ' / ' + overLimit(s) + ' ov' : '2nd innings'}
                  </small>
                </span>
              </button>
            )
          })}
        </div>
        <div className="sc-equation">{equation}</div>
      </section>
      <div className="sc-summary">
        <h3>{innings === 1 ? '1st' : '2nd'} innings</h3>
        <span>
          Run rate <b>{rate(total).toFixed(2)}</b>
        </span>
        {active && (
          <span>
            Partnership{' '}
            <b>
              {f.partnership.runs} ({f.partnership.balls})
            </b>
          </span>
        )}
      </div>
      <section className="innings">
        <div className="sc-panel">
          <table id="batting-stats" tabIndex={-1}>
            <caption>
              Batting <span>{teams[innings - 1]}</span>
            </caption>
            <Headers
              labels={[
                ['Batter'],
                ['R', 'Runs'],
                ['B', 'Balls faced'],
                ['4s', 'Fours'],
                ['6s', 'Sixes'],
                ['SR', 'Strike rate'],
              ]}
            />
            <tbody>
              {f.batters.slice(0, nextUp).map((p, i) => (
                <tr key={p.name} className={active && !p.dismissedBy ? 'sc-active' : ''}>
                  <th scope="row">
                    <Player
                      name={p.name}
                      detail={
                        p.dismissedBy
                          ? 'b ' + p.dismissedBy
                          : active && s.on === i
                            ? 'On strike'
                            : 'Not out'
                      }
                    />
                  </th>
                  <td>
                    <b>{p.runs}</b>
                  </td>
                  <td>{p.balls}</td>
                  <td>{p.fours}</td>
                  <td>{p.sixes}</td>
                  <td>{p.strikeRate}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="sc-line">
            Extras{' '}
            <span>
              {f.wides} {f.wides === 1 ? 'wide' : 'wides'} · {f.noBalls}{' '}
              {f.noBalls === 1 ? 'no-ball' : 'no-balls'}
            </span>
            <b>{f.wides + f.noBalls}</b>
          </div>
          <div className="sc-line sc-total">
            Total <span>{overs(total.legalBalls)} overs</span>
            <b>{score(total)}</b>
          </div>
          {nextUp < 11 && (
            <details>
              <summary>
                {active ? 'Yet to bat' : 'Did not bat'} · {11 - nextUp}
              </summary>
              <div className="sc-roster">
                {batting.slice(nextUp).map((name) => (
                  <Player key={name} name={name} />
                ))}
              </div>
            </details>
          )}
          {!!f.wickets.length && (
            <div className="sc-fall">
              <h4>Fall of wickets</h4>
              {f.wickets.map((b) => (
                <div key={b.seq}>
                  <b>
                    {b.score.runs}–{b.score.wickets}
                  </b>{' '}
                  {b.striker} <span>{b.label} ov</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="sc-panel">
          <table id="bowling-stats" tabIndex={-1} className="sc-bowling">
            <caption>
              Bowling <span>{teams[2 - innings]}</span>
            </caption>
            <Headers
              labels={[
                ['Bowler'],
                ['O', 'Overs'],
                ['M', 'Maidens'],
                ['R', 'Runs conceded'],
                ['W', 'Wickets'],
                ['Dots', 'Dot balls'],
                ['Econ', 'Economy'],
              ]}
            />
            <tbody>
              {f.bowlers.map((p) => (
                <tr key={p.name}>
                  <th scope="row">
                    <Player name={p.name} detail={p.wides + 'wd ' + p.noBalls + 'nb'} />
                  </th>
                  <td>{overs(p.legal)}</td>
                  <td>{p.maidens}</td>
                  <td>{p.runs}</td>
                  <td>
                    <b>{p.wickets}</b>
                  </td>
                  <td>{p.dots}</td>
                  <td>{p.economy}</td>
                </tr>
              ))}
              {!f.bowlers.length && (
                <tr>
                  <td colSpan={7}>Waiting for the first delivery</td>
                </tr>
              )}
            </tbody>
          </table>
          <details>
            <summary>Fielding XI · 11</summary>
            <div className="sc-roster">
              {fielding.map((name) => (
                <Player key={name} name={name} />
              ))}
            </div>
          </details>
          {!!bs.length && (
            <div className="sc-chart">
              <h4>
                Runs per over <span>● Wicket</span>
              </h4>
              <div className="sc-bars">
                {Array.from({ length: overLimit(s) }, (_, i) => {
                  const o = f.overs[i]
                  const label =
                    'Over ' +
                    (i + 1) +
                    (o
                      ? ' · ' + quantity(o.runs, 'run') + ' · ' + quantity(o.wickets, 'wicket')
                      : ' · Not bowled')
                  return (
                    <div key={i} role="img" title={label} aria-label={label}>
                      {o && (
                        <>
                          <b>{o.runs}</b>
                          <i
                            className={o.wickets ? 'has-wicket' : ''}
                            style={{ height: Math.max(3, (56 * o.runs) / peak) }}
                          />
                        </>
                      )}
                      <small>{i + 1}</small>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>
      {enabled('momentum') && (
        <Optional label="Momentum">
          <Momentum s={s} review={review} />
        </Optional>
      )}
      <section className="sc-reports">
        <h3>Innings reports</h3>
        {!summaries.length && <p className="note">Reports appear after each innings.</p>}
        {summaries.map((v) => (
          <details key={v.cycle + '-' + v.innings}>
            <summary>
              Match {gameForCycle(s, v.cycle) ?? v.cycle} ·{' '}
              {
                teamsFor(
                  gameForCycle(s, v.cycle),
                  s.playoffs,
                  s.rsc ? gameForCycle(s, v.cycle) : undefined,
                )[v.innings - 1]
              }{' '}
              · {v.source}
            </summary>
            <p>{v.summary}</p>
            <h4>Turning points · Fixture {v.cycle}</h4>
            {v.highlights.map((h) => (
              <button className="textbtn" key={h.text} onClick={() => show(v, h.ballIds)}>
                {h.text} <Icon name="next" />
              </button>
            ))}
          </details>
        ))}
      </section>
    </>
  )
}
