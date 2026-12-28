import { useEffect, useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'

export type GiftPhase = 'idle' | 'charging' | 'exploding'

// Sweep a wide satin strip around each loop. Each panel shares its edge
// with the next one, so the bow keeps its depth as the package turns.
const loop = Array.from({ length: 33 }, (_, i) => {
  const t = (i * Math.PI) / 16
  const x = (1 - Math.cos(t)) * 20
  return { x, y: -x * 0.45 - Math.sin(t) * (6 + x * 0.19) }
})
const panels = loop.slice(1).map(({ x, y }, i) => {
  const dx = x - loop[i].x
  const dy = y - loop[i].y
  const shine = Math.cos(i * 0.54) * 0.28 + (i < 15 ? 1 : 0.7)
  return (
    <i
      key={i}
      style={{
        width: Math.hypot(dx, dy) + 0.32 + 'em',
        transform: `translate3d(${loop[i].x}em,${loop[i].y}em,0) rotateZ(${Math.atan2(dy, dx)}rad) rotateX(90deg)`,
        filter: `brightness(${shine})`,
      }}
    />
  )
})

function Curl({ flip = false }: { flip?: boolean }) {
  const id = flip ? 'curl-mint' : 'curl-gold'
  return (
    <svg className={flip ? 'curl mint' : 'curl gold'} viewBox="0 0 42 76" fill="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2=".25">
          <stop stopColor="var(--curl)" />
          <stop offset=".43" stopColor="var(--curl-light)" />
          <stop offset="1" stopColor="var(--curl)" />
        </linearGradient>
      </defs>
      <path fill="var(--curl-back)" d="M36 20C41 35 13 30 6 40L6 52C13 41 40 46 36 20Z" />
      <path
        fill={`url(#${id})`}
        d="M10 1Q38 7 36 22L35 29Q31 18 6 14ZM6 42Q5 50 24 56Q35 60 33 74L21 71C25 61 0 65 6 42Z"
      />
    </svg>
  )
}

function PackagePart({ lid = false }) {
  return (
    <span className={lid ? 'solid lid' : 'solid base'}>
      {[0, 90, 180, 270].map((angle) => (
        <span key={angle} className="wall" style={{ '--side': angle + 'deg' } as CSSProperties}>
          {!lid && (
            <span className="lining">
              <i className="spark" />
            </span>
          )}
          {!lid && angle === 0 && <span className="seal" aria-hidden="true" />}
        </span>
      ))}
      {lid ? (
        <span className="plane top-face" />
      ) : (
        <span className="plane glow">
          <i />
          <i />
        </span>
      )}
      <span className="plane underside" />
      {lid && (
        <span className="bow">
          <span>{panels}</span>
          <span>{panels}</span>
          <b />
          <b />
        </span>
      )}
    </span>
  )
}

interface Props {
  phase?: GiftPhase
  charge?: number
  onTap?: (event: MouseEvent<HTMLButtonElement>) => void
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))

