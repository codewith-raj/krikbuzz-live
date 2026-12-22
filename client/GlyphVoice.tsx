import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './score.tsx'
import './glyph-voice.css'

type Phase = 'idle' | 'listening' | 'thinking' | 'done'
type Timeline = { tap: number; spawns: number[]; fall: number; think: number; done: number }
const T = { firstWord: 1.4, perWord: 0.3, flight: 0.62, resolve: 0.5, thinkAfter: 0.3, think: 2.3 }

function phaseAt(tl: Timeline, t: number): Phase {
  if (t < tl.tap) return 'idle'
  if (t < tl.think) return 'listening'
  if (t < tl.done) return 'thinking'
  return 'done'
}

// Cheap stable hash noise in [0, 1) for per-cell flicker.
const hn = (a: number, b: number, c: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return s - Math.floor(s)
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}

// Character tiers by level, densest last. Matches the reference's mix: sparse
// punctuation around the edge, letters on the flanks, heavy glyphs in the core.
const TIER_FAINT = ".,:;~-=+'"
const TIER_LOW = '()/|1?ijltfrxvnuczj'
const TIER_MID = 'JUYXCLQ0Zmwqpdbkhao'
const TIER_HIGH = '*#%&8$BMW@'

function pickChar(v: number) {
  const tier = v < 0.12 ? TIER_FAINT : v < 0.38 ? TIER_LOW : v < 0.62 ? TIER_MID : TIER_HIGH
  return tier[(Math.random() * tier.length) | 0]
}

interface Particle {
  word: number
  born: number
  dur: number
  x0: number
  y0: number
  cx: number
  cy: number
  x1: number
  y1: number
  size: number
}

type Props = {
  listening: boolean
  transcript: string
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  busy: boolean
  online: boolean
  dismiss: () => void
  onPress?: () => void
}

