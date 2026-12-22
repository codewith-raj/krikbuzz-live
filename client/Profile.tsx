import { markets, displayPick } from '../shared/predictions.ts'
import { useEffect, useState, type FormEvent } from 'react'
import { clubs } from '../shared/bpl.ts'
import { quantity } from '../shared/cricket.ts'
import { regions } from '../shared/rsc.ts'
import type { FanProfile } from '../shared/fanZone.ts'
import { explain, request, type Session } from './live.ts'
import { Crest } from './League.tsx'
import { Icon } from './score.tsx'

export function Coin() {
  return (
    <svg className="krik-coin" aria-hidden="true" viewBox="0 0 32 32" width="22" height="22">
      <circle cx="16" cy="17" r="14.5" fill="#b06909" />
      <circle cx="16" cy="15" r="14" fill="#ffd964" stroke="#ffeda6" />
      <circle cx="16" cy="15" r="10.5" fill="#f4b537" stroke="#bc7807" />
      <path fill="#653804" d="M10 22l2-14h4l-.9 6 5-6h4l-6 7 4 7h-4.6l-2.8-5.4-.8 5.4z" />
    </svg>
  )
}
export function useProfile(session: Session | undefined, revision: string) {
  const [saved, set] = useState<{ id: string; profile: FanProfile }>()
  const [error, warn] = useState('')
  const [retry, reload] = useState(0)
  useEffect(() => {
    let active = true
    warn('')
    if (session)
      void request<FanProfile>('/profile', undefined, session)
        .then((profile) => {
          if (active) set({ id: session.user.id, profile })
        })
        .catch((e) => {
          if (active) warn(explain(e))
        })
    else set(undefined)
    return () => {
      active = false
    }
  }, [session, revision, retry])
  return {
    data: saved && saved.id === session?.user.id ? saved.profile : undefined,
    error,
    refresh: () => reload((n) => n + 1),
    update: (profile: FanProfile) => {
      if (session) set({ id: session.user.id, profile })
    },
  }
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => Array.from(x)[0])
    .join('')
    .toUpperCase()
}
const milestones = [
  [0, 'Rookie'],
  [1, 'Opener'],
  [5, 'All-rounder'],
  [15, 'Match winner'],
  [50, 'Legend'],
] as const
export function Profile({
  session,
  account,
  save,
  signOut,
  predict,
}: {
  session: Session
  account: ReturnType<typeof useProfile>
  save: (next: Session) => void
  signOut: () => void
  predict: () => void
}) {
  const { data, error, refresh, update } = account
  const [edit, editing] = useState(false)
  const [saving, busy] = useState(false)
  const [notice, message] = useState('')
  const [league, choose] = useState<'all' | 'demo' | 'rsc'>('all')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const form = new FormData(e.currentTarget)
    busy(true)
    message('')
    try {
      const value = await request<FanProfile>(
        '/profile',
        {
          name: form.get('name'),
          bplTeam: form.get('bplTeam') || null,
          rscTeam: form.get('rscTeam') || null,
        },
        session,
        'PATCH',
      )
      update(value)
      save({ ...session, user: { ...session.user, name: value.name } })
      editing(false)
      message('Profile saved')
    } catch (e) {
      message(explain(e))
    } finally {
      busy(false)
    }
  }
  const stats = league === 'all' ? data?.totals : data?.byRoom[league]
  const tokens = data?.totals.tokens ?? 0
  const tier = milestones.findLastIndex(([n]) => tokens >= n)
  const next = milestones[tier + 1]
  const favs = [
    clubs.find((c) => c.code === data?.bplTeam),
    regions.find((c) => c.code === data?.rscTeam),
  ]
  return (
    <div className="fan-profile">
      <section className="profile-banner">
        <span className="profile-monogram">{initials(data?.name ?? session.user.name)}</span>
        <div>
          <small>
            {data ? milestones[tier][1] : 'Krikbuzz'} · {session.user.role}
          </small>
          <h3>{data?.name ?? session.user.name}</h3>
        </div>
        {data && !edit && (
          <button
            onClick={() => {
              editing(true)
              message('')
            }}
          >
            Edit profile
          </button>
        )}
      </section>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="textbtn" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading your stats…</p>}
      {data &&
        stats &&
        (edit ? (
          <form className="profile-edit" onSubmit={submit}>
            <label>
              Display name
              <input name="name" required maxLength={40} defaultValue={data.name} />
            </label>
            {(['bplTeam', 'rscTeam'] as const).map((field, i) => (
              <label key={field}>
                {i ? 'RSC' : 'BPL'} fan badge
                <select name={field} defaultValue={data[field] ?? ''}>
                  <option value="">Neutral fan</option>
                  {(i ? regions : clubs).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <p>These badges appear on your new fan chat messages.</p>
            <div>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  editing(false)
                  message('')
                }}
              >
                Cancel
              </button>
              <button className="action" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="fav-pair">
              {favs.map((team, i) => (
                <button
                  onClick={() => {
                    editing(true)
                    message('')
                  }}
                  key={i}
                >
                  {team ? <Crest name={team.name} /> : <span aria-hidden="true">+</span>}
                  <div>
                    <small>{i ? 'RSC' : 'BPL'} badge</small>
                    <strong>{team?.name ?? 'Choose team'}</strong>
                  </div>
                </button>
              ))}
            </div>
            <section className="wallet">
              <div>
                <Coin />
                <strong>{tokens.toLocaleString('en-IN')}</strong> Krik{' '}
                {tokens === 1 ? 'token' : 'tokens'}
              </div>
              {next ? (
                <>
                  <progress
                    value={tokens - milestones[tier][0]}
                    max={next[0] - milestones[tier][0]}
                    aria-label={'Progress to ' + next[1]}
                  />
                  <small>
                    {next[0] - tokens} more to reach <b>{next[1]}</b>
                  </small>
                </>
              ) : (
                <strong>Legend level reached</strong>
              )}
              <p>
                Each exact pick earns one token across both leagues. Tokens unlock fan titles and have
                no cash value.
              </p>
            </section>
            <section className="profile-form">
              <div className="between">
                <h3>Prediction stats</h3>
                <div>
                  {(['all', 'demo', 'rsc'] as const).map((id, i) => (
                    <button key={id} aria-pressed={id === league} onClick={() => choose(id)}>
                      {['All', 'BPL', 'RSC'][i]}
                    </button>
                  ))}
                </div>
              </div>
              <dl>
                {[
                  ['Points', data.rewards?.[league]?.official ?? '—'],
                  ['Settled', stats.settled],
                  ['Wins', stats.tokens],
                  [
                    'Accuracy',
                    stats.settled ? Math.round((100 * stats.tokens) / stats.settled) + '%' : '—',
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {stats.pending > 0 && <p>{stats.pending} awaiting settlement</p>}
            </section>
            <section className="reward-list">
              <p>Bonus challenges · {data.rewards?.[league]?.xp ?? 0} XP</p>
              <h3>Recent results · Both leagues</h3>
              {!data.recent.length ? (
                <p>Your results will appear here as overs finish.</p>
              ) : (
                data.recent.map((r) => (
                  <div key={[r.room, r.cycle, r.innings, r.over, r.question, r.at].join('-')}>
                    <div>
                      <b>
                        {r.room === 'demo' ? 'BPL' : 'RSC'} · M{r.game} ·{' '}
                        {r.innings === 1 ? '1st' : '2nd'} innings · Over {r.over}
                      </b>
                      <small>
                        {markets[r.question].label} · Pick {displayPick(r.bucket)}
                        {' · Actual ' +
                          (r.question === 'runs' && r.runs != null
                            ? quantity(r.runs, 'run')
                            : displayPick(r.actual))}
                      </small>
                    </div>
                    <span>
                      +{r.points} {r.question === 'runs' ? 'pts' : 'XP'}
                    </span>
                    {r.tokens > 0 && (
                      <strong>
                        <Coin />
                        +1
                      </strong>
                    )}
                  </div>
                ))
              )}
            </section>
            <button className="action" onClick={predict}>
              Predict an over <Icon name="next" />
            </button>
          </>
        ))}
      <button className="sign-out" disabled={saving} onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}
