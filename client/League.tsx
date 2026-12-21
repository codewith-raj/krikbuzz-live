import { useEffect, useState, type ReactNode } from 'react'
import { clubs, fixture, type League } from '../shared/bpl.ts'
import { lineups } from '../shared/cricket.ts'
import { request } from './live.ts'

export function Crest({ name }: { name: string }) {
  const club = clubs.find((c) => c.name === name)
  if (!club) return null
  return <img className="crest" src={'/bpl/' + club.code + '.webp'} alt="" width="42" height="42" />
}

export function LeagueBar({ open }: { open: (team?: number) => void }) {
  return (
    <section className="league-bar" aria-label="Bharat Premier League">
      <button className="bpl-title" onClick={() => open()}>
        <b>BPL</b>
        <span>Bharat Premier League</span>
      </button>
      <div className="clubs">
        {clubs.map((club, i) => (
          <button key={club.code} title={club.name} aria-label={club.name} onClick={() => open(i)}>
            <Crest name={club.name} />
            <span>{club.code}</span>
          </button>
        ))}
      </div>
      <button className="table-link" onClick={() => open()}>
        Points table{' '}
        <svg className="i" aria-hidden="true">
          <use href="#next" />
        </svg>
      </button>
    </section>
  )
}
export function LeagueBoard({
  game,
  finished,
  initial,
  online,
  children,
}: {
  game: number
  finished: boolean
  initial: number | 'fans' | undefined
  online: boolean
  children: ReactNode
}) {
  const [view, setView] = useState(initial === 'fans' ? 'Fan rankings' : 'BPL table')
  const [team, select] = useState(typeof initial === 'number' ? initial : undefined)
  const [league, setLeague] = useState<League>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    setFailed(false)
    void request<League>('/bpl')
      .then((data) => {
        if (active) setLeague(data)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [game, finished, online, attempt])
  useEffect(() => {
    if (league && team !== undefined)
      document.querySelector('.club-info')?.scrollIntoView({ block: 'nearest' })
  }, [league, team])
  const next = fixture(game + 1).map((id) => clubs[id])
  return (
    <>
      <div className="bpl-tabs">
        {['BPL table', 'Matches', 'Fan rankings'].map((label) => (
          <button
            key={label}
            aria-pressed={view === label}
            onClick={() => {
              setView(label)
              select(undefined)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'Fan rankings' ? (
        children
      ) : (
        <>
          {failed && (
            <p role="alert">
              Couldn’t refresh league results. <button onClick={() => retry(attempt + 1)}>Retry</button>
            </p>
          )}
          {!failed && !league && <p role="status">Loading results…</p>}
          {view === 'Matches' ? (
            <>
              <h3>Up next</h3>
              <div className="bpl-match">
                <Crest name={next[0].name} />
                <b>{next[0].name}</b>
                <small>vs</small>
                <b>{next[1].name}</b>
                <Crest name={next[1].name} />
              </div>
              <h3>Recent results</h3>
              {league?.recent.map(({ game, first, second }, i) => {
                const [a, b] = fixture(game).map((id) => clubs[id])
                return (
                  <div className="bpl-match" key={i}>
                    <Crest name={a.name} />
                    <b>
                      {a.code} {first}
                    </b>
                    <small>{first === second ? 'Tie' : (first > second ? a : b).code + ' won'}</small>
                    <b>
                      {second} {b.code}
                    </b>
                    <Crest name={b.name} />
                  </div>
                )
              })}
            </>
          ) : (
            league && (
              <>
                <div className="bpl-head">
                  <span aria-label="Position">#</span>
                  <span>Team</span>
                  <span>P</span>
                  <span>W</span>
                  <span>L</span>
                  <span>T</span>
                  <span>Pts</span>
                </div>
                {league.table.map((row, i) => (
                  <div key={row.code}>
                    <button
                      className={'bpl-row' + (i === 0 ? ' top-club' : '')}
                      aria-expanded={team === row.id}
                      onClick={() => select(team === row.id ? undefined : row.id)}
                    >
                      <span>{i + 1}</span>
                      <span className="club-name">
                        <Crest name={row.name} />
                        <span>
                          {row.name}
                          <small>{row.code}</small>
                        </span>
                      </span>
                      <span>{row.played}</span>
                      <span>{row.wins}</span>
                      <span>{row.losses}</span>
                      <span>{row.ties}</span>
                      <strong>{row.points}</strong>
                    </button>
                    {team === row.id && (
                      <section className="club-info">
                        <div>
                          <Crest name={row.name} />
                          <h3>{row.name}</h3>
                          <p>{row.region}</p>
                        </div>
                        <ol>
                          {lineups[row.id].map((player) => (
                            <li key={player}>{player}</li>
                          ))}
                        </ol>
                      </section>
                    )}
                  </div>
                ))}
                <p className="note">
                  Simulated league · 2 points per win, 1 per tie. Equal points are ranked by wins, then
                  team number. Select a team to see its squad.
                </p>
              </>
            )
          )}
        </>
      )}
    </>
  )
}