// Angle and angular velocity stay outside React's render loop.
function useSpin(phase: GiftPhase) {
  const arena = useRef<HTMLDivElement>(null)
  const spin = useRef({ id: -1, x: 0, time: 0, moved: false, yaw: 0, pitch: 0, speed: 0, frame: 0 })
  const s = spin.current

  function paint() {
    const style = arena.current?.style
    const angle = ((s.yaw - 27) * Math.PI) / 180
    style?.setProperty('--yaw', s.yaw + 'deg')
    style?.setProperty('--pitch', s.pitch + 'deg')
    style?.setProperty('--sheen', Math.round(48 + Math.sin(angle) * 24) + '%')
    style?.setProperty('--footprint', String(0.86 + 0.18 * Math.abs(Math.sin(2 * angle))))
    style?.setProperty('--offset', Math.sin(angle) * 6 + 'em')
    style?.setProperty('--spread', String(1 - s.pitch * 0.023))
  }

  function settle() {
    cancelAnimationFrame(s.frame)
    // Choose the nearest forward-facing turn after a short coast.
    const target = Math.round((s.yaw + s.speed * 0.15) / 360) * 360
    let last = performance.now()
    function step(now: number) {
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.032))
      last = now
      s.speed += ((target - s.yaw) * 92 - s.speed * 13) * dt
      s.yaw += s.speed * dt
      s.pitch *= Math.exp(-10 * dt)
      if (!reduced() && Math.abs(s.yaw - target) + Math.abs(s.speed) + Math.abs(s.pitch) > 0.06) {
        s.frame = requestAnimationFrame(step)
      } else {
        s.pitch = s.yaw = s.speed = 0
      }
      paint()
    }
    s.frame = requestAnimationFrame(step)
  }

  useEffect(() => {
    if (phase !== 'idle') {
      s.id = -1
      s.speed = 0
      settle()
    }
    return () => cancelAnimationFrame(s.frame)
  }, [phase, s])

  const start = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0 || phase !== 'idle') return
    s.moved = false
    if (reduced()) return
    cancelAnimationFrame(s.frame)
    s.id = e.pointerId
    s.x = e.clientX
    s.time = e.timeStamp
    s.speed = 0
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const turn = (e: PointerEvent<HTMLButtonElement>) => {
    if (s.id !== e.pointerId || reduced()) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) < 7 && !s.moved) return
    const rect = e.currentTarget.getBoundingClientRect()
    const delta = (dx * 260) / rect.width
    s.moved = true
    s.yaw += delta
    s.pitch = clamp((rect.top + rect.height / 2 - e.clientY) * 0.09, 13)
    s.speed = s.speed * 0.35 + 0.65 * clamp((delta * 1000) / Math.max(8, e.timeStamp - s.time), 1800)
    s.x = e.clientX
    s.time = e.timeStamp
    paint()
  }
  const release = (e: PointerEvent<HTMLButtonElement>) => {
    if (s.id !== e.pointerId) return
    s.id = -1
    if (e.timeStamp - s.time > 80 || e.type === 'pointercancel') s.speed = 0
    settle()
  }
  return { arena, start, turn, release, spin: s }
}

export default function GiftBox({ phase = 'idle', charge = 0, onTap }: Props) {
  const { arena, start, turn, release, spin } = useSpin(phase)
  const sticker = ['POP!', 'CRACK!', 'MAX!! ✦'][charge - 1]
  return (
    <div ref={arena} className="arena" data-phase={phase} data-charge={charge}>
      <div className="halo" aria-hidden="true" />
      <div className="orbit" aria-hidden="true" />
      <div className="ground" aria-hidden="true">
        <i />
      </div>
      <div className="shock" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <button
        type="button"
        className="present"
        disabled={phase !== 'idle'}
        aria-label={onTap ? '선물 상자 두드리기' : '선물 상자 돌려보기'}
        onPointerDown={start}
        onPointerMove={turn}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={(e) => {
          if (e.detail && spin.moved) return
          if (onTap) onTap(e)
          else if (!reduced())
            e.currentTarget
              .querySelector('.turn')
              ?.animate({ rotate: ['y 0deg', 'y 360deg'] }, { duration: 850, easing: 'ease-in-out' })
        }}
      >
        <span className="float" aria-hidden="true">
          <span className="turn">
            <PackagePart />
            <PackagePart lid />
          </span>
        </span>
      </button>
      <div className="satellites" aria-hidden="true">
        <span className="gem gem-a" />
        <span className="gem gem-b" />
        <span className="gem gem-c" />
        <i />
        <i />
        <i />
        <Curl />
        <Curl flip />
      </div>
      {sticker && (
        <span key={charge} aria-hidden="true" className={`sticker hit-${charge}`}>
          {sticker}
        </span>
      )}
    </div>
  )
}
