import { sidesFor } from '../shared/cricket.ts'
import { regions } from '../shared/rsc.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { clubs as bplClubs } from '../shared/bpl.ts'
import { ballsLeft, needed, overs, score, type Snapshot, type Chat } from '../shared/cricket.ts'
import { emojis, type ChatAction, type Emoji, type Reaction, type FanActivity } from '../shared/fans.ts'
import { Crest } from './League.tsx'
import { Badge, Icon, title } from './score.tsx'

type Props = {
  s: Snapshot
  messages: Chat[]
  pending?: string
  userId?: string
  activity?: FanActivity
  reactions: Record<string, Reaction>
  draft: string
  write: (text: string) => void
  act: (action: ChatAction) => Promise<void>
  busy: boolean
  cooldown: number
  status: string
  notice: string
  syncError: string
  retry: () => void
}

const labels: Record<Emoji, string> = {
  '🔥': 'Fire',
  '👏': 'Applause',
  '❤️': 'Love',
  '😂': 'Laugh',
  '😮': 'Wow',
  '🏏': 'Cricket',
}
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function MatchPulse({ s, status }: { s: Snapshot; status: string }) {
  const sides = sidesFor(s)
  const last = s.balls.at(-1)
  const remaining = ballsLeft(s)
  const info =
    s.result ??
    (s.ended
      ? 'Target ' + (s.runs + 1)
      : s.first
        ? sides[1].code +
          ' need ' +
          needed(s) +
          ' from ' +
          remaining +
          (remaining === 1 ? ' ball' : ' balls')
        : sides[0].code + ' batting')
  return (
    <>
      <section className="fan-score" aria-label="Match update">
        <div className="fan-meta">
          {s.rsc ? 'RSC' : 'BPL'} · Match {s.rsc ?? s.bpl ?? s.cycle} · {s.format ?? '5 ov'}{' '}
          <strong>{s.result ? 'Final' : status}</strong>
        </div>
        <div className="fan-duel">
          {[s.innings - 1, 2 - s.innings].map((i) => (
            <div className="fan-side" key={i}>
              <Crest name={sides[i].name} />
              <strong>{sides[i].name}</strong>
              <span>{sides[i].code}</span>
            </div>
          ))}
          <div className="fan-total">
            <b>{score(s)}</b>
            <span>{overs(s.legalBalls)} ov</span>
          </div>
        </div>
        <div className="fan-need">{info}</div>
        {last && (
          <div className="fan-over">
            <span>Over {last.over}</span>
            {s.balls
              .filter((b) => b.innings === last.innings && b.over === last.over)
              .map((b) => (
                <Badge key={b.seq} b={b} />
              ))}
          </div>
        )}
      </section>
      {last && (
        <section className="fan-recent" aria-label="Latest deliveries">
          <h3>Latest deliveries</h3>
          {s.balls
            .slice(-3)
            .reverse()
            .map((b) => (
              <div className="fan-update" key={b.seq}>
                <Badge b={b} />
                <div>
                  <strong>
                    {b.label} · {title(b)}
                  </strong>
                  <p>{b === last ? (b.commentary ?? b.description) : b.bowler + ' to ' + b.striker}</p>
                </div>
              </div>
            ))}
        </section>
      )}
    </>
  )
}

