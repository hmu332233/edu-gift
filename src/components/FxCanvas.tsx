import { useEffect, useRef } from 'react'

export type FxKind = 'tap' | 'charge' | 'boom' | 'mini' | 'fever'

export interface FxEventDetail {
  kind: FxKind
  x?: number
  y?: number
  power?: number
}

const FX_EVENT = 'gift-fx-burst'

export function triggerFx(kind: FxKind, x?: number, y?: number, power = 1) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<FxEventDetail>(FX_EVENT, { detail: { kind, x, y, power } }))
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  rot: number
  spin: number
  shape: 'card' | 'star' | 'ribbon'
  attract?: { x: number; y: number }
}

const tau = Math.PI * 2
const random = Math.random

function palette(stage: HTMLElement) {
  const style = getComputedStyle(stage)
  return {
    colors: style.getPropertyValue('--confetti').trim().split(/\s+/),
    back: style.getPropertyValue('--confetti-back').trim(),
    shade: style.getPropertyValue('--confetti-shade').trim(),
  }
}

function draw(ctx: CanvasRenderingContext2D, p: Particle, paint: ReturnType<typeof palette>) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.globalAlpha = Math.min(1, p.life * 3)
  ctx.fillStyle = p.color
  const r = p.size
  if (p.shape === 'ribbon') {
    // Lay a twisting strip behind its leading edge along the flight direction.
    ctx.rotate(Math.atan2(p.vx, -p.vy))
    ctx.scale(r, r)
    const edge = (i: number) => Math.sin(p.rot + i * 0.48) * (0.35 + i * 0.052)
    for (let i = 0; i < 19; i++) {
      const face = Math.cos(p.rot + i * 0.48)
      ctx.strokeStyle = face < 0 ? paint.back : p.color
      ctx.lineWidth = 0.12 + Math.abs(face) * 0.52
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(edge(i), i * 0.48)
      ctx.lineTo(edge(i + 1), (i + 1) * 0.48)
      ctx.stroke()
    }
  } else if (p.shape === 'card') {
    const face = Math.cos(p.rot * 1.7)
    ctx.rotate(p.rot)
    ctx.transform(1, 0, Math.sin(p.rot) * 0.35, face, 0, 0)
    ctx.fillRect(-r, -r * 0.56, 2 * r, r * 1.12)
    ctx.fillStyle = face > 0 ? '#fff2' : paint.shade
    ctx.fillRect(-r, -r * 0.56, 2 * r, face > 0 ? r * 0.24 : r * 1.12)
  } else {
    ctx.rotate(p.rot)
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const radius = i % 2 ? r * 0.37 : r
      ctx.lineTo(Math.cos((i * tau) / 8) * radius, Math.sin((i * tau) / 8) * radius)
    }
    ctx.fill()
  }
  ctx.restore()
}

