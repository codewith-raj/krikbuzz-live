import { regions } from '../shared/rsc.ts'
import { regionalSquads } from '../shared/cricket.ts'
import { useEffect, useState, type ReactNode } from 'react'
import {
  clubs,
  combinePlayers,
  economy,
  fixture,
  leagueGames,
  stage,
  matchPlayers,
  playerLeaders,
  strikeRate,
  type PlayerStats,
  type League,
} from '../shared/bpl.ts'
import { squads, overs, type Snapshot } from '../shared/cricket.ts'

export function Crest({ name }: { name: string }) {
  const club = clubs.find((c) => c.name === name)
  if (!club) {
    const side = regions.find((c) => c.name === name)
    return side ? (
      <svg
        aria-hidden="true"
        viewBox="0 0 64 68"
        className="crest regional-crest"
        width="42"
        height="42"
      >
        <path
          fill={side.color}
          stroke="#f5c577"
          strokeWidth="2"
          d="M4 10L32 2l28 8v25Q59 52 32 66Q5 52 4 35Z"
        />
        <path fill="none" stroke="white" opacity=".56" d="M9 14l23-7 23 7v19Q54 49 32 60Q10 49 9 33Z" />
        <path fill="#ffdb92" d="M32 10l2 5 6 .5-5 4 1.5 5-4.5-3-4.5 3 1.5-5-5-4 6-.5Z" />
        <text x="32" y="42" textAnchor="middle" fill="white" fontSize="17" fontWeight="900">
          {side.code}
        </text>
        <path d="M25 48h14l-7 5Z" fill="#ffdb92" />
      </svg>
    ) : null
  }
  return <img className="crest" src={'/bpl/' + club.code + '.webp'} alt="" width="42" height="42" />
}