export function FanChat({
  s,
  messages,
  pending,
  userId,
  activity,
  reactions,
  draft,
  write,
  act,
  busy,
  cooldown,
  status,
  notice,
  syncError,
  retry,
}: Props) {
  const [picker, pick] = useState<string>()
  const [badges, choose] = useState(false)
  const [unread, mark] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const badgeToggle = useRef<HTMLButtonElement>(null)
  const badgePanel = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const follow = useRef(true)
  const newest = messages.at(-1)
  const clubs = s.rsc ? regions : bplClubs
  const team = clubs.find((c) => c.code === activity?.team)
  const sides = sidesFor(s)
  const disabled = status !== 'Live' || busy || !!cooldown
  const match = 'match-' + s.cycle
  const cheers = Object.values(reactions[match]?.counts ?? {}).reduce((n, v) => n + v, 0)
  function bottom() {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
    follow.current = true
    mark(false)
  }
  useLayoutEffect(() => {
    if (follow.current || newest?.id === pending) bottom()
    else if (newest) mark(true)
  }, [newest?.id, pending])
  useEffect(() => {
    // Mobile keyboards can shrink the visual viewport without resizing the layout.
    const viewport = window.visualViewport
    const dialog = list.current!.closest('dialog')
    if (!viewport || !dialog) return
    const fit = () => {
      const keyboard =
        window.innerWidth <= 760 && viewport.scale === 1 && window.innerHeight - viewport.height > 120
      dialog.toggleAttribute('data-keyboard', keyboard)
      if (keyboard) dialog.style.setProperty('--fan-height', viewport.height + 'px')
      else dialog.style.removeProperty('--fan-height')
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      dialog.removeAttribute('data-keyboard')
      dialog.style.removeProperty('--fan-height')
    }
  }, [])
  useEffect(() => {
    const resize = new ResizeObserver(() => {
      if (follow.current) bottom()
    })
    resize.observe(list.current!)
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    if (!picker && !badges) return
    if (badges) {
      const panel = badgePanel.current
      const selected = panel?.querySelector<HTMLButtonElement>('.fan-clubs button[aria-pressed=true]')
      ;(selected ?? panel?.querySelector<HTMLButtonElement>('.fan-clubs button'))?.focus()
    }
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (badges) badgeToggle.current?.focus()
        pick(undefined)
        choose(false)
      }
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [picker, badges])
  function choices(target: string, all: boolean) {
    const counts = reactions[target]?.counts
    const mine = activity?.reactions.find((r) => r.target === target)?.mine
    return emojis
      .filter((e) => all || counts?.[e])
      .map((e) => {
        const n = counts?.[e] ?? 0
        return (
          <button
            key={e}
            disabled={disabled}
            aria-label={labels[e] + ', ' + n}
            aria-pressed={mine === e}
            title={labels[e]}
            onClick={() => {
              pick(undefined)
              void act({ action: 'react', target, emoji: mine === e ? null : e })
            }}
          >
            <span aria-hidden="true">{e}</span>
            {n > 0 && <b>{n}</b>}
          </button>
        )
      })
  }
  return (
    <div className="fan-room">
      <aside className="fan-live">
        <MatchPulse s={s} status={status} />
        <section className="fan-cheers" aria-label="Match reactions">
          <div className="between">
            <h3>Match reactions</h3>
            <small>
              {cheers} {cheers === 1 ? 'fan' : 'fans'}
            </small>
          </div>
          <div className="fan-emoji">{choices(match, true)}</div>
        </section>
      </aside>
      <section className="fan-thread" aria-label={s.rsc ? 'RSC conversation' : 'BPL conversation'}>
        <div className="fan-thread-heading between">
          <h3>Conversation</h3>
          <small>Fan chat</small>
        </div>
        <div
          className="fan-scroll"
          ref={list}
          role="log"
          aria-label="Conversation history"
          aria-relevant="additions"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32
            if (follow.current) mark(false)
          }}
        >
          {!messages.length && (
            <div className="fan-empty">
              <Icon name="chat" />
              <h3>Start the conversation</h3>
              <p>Who are you backing in Match {s.rsc ?? s.bpl ?? s.cycle}?</p>
              <div>
                {sides.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => {
                      write('Let’s go, ' + c.name + '!')
                      input.current?.focus()
                    }}
                  >
                    <Crest name={c.name} /> {c.code}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => {
            const club = clubs.find((c) => c.code === m.team)
            const own = m.userId === userId
            const expanded = picker === m.id
            return (
              <article key={m.id} className={'chatmsg' + (own ? ' fan-own' : '')}>
                {club ? (
                  <Crest name={club.name} />
                ) : (
                  <span className="fan-avatar" aria-hidden="true">
                    {Array.from(m.name)[0]?.toUpperCase()}
                  </span>
                )}
                <div className="fan-body">
                  <div className="fan-byline">
                    <strong>
                      {m.name}
                      {own ? ' (you)' : ''}
                    </strong>
                    <span
                      className="fan-tag"
                      title={club?.name ?? (s.rsc ? 'Rising Star Cup' : 'Bharat Premier League')}
                    >
                      {club?.code ?? (s.rsc ? 'RSC' : 'BPL')} fan
                    </span>
                    <small>
                      {pending === m.id ? (
                        'Sending…'
                      ) : (
                        <>
                          {m.game && m.cycle !== s.cycle ? 'Match ' + m.game + ' · ' : ''}
                          {time.format(m.timestamp)}
                        </>
                      )}
                    </small>
                  </div>
                  <p>{m.text}</p>
                  {m.id !== pending && (
                    <div className="fan-emoji fan-react">
                      <button
                        className="fan-add"
                        aria-expanded={expanded}
                        aria-label={'React to ' + m.name}
                        onClick={() => {
                          choose(false)
                          pick(expanded ? undefined : m.id)
                          if (!expanded)
                            requestAnimationFrame(() =>
                              document
                                .querySelector('.fan-add[aria-expanded=true]')
                                ?.parentElement?.scrollIntoView({ block: 'nearest' }),
                            )
                        }}
                      >
                        {expanded ? (
                          <Icon name="close" />
                        ) : (
                          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M20 12a9 9 0 1 1-9-9M7 14q4 5 8 0M8 9v1m6-1v1m5-7v6m-3-3h6" />
                          </svg>
                        )}
                      </button>
                      {choices(m.id, expanded)}
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
        <div className="fan-compose">
          {unread && (
            <button className="fan-unread" onClick={bottom}>
              New messages ↓
            </button>
          )}
          {(notice || syncError) && (
            <p role="alert">
              {notice || syncError} {!notice && <button onClick={retry}>Retry</button>}
            </p>
          )}
          {badges && (
            <section ref={badgePanel} className="fan-select" aria-label="Team badges">
              <div className="between">
                <h3>Choose your fan badge</h3>
                <button
                  onClick={() => {
                    choose(false)
                    badgeToggle.current?.focus()
                  }}
                  aria-label="Close badge picker"
                >
                  <Icon name="close" />
                </button>
              </div>
              <div className="fan-clubs">
                {clubs.map((c) => (
                  <button
                    key={c.code}
                    title={c.name}
                    aria-label={c.name}
                    aria-pressed={team === c}
                    disabled={disabled}
                    onClick={() => {
                      choose(false)
                      badgeToggle.current?.focus()
                      void act({ action: 'badge', team: c.code })
                    }}
                  >
                    <Crest name={c.name} />
                    {c.code}
                  </button>
                ))}
              </div>
              <div className="between">
                <small>Shown on new messages</small>
                <button
                  disabled={disabled || !team}
                  onClick={() => {
                    choose(false)
                    badgeToggle.current?.focus()
                    void act({ action: 'badge', team: null })
                  }}
                >
                  Use {s.rsc ? 'RSC' : 'BPL'} badge
                </button>
              </div>
            </section>
          )}
          <div className="fan-tools between">
            <button
              ref={badgeToggle}
              className="fan-badge"
              aria-expanded={badges}
              aria-label="Choose fan badge"
              onClick={() => {
                pick(undefined)
                choose(!badges)
              }}
            >
              {team ? (
                <Crest name={team.name} />
              ) : (
                <img src="/mark.svg" width="22" height="22" alt="" />
              )}
              {team ? team.code + ' fan' : 'Choose fan badge'}{' '}
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 15 6-6 6 6" />
              </svg>
            </button>
            <small>
              {status !== 'Live'
                ? 'Chat paused'
                : draft.length
                  ? draft.length + ' / 320'
                  : userId
                    ? 'AI moderation · Gemini or Groq'
                    : 'Sign in to post or react'}
            </small>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!disabled && draft.trim()) {
                follow.current = true
                void act({ action: 'chat', text: draft })
              }
            }}
          >
            <input
              ref={input}
              aria-label="Fan message"
              placeholder="Join the conversation"
              maxLength={320}
              value={draft}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
            />
            <button disabled={disabled || !draft.trim()}>
              {cooldown ? cooldown + 's' : 'Send'}
              <Icon name="next" />
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}
