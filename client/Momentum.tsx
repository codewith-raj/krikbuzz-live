import { useEffect, useState } from 'react'
import { overLimit, score, overs, sidesFor, type Snapshot } from '../shared/cricket.ts'
import { enabled } from './options.ts'
import type { estimate } from '../shared/estimate.ts'
function Estimate({ s }: { s: Snapshot }) {
  const [answer, set] = useState<ReturnType<typeof estimate>>()
  useEffect(() => {
    if (!s.first || s.result) return
    let worker: Worker | undefined
    try {
      worker = new Worker(new URL('./estimate.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e) => {
        set(e.data)
        worker?.terminate()
      }
      worker.onerror = () => {
        set(null)
        worker?.terminate()
      }
      const state = s.balls.at(-1)?.score
      worker.postMessage(state)
    } catch {
      set(null)
    }
    return () => worker?.terminate()
  }, [])
  const [a, b] = sidesFor(s)
  return (
    <div className="forecast">
      <strong>
        {s.result ??
          (!s.first
            ? 'Estimate available during the chase'
            : answer === undefined
              ? 'Estimating…'
              : answer
                ? b.code +
                  ' ' +
                  answer.chase +
                  '% · Tie ' +
                  answer.tied +
                  '% · ' +
                  a.code +
                  ' ' +
                  answer.defend +
                  '%'
                : 'Estimate unavailable')}
      </strong>
      {s.first && !s.result && (
        <p className="note">
          Simulated, uncalibrated · 256 trials with the same scoring rules, equal team strength and
          independent draws. No player form or pitch adjustments.
        </p>
      )}
    </div>
  )
}
export function Momentum({ s, review }: { s: Snapshot; review: (n: number[]) => void }) {
  const [open, toggle] = useState(false)
  const max = Math.max(1, s.runs, s.first ? s.first.runs + 1 : 0)
  const sides = sidesFor(s)
  const x = (n: number) => 8 + (n * 304) / (overLimit(s) * 6)
  const y = (n: number) => 125 - (n * 116) / max
  const groups = Object.values(Object.groupBy(s.balls, (b) => b.innings + '-' + b.over))
  return (
    <details className="momentum" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Match momentum</summary>
      {open && (
        <>
          <p>
            {sides[0].code} · Green &nbsp; {sides[1].code} · Blue &nbsp; ● Wicket
          </p>
          <svg
            viewBox="0 0 320 132"
            role="img"
            aria-label="Cumulative runs against legal deliveries, detailed by over below"
          >
            <path d="M8 8V125H312" fill="none" stroke="#849b8e" />
            {s.first && (
              <path d={'M8 125L312 ' + y(s.first.runs + 1)} stroke="#a25c13" strokeDasharray="5 3" />
            )}
            {[1, 2].map((i) => {
              const balls = s.balls.filter((b) => b.innings === i)
              const color = i === 1 ? '#107259' : '#3048a5'
              return (
                <g key={i}>
                  <polyline
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    points={
                      '8,125 ' +
                      balls.map((b) => x(b.score.legalBalls) + ',' + y(b.score.runs)).join(' ')
                    }
                  />
                  {balls
                    .filter((b) => b.wicket)
                    .map((b) => (
                      <circle
                        key={b.seq}
                        cx={x(b.score.legalBalls)}
                        cy={y(b.score.runs)}
                        r={3}
                        fill={color}
                      />
                    ))}
                </g>
              )
            })}
          </svg>
          <p className="note">
            0–{overLimit(s) * 6} legal balls · 0–{max} runs{' '}
            {s.first ? ' · Dashed line to target ' + (s.first.runs + 1) : ''}
          </p>
          {enabled('estimate') && <Estimate key={s.seq} s={s} />}
          <div className="over-list" aria-label="Review an over">
            {groups.map((g) => {
              const b = g!.at(-1)!
              return (
                <button
                  className="textbtn"
                  key={g![0].seq}
                  onClick={() => review(g!.map((b) => b.seq))}
                >
                  {sides[b.innings - 1].code} · {overs(b.score.legalBalls)} ov · {score(b.score)} →
                </button>
              )
            })}
          </div>
        </>
      )}
    </details>
  )
}
