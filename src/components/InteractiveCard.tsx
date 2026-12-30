import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'

interface InteractiveCardProps {
  children: ReactNode
  className?: string
  'aria-label'?: string
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * 0px 정합으로 착지한 기프티콘 카드에 실물 세라믹/글래스 감각을 더하는 래퍼.
 * 초기 착지 시에는 정확히 0deg 정면을 유지하고, 이후 포인터 이동이나 휴대폰 기울기에 따라
 * 부드럽게 감쇠되는 미세 3D 틸트와 샴페인 광택 반사가 반응한다.
 */
export default function InteractiveCard({ children, className = '', 'aria-label': ariaLabel }: InteractiveCardProps) {
  const ref = useRef<HTMLElement>(null)
  const state = useRef({
    tx: 0,
    ty: 0,
    cx: 0,
    cy: 0,
    tg: 0,
    cg: 0,
    mx: 50,
    my: 35,
    cmx: 50,
    cmy: 35,
    raf: 0,
    last: 0,
    pointerActive: false,
  })

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const s = state.current
    const tick = (now: number) => {
      const el = ref.current
      if (!el) {
        s.raf = 0
        return
      }
      const dt = Math.min(0.05, (now - (s.last || now)) / 1000)
      s.last = now
      const k = 1 - Math.exp(-dt * 9)

      s.cx += (s.tx - s.cx) * k
      s.cy += (s.ty - s.cy) * k
      s.cg += (s.tg - s.cg) * k
      s.cmx += (s.mx - s.cmx) * k
      s.cmy += (s.my - s.cmy) * k

      el.style.setProperty('--rx', `${s.cx.toFixed(3)}deg`)
      el.style.setProperty('--ry', `${s.cy.toFixed(3)}deg`)
      el.style.setProperty('--glare', s.cg.toFixed(3))
      el.style.setProperty('--mx', `${s.cmx.toFixed(1)}%`)
      el.style.setProperty('--my', `${s.cmy.toFixed(1)}%`)
      el.style.setProperty('--sx', `${(-s.cy * 1.4).toFixed(2)}px`)
      el.style.setProperty('--sy', `${(24 + s.cx * 1.2).toFixed(2)}px`)

      const settled =
        Math.abs(s.tx - s.cx) < 0.01 &&
        Math.abs(s.ty - s.cy) < 0.01 &&
        Math.abs(s.tg - s.cg) < 0.005
      if (settled && s.tg === 0) {
        el.style.removeProperty('--rx')
        el.style.removeProperty('--ry')
        el.style.removeProperty('--glare')
        el.style.removeProperty('--sx')
        el.style.removeProperty('--sy')
        s.raf = 0
        s.last = 0
        return
      }
      s.raf = requestAnimationFrame(tick)
    }

    const wake = () => {
      if (!s.raf) {
        s.last = performance.now()
        s.raf = requestAnimationFrame(tick)
      }
    }

    let baseline: { x: number; y: number } | undefined
    const onOrient = (e: DeviceOrientationEvent) => {
      if (s.pointerActive || e.beta === null || e.gamma === null) return
      baseline ??= { x: e.gamma, y: e.beta }
      const a = ((window.screen.orientation?.angle ?? 0) * Math.PI) / 180
      const dx = e.gamma - baseline.x
      const dy = e.beta - baseline.y
      const nx = clamp((dx * Math.cos(a) + dy * Math.sin(a)) / 22, -1, 1)
      const ny = clamp((dy * Math.cos(a) - dx * Math.sin(a)) / 22, -1, 1)
      s.tx = -ny * 4.2
      s.ty = nx * 4.8
      s.mx = 50 + nx * 36
      s.my = 42 + ny * 32
      s.tg = Math.min(1, Math.hypot(nx, ny) * 0.9)
      wake()
    }

    window.addEventListener('deviceorientation', onOrient)
    return () => {
      window.removeEventListener('deviceorientation', onOrient)
      if (s.raf) cancelAnimationFrame(s.raf)
      s.raf = 0
    }
  }, [])

  const startLoop = () => {
    const s = state.current
    if (s.raf) return
    s.last = performance.now()
    const step = (now: number) => {
      const el = ref.current
      if (!el) {
        s.raf = 0
        return
      }
      const dt = Math.min(0.05, (now - s.last) / 1000)
      s.last = now
      const k = 1 - Math.exp(-dt * 9)

      s.cx += (s.tx - s.cx) * k
      s.cy += (s.ty - s.cy) * k
      s.cg += (s.tg - s.cg) * k
      s.cmx += (s.mx - s.cmx) * k
      s.cmy += (s.my - s.cmy) * k

      el.style.setProperty('--rx', `${s.cx.toFixed(3)}deg`)
      el.style.setProperty('--ry', `${s.cy.toFixed(3)}deg`)
      el.style.setProperty('--glare', s.cg.toFixed(3))
      el.style.setProperty('--mx', `${s.cmx.toFixed(1)}%`)
      el.style.setProperty('--my', `${s.cmy.toFixed(1)}%`)
      el.style.setProperty('--sx', `${(-s.cy * 1.4).toFixed(2)}px`)
      el.style.setProperty('--sy', `${(24 + s.cx * 1.2).toFixed(2)}px`)

      const settled =
        Math.abs(s.tx - s.cx) < 0.01 &&
        Math.abs(s.ty - s.cy) < 0.01 &&
        Math.abs(s.tg - s.cg) < 0.005
      if (settled && s.tg === 0) {
        el.style.removeProperty('--rx')
        el.style.removeProperty('--ry')
        el.style.removeProperty('--glare')
        el.style.removeProperty('--sx')
        el.style.removeProperty('--sy')
        s.raf = 0
        return
      }
      s.raf = requestAnimationFrame(step)
    }
    s.raf = requestAnimationFrame(step)
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1)
    const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1)
    const s = state.current
    s.pointerActive = true
    s.tx = (0.5 - ny) * 8.4
    s.ty = (nx - 0.5) * 9.6
    s.mx = nx * 100
    s.my = ny * 100
    s.tg = 1
    startLoop()
  }

  const onPointerLeave = () => {
    const s = state.current
    s.pointerActive = false
    s.tx = 0
    s.ty = 0
    s.tg = 0
    startLoop()
  }

  return (
    <article
      ref={ref}
      aria-label={ariaLabel}
      className={`cps-card ${className}`.trim()}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </article>
  )
}
