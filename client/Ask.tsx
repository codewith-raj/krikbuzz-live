import { useEffect, useRef, useState } from 'react'
import { Icon } from './score.tsx'
import { explain, path, request, type Session } from './live.ts'
import { Crest } from './League.tsx'
import { fixture, clubs, finalGame } from '../shared/bpl.ts'
import {
  askLimit,
  gameForCycle,
  ballsLeft,
  overs,
  score,
  rate,
  needed,
  required,
  type AskEntry,
  type Snapshot,
  type Evidence,
} from '../shared/cricket.ts'
type Voice = {
  start: () => void
  abort: () => void
  lang: string
  onend: () => void
  onerror: (event: { error: string }) => void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
}
const speech = window as Window & {
  SpeechRecognition?: new () => Voice
  webkitSpeechRecognition?: new () => Voice
}
const Recognition = speech.SpeechRecognition ?? speech.webkitSpeechRecognition

const tabKey = 'bpl:ask:guest'
const clock = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  day: 'numeric',
  month: 'short',
})
function tabHistory(): AskEntry[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(tabKey) ?? '[]')
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}

function MatchInsights({ s, online }: { s: Snapshot; online: boolean }) {
  const sides = fixture(s.bpl ?? 1, s.playoffs).map((id) => clubs[id])
  const batting = sides[s.innings - 1]
  const balls = s.balls.filter((b) => b.innings === s.innings)
  const boundaryCount = balls.filter((b) => b.batRuns === 4 || b.batRuns === 6).length
  let count = 0,
    runs = 0
  for (let i = balls.length - 1; i >= 0; i--) {
    if (count === 6 && balls[i].legal) break
    runs += balls[i].totalRuns
    if (balls[i].legal) count++
  }
  return (
    <div className="ai-insights">
      <div className="ai-match">
        <div className="ai-clubs">
          {sides.map((c) => (
            <div key={c.code} title={c.name}>
              <Crest name={c.name} />
              <b>{c.code}</b>
            </div>
          ))}
        </div>
        <div className="ai-total">
          <span>
            BPL · {s.bpl === finalGame ? 'Final' : 'Match ' + (s.bpl ?? s.cycle)} ·{' '}
            {online ? (s.result ? 'Result' : s.ended ? 'Break' : 'Live') : 'Paused'}
          </span>
          <strong>
            {batting.code} {score(s)} <em>{overs(s.legalBalls)} ov</em>
          </strong>
          <span>
            {s.result ??
              (s.ended
                ? 'Target ' + (s.runs + 1)
                : s.first
                  ? needed(s) + ' needed off ' + ballsLeft(s) + ' balls'
                  : batting.name + ' batting')}
          </span>
        </div>
      </div>
      <dl>
        <div>
          <dt>Run rate</dt>
          <dd>{s.legalBalls ? rate(s).toFixed(2) : '—'}</dd>
        </div>
        <div>
          <dt>{s.first && !s.ended ? 'Required rate' : 'Boundaries'}</dt>
          <dd>{s.first && !s.ended ? required(s).toFixed(2) : boundaryCount}</dd>
        </div>
        <div>
          <dt>{count === 6 ? 'Last 6 balls' : 'So far'}</dt>
          <dd>
            {runs} {runs === 1 ? 'run' : 'runs'}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function useVoice(write: (text: string) => void, warn: (message: string) => void) {
  const ref = useRef<Voice | null>(null)
  const [listening, listen] = useState(false)
  function stop() {
    const v = ref.current
    ref.current = null
    listen(false)
    v?.abort()
  }
  useEffect(
    () => () => {
      const v = ref.current
      ref.current = null
      v?.abort()
    },
    [],
  )
  function record() {
    if (!Recognition || ref.current) return
    warn('')
    try {
      const v = (ref.current = new Recognition())
      v.lang = 'en-IN'
      v.onresult = (e) => {
        if (v !== ref.current) return
        const spoken = e.results[0]?.[0]?.transcript?.trim()
        if (spoken) write(spoken.slice(0, 300))
        else warn('No speech detected. Try again or type a question.')
      }
      v.onend = () => {
        if (v === ref.current) {
          ref.current = null
          listen(false)
        }
      }
      v.onerror = (e) => {
        if (v !== ref.current) return
        warn(
          e.error === 'not-allowed' || e.error === 'service-not-allowed'
            ? 'Microphone denied. Type your question.'
            : 'Couldn’t hear that. Try again or type a question.',
        )
        stop()
      }
      listen(true)
      v.start()
    } catch {
      stop()
      warn('Voice input unavailable. Please type.')
    }
  }
  return { listening, record, stop }
}

type Props = { s: Snapshot; online: boolean; session?: Session; show: (v: Evidence) => void }
export function Ask({ s, online, session, show }: Props) {
  const [text, write] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState<'ask' | 'history' | 'clear' | 'evidence'>()
  const [selected, select] = useState<AskEntry>()
  const [history, update] = useState<AskEntry[]>(() => (session ? [] : tabHistory()))
  const [past, browse] = useState(false)
  const [confirm, confirmClear] = useState(false)
  const latest = useRef<Evidence | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const { listening, record, stop } = useVoice((q) => {
    write(q)
    input.current?.focus()
  }, warn)
  const disabled = !!busy || !online || listening
  const prompts = s.result
    ? ['Match top scorer?', 'Who won the match?', 'How many boundaries?', 'Last over runs?']
    : [
        s.innings === 2 ? 'Who leads this chase?' : 'Who leads this innings?',
        s.legalBalls >= 6 ? 'Last over runs?' : 'How many boundaries?',
        s.first && !s.ended ? 'Required run rate?' : 'How many wickets?',
        s.ended ? 'Match top scorer?' : 'Current partnership?',
      ]
  function choose(entry: AskEntry) {
    warn('')
    select(entry)
    browse(false)
    confirmClear(false)
  }
  async function ask(question: string) {
    const q = question.trim()
    if (disabled || !q) return
    wait('ask')
    warn('')
    try {
      const answer = await request<Evidence>(path + '/ask', { question: q }, session)
      const { balls, ...compact } = answer
      const entry = {
        ...compact,
        game: balls[0]?.score.bpl ?? gameForCycle(s, answer.cycle),
        question: q,
        at: Date.now(),
      }
      latest.current = answer
      choose(entry)
      write('')
      const items = [entry, ...history].slice(0, askLimit)
      update(items)
      if (!session) {
        try {
          sessionStorage.setItem(tabKey, JSON.stringify(items))
        } catch {
          warn('History is only available until you reload.')
        }
      }
    } catch (e) {
      write(q)
      warn(explain(e))
    } finally {
      wait(undefined)
    }
  }
  async function toggleHistory() {
    warn('')
    confirmClear(false)
    if (past) {
      browse(false)
      return
    }
    browse(true)
    if (!session || !online) return
    wait('history')
    try {
      update(
        (await request<{ history: AskEntry[] }>(path + '/ask/history', undefined, session)).history,
      )
    } catch (e) {
      warn(explain(e))
    } finally {
      wait(undefined)
    }
  }
  async function clear() {
    wait('clear')
    warn('')
    try {
      if (session) await request(path + '/ask/history', undefined, session, 'DELETE')
      else sessionStorage.removeItem(tabKey)
      update([])
      select(undefined)
      latest.current = undefined
      confirmClear(false)
    } catch (e) {
      warn(explain(e))
    } finally {
      wait(undefined)
    }
  }
  async function evidence(entry: AskEntry) {
    wait('evidence')
    warn('')
    try {
      const ids = new Set(entry.ballIds)
      const local = latest.current?.asOfSeq === entry.asOfSeq ? latest.current.balls : s.balls
      let balls = local.filter((b) => b.cycle === entry.cycle && ids.has(b.seq))
      if (balls.length !== ids.size) {
        const data = await request<{ balls: Evidence['balls'] }>(
          path + '/balls?since=' + (entry.ballIds[0] - 1) + '&through=' + entry.asOfSeq,
        )
        balls = data.balls.filter((b) => b.cycle === entry.cycle && ids.has(b.seq))
      }
      if (balls.length !== ids.size) {
        warn('Some supporting deliveries are unavailable.')
        return
      }
      show({ ...entry, balls })
    } catch (e) {
      warn(explain(e))
    } finally {
      wait(undefined)
    }
  }
  return (
    <section className="ask" id="ask" aria-labelledby="ask-title" tabIndex={-1}>
      <div className="between ai-head">
        <h2 id="ask-title">
          <Icon name="spark" />
          Ask the Match <span>AI</span>
        </h2>
        <button
          aria-expanded={past}
          disabled={!!busy || listening}
          onClick={() => void toggleHistory()}
        >
          <Icon name={past ? 'close' : 'clock'} />
          {past ? 'Back' : 'History'}
        </button>
      </div>
      <MatchInsights s={s} online={online} />
      <div className="ai-body">
        {past ? (
          <div className="ai-history">
            <div className="between">
              <h3>Chat history</h3>
              {!!history.length && !confirm && (
                <button
                  className="textbtn"
                  disabled={!!busy || (!!session && !online)}
                  onClick={() => confirmClear(true)}
                >
                  Clear history
                </button>
              )}
            </div>
            {confirm ? (
              <div className="ai-confirm">
                Clear all saved answers?
                <button disabled={!!busy} onClick={() => confirmClear(false)}>
                  Cancel
                </button>
                <button disabled={!!busy} onClick={() => void clear()}>
                  Clear all
                </button>
              </div>
            ) : null}
            <p>
              {session
                ? online
                  ? 'Saved to your account'
                  : 'Offline · Showing loaded answers'
                : 'Saved in this tab'}{' '}
              · Last {askLimit} questions
            </p>
            {busy === 'history' ? (
              <p role="status">Loading history…</p>
            ) : history.length ? (
              <ol>
                {history.map((item, i) => (
                  <li key={item.at + '-' + i}>
                    <button disabled={!!busy || confirm} onClick={() => choose(item)}>
                      <span>
                        Match {item.game ?? item.cycle} · {clock.format(item.at)}
                      </span>
                      <strong>{item.question}</strong>
                      <span>{item.answer}</span>
                      <Icon name="next" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              !error && <p className="ai-empty">Ask about a player or over to start your history.</p>
            )}
          </div>
        ) : (
          <>
            <div aria-live="polite">
              {busy === 'ask' ? (
                <p className="ai-progress" role="status">
                  Checking the scorebook…
                </p>
              ) : (
                selected && (
                  <article className="answer">
                    <strong>{selected.question}</strong>
                    <p>{selected.answer}</p>
                    <small>
                      {selected.source} · Match {selected.game ?? selected.cycle} · #{selected.asOfSeq}
                    </small>
                    <div className="between">
                      {selected.ballIds.length > 0 && (
                        <button
                          className="textbtn"
                          disabled={!!busy || listening}
                          onClick={() => void evidence(selected)}
                        >
                          Show {selected.ballIds.length}{' '}
                          {selected.ballIds.length === 1 ? 'ball' : 'balls'} <Icon name="next" />
                        </button>
                      )}
                      <button
                        className="textbtn"
                        disabled={disabled}
                        onClick={() => void ask(selected.question)}
                      >
                        Ask again <Icon name="replay" />
                      </button>
                    </div>
                  </article>
                )
              )}
            </div>
            <h3>Suggested questions</h3>
            <div className="ai-prompts">
              {prompts.map((q, i) => (
                <button
                  key={i}
                  className={i === 0 ? 'question' : undefined}
                  disabled={disabled}
                  onClick={() => void ask(q)}
                >
                  {q}
                  <Icon name="next" />
                </button>
              ))}
            </div>
            <form
              className="row composer"
              onSubmit={(e) => {
                e.preventDefault()
                void ask(text)
              }}
            >
              <input
                ref={input}
                aria-label="Question"
                placeholder="Ask about this match"
                maxLength={300}
                value={text}
                readOnly={!!busy || listening}
                onChange={(e) => write(e.target.value)}
              />
              <button className="action" disabled={disabled || !text.trim()}>
                Ask <Icon name="next" />
              </button>
            </form>
            <div className="between ai-voice">
              {Recognition ? (
                <button
                  disabled={!listening && (!online || !!busy)}
                  aria-pressed={listening}
                  onClick={listening ? stop : record}
                >
                  <svg className="i" viewBox="0 0 24 24" aria-hidden>
                    <rect x="9" y="2" width="6" height="13" rx="3" />
                    <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
                  </svg>
                  {listening ? 'Listening · Cancel' : 'Voice Ask'}
                </button>
              ) : (
                <span>Voice unavailable in this browser</span>
              )}
              <span>
                {!online
                  ? 'Offline'
                  : listening
                    ? 'Speak now'
                    : text
                      ? text.length + ' / 300'
                      : session
                        ? 'Saved to account'
                        : 'Saved in this tab'}
              </span>
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  )
}
