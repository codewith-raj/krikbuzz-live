import { useEffect, useState } from 'react'
import { request, type useLive } from './live.ts'
type Health = {
  score: string
  worker: string
  pending: number
  generated: number
  fallback: number
  timedOut: number
  rejected: number
  unknown: number
}
export function Connection({ live }: { live: ReturnType<typeof useLive> }) {
  const [health, set] = useState<Health>()
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    let active = true
    const check = () =>
      request<Health>('/freshness')
        .then((h) => {
          if (active) set(h)
        })
        .catch(() => {
          if (active) set(undefined)
        })
    void check()
    const refresh = setInterval(check, 5000)
    const age = setInterval(() => tick(Date.now()), 1000)
    return () => {
      active = false
      clearInterval(refresh)
      clearInterval(age)
    }
  }, [])
  const m = live.metrics
  const last = live.snapshot?.balls.at(-1)
  const ms = (v: number | null) => (v === null ? 'Unknown' : v + ' ms')
  return (
    <details className="diagnostics">
      <summary>Connection details &amp; timing</summary>
      <dl>
        {Object.entries({
          WebSocket: live.status,
          'Contiguous sequence': live.snapshot?.seq ?? 'Unknown',
          'Last ball (device clock)':
            last && now >= last.timestamp
              ? Math.floor((now - last.timestamp) / 1000) + ' s ago'
              : 'Unknown',
          'Recovered balls': m.recovered,
          'Unresolved gaps': m.gaps,
          'Reconnect attempts': m.reconnects,
          'HTTP round trip': ms(m.rtt),
          'Last live delivery estimate': ms(m.latency),
          'Clock uncertainty': m.rtt === null ? 'Unknown' : '±' + ms(Math.ceil(m.rtt / 2) + 1),
          'Demo score': health?.score ?? 'Unknown',
          'Resident clock': health?.worker ?? 'Unknown',
          'Pending demo lines': health?.pending ?? 'Unknown',
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="note">
        Delivery estimates exclude replay. One clock sample per connection assumes stable server and
        device clocks.
      </p>
      {health && (
        <p>
          Recent demo annotations (up to 100) · {health.generated} AI · {health.fallback} template ·{' '}
          {health.rejected} with rejections · {health.timedOut} with timeouts · {health.unknown} without
          timeout data
        </p>
      )}
    </details>
  )
}
