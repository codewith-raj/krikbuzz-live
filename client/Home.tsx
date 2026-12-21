import { useEffect, useState, type ReactNode } from 'react'
import { get, set } from 'idb-keyval'
import {
  clubs,
  fixture,
  finalGame,
  leagueGames,
  stage,
  type Playoff,
  type GameResult,
  type League,
} from '../shared/bpl.ts'
import { request } from './live.ts'
import { Crest } from './League.tsx'
import { Icon } from './score.tsx'

export function useLeague(
  game: number | undefined,
  finished: boolean,
  online: boolean,
  startCycle: number,
) {
  const [league, setLeague] = useState<League>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (game === undefined) return
    let active = true
    const key = 'bpl:standings:v3'
    setFailed(false)
    void (async () => {
      const cached = await get<League>(key).catch(() => undefined)
      if (!active) return
      if (cached?.startCycle === startCycle)
        setLeague((old) => (old?.startCycle === startCycle ? old : cached))
      if (!online) return
      try {
        const data = await request<League>('/bpl')
        if (active && data.startCycle === startCycle) {
          setLeague(data)
          void set(key, data).catch(() => {})
        }
      } catch {
        if (active) setFailed(true)
      }
    })()
    return () => {
      active = false
    }
  }, [game, finished, online, attempt, startCycle])
  return {
    league: league?.startCycle === startCycle ? league : undefined,
    failed,
    refresh: () => retry((value) => value + 1),
  }
}

type OpenTeam = (id: number) => void
function MatchCard({
  game,
  open,
  result,
  slot,
}: {
  game: number
  open: OpenTeam
  result?: GameResult
  slot?: Playoff
}) {
  if (game > leagueGames && !slot?.sides)
    return (
      <article className="fixture-card future-round">
        <div className="match-label">{stage(game)}</div>
        <strong>{slot?.labels.join(' vs ') ?? 'Awaiting qualification'}</strong>
      </article>
    )
  const [a, b] = slot?.sides ?? fixture(game)
  const tied = result?.first === result?.second
  const winner = slot?.winner ?? (result && !tied ? (result.first > result.second ? a : b) : undefined)
  return (
    <article className="fixture-card">
      {result ? (
        <div className="match-label">
          {winner === undefined ? 'Match tied' : clubs[winner].code + ' won'}
        </div>
      ) : (
        <div className="match-label">{slot ? stage(game) : 'Match ' + game}</div>
      )}
      <div className="pair">
        {[a, b].map((id, i) => (
          <button key={id} aria-label={'View ' + clubs[id].name + ' squad'} onClick={() => open(id)}>
            <Crest name={clubs[id].name} />
            <span>{clubs[id].code}</span>
            {result && <strong>{i === 0 ? result.first : result.second}</strong>}
          </button>
        ))}
      </div>
    </article>
  )
}

export function Home({
  children,
  game,
  open,
  board,
  online,
  data,
}: {
  children: ReactNode
  game: number
  open: OpenTeam
  board: () => void
  online: boolean
  data: ReturnType<typeof useLeague>
}) {
  const { league, failed, refresh } = data
  const left = finalGame - game
  const champion = league?.playoffs.at(-1)?.winner
  const [offset, setOffset] = useState(0)
  const [perPage, setPerPage] = useState(() => (window.matchMedia('(max-width:600px)').matches ? 2 : 3))
  useEffect(() => {
    const screen = window.matchMedia('(max-width:600px)')
    function resize() {
      setPerPage(screen.matches ? 2 : 3)
      setOffset(0)
    }
    screen.addEventListener('change', resize)
    return () => screen.removeEventListener('change', resize)
  }, [])
  useEffect(() => setOffset(0), [game])
  return (
    <>
      <section className="league-bar" aria-label="Bharat Premier League">
        <div className="bpl-heading">
          <h1 className="bpl-title">
            <b>BPL</b>Bharat Premier League
          </h1>
          <button className="bpl-shortcut" aria-label="Open BPL leaderboard" onClick={board}>
            <svg
              viewBox="0 0 24 24"
              width="21"
              height="21"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M6 4h12v4a6 6 0 0 1-12 0zM6 6H2q0 6 6 6m10-6h4q0 6-6 6m-4 2v5m-5 1h10" />
            </svg>
          </button>
        </div>
        <div className="clubs">
          {clubs.map((club, i) => (
            <button key={club.code} title={club.name} aria-label={club.name} onClick={() => open(i)}>
              <Crest name={club.name} />
              <span>{club.code}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="home-grid">
        <div className="spotlight">{children}</div>
        <section className="schedule">
          <div className="between">
            <h2>{left ? 'Upcoming fixtures' : 'BPL final'}</h2>
            <div className="schedule-controls">
              <button
                aria-label="Previous fixtures"
                disabled={!offset}
                onClick={() => setOffset(offset - perPage)}
              >
                <Icon name="next" />
              </button>
              <button
                aria-label="Next fixtures"
                disabled={offset + perPage >= left}
                onClick={() => setOffset(offset + perPage)}
              >
                <Icon name="next" />
              </button>
            </div>
          </div>
          <div className="game-strip" aria-live="polite">
            {Array.from({ length: Math.max(0, Math.min(left - offset, perPage)) }, (_, i) => i + 1).map(
              (n) => (
                <MatchCard
                  key={game + n + offset}
                  game={game + n + offset}
                  open={open}
                  slot={league?.playoffs[game + n + offset - leagueGames - 1]}
                />
              ),
            )}
          </div>
          {!left && (
            <div className="champion">
              {champion != null ? (
                <>
                  <Crest name={clubs[champion].name} />
                  {clubs[champion].name} · BPL champions
                </>
              ) : (
                'Championship match in progress'
              )}
            </div>
          )}
        </section>
        <section className="standings">
          <div className="between">
            <h2>Points table</h2>
            <button className="table-link" aria-label="Points table" onClick={board}>
              Full table <Icon name="next" />
            </button>
          </div>
          {failed ? (
            <p role="alert">
              Couldn’t update standings. <button onClick={refresh}>Retry</button>
            </p>
          ) : !online ? (
            <p className="note">Updates paused</p>
          ) : !league ? (
            <p role="status">Loading standings…</p>
          ) : null}
          {league && (
            <table className={league.completed ? 'has-results' : ''}>
              <thead>
                <tr>
                  <th scope="col">Team</th>
                  <th scope="col" title="Played">
                    P
                  </th>
                  <th scope="col" title="Won">
                    W
                  </th>
                  <th scope="col" title="Lost">
                    L
                  </th>
                  <th scope="col">Pts</th>
                </tr>
              </thead>
              <tbody>
                {league.table.map((row, i) => (
                  <tr key={row.code}>
                    <th scope="row">
                      <button onClick={() => open(row.id)}>
                        <span>{i + 1}</span>
                        <Crest name={row.name} />
                        <strong>{row.name}</strong>
                      </button>
                    </th>
                    <td>{row.played}</td>
                    <td>{row.wins}</td>
                    <td>{row.losses}</td>
                    <td>{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {league && (
          <section className="recent">
            <h2>Recent results</h2>
            {!league.recent.length && (
              <p className="note">The first result will appear when Match 1 ends.</p>
            )}
            <div className="game-strip">
              {league.recent.map((result, i) => (
                <MatchCard
                  key={i}
                  game={result.game}
                  result={result}
                  slot={league.playoffs[result.game - leagueGames - 1]}
                  open={open}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
