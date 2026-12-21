import { useEffect, useRef, useState } from 'react'
import { Icon } from './score.tsx'
import { explain, path, request } from './live.ts'
import type { Evidence } from '../shared/cricket.ts'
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
export function Ask({
  matchNumber,
  online,
  innings,
  show,
}: {
  matchNumber: (cycle: number) => number
  online: boolean
  innings: number
  show: (v: Evidence) => void
}) {
  const [text, set] = useState(''),
    [question, setQuestion] = useState(''),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(''),
    [answer, result] = useState<Evidence>()
  const voice = useRef<Voice | null>(null),
    [listening, listen] = useState(false)
  function cancel() {
    const old = voice.current
    voice.current = null
    old?.abort()
    listen(false)
  }
  useEffect(() => () => voice.current?.abort(), [])
  function record() {
    if (!Recognition) return
    const v = (voice.current = new Recognition())
    warn('')
    v.lang = 'en-IN'
    v.onresult = (e) => {
      if (v === voice.current) set(e.results[0][0].transcript.slice(0, 300))
    }
    v.onend = () => {
      if (v === voice.current) cancel()
    }
    v.onerror = (e) => {
      if (v === voice.current) {
        warn(
          e.error === 'not-allowed'
            ? 'Microphone denied. Type your question.'
            : 'Couldn’t hear that. Try typing instead.',
        )
        cancel()
      }
    }
    try {
      listen(true)
      v.start()
    } catch {
      warn('Speech unavailable. Please type.')
      cancel()
    }
  }
  async function ask(q: string) {
    if (!online || busy || !q.trim()) return
    setBusy(true)
    warn('')
    setQuestion(q)
    result(undefined)
    try {
      result(await request<Evidence>(path + '/ask', { question: q }))
      set('')
    } catch (e) {
      warn(explain(e))
      set(q)
    } finally {
      setBusy(false)
    }
  }
  const prompt = innings === 2 ? 'Who leads this chase?' : 'Who leads this innings?'
  return (
    <section className="panel ask" id="ask">
      <div className="askhead row">
        <Icon name="spark" />
        <h3>Ask the match</h3>
      </div>
      <button className="question" disabled={!online || busy} onClick={() => ask(prompt)}>
        {prompt} <Icon name="next" />
      </button>
      {busy && <p role="status">Checking the scorebook…</p>}
      {answer && (
        <>
          <p className="answer">
            <b>{question}</b>
            <br />
            {answer.answer}
          </p>
          <small>
            {answer.source} · Match {matchNumber(answer.cycle)} · #{answer.asOfSeq}
          </small>
          <br />
          {answer.balls.length > 0 && (
            <button className="textbtn" onClick={() => show(answer)}>
              Show {answer.balls.length} {answer.balls.length === 1 ? 'ball' : 'balls'}{' '}
              <Icon name="next" />
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <form
        className="row composer"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(text)
        }}
      >
        <input
          aria-label="Question"
          placeholder="Ask about this match"
          maxLength={300}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button className="action" disabled={busy || !online || !text.trim() || listening}>
          Ask
        </button>
      </form>
      {Recognition ? (
        <button
          className="textbtn"
          disabled={!online && !listening}
          onClick={() => (listening ? cancel() : record())}
        >
          <svg className="i" viewBox="0 0 24 24" aria-hidden>
            <rect x="9" y="2" width="6" height="13" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
          </svg>
          {listening ? 'Listening · Cancel' : 'Voice Ask'}
        </button>
      ) : (
        <p className="note">Voice input unavailable in this browser.</p>
      )}
    </section>
  )
}