export function GlyphVoice({
  listening,
  transcript,
  value,
  onChange,
  onSubmit,
  busy,
  online,
  dismiss,
  onPress,
}: Props) {
  const words = useMemo(
    () =>
      transcript
        .trim()
        .split(/[ \t\r\n]+/)
        .filter(Boolean),
    [transcript],
  )
  const wordsRef = useRef(words)
  const cardRef = useRef<HTMLFormElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([])
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [seconds, setSeconds] = useState(0)
  const typing = useRef(-Infinity)
  const wake = useRef<() => void>(() => {})
  const eng = useRef({
    clock: 0,
    tl: null as Timeline | null,
    t0: 0,
    spawned: 0,
    particles: [] as Particle[],
    chars: [] as string[],
    phase: 'idle' as Phase,
    seconds: -1,
    reduced: false,
  })

  useEffect(() => {
    const e = eng.current
    if (transcript && wordsRef.current === words && e.tl?.spawns.length) return
    wordsRef.current = words
    if (!transcript) {
      e.spawned = 0
      e.particles = []
      e.t0 = e.clock
      e.tl = listening
        ? { tap: 0.12, spawns: [], fall: Infinity, think: Infinity, done: Infinity }
        : null
      wake.current()
      return
    }

    if (!e.tl || e.tl.spawns.length) e.t0 = e.clock
    const tap = e.tl && !e.tl.spawns.length ? e.tl.tap : 0.12
    const t = e.clock - e.t0
    const firstWord = Math.min(t + 0.35, Math.max(tap + T.firstWord, t + 0.05))
    const spacing = Math.min(T.perWord, 2 / words.length)
    const spawns = words.map((_, i) => firstWord + i * spacing)
    const think = (spawns.at(-1) ?? firstWord) + T.thinkAfter
    e.tl = { tap, spawns, fall: think - 0.9, think, done: think + T.think }
    e.spawned = 0
    e.particles = []
    wake.current()
  }, [listening, transcript, words])

  useEffect(() => {
    const card = cardRef.current
    const canvas = canvasRef.current
    if (!card || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const e = eng.current
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    e.reduced = mq.matches
    const onMq = () => {
      e.reduced = mq.matches
      schedule()
    }
    mq.addEventListener?.('change', onMq)

    let w = 0
    let h = 0
    let dpr = 1
    const resize = () => {
      const r = card.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'
      canvas.style.height = h + 'px'
      schedule()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(card)

    let visible = true
    let raf = 0
    let timer = 0
    let last = performance.now()
    function schedule() {
      clearTimeout(timer)
      if (raf || !visible || document.hidden) return
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) schedule()
    })
    io.observe(card)

    // Fit the glyphs in the space between the two controls.
    const moundCentre = (t: number) =>
      w / 2 - 10 + (e.reduced ? 0 : w * (0.02 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3 + 1)))
    const spread = () => Math.max(80, w - 136) / 0.76

    // Height of the mound in px at x, before the envelope.
    const shape = (x: number, t: number, still: boolean) => {
      // A sand-pile: straight-ish flanks (the reference reads as a triangle)
      // softened by a gaussian, plus a smaller hump that wanders over it.
      const c = moundCentre(t)
      const width = spread()
      const dx = Math.abs(x - c) / (width * 0.33)
      const tri = dx < 1 ? (1 - dx) ** 1.15 : 0
      const gau = Math.exp(-(((x - c) / (width * 0.15)) ** 2))
      const so = still ? width * 0.08 : width * 0.1 * Math.sin(t * 1.3 + 1)
      const sec = 0.3 * Math.exp(-(((x - c - so) / (width * 0.06)) ** 2))
      // Speech-like loudness: a syllable beat riding a slower phrase swell,
      // with a third bump that pops up on either flank now and then.
      const so2 = still ? -width * 0.12 : -width * 0.14 * Math.sin(t * 0.7 + 2)
      const third = still
        ? 0
        : 0.22 * Math.max(0, Math.sin(t * 1.9)) * Math.exp(-(((x - c - so2) / (width * 0.05)) ** 2))
      const loud = still
        ? 1
        : 0.7 +
          0.22 * (0.5 + 0.5 * Math.sin(t * 8.3)) * (0.5 + 0.5 * Math.sin(t * 2.9 + 1)) +
          0.08 * Math.sin(t * 11.3 + x * 0.035)
      return ((0.6 * tri + 0.4 * gau + sec + third) / 1.05) * loud
    }

    const tick = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!visible || document.hidden) return
      e.clock += dt

      const ws = wordsRef.current
      const tl = e.tl
      const t = e.clock - e.t0
      const active = tl && t < tl.done + 0.6
      const pulse = clamp01(1 - (now - typing.current) / 650)
      if (active || (pulse && !e.reduced)) raf = requestAnimationFrame(tick)
      else if (!e.reduced) timer = window.setTimeout(schedule, 85)

      const ph: Phase = tl ? phaseAt(tl, t) : 'idle'
      if (ph !== e.phase) {
        e.phase = ph
        setPhase(ph)
      }
      const secs = tl && ph === 'listening' ? Math.floor(Math.max(0, t - tl.tap)) : 0
      if (secs !== e.seconds) {
        e.seconds = secs
        setSeconds(secs)
      }

      const reduced = e.reduced

      for (let i = 0; active && i < ws.length; i++) {
        const el = wordRefs.current[i]
        if (!el) continue
        let op = 0
        let blur = 0
        if (tl) {
          if (t >= tl.tap) {
            const land = tl.spawns[i] + (reduced ? 0 : T.flight)
            const p = clamp01((t - land + 0.1) / T.resolve)
            op = reduced ? smooth(p * 2) : p <= 0 ? 0 : 0.3 + 0.7 * smooth(p)
            blur = reduced ? 0 : 7 * (1 - smooth(p))
          }
        }
        el.style.opacity = op.toFixed(3)
        el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none'
      }

      if (buttonRef.current && !reduced) {
        const tap = tl?.tap ?? -1
        const k = Math.exp(-(((t - tap) / 0.07) ** 2))
        buttonRef.current.style.transform = k > 0.01 ? `scale(${(1 - 0.08 * k).toFixed(3)})` : ''
      }

      // ---- Canvas -----------------------------------------------------
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      if (w < 10) return

      // Keep the mound visible between questions, rising with typing and speech.
      const resting = 0.6 + (reduced ? 0 : pulse * 0.28)
      let env = resting
      if (tl && t >= tl.tap && t < tl.done) {
        env = resting + (1 - resting) * smooth((t - tl.tap) / 0.65) * (1 - smooth((t - tl.fall) / 1.1))
      }
      const col = active ? '244,255,241' : '171,241,195'
      const still = reduced
      const base = h - 11

      if (env > 0.005) {
        const width = spread()
        const cw = 5.0
        const rh = 7.6
        const cols = Math.floor((w - 8) / cw)
        const x0 = (w - cols * cw) / 2
        const rows = 12
        if (e.chars.length !== cols * rows) e.chars = new Array(cols * rows).fill('')
        ctx.font = `500 7.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const c = moundCentre(t)
        for (let ci = 0; ci < cols; ci++) {
          const x = x0 + (ci + 0.5) * cw
          const hp = env * 62 * shape(x, t, still)
          const floor = env * Math.exp(-(((x - c) / (width * 0.33)) ** 8))
          for (let r = 0; r < rows; r++) {
            const yc = r * rh + rh / 2
            const d = hp - yc
            // Level is relative to the envelope, so the low shimmer while
            // thinking stays bright instead of fading to dust.
            let lv = d > 0 ? clamp01(d / (30 * Math.max(0.45, env)) + 0.3) : -1
            if (r === 0 && floor > 0.2) lv = Math.max(lv, 0.18 + 0.3 * floor)
            let alpha: number
            if (lv < 0) {
              // A few loose characters float just above the surface.
              if (d < -14 || still || Math.abs(x - c) > width * 0.34) continue
              const idx = ci * rows + r
              const seed = Math.sin(idx * 12.9898 + Math.floor(t * 9) * 78.233) * 43758.5453
              if (seed - Math.floor(seed) > 0.1 * env) continue
              lv = 0.05
              alpha = 0.32 * env
            } else {
              // Flicker: each cell re-rolls its weight about 12 times a second,
              // so the pile reads as loose grains, not a solid shape.
              const n = still ? 0.7 : hn(ci, r, Math.floor(t * 12))
              if (r > 0 && n < 0.1 * (1 - lv)) continue
              lv = clamp01(lv * (0.75 + 0.4 * n))
              alpha = (0.22 + 0.78 * lv) * Math.min(1, env * 3)
            }
            const idx = ci * rows + r
            if (!e.chars[idx] || (!still && Math.random() < 0.32)) e.chars[idx] = pickChar(lv)
            ctx.fillStyle = `rgba(${col},${alpha.toFixed(3)})`
            ctx.fillText(e.chars[idx], x, base - yc + 2)
          }
        }
      }

      // ---- Particles: peel off the mound and stream to the word ---------
      if (tl && active && !reduced) {
        while (e.spawned < ws.length && t >= tl.spawns[e.spawned]) {
          const i = e.spawned++
          const el = wordRefs.current[i]
          if (!el) continue
          const cr = card.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          const tx = r.left - cr.left
          const ty = r.top - cr.top + r.height / 2
          const n = Math.min(30, 14 + Math.round(ws[i].length * 2))
          const c = moundCentre(t)
          for (let k = 0; k < n; k++) {
            const sx = c + (Math.random() - 0.5) * w * 0.13
            const sy = base - env * 62 * shape(sx, t, false) + 4
            const x1 = tx + Math.random() * r.width
            const y1 = ty + (Math.random() - 0.5) * r.height * 0.7
            e.particles.push({
              word: i,
              born: tl.spawns[i] + Math.random() * 0.3,
              dur: 0.42 + Math.random() * 0.22,
              x0: sx,
              y0: sy,
              cx: (sx + x1) / 2 + (Math.random() - 0.3) * 50,
              cy: Math.min(sy, y1) - 6 - Math.random() * 26,
              x1,
              y1,
              size: 1.5 + Math.random() * 1.1,
            })
          }
        }

        const at = (p: Particle, u: number) => {
          const q = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
          const a = 1 - q
          return [
            a * a * p.x0 + 2 * a * q * p.cx + q * q * p.x1,
            a * a * p.y0 + 2 * a * q * p.cy + q * q * p.y1,
          ]
        }
        const keep: Particle[] = []
        for (const p of e.particles) {
          const age = t - p.born
          if (age < 0) {
            keep.push(p)
            continue
          }
          const u = age / p.dur
          if (u > 1.45) continue
          keep.push(p)
          // After landing, linger as a fading speck cloud over the word.
          const fade = u <= 1 ? 1 : 1 - (u - 1) / 0.45
          const [x, y] = at(p, Math.min(1, u))
          const jx = u > 1 ? (Math.random() - 0.5) * 1.6 : 0
          const jy = u > 1 ? (Math.random() - 0.5) * 1.6 : 0
          // Streak: sample the curve a little behind the head.
          if (u > 0.04 && u < 1) {
            const [bx, by] = at(p, Math.max(0, u - 0.07))
            const g = ctx.createLinearGradient(bx, by, x, y)
            g.addColorStop(0, `rgba(${col},0)`)
            g.addColorStop(1, `rgba(${col},${(0.4 * fade).toFixed(3)})`)
            ctx.strokeStyle = g
            ctx.lineWidth = p.size * 0.7
            ctx.beginPath()
            ctx.moveTo(bx, by)
            ctx.lineTo(x, y)
            ctx.stroke()
          }
          ctx.fillStyle = `rgba(${col},${(0.95 * fade).toFixed(3)})`
          ctx.fillRect(x + jx - p.size / 2, y + jy - p.size / 2, p.size, p.size)
        }
        e.particles = keep
      }

      // ---- Glow: one blurred copy of the frame on top --------------------
      if (active && 'filter' in ctx) {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = 0.7
        ctx.filter = `blur(${(3 * dpr).toFixed(1)}px)`
        ctx.drawImage(canvas, 0, 0)
        ctx.restore()
      }
    }
    wake.current = schedule
    resize()
    document.addEventListener('visibilitychange', schedule)

    return () => {
      wake.current = () => {}
      document.removeEventListener('visibilitychange', schedule)
      clearTimeout(timer)
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      mq.removeEventListener?.('change', onMq)
    }
  }, [])

  const revealing = !!transcript && phase !== 'done'
  const disabled = !online || busy || listening
  return (
    <form
      ref={cardRef}
      className="glyph-voice composer"
      onClick={(event) => {
        if (event.target === event.currentTarget && !listening)
          event.currentTarget.querySelector('textarea')?.focus()
      }}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <textarea
        aria-label="Question"
        placeholder={listening ? 'Listening…' : 'Ask about this match'}
        maxLength={300}
        rows={2}
        value={listening && !transcript ? '' : value}
        readOnly={busy || listening}
        data-revealing={revealing}
        onPointerDown={dismiss}
        onFocus={dismiss}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (!disabled) onSubmit()
          }
        }}
        onChange={(event) => {
          dismiss()
          typing.current = performance.now()
          wake.current()
          onChange(event.target.value)
        }}
      />
      <div className="glyph-copy" aria-hidden="true" hidden={!revealing}>
        <p>
          {words.map((word, i) => (
            <Fragment key={i + ':' + word}>
              <span
                ref={(el) => {
                  wordRefs.current[i] = el
                }}
                style={{ opacity: 0 }}
              >
                {word}
              </span>
              {i < words.length - 1 ? ' ' : null}
            </Fragment>
          ))}
        </p>
      </div>
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="glyph-status" data-visible={listening} aria-hidden="true">
        <span className="glyph-pulse" />
        0:{String(Math.min(59, seconds)).padStart(2, '0')}
      </div>
      <span className="sr" role="status">
        {listening ? 'Listening' : transcript ? 'Transcript ready to edit' : ''}
      </span>
      {onPress && (
        <button
          ref={buttonRef}
          type="button"
          className="glyph-mic"
          onClick={onPress}
          aria-label={listening ? 'Cancel dictation' : 'Voice Ask'}
          disabled={!listening && (busy || !online)}
        >
          <span className="glyph-icon" data-visible={!listening}>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <rect x="9" y="2.5" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5" />
            </svg>
          </span>
          <span className="glyph-icon" data-visible={listening} aria-hidden="true">
            <span className="glyph-stop" />
          </span>
        </button>
      )}
      <button type="submit" className="action" disabled={disabled || !value.trim()}>
        Ask <Icon name="next" />
      </button>
    </form>
  )
}