export default function FxCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const stage = canvas.parentElement!
    let paint = palette(stage)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = window.innerWidth
    let height = window.innerHeight
    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.ceil(width * dpr)
      canvas.height = Math.ceil(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const parallax = (e: PointerEvent) => {
      if (motion.matches || !e.isPrimary || !stage.querySelector('.arena')) return
      stage.style.setProperty('--px', (e.clientX / width - 0.5) * 32 + 'px')
      stage.style.setProperty('--py', (e.clientY / height - 0.5) * 24 + 'px')
    }
    const particles: Particle[] = []
    let raf = 0
    let previous = 0
    const tick = (now: number) => {
      const dt = Math.min(2, (now - previous) * 0.06)
      previous = now
      ctx.clearRect(0, 0, width, height)
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.life -= dt / 60
        if (p.life <= 0 || (!p.attract && p.y > height + 100 && p.vy > 0)) {
          particles.splice(i, 1)
          continue
        }
        if (p.attract) {
          const pull = 1 - Math.pow(0.85, dt)
          p.x += (p.attract.x - p.x) * pull
          p.y += (p.attract.y - p.y) * pull
        } else {
          const ribbon = p.shape === 'ribbon'
          p.vx *= 0.973 ** dt
          p.vy = p.vy * 0.981 ** dt + (ribbon ? 0.17 : 0.28) * dt
          p.x += (p.vx + Math.sin(p.rot) * (ribbon ? 1.45 : 0.4)) * dt
          p.y += p.vy * dt
        }
        p.rot += p.spin * dt
        draw(ctx, p, paint)
      }
      raf = particles.length ? requestAnimationFrame(tick) : 0
      if (!raf) canvas.hidden = true
    }
    const burst = (x: number, y: number, count: number, speed: number, angle = 0, spread = tau, pull = false) => {
      for (let i = 0; i < count; i++) {
        const a = angle + (random() - 0.5) * spread
        const v = speed * (0.45 + random() * 0.75)
        const dx = Math.cos(a) * v
        const dy = Math.sin(a) * v
        particles.push({
          x: pull ? x + dx : x,
          y: pull ? y + dy : y,
          vx: dx,
          vy: dy - (spread === tau ? 3 : 0),
          size: (pull ? 2 : 4) + random() * 5,
          color: paint.colors[Math.floor(random() * paint.colors.length)],
          life: pull ? 0.46 : speed < 10 ? 0.65 : 1.65 + random() * 1.3,
          rot: random() * tau,
          spin: (0.065 + random() * 0.11) * (i % 2 ? 1 : -1),
          shape: pull || i % 4 === 0 ? 'star' : i % 9 === 1 && speed > 10 ? 'ribbon' : 'card',
          attract: pull ? { x, y } : undefined,
        })
      }
      if (particles.length > 340) particles.splice(0, particles.length - 340)
      if (!raf) {
        canvas.hidden = false
        previous = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }
    const timers = new Set<number>()
    const later = (fn: () => void, delay: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        if (!motion.matches) fn()
      }, delay)
      timers.add(id)
    }
    const onFx = (e: Event) => {
      if (motion.matches) return
      paint = palette(stage)
      const { kind, x, y, power = 1 } = (e as CustomEvent<FxEventDetail>).detail
      const cx = x ?? width / 2
      const cy = y ?? height * 0.46
      if (kind === 'tap') burst(cx, cy, 21, 8)
      if (kind === 'charge') burst(cx, cy, 50, 265, 0, tau, true)
      if (kind === 'mini') burst(cx, cy, 26 * power, 12 + power * 2, -tau / 4, 2.36)
      if (kind === 'boom' || kind === 'fever') {
        burst(cx, cy, 67, 16)
        later(() => {
          burst(width * 0.06, height * 0.76, 38, 22, -1.16, 0.85)
          burst(width * 0.94, height * 0.76, 38, 22, -1.98, 0.85)
        }, 130)
        const waves = kind === 'fever' ? 7 : 1
        for (let i = 0; i < waves; i++) {
          later(() => burst(width * (waves === 1 ? 0.5 : 0.12 + random() * 0.76), height * 0.18, 38, 12), 330 + i * 205)
        }
      }
    }
    const clear = () => {
      cancelAnimationFrame(raf)
      raf = 0
      particles.length = 0
      timers.forEach((id) => window.clearTimeout(id))
      timers.clear()
      ctx.clearRect(0, 0, width, height)
      canvas.hidden = true
      stage.style.removeProperty('--px')
      stage.style.removeProperty('--py')
    }
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', parallax)
    window.addEventListener(FX_EVENT, onFx)
    motion.addEventListener('change', clear)
    return () => {
      clear()
      motion.removeEventListener('change', clear)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', parallax)
      window.removeEventListener(FX_EVENT, onFx)
    }
  }, [])

  return <canvas hidden ref={ref} className="pointer-events-none fixed inset-0 z-30 h-full w-full" aria-hidden="true" />
}
