import { useEffect, useState, type ReactNode } from 'react'
import {
  clubs,
  fixture,
  finalGame,
  leagueGames,
  stage,
  playerLeaders,
  combinePlayers,
  matchPlayers,
} from '../shared/bpl.ts'
import { regions, groups, rscStage, rscFixture, rscFinal, rscGames } from '../shared/rsc.ts'
import { quantity, type Snapshot } from '../shared/cricket.ts'
import type { Schedule, Room, Tournament, Tournaments } from '../shared/schedule.ts'
import { request } from './live.ts'
import { Crest, CupLogo } from './League.tsx'
import { Icon } from './score.tsx'

export type Channel = {
  room: Room
  initial?: Snapshot
  schedule?: Schedule
  offset: number
  offlineId?: string
}
type Feed = { schedule?: Schedule; matches: Snapshot[] }
export function Broadcast({ children }: { children: (c: Channel) => ReactNode }) {
  const [channel, set] = useState<Channel>()
  useEffect(() => {
    let stopped = false,
      timer: number,
      loading = false
    let current: Channel | undefined
    async function check() {
      if (stopped || loading) return
      loading = true
      clearTimeout(timer)
      let delay = 3500
      try {
        let schedule = current ? await request<Schedule | null>('/schedule') : null
        if (!schedule || current?.room !== schedule.active || !current.initial) {
          const feed = await request<Feed>('/matches?active=1')
          if (stopped) return
          schedule = feed.schedule ?? null
          const room = schedule?.active ?? 'demo'
          current = {
            room,
            initial: schedule
              ? feed.matches.find((m) => m.id === (room === 'demo' ? 'bpl' : room))
              : undefined,
            offset: 0,
          }
          try {
            localStorage.setItem('broadcast:room', room === 'demo' && schedule ? 'bpl' : room)
          } catch {
            /* Private mode */
          }
        }
        if (!schedule) {
          if (!stopped) set(current!)
          delay = 0
          return
        }
        current = { ...current!, offset: schedule.now - Date.now(), schedule }
        if (!stopped) set(current)
        delay = Math.max(150, Math.min(60000, schedule.changeAt - schedule.now + 60))
      } catch {
        if (!current && !stopped) {
          let room: Room = 'demo'
          try {
            const saved = localStorage.getItem('broadcast:room')
            if (saved === 'bpl') {
              set({ room, offset: 0, offlineId: 'bpl' })
              return
            }
            if (saved === 'rsc') room = 'rsc'
          } catch {
            /* Private mode */
          }
          set({ room, offset: 0 })
        }
      } finally {
        loading = false
        if (!stopped && delay) timer = window.setTimeout(check, delay)
      }
    }
    const wake = () => {
      if (!document.hidden) void check()
    }
    void check()
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])
  return channel ? (
    children(channel)
  ) : (
    <main className="page loading">
      <h2>Krikbuzz Live</h2>
      <div className="skeleton" />
      <p role="status">Connecting to the match…</p>
    </main>
  )
}
function Countdown({ end, offset }: { end: number; offset: number }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 500)
    return () => clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.ceil((end - now - offset) / 1000))
  return (
    <time role="timer">
      {[Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </time>
  )
}
export function OnAir({
  schedule,
  offset,
  online,
  board,
}: {
  schedule: Schedule
  offset: number
  online: boolean
  board: () => void
}) {
  const regional = schedule.active === 'rsc'
  return (
    <div className="on-air">
      <div>
        <span>
          {regional ? 'Rising Star Cup' : 'BPL'} • {online ? 'LIVE' : 'SYNCING'}
        </span>
        {regional && (
          <small>
            Next BPL Match in <Countdown end={schedule.nextBpl} offset={offset} />
          </small>
        )}
      </div>
      <a href="/?matchId=demo" className="demo-link">
        Try 5-over demo →
      </a>
      <button onClick={board}>
        Tournaments <Icon name="next" />
      </button>
    </div>
  )
}

function useTournaments(s: Snapshot) {
  const [data, set] = useState<Tournaments>()
  const [retry, refresh] = useState(0)
  const [error, failed] = useState(false)
  useEffect(() => {
    let stop = false
    failed(false)
    void request<Tournaments>('/tournaments')
      .then((v) => {
        if (!stop) set(v)
      })
      .catch(() => {
        if (!stop) failed(true)
      })
    const wake = () => refresh((i) => i + 1)
    window.addEventListener('online', wake)
    return () => {
      stop = true
      window.removeEventListener('online', wake)
    }
  }, [s.cycle, retry])
  return {
    data,
    notice: error ? (
      <button className="textbtn" onClick={() => refresh((i) => i + 1)}>
        Refresh tournament data
      </button>
    ) : !data ? (
      <p role="status">Updating standings…</p>
    ) : null,
  }
}
function Points({
  data,
  group,
  open,
}: {
  data: Tournament
  group: number
  open?: (id: number) => void
}) {
  const rsc = data.tables.length > 1
  return (
    <table className="cup-points">
      <thead>
        <tr>
          <th>Team</th>
          <th>P</th>
          <th>W</th>
          <th>L</th>
          <th title="Tied">T</th>
          <th>NRR</th>
          <th>Pts</th>
        </tr>
      </thead>
      <tbody>
        {data.tables[group].map((r, i) => {
          const content = (
            <>
              <Crest name={r.name} />
              <span>{r.name}</span>
              <b>{r.code}</b>
            </>
          )
          return (
            <tr key={r.code} className={i === (rsc ? 1 : 3) ? 'advances' : ''}>
              <th scope="row">
                {open ? (
                  <button onClick={() => open(r.id + (rsc ? 8 : 0))} aria-label={r.name}>
                    {content}
                  </button>
                ) : (
                  <div>{content}</div>
                )}
              </th>
              <td>{r.played}</td>
              <td>{r.wins}</td>
              <td>{r.losses}</td>
              <td>{r.ties}</td>
              <td>{r.nrr == null ? '—' : (r.nrr > 0 ? '+' : '') + r.nrr.toFixed(3)}</td>
              <td>{r.points}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
function GroupPicker({ index, select }: { index: number; select: (n: number) => void }) {
  return (
    <div className="group-pick" aria-label="RSC groups">
      {groups.map((g, i) => (
        <button key={g} aria-label={'Group ' + g} aria-pressed={index === i} onClick={() => select(i)}>
          {g}
        </button>
      ))}
    </div>
  )
}
const stamp = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
function startTime(schedule: Schedule, room: Room, ahead: number) {
  if (room === 'demo')
    return schedule.nextBpl + (ahead - Number(schedule.active === 'demo')) * schedule.interval
  if (ahead === 0) return schedule.changeAt
  let start = schedule.active === 'demo' ? schedule.changeAt : schedule.now
  let remaining = schedule.rscRemaining + (ahead - 1) * schedule.rscMs
  let slot = schedule.nextBpl
  while (start + remaining >= slot) {
    remaining -= slot - start
    start = slot + schedule.bplMs
    slot += schedule.interval
  }
  return start + remaining
}
function Fixture({
  game,
  data,
  room,
  schedule,
}: {
  game: number
  data: Tournament
  room: Room
  schedule?: Schedule
}) {
  const rsc = room === 'rsc'
  const slot = data.playoffs[game - (rsc ? rscGames : leagueGames) - 1]
  const ids = slot ? slot.sides : rsc ? rscFixture(game) : fixture(game)
  const teams = ids?.map((id) => (rsc ? regions : clubs)[id])
  const result = data.results[game - 1]
  const ahead = game - data.results.length - 1
  const live = schedule?.active === room && ahead === 0
  const when = result
    ? 'Final'
    : live
      ? 'Live'
      : schedule
        ? stamp.format(startTime(schedule, room, ahead)) + ' IST'
        : 'Upcoming'
  return (
    <div className="cup-fixture">
      <small>
        {rsc ? 'RSC' : 'BPL'} · M{game} · {rsc ? rscStage(game) : stage(game)} <b>{when}</b>
      </small>
      {[0, 1].map((i) => (
        <div key={i}>
          {teams ? (
            <>
              <Crest name={teams[i].name} />
              {teams[i].name}
            </>
          ) : (
            slot?.labels[i]
          )}
          {result && <b>{i ? result.second : result.first}</b>}
        </div>
      ))}
    </div>
  )
}
type Props = { s: Snapshot; schedule?: Schedule; children: ReactNode }
export function RegionalHome({
  s,
  schedule,
  board,
  children,
  open,
}: Props & { board: (list?: boolean) => void; open: (id: number) => void }) {
  const game = s.rsc!
  const { data, notice } = useTournaments(s)
  const index = groups.indexOf(regions[rscFixture(game, s.playoffs)[0]].group)
  const [choice, select] = useState<number>()
  const group = choice ?? index
  return (
    <>
      <section className="league-bar cup-heading">
        <h1 className="bpl-title">
          <CupLogo />
          Rising Star Cup
        </h1>
        <span>36 teams · 6 groups · T20</span>
      </section>
      <div className="home-grid cup-grid">
        <div className="spotlight">{children}</div>
        <section className="cup-side">
          <div className="between">
            <h2>Group {groups[group]}</h2>
            <button className="textbtn" onClick={() => board()}>
              Standings <Icon name="next" />
            </button>
          </div>
          <GroupPicker index={group} select={select} />
          {notice}
          {data && <Points data={data.rsc} group={group} open={open} />}
          <p>Top two qualify · Win 4 · Tie 2</p>
        </section>
        {data && (
          <section className="cup-up">
            <div className="between">
              <h2>Upcoming fixtures</h2>
              <button className="textbtn" onClick={() => board(true)}>
                All matches <Icon name="next" />
              </button>
            </div>
            <div className="cup-list">
              {(['demo', 'rsc'] as Room[])
                .filter((room) => room === 'demo' || game < rscFinal)
                .sort((a, b) =>
                  schedule
                    ? startTime(schedule, a, a === 'demo' ? 0 : 1) -
                      startTime(schedule, b, b === 'demo' ? 0 : 1)
                    : 0,
                )
                .map((room) => (
                  <Fixture
                    key={room}
                    game={room === 'demo' ? data.demo.results.length + 1 : game + 1}
                    room={room}
                    data={data[room]}
                    schedule={schedule}
                  />
                ))}
            </div>
          </section>
        )}
        {data && data.rsc.results.length > 0 && (
          <section className="cup-recent">
            <h2>Recent results</h2>
            <div className="cup-list">
              {data.rsc.results
                .slice(-3)
                .reverse()
                .map((r) => (
                  <Fixture key={r.game} game={r.game} room="rsc" data={data.rsc} />
                ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
function Fixtures({ data, room, schedule }: { data: Tournament; room: Room; schedule?: Schedule }) {
  const current = Math.floor(data.results.length / 8)
  const [choice, set] = useState<number>()
  const page = choice ?? current
  const total = room === 'demo' ? finalGame : rscFinal
  return (
    <section>
      <div className="between cup-pager">
        <button disabled={!page} onClick={() => set(page - 1)}>
          Previous
        </button>
        <button onClick={() => set(undefined)}>
          M{page * 8 + 1} – {Math.min(page * 8 + 8, total)}
        </button>
        <button disabled={page * 8 + 8 >= total} onClick={() => set(page + 1)}>
          Next
        </button>
      </div>
      <div className="cup-list">
        {Array.from({ length: Math.min(8, total - page * 8) }, (_, i) => (
          <Fixture key={i} game={page * 8 + i + 1} data={data} room={room} schedule={schedule} />
        ))}
      </div>
    </section>
  )
}
function Seasons({ data, room }: { data: Tournament; room: Room }) {
  return (
    <section className="season-list">
      <h3>Recent completed seasons</h3>
      {!data.archives.length && (
        <p>The first season is underway. Champions and player awards appear here after the final.</p>
      )}
      {data.archives.map((a) => {
        const club = (room === 'demo' ? clubs : regions)[a.champion]
        return (
          <article key={a.start_cycle}>
            <Crest name={club.name} />
            <div>
              <small>{stamp.format(a.finished_at)} IST · Champions</small>
              <h3>{club.name}</h3>
              {room === 'rsc' && <strong>BPL draft qualifiers</strong>}
              <p>
                {a.awards.scorer &&
                  a.awards.scorer.name + ' · ' + quantity(a.awards.scorer.runs, 'run')}
                <br />
                {a.awards.taker &&
                  a.awards.taker.name + ' · ' + quantity(a.awards.taker.wickets, 'wicket')}
              </p>
            </div>
          </article>
        )
      })}
    </section>
  )
}
export function TournamentBoard({
  s,
  schedule,
  children,
  fans,
  fixtures,
  bpl,
}: Props & { fans: boolean; fixtures: boolean; bpl: (c: ReactNode) => ReactNode }) {
  const [room, switchTo] = useState<Room>(s.rsc ? 'rsc' : 'demo')
  const { data, notice } = useTournaments(s)
  const d = data?.[room]
  const [group, select] = useState(s.rsc ? Math.floor(rscFixture(s.rsc, s.playoffs)[0] / 6) : 0)
  const classic = room === 'demo' && !s.rsc && !s.exhibition
  const [tab, set] = useState(
    fixtures ? 'Fixtures' : fans && (s.rsc || s.exhibition) ? 'Fan rankings' : 'Standings',
  )
  const live =
    s.rsc && room === 'rsc' && s.rsc > (d?.results.length ?? 0)
      ? matchPlayers(s.rsc, s.balls, rscFixture(s.rsc, s.playoffs))
      : []
  const stats = playerLeaders(combinePlayers([d?.players ?? [], live]))
  return (
    <>
      <div className="tour-choose">
        {(['demo', 'rsc'] as const).map((id) => (
          <button
            key={id}
            aria-pressed={room === id}
            onClick={() => {
              switchTo(id)
              set('Standings')
            }}
          >
            {id === 'demo' ? (
              'Bharat Premier League'
            ) : (
              <>
                <CupLogo />
                Rising Star Cup
              </>
            )}
          </button>
        ))}
      </div>
      <div className="tour-views">
        {[
          classic ? 'League' : 'Standings',
          'Fixtures',
          'Seasons',
          ...(!classic && room === s.id ? ['Fan rankings'] : []),
        ].map((label, i) => (
          <button
            key={label}
            aria-pressed={i === 0 ? tab === 'Standings' : tab === label}
            onClick={() => set(i ? label : 'Standings')}
          >
            {label}
          </button>
        ))}
      </div>
      {classic && tab === 'Standings' ? (
        bpl(children)
      ) : tab === 'Fan rankings' ? (
        <section className="rank-fans">{children}</section>
      ) : (
        <>
          {notice}
          {d &&
            (tab === 'Fixtures' ? (
              <Fixtures key={room} data={d} room={room} schedule={schedule} />
            ) : tab === 'Seasons' ? (
              <Seasons data={d} room={room} />
            ) : (
              <section className="tour-standings">
                <div className="between">
                  <h3>{room === 'rsc' ? 'Group ' + groups[group] : 'Points table'}</h3>
                  <small>{d.results.length} matches completed</small>
                </div>
                {room === 'rsc' && <GroupPicker index={group} select={select} />}
                <Points data={d} group={room === 'rsc' ? group : 0} />
                <p>
                  {room === 'rsc'
                    ? 'Top two per group qualify. The four highest-ranked group winners go straight to the quarterfinals. The other eight qualifiers play pre-quarterfinals.'
                    : 'Top four advance to the playoffs.'}
                </p>
                <div className="cup-list">
                  {[stats.scorers, stats.takers].map((list, i) => (
                    <div className="cup-fixture" key={i}>
                      <small>{i ? 'Top wicket takers' : 'Top run scorers'}</small>
                      {!list.length && <p>Awaiting the first {i ? 'wicket' : 'run'}</p>}
                      {list.slice(0, 5).map((p) => (
                        <div key={p.name}>
                          <Crest name={(room === 'rsc' ? regions : clubs)[p.team].name} />
                          {p.name}
                          <b>{i ? p.wickets : p.runs}</b>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            ))}
        </>
      )}
    </>
  )
}
