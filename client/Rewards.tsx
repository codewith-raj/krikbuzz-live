import { useEffect, useState } from 'react'
import type { FanProfile } from '../shared/fanZone.ts'
import { Coin } from './Profile.tsx'
import { Icon } from './score.tsx'
import { markets } from '../shared/predictions.ts'

type Win = FanProfile['recent'][number] & { count: number; xp: number }
const id = (w: FanProfile['recent'][number]) => [w.room, w.cycle, w.innings, w.over, w.at].join('-')

// The wallet and the celebration use the same committed profile. This marker
// only controls notices in this tab, including across a broadcast handoff.
export function Rewards({
  profile,
  user,
  paused,
}: {
  profile?: FanProfile
  user: string
  paused: boolean
}) {
  const [wins, queue] = useState<Win[]>([])
  useEffect(() => {
    if (!profile) return
    const key = 'reward-progress'
    const last = sessionStorage.getItem(key)
    const count = profile.totals.settled
    const previous = last?.startsWith(user + '/') ? Number(last.slice(user.length + 1)) : undefined
    if (previous !== undefined && previous >= count) return
    sessionStorage.setItem(key, user + '/' + count)
    if (previous === undefined) return
    const newWins = profile.recent
      .slice(0, count - previous)
      .filter((w) => w.points > 0)
      .reverse()
    const groups = new Map<string, Win>()
    for (const row of newWins) {
      const prior = groups.get(id(row))
      const official = row.question === 'runs'
      if (!prior)
        groups.set(id(row), {
          ...row,
          points: official ? row.points : 0,
          xp: official ? 0 : row.points,
          count: 1,
        })
      else {
        prior.count++
        if (official) prior.points += row.points
        else prior.xp += row.points
        prior.tokens += row.tokens
      }
    }
    if (groups.size) queue((old) => [...old, ...groups.values()])
  }, [user, profile])
  const win = wins[0]
  const [hover, hold] = useState(false)
  useEffect(() => {
    if (paused) {
      hold(false)
      return
    }
    if (!win || hover) return
    const timer = window.setTimeout(() => queue((items) => items.slice(1)), 6500)
    return () => clearTimeout(timer)
  }, [win, paused, hover])
  if (!win || paused) return null
  return (
    <aside
      className="win-notice"
      key={id(win)}
      aria-label="Prediction reward"
      onMouseEnter={() => hold(true)}
      onMouseLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
    >
      <div className="win-medal" aria-hidden="true">
        <svg viewBox="0 0 80 80" fill="none" stroke="#ffdc82" strokeWidth="2.5" strokeLinecap="round">
          <path d="M32 68Q6 63 9 34M48 68Q74 63 71 34" />
          <path d="M22 64l-12-5m6-2L6 47m19 14l-5-9m38 12 12-5m-6-2 10-10m-19 14 5-9" />
          <path
            fill="#ffdc82"
            stroke="none"
            d="M40 1l2.5 6 6 .5-5 4.5 1.5 6-5-3.5-5 3.5 1.5-6-5-4.5 6-.5zM13 13l2 6 5 2-5 2-2 5-2-5-5-2 5-2zM67 13l2 6 5 2-5 2-2 5-2-5-5-2 5-2z"
          />
        </svg>
        {win.tokens ? <Coin /> : <Icon name="predict" />}
      </div>
      <div role="status" aria-atomic="true">
        <small>
          {win.room === 'demo' ? 'BPL' : 'RSC'} · Match {win.game} · Over {win.over}
        </small>
        <strong>
          {win.count > 1
            ? win.count + ' rewarded picks!'
            : win.tokens
              ? 'Exact prediction!'
              : 'Close pick!'}
        </strong>
        <div className="win-payout">
          {win.points > 0 && <b>+{win.points} points</b>}
          {win.xp > 0 && <b>+{win.xp} XP</b>}
          {win.tokens > 0 && (
            <b>
              <Coin />+{win.tokens} Krik token{win.tokens > 1 ? 's' : ''}
            </b>
          )}
        </div>
        <p>
          {win.count === 1
            ? (win.question === 'runs' && win.runs != null
                ? win.runs + (win.runs === 1 ? ' run' : ' runs')
                : markets[win.question].label + ' · ' + win.actual) + ' · '
            : ''}
          Wallet updated
        </p>
      </div>
      <button
        aria-label="Dismiss reward"
        onClick={() => {
          hold(false)
          queue((items) => items.slice(1))
        }}
      >
        <Icon name="close" />
      </button>
    </aside>
  )
}
