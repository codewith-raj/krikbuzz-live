import { useEffect, useRef, useState } from 'react'
import { sidesFor, score, overs, type Ball } from '../shared/cricket.ts'
function crest(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    const timer = setTimeout(() => resolve(null), 3000)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.src = src
  })
}
export function ResultCard({ ball }: { ball: Ball }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [file, set] = useState<File>()
  const [error, warn] = useState('')
  const s = ball.score
  const teams = sidesFor(s)
  const name = 'krikbuzz-' + ball.matchId + '-' + s.cycle + '.png'
  useEffect(() => {
    let active = true
    const canvas = ref.current!
    async function paint() {
      const logos = await Promise.all(
        teams.map((t) => crest('/' + (s.rsc ? 'rsc' : 'bpl') + '/' + t.code + '.webp')),
      )
      if (!active) return
      const c = canvas.getContext('2d')!
      c.setTransform(2, 0, 0, 2, 0, 0)
      c.fillStyle = '#063d33'
      c.fillRect(0, 0, 720, 432)
      function label(text: string, x: number, y: number, size: number, color = '#ffffff', width = 640) {
        c.font = 'bold ' + size + 'px "DM Sans Variable", sans-serif'
        c.fillStyle = color
        c.fillText(text, x, y, width)
      }
      const lime = '#d5fc82'
      label('KRIKBUZZ   /   LIVE', 38, 50, 22, lime)
      label(
        (s.rsc ? 'Rising Star Cup' : s.exhibition ? 'Five-over demo' : 'Bharat Premier League') +
          '   ·   Fixture ' +
          s.cycle +
          '   ·   Simulated match',
        38,
        86,
        19,
      )
      teams.forEach((team, i) => {
        const y = 113 + i * 104
        const logo = logos[i]
        if (logo) c.drawImage(logo, 36, y, 86, 86)
        else label(team.code, 38, y + 50, 22, lime)
        label(team.name, 138, y + 52, 26, '#fff', 380)
        const total = i ? s : s.first!
        label(score(total), 542, y + 43, 34, lime, 130)
        label(overs(total.legalBalls) + ' overs', 542, y + 73, 17)
      })
      c.fillStyle = lime
      c.fillRect(0, 338, 720, 94)
      label(s.result!, 38, 396, 31, '#063d33')
      canvas.toBlob((blob) => {
        if (active) {
          if (blob) set(new File([blob], name, { type: 'image/png' }))
          else warn('Preview only. Download unavailable.')
        }
      }, 'image/png')
    }
    void paint().catch(() => warn('Preview unavailable.'))
    return () => {
      active = false
    }
  }, [ball])
  function download() {
    if (!file) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  return (
    <section className="result-preview">
      <canvas
        ref={ref}
        width="1440"
        height="864"
        role="img"
        aria-label={
          teams[0].name +
          ' ' +
          score(s.first!) +
          ' vs ' +
          teams[1].name +
          ' ' +
          score(s) +
          '. ' +
          s.result
        }
      />
      <p>
        Fixture {s.cycle} · {s.result}
      </p>
      <button className="action" disabled={!file} onClick={download}>
        Download PNG
      </button>
      {file && navigator.canShare?.({ files: [file] }) && (
        <button
          className="textbtn"
          onClick={() =>
            void navigator.share({ files: [file] }).catch((e) => {
              if (e.name !== 'AbortError') warn('Sharing unavailable. Download the PNG instead.')
            })
          }
        >
          Share result
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
