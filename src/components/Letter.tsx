import { useEffect, useRef, useState, type ReactNode } from 'react'
import { pickFortune } from '../lib/fortune'

export function Shell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className="page">
      <p className="page-brand">EDU Gift</p>
      <main className={`page-main ${className}`}>{children}</main>
    </div>
  )
}

export function Spinner({ label = '불러오는 중이에요' }: { label?: string }) {
  return (
    <Shell className="items-center justify-center">
      <i className="spinner" />
      <p className="mt-4 text-sm text-muted" role="status">
        {label}
      </p>
    </Shell>
  )
}

const CONFETTI_TONES = ['#ffffff', '#f7e7c4', '#d8dce1', '#fff5dc', '#e8d09e', '#c9cdd3']

/** 캡슐/팩 언박싱 직후 결과 화면으로 이어지는 샴페인·실버 컨페티 잔향 */
export function ResultConfetti() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [done, setDone] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (done) return
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = window.innerWidth
    let h = window.innerHeight
    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const count = 42
    const cx = w * 0.5
    const cy = h * 0.42
    const bits = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45
      const speed = 130 + Math.random() * 290
      return {
        x: cx + (Math.random() - 0.5) * Math.min(w * 0.36, 180),
        y: cy + (Math.random() - 0.5) * 90,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed * 0.7 - 160 - Math.random() * 140,
        w: 6 + Math.random() * 5,
        h: 10 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        tilt: Math.random() * Math.PI * 2,
        vtilt: 4 + Math.random() * 5,
        sway: 2 + Math.random() * 3,
        color: CONFETTI_TONES[i % CONFETTI_TONES.length],
      }
    })

    const life = 2.15
    const start = performance.now()
    let raf = 0

    const draw = (now: number) => {
      const t = (now - start) / 1000
      if (t >= life) {
        setDone(true)
        return
      }
      ctx.clearRect(0, 0, w, h)
      const k = 1.65
      const d = (1 - Math.exp(-k * t)) / k
      const alpha = Math.min(1, (life - t) * 1.8)
      for (let i = 0; i < bits.length; i++) {
        const b = bits[i]
        const px = b.x + b.vx * d + Math.sin(t * b.sway + i) * 14 * t
        const py = b.y + b.vy * d + (460 * (t - d)) / k
        const flip = Math.cos(b.tilt + t * b.vtilt)
        ctx.save()
        ctx.globalAlpha = alpha * (0.65 + 0.35 * Math.abs(flip))
        ctx.translate(px, py)
        ctx.rotate(b.rot + t * b.vrot)
        ctx.scale(1, Math.max(0.18, Math.abs(flip)))
        ctx.fillStyle = b.color
        ctx.shadowColor = 'rgba(23, 24, 26, 0.12)'
        ctx.shadowBlur = 4
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
        ctx.restore()
      }
      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [done])

  if (done) return null
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  )
}

interface ResultCardProps {
  name: string
  children?: ReactNode
  fortune?: string
  settle?: boolean
}

export default function ResultCard({ name, children, fortune, settle = false }: ResultCardProps) {
  return (
    <article className={settle ? 'letter letter-in' : 'letter'}>
      <h1>
        {name} 님,
        <br />
        {children ? '선물에 당첨됐어요!' : '기프티콘 대신 연말 예언이 들었어요'}
      </h1>
      {children ? (
        <div className="panel letter-prize letter-hero">{children}</div>
      ) : (
        <div className="panel letter-empty letter-hero">
          <p>{fortune ?? pickFortune(name)}</p>
        </div>
      )}
    </article>
  )
}