export function Squad({ id }: { id: number }) {
  const regional = regions[id - 8]
  const club = regional ?? clubs[id]
  return (
    <section className="club-info">
      <div className="club-banner">
        <Crest name={club.name} />
        <div>
          <small>{club.code} · Playing XI</small>
          <h3>{club.name}</h3>
          <p>
            {club.region}
            {regional && ' · ' + regional.ground}
          </p>
          {regional && (
            <p>
              {regional.mascot} · {regional.kit}
            </p>
          )}
        </div>
      </div>
      <ol>
        {(regionalSquads[id - 8] ?? squads[id]).map((player, i) => (
          <li key={player.name}>
            <span className="slot">{String(i + 1).padStart(2, '0')}</span>
            <strong>{player.name}</strong>
            {player.captain && <b className="captain">Captain</b>}
            <span className="position">
              {player.role}
              {regionalSquads[id - 8]?.[i].uncapped ? ' · Uncapped' : ''}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

type Standing = League['table'][number]
function Points({ league, initial }: { league: League; initial?: number }) {
  const [team, select] = useState(initial)
  useEffect(() => {
    if (team !== undefined)
      document.querySelector('.rank-details')?.scrollIntoView({ block: 'nearest' })
  }, [team])
  function rowContent(row: Standing, i: number) {
    const rate = row.nrr
    const formatted =
      rate === null
        ? '—'
        : (rate >= 0.0005 ? '+' : '') + (Math.abs(rate) < 0.0005 ? 0 : rate).toFixed(3)
    return (
      <div key={row.code}>
        <button
          className={
            'bpl-row' + (i === 3 ? ' cutoff' : '') + (i === 0 && league.completed ? ' top-club' : '')
          }
          aria-expanded={team === row.id}
          onClick={() => select(team === row.id ? undefined : row.id)}
        >
          <span className="rank-no">{i + 1}</span>
          <Crest name={row.name} />
          <span className="rank-name">
            {row.name}
            <small>{row.code}</small>
          </span>
          <span aria-label={row.played + ' played'}>{row.played}</span>
          <span aria-label={row.wins + ' wins'}>{row.wins}</span>
          <span aria-label={row.losses + ' losses'}>{row.losses}</span>
          <span aria-label={row.ties + ' ties'}>{row.ties}</span>
          <span className="rank-rate" aria-label={'Net run rate ' + formatted}>
            <small>NRR </small>
            {formatted}
          </span>
          <strong className="rank-pts" aria-label={row.points + ' points'}>
            {row.points}
          </strong>
          <span
            className="rank-form"
            aria-label={row.form.length ? 'Form, oldest first ' + row.form.join(' ') : 'No results'}
          >
            {Array.from({ length: 5 }, (_, j) => (
              <i key={j} data-outcome={row.form[j]}>
                {row.form[j] ?? '–'}
              </i>
            ))}
          </span>
        </button>
        {team === row.id && (
          <div className="rank-details">
            <div className="between">
              <b>{row.name}</b>
              <button onClick={() => select(undefined)}>Close squad</button>
            </div>
            <p className="note">
              NRR totals · For {row.runsFor} in {overs(row.ballsFor)} ov · Against {row.runsAgainst} in{' '}
              {overs(row.ballsAgainst)} ov
            </p>
            <Squad id={row.id} />
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="rank-block">
      <div className="rank-title">
        <h3>Points table</h3>
        <span>Top 4 advance</span>
      </div>
      <div className="bpl-head">
        <span>#</span>
        <span className="rank-head-name">Team</span>
        <span title="Played">P</span>
        <span title="Wins">W</span>
        <span title="Losses">L</span>
        <span title="Ties">T</span>
        <span className="rank-rate">NRR</span>
        <span className="rank-pts">Pts</span>
        <span className="rank-form">Last 5</span>
      </div>
      {league.table.map(rowContent)}
      <p className="rank-key">
        {league.completed
          ? 'Form reads left to right, newest last.'
          : 'Standings update after the first result.'}{' '}
        Select a team for its squad.
      </p>
      <details className="rank-help">
        <summary>Points and net run rate</summary>
        <p>
          2 points for a win, 1 for a tie. Level teams are ranked by net run rate, wins, then
          registration order. Each team plays 14 matches. Only league matches count towards the table.
        </p>
        <p>
          NRR is runs per over scored minus runs per over conceded across completed matches. All-out
          innings count for their full quota. Form shows wins (W), losses (L) and ties (T).
        </p>
      </details>
    </div>
  )
}

function PlayerBoard({
  players,
  bowling = false,
  expand,
}: {
  players: PlayerStats[]
  bowling?: boolean
  expand?: () => void
}) {
  const primary = bowling ? 'Wkts' : 'Runs'
  const heading = bowling ? 'Top wicket takers' : 'Top run scorers'
  return (
    <section className={'rank-block player-board ' + (bowling ? 'purple' : 'orange')}>
      <div className="rank-title">
        <h3>
          <svg aria-hidden="true" viewBox="0 0 48 32" width="32" height="24">
            <path d="M3 21C3 0 28-4 34 16L46 22Q48 27 39 27L21 24Q13 28 3 24Z" fill="currentColor" />
            <path
              d="M21 23Q22 8 14 6M3 21L21 22L33 17"
              fill="none"
              stroke="white"
              strokeOpacity=".75"
              strokeWidth="1.8"
            />
          </svg>
          {heading}
        </h3>
        {expand && (
          <button aria-label={'View all ' + heading.toLowerCase()} onClick={expand}>
            View all
          </button>
        )}
      </div>
      {players.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col">Player</th>
              {!expand && <th scope="col">{bowling ? 'Overs' : 'Balls'}</th>}
              <th scope="col" title={bowling ? 'Economy' : 'Strike rate'}>
                {bowling ? 'Econ' : 'SR'}
              </th>
              <th scope="col">{primary}</th>
            </tr>
          </thead>
          <tbody>
            {players.slice(0, expand ? 3 : undefined).map((p, i) => (
              <tr key={p.team + p.name}>
                <th scope="row">
                  <div className="rank-player">
                    <span>{i + 1}</span>
                    <Crest name={clubs[p.team].name} />
                    <div>
                      {p.name}
                      <small>{clubs[p.team].code}</small>
                    </div>
                  </div>
                </th>
                {!expand && <td>{bowling ? overs(p.bowled) : p.faced}</td>}
                <td>{(bowling ? economy(p) : strikeRate(p)).toFixed(2)}</td>
                <td>
                  <b>{bowling ? p.wickets : p.runs}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="rank-key">
          {bowling
            ? 'The first wicket will open the bowling rankings.'
            : 'Batting rankings start with the first run off the bat.'}
        </p>
      )}
    </section>
  )
}

export function LeagueBoard({
  snapshot,
  online,
  league,
  failed,
  refresh,
  initial,
  children,
}: {
  snapshot: Snapshot
  online: boolean
  league?: League
  failed: boolean
  refresh: () => void
  initial: number | 'fans' | undefined
  children: ReactNode
}) {
  const game = snapshot.bpl ?? 1
  const champion = league?.playoffs.at(-1)?.winner
  const [view, setView] = useState(initial === 'fans' ? 'Fan rankings' : 'Points table')
  const [bowlFirst, setBowlFirst] = useState(false)
  const sides = fixture(game, snapshot.playoffs).map((id) => clubs[id])
  const next = game < leagueGames ? fixture(game + 1).map((id) => clubs[id]) : undefined
  const live = league && game > league.completed ? matchPlayers(game, snapshot.balls) : []
  const { scorers, takers } = playerLeaders(combinePlayers([league?.players ?? [], live]))
  function change(tab: string, bowling = false) {
    setView(tab)
    setBowlFirst(bowling)
    const d = document.querySelector('dialog')
    if (d) d.scrollTop = 0
  }
  const runs = (
    <PlayerBoard players={scorers} expand={view === 'Players' ? undefined : () => change('Players')} />
  )
  const wickets = (
    <PlayerBoard
      bowling
      players={takers}
      expand={view === 'Players' ? undefined : () => change('Players', true)}
    />
  )
  return (
    <>
      <section className="rank-hero">
        <div>
          <small>BPL · T20</small>
          <h3>Bharat Premier League</h3>
          <p>
            {league
              ? league.completed === 0
                ? 'Opening match'
                : league.completed + ' ' + (league.completed === 1 ? 'match' : 'matches') + ' completed'
              : 'Season standings'}
          </p>
        </div>
        <div className="rank-fixture">
          <Crest name={sides[0].name} />
          <span>
            <small>Match {game}</small>
            {sides[0].code} vs {sides[1].code}
          </span>
          <Crest name={sides[1].name} />
        </div>
      </section>
      <div className="bpl-tabs">
        {['Points table', 'Players', 'Matches', 'Fan rankings'].map((label) => (
          <button key={label} aria-pressed={view === label} onClick={() => change(label)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'Fan rankings' ? (
        <section className="rank-fans">{children}</section>
      ) : (
        <>
          {failed ? (
            <p role="alert">
              Couldn’t refresh league results. <button onClick={refresh}>Retry</button>
            </p>
          ) : !online ? (
            <p className="note">Offline · Rankings paused</p>
          ) : !league ? (
            <p role="status">Loading standings…</p>
          ) : null}
          {view === 'Matches' ? (
            <div className="rank-block rank-matches">
              {next && (
                <>
                  <h3>Up next · Match {game + 1}</h3>
                  <div className="bpl-match">
                    <Crest name={next[0].name} />
                    <b>{next[0].name}</b>
                    <small>vs</small>
                    <b>{next[1].name}</b>
                    <Crest name={next[1].name} />
                  </div>
                </>
              )}
              <h3>Road to the final</h3>
              <p className="rank-key">
                56 league matches · Two games against each opponent. The top four qualify. The higher
                seed advances in a drawn playoff.
              </p>
              <ol className="knockouts">
                {league?.playoffs.map((slot) => (
                  <li key={slot.game} className={slot.game === game && !slot.result ? 'round-now' : ''}>
                    <div className="between">
                      <strong>{stage(slot.game)}</strong>
                      <small>
                        {slot.winner != null
                          ? clubs[slot.winner].code + ' won'
                          : slot.game === game
                            ? 'Current'
                            : 'M' + slot.game}
                      </small>
                    </div>
                    {slot.labels.map((label, i) => {
                      const side = slot.sides?.[i]
                      return (
                        <div className="round-side" key={label}>
                          {side != null ? (
                            <>
                              <Crest name={clubs[side].name} />
                              <b>{clubs[side].code}</b>
                              {slot.result && <span>{i ? slot.result.second : slot.result.first}</span>}
                            </>
                          ) : (
                            label
                          )}
                        </div>
                      )
                    })}
                    <small>
                      {
                        ['Winner to final', 'Winner to qualifier', 'Winner to final', 'BPL title'][
                          slot.game - leagueGames - 1
                        ]
                      }
                    </small>
                  </li>
                ))}
              </ol>
              {champion != null && (
                <div className="champion">
                  <Crest name={clubs[champion].name} />
                  {clubs[champion].name} · BPL champions
                </div>
              )}
              <h3>Recent results</h3>
              {league && !league.recent.length && (
                <p className="note">The first result will appear when Match 1 ends.</p>
              )}
              {league?.recent.map(({ game, first, second }) => {
                const slot = league.playoffs[game - leagueGames - 1]
                const [a, b] = (slot?.sides ?? fixture(game)).map((id) => clubs[id])
                return (
                  <div className="bpl-match" key={game}>
                    <Crest name={a.name} />
                    <b>
                      {a.code} {first}
                    </b>
                    <small>
                      Match {game}
                      <br />
                      {first === second
                        ? slot?.winner != null
                          ? clubs[slot.winner].code + ' on seed'
                          : 'Tie'
                        : (first > second ? a : b).code + ' won'}
                    </small>
                    <b>
                      {second} {b.code}
                    </b>
                    <Crest name={b.name} />
                  </div>
                )
              })}
            </div>
          ) : (
            league &&
            (view === 'Players' ? (
              <>
                <p className="rank-key">
                  Season totals include the current match. Ties are sorted by higher strike rate or
                  lower economy.
                </p>
                <div className="rank-players">
                  {bowlFirst ? wickets : runs}
                  {bowlFirst ? runs : wickets}
                </div>
              </>
            ) : (
              <div className="rank-overview">
                <Points league={league} initial={typeof initial === 'number' ? initial : undefined} />
                <div className="rank-side">
                  {runs}
                  {wickets}
                  <p className="rank-key">Player totals include the current match.</p>
                </div>
              </div>
            ))
          )}
        </>
      )}
    </>
  )
}
