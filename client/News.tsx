import { useEffect, useState } from 'react'
import type { Bulletin } from '../shared/fanZone.ts'
import type { Room } from '../shared/schedule.ts'
import { clubs, fixture } from '../shared/bpl.ts'
import { regions, rscFixture } from '../shared/rsc.ts'
import { request } from './live.ts'
import { Crest, CupLogo } from './League.tsx'
import { Icon } from './score.tsx'

export function News({ active }: { active: Room }) {
  const room = active === 'rsc' ? 'demo' : 'rsc'
  const regional = room === 'rsc'
  const label = regional ? 'RSC' : 'BPL'
  const name = regional ? 'Rising Star Cup' : 'Bharat Premier League'
  const teams = regional ? regions : clubs
  const [data, show] = useState<Bulletin>()
  const [failed, fail] = useState(false)
  const [retry, refresh] = useState(0)
  useEffect(() => {
    let current = true
    fail(false)
    void request<Bulletin>('/news/' + room)
      .then((result) => {
        if (current) show(result)
      })
      .catch(() => {
        if (current) fail(true)
      })
    const reload = () => refresh((n) => n + 1)
    window.addEventListener('online', reload)
    return () => {
      current = false
      window.removeEventListener('online', reload)
    }
  }, [room, retry])
  const report = data?.room === room ? data : undefined
  const last = report?.latest
  const pair = last?.sides ?? (regional ? rscFixture(1) : fixture(1)).map((id) => teams[id].name)
  const hat = report?.tricks[0]
  const long = report?.longest
  const high = report?.high
  return (
    <section id="news" tabIndex={-1} aria-labelledby="news-title" className={'league-news ' + room}>
      <div className="between">
        <h2 id="news-title">
          {regional && <CupLogo />}
          {label} news
        </h2>
        {report && (
          <span>
            {report.archived ? 'Last season' : report.completed ? 'Season so far' : 'Season preview'} ·{' '}
            {report.completed}/{report.final} matches
          </span>
        )}
      </div>
      {!report && (
        <p>
          {failed ? 'Match reports unavailable.' : 'Loading tournament reports…'}{' '}
          {failed && <button onClick={() => refresh((n) => n + 1)}>Try again</button>}
        </p>
      )}
      {report && (
        <div className="press-grid">
          <article className="match-story">
            <small>
              {name} · {report.archived ? 'Final' : last ? 'Match ' + last.game : 'Opening fixture'}
            </small>
            <div>
              {pair.map((team, i) => (
                <div key={team}>
                  <Crest name={team} />
                  <span>{team}</span>
                  {last && <b>{i ? last.second : last.first}</b>}
                </div>
              ))}
            </div>
            <h3>
              {last?.result ??
                (regional ? '36 teams compete across six groups' : 'Eight teams meet home and away')}
            </h3>
          </article>
          {last ? (
            <div className="record-grid">
              {([report.scorer, report.taker] as const).map((p, i) =>
                p ? (
                  <article key={i}>
                    <div>
                      <small>{i ? 'Leading wicket taker' : 'Leading run scorer'}</small>
                      <h3>{p.name}</h3>
                      <p>
                        <b>{(i ? p.wickets : p.runs).toLocaleString('en-IN')}</b>{' '}
                        {i ? (p.wickets === 1 ? 'wicket' : 'wickets') : p.runs === 1 ? 'run' : 'runs'} ·{' '}
                        {teams[p.team].code}
                      </p>
                    </div>
                    <Crest name={teams[p.team].name} />
                  </article>
                ) : (
                  <article key={i}>
                    <div>
                      <small>{i ? 'Leading wicket taker' : 'Leading run scorer'}</small>
                      <h3>{i ? 'No wickets yet' : 'No runs yet'}</h3>
                    </div>
                  </article>
                ),
              )}
              <article>
                <div>
                  <small>Hat-tricks · {report.tricks.length}</small>
                  <h3>{hat?.name ?? 'No hat-trick yet'}</h3>
                  <p>{hat ? 'M' + hat.game + ' · ' + hat.team : 'Three wickets in three deliveries'}</p>
                </div>
                {hat && <Crest name={hat.team} />}
              </article>
              <article>
                <div>
                  <small>Longest six</small>
                  <h3>{long?.name ?? (report.sixes ? 'Distance unavailable' : 'No sixes yet')}</h3>
                  <p>
                    {long ? (
                      <>
                        <b>{long.value} m</b> · M{long.game} · Simulated
                      </>
                    ) : report.sixes ? (
                      'Earlier shots had no distance data.'
                    ) : (
                      'Awaiting the first six'
                    )}
                  </p>
                </div>
                {long && <Crest name={long.team} />}
              </article>
            </div>
          ) : (
            <div className="news-preview">
              <small>Road to the final</small>
              <h3>{report.final} matches for the trophy</h3>
              <p>
                {regional
                  ? 'Each team plays five group matches. Two sides per group advance, with four group winners going straight to the quarterfinals.'
                  : 'Each team plays 14 league matches. Four teams advance to the playoffs, with the top two getting a second route to the final.'}
              </p>
            </div>
          )}
        </div>
      )}
      {report && last && (
        <details>
          <summary>
            <span>
              <b>{report.sixes}</b> {report.sixes === 1 ? 'six' : 'sixes'} · <b>{report.fours}</b>{' '}
              {report.fours === 1 ? 'four' : 'fours'}
            </span>
            <span>
              Season records <Icon name="next" />
            </span>
          </summary>
          <div className="news-details">
            {high && (
              <p>
                <b>Highest individual score</b> {high.name} scored {high.value} for {high.team} in match{' '}
                {high.game}.
              </p>
            )}
            {report.tricks.map((h, i) => (
              <p key={i}>
                <b>Hat-trick · M{h.game}</b> {h.name} took three in a row for {h.team}, completing the
                hat-trick at {h.label} overs.
              </p>
            ))}
            {long && (
              <p>
                <b>Longest tracked six</b> {long.name} cleared the rope for {long.team} at {long.label}{' '}
                overs in match {long.game}. Distances are simulated for newly tracked shots.
              </p>
            )}
            <p>Records cover completed matches, including knockouts.</p>
          </div>
        </details>
      )}
    </section>
  )
}
