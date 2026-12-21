import { useEffect, useState, type ReactNode } from 'react'
import { clubs, fixture, type League } from '../shared/bpl.ts'
import { squads } from '../shared/cricket.ts'

export function Crest({ name }: { name: string }) {
  const club = clubs.find((c) => c.name === name)
  if (!club) return null
  return <img className="crest" src={'/bpl/' + club.code + '.webp'} alt="" width="42" height="42" />
}

export function Squad({ id }: { id: number }) {
  const club = clubs[id]
  return (
    <section className="club-info">
      <div className="club-banner">
        <Crest name={club.name} />
        <div>
          <small>{club.code} · Playing XI</small>
          <h3>{club.name}</h3>
          <p>{club.region}</p>
        </div>
      </div>
      <ol>
        {squads[id].map((player, i) => (
          <li key={player.name}>
            <span className="slot">{String(i + 1).padStart(2, '0')}</span>
            <strong>{player.name}</strong>
            {player.captain && <b className="captain">Captain</b>}
            <span className="position">{player.role}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
export function LeagueBoard({
  game,
  league,
  failed,
  refresh,
  initial,
  children,
}: {
  game: number
  league?: League
  failed: boolean
  refresh: () => void
  initial: number | 'fans' | undefined

  children: ReactNode
}) {
  const [view, setView] = useState(initial === 'fans' ? 'Fan rankings' : 'BPL table')
  const [team, select] = useState(typeof initial === 'number' ? initial : undefined)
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
              Couldn’t refresh league results. <button onClick={refresh}>Retry</button>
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
                    {team === row.id && <Squad id={row.id} />}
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
