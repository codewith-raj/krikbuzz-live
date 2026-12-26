import { matchLabel } from '../shared/cricket.ts'
import { sidesFor } from '../shared/cricket.ts'
import { useEffect, useRef, useState } from 'react'
import { GlyphVoice } from './GlyphVoice.tsx'
import { Icon } from './score.tsx'
import { explain, request, type Session } from './live.ts'
import { Crest } from './League.tsx'
import { finalGame } from '../shared/bpl.ts'
import {
  askLimit,
  gameForCycle,
  ballsLeft,
  quantity,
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

const clock = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  day: 'numeric',
  month: 'short',
})
function tabHistory(tabKey: string): AskEntry[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(tabKey) ?? '[]')
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}

function MatchInsights({ s, online }: { s: Snapshot; online: boolean }) {
  const sides = sidesFor(s)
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
            {s.exhibition ? 'Demo' : s.rsc ? 'RSC' : 'BPL'} ·{' '}
            {s.bpl === finalGame ? 'Final' : matchLabel(s)} ·{' '}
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
                  ? needed(s) + ' needed off ' + quantity(ballsLeft(s), 'ball')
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
  const [transcript, setTranscript] = useState('')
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
    setTranscript('')
    try {
      const v = (ref.current = new Recognition())
      v.lang = 'en-IN'
      v.onresult = (e) => {
        if (v !== ref.current) return
        const spoken = e.results[0]?.[0]?.transcript?.trim()
        if (spoken) {
          const question = spoken.slice(0, 300)
          setTranscript(question)
          write(question)
        } else warn('No speech detected. Try again or type a question.')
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
  return { listening, transcript, record, stop, dismiss: () => setTranscript('') }
}

type Props = { s: Snapshot; online: boolean; session?: Session; show: (v: Evidence) => void }
export function Ask({ s, online, session, show }: Props) {
  const path = '/matches/' + s.id,
    tabKey = s.id + ':ask:guest'
  const [text, write] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState<'ask' | 'history' | 'clear' | 'evidence'>()
  const [selected, select] = useState<AskEntry>()
  const [history, update] = useState<AskEntry[]>(() => (session ? [] : tabHistory(tabKey)))
  const [past, browse] = useState(false)
  const [more, showMore] = useState(false)
  const [confirm, confirmClear] = useState(false)
  const browsingArchive = useRef(false)
  const active = useRef(s.cycle)
  useEffect(() => {
    active.current = s.cycle
    if (!browsingArchive.current) select(undefined)
    browse(false)
    confirmClear(false)
    warn('')
    wait(undefined)
    latest.current = undefined
    return () => {
      active.current = -1
    }
  }, [s.cycle])
  const latest = useRef<Evidence | undefined>(undefined)
  const { listening, transcript, record, stop, dismiss } = useVoice(write, warn)
  const disabled = !!busy || !online || listening
  const prompts = s.result
    ? ['Match top scorer?', 'Who won the match?', 'How many boundaries?', 'Last over runs?']
    : [
        s.innings === 2 ? 'Who leads this chase?' : 'Who leads this innings?',
        s.legalBalls >= 6 ? 'Last over runs?' : 'How many boundaries?',
        s.first && !s.ended ? 'Required run rate?' : 'How many wickets?',
        s.ended ? 'Match top scorer?' : 'Current partnership?',
      ]
  function choose(entry: AskEntry, archive = false) {
    browsingArchive.current = archive
    warn('')
    select(entry)
    browse(false)
    confirmClear(false)
  }
  async function ask(question: string) {
    const q = question.trim()
    if (disabled || !q) return
    dismiss()
    browsingArchive.current = false
    wait('ask')
    warn('')
    try {
      const answer = await request<Evidence>(path + '/ask', { question: q }, session)
      if (
        active.current !== s.cycle ||
        answer.cycle !== s.cycle ||
        (answer.matchId && answer.matchId !== s.id)
      )
        return
      const { balls, ...compact } = answer
      const entry = {
        ...compact,
        game: balls[0]?.score.rsc ?? balls[0]?.score.bpl ?? gameForCycle(s, answer.cycle),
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
      if (active.current !== s.cycle) return
      write(q)
      warn(explain(e))
    } finally {
      if (active.current === s.cycle) wait(undefined)
    }
  }
  async function toggleHistory() {
    dismiss()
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
      const data = await request<{ history: AskEntry[] }>(path + '/ask/history', undefined, session)
      if (active.current === s.cycle) update(data.history)
    } catch (e) {
      if (active.current === s.cycle) warn(explain(e))
    } finally {
      if (active.current === s.cycle) wait(undefined)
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
      if (active.current !== s.cycle) return
      if (balls.length !== ids.size) {
        warn('Some supporting deliveries are unavailable.')
        return
      }
      show({ ...entry, balls })
    } catch (e) {
      if (active.current === s.cycle) warn(explain(e))
    } finally {
      if (active.current === s.cycle) wait(undefined)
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
                    <button disabled={!!busy || confirm} onClick={() => choose(item, true)}>
                      <span>
                        {item.game ? matchLabel(s, item.game) : 'Archive'} · {clock.format(item.at)}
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
                  <article className="answer" role="status" aria-live="polite">
                    {selected.cycle !== s.cycle && (
                      <button className="textbtn" onClick={() => select(undefined)}>
                        Archive · {selected.game ? matchLabel(s, selected.game) : 'Match'} · Back to
                        live
                      </button>
                    )}
                    <strong>{selected.question}</strong>
                    <p>{selected.answer}</p>
                    <small>
                      {selected.source} · {selected.game ? matchLabel(s, selected.game) : 'Match'} ·{' '}
                      {selected.scope === 'match' ? 'Match total' : 'Innings ' + selected.innings}
                      {selected.over ? ' · Over ' + selected.over : ''} · Through ball #
                      {selected.asOfSeq}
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
            <div className="between ai-question-header">
              <h3>Suggested questions</h3>
              <button className="textbtn" onClick={() => showMore(!more)}>
                {more ? 'Match basics' : 'More stats'} <Icon name="next" />
              </button>
            </div>
            <div className="ai-prompts">
              {(more
                ? [
                    'Who took the most wickets?',
                    'How many dot balls?',
                    'How many sixes?',
                    'How many extras?',
                    'Who hit the most sixes?',
                    'Who hit the most fours?',
                    'Who is on strike?',
                    'Who has the best economy?',
                  ]
                : prompts
              ).map((q, i) => (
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
            <GlyphVoice
              value={text}
              onChange={write}
              onSubmit={() => void ask(text)}
              listening={listening}
              transcript={transcript}
              dismiss={dismiss}
              busy={!!busy}
              online={online}
              onPress={Recognition ? (listening ? stop : record) : undefined}
            />
            <div className="between ai-voice">
              <span>{Recognition ? '' : 'Voice unavailable in this browser'}</span>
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
