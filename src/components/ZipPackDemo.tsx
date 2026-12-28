import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { errorMessage, type Participation } from '../lib/api'
import '../zip-pack.css'
import type { ZipStage, Variant } from './ZipPackStage'

export interface ZipPackProps {
  variant?: Variant
  name?: string
  onClaim?: () => Promise<Participation>
  onDone?: (p: Participation) => void
  footer?: ReactNode
}

const storageKey = 'zip-pack-demo-v1'
export type Prize = 'win' | number
export function saved(key = storageKey): Prize | null {
  try {
    const value = localStorage.getItem(key)
    if (value === 'win') return value
    if (value && /^[0-4]$/.test(value)) return Number(value)
  } catch {
    /* Private browsing can disable storage. */
  }
  return null
}
// Retain the numeric empty result for previously saved demo draws.
export const randomItem = () => 0
export function drawPrize(key = storageKey): Prize {
  const result = saved(key) ?? (Math.random() < 2 / 3 ? 'win' : randomItem())
  try {
    localStorage.setItem(key, String(result))
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return result
}

const coupon =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="660" height="720" viewBox="0 0 660 720">
<rect width="660" height="720" fill="white"/>
<rect x="24" y="24" width="612" height="362" rx="22" fill="#f4f2eb"/>
<text x="330" y="82" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="23" letter-spacing="6" fill="#174f43">COFFEE CLUB</text>
<ellipse cx="330" cy="327" rx="124" ry="13" fill="#e1ded2"/>
<path fill="#fff" d="M252 142H408L391 321Q330 334 269 321Z"/>
<path fill="#e7e4db" d="M379 142H408L391 321L363 325Z"/>
<path fill="#106752" d="M256 185H404L394 290H266Z"/>
<path fill="#173e37" d="M240 130H420V152H240ZM250 112H410V130H250Z"/>
<path fill="white" d="M330 199L339 227L369 227L345 245L354 273L330 256L306 273L315 245L291 227L321 227Z"/>
<text x="330" y="453" text-anchor="middle" font-size="34" font-weight="bold" font-family="sans-serif">아메리카노 T</text>
<g fill="#111">${Array.from({ length: 56 }, (_, i) => `<rect x="${80 + i * 9}" y="505" width="${2 + ((i * i + 3 * i) % 7)}" height="107"/>`).join('')}</g>
<text x="330" y="652" font-size="26" font-family="monospace" text-anchor="middle">0000 0000 0000</text>
<text x="330" y="695" fill="#666" font-family="sans-serif" font-size="19" text-anchor="middle">DEMO · 실제 사용 불가</text></svg>`)

// The same geometric wordmark is used in both headers, independent of device fonts.
function Wordmark({ black }: { black: boolean }) {
  return (
    <header>
      {black && <small>DUGUDUGU // GIFTICON DROP</small>}
      <h1 aria-label="두구두구">
        <svg viewBox="0 0 232 60" aria-hidden="true">
          <defs>
            <linearGradient id="zp-silver" x2="1" y2=".24">
              <stop stopColor="#969798" />
              <stop offset=".35" stopColor="#f4f5f5" />
              <stop offset=".66" stopColor="#cacacb" />
              <stop offset="1" stopColor="#858688" />
            </linearGradient>
          </defs>
          {[0, 118].map((x) => (
            <g key={x} transform={`translate(${x},0)`} fill={black ? 'url(#zp-silver)' : 'currentColor'}>
              <path d="M7 1H47V8H15V20H47V27H7ZM0 33H54V40H31V60H23V40H0Z" />
              <path d="M64 1H106V11L104 28H114V35H91V60H83V35H59V28H96L98 8H64Z" />
            </g>
          ))}
        </svg>
      </h1>
      {black && <span>DROP 01</span>}
    </header>
  )
}

export function Result({ prize }: { prize: Prize }) {
  const modal = useRef<HTMLDialogElement>(null)
  return (
    <div
      className="zp-rim"
      onPointerMove={tilt}
      onPointerLeave={neutral}
      onPointerUp={neutral}
      onPointerCancel={neutral}
    >
      {prize === 'win' ? (
        <article>
          <img src={coupon} alt="데모 아메리카노 기프티콘" />
          <div className="zp-actions">
            <button onClick={() => modal.current?.showModal()}>크게 보기</button>
            <a href={coupon} download="두구두구.svg">
              이미지 저장
            </a>
          </div>
          <dialog ref={modal} aria-label="기프티콘 원본">
            <img src={coupon} alt="데모 아메리카노 기프티콘 원본" />
            <button onClick={() => modal.current?.close()}>닫기</button>
          </dialog>
        </article>
      ) : (
        <article className="zp-empty">
          <span>EMPTY</span>
          <p>이번 팩은 비어 있어요.</p>
        </article>
      )}
    </div>
  )
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function tilt(e: PointerEvent<HTMLElement>) {
  if (reduced()) return
  const el = e.currentTarget
  const box = el.getBoundingClientRect()
  const clamp = (n: number) => Math.max(-1, Math.min(1, n * 2 - 1))
  const x = clamp((e.clientX - box.left) / box.width)
  const y = clamp((e.clientY - box.top) / box.height)
  applyTilt(el, x, y)
  return { x, y }
}
export function applyTilt(el: HTMLElement, x: number, y: number) {
  el.style.setProperty('--rx', -y * 9 + 'deg')
  el.style.setProperty('--ry', x * 13 + 'deg')
  el.style.setProperty('--shine', 50 + x * 53 - y * 14 + '%')
}
function neutral(e: PointerEvent<HTMLElement>) {
  for (const key of ['--rx', '--ry', '--shine']) e.currentTarget.style.removeProperty(key)
}

export default function ZipPackDemo({ variant = 'silver', name, onClaim, onDone, footer }: ZipPackProps = {}) {
  return <Pack key={variant} variant={variant} name={name} onClaim={onClaim} onDone={onDone} footer={footer} />
}

function Pack({
  variant,
  onClaim,
  onDone,
  footer,
}: {
  variant: Variant
  name?: string
  onClaim?: () => Promise<Participation>
  onDone?: (p: Participation) => void
  footer?: ReactNode
}) {
  const isLive = Boolean(onClaim && onDone)
  const black = variant === 'black'
  const photoUrl = black ? '/mockups/concept-2.png' : '/mockups/concept-1.png'
  // Each gallery entry can be opened; drawPrize reuses the same saved outcome.
  const [prize, setPrize] = useState<Prize | null>(null)
  const [pending, setPending] = useState<Prize | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pack = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; x: number; dir: number }>()
  const progress = useRef(0)
  const locked = useRef(false)
  const frame = useRef(0)
  const timer = useRef<number>()
  const webgl = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ZipStage>()
  const [round, setRound] = useState(0)
  const [running, setRunning] = useState(false)
  const activeResult = useRef<Prize | null>(null)
  const animDone = useRef(false)
  const liveResult = useRef<Participation | null>(null)
  const alive = useRef(true)
  const asked = useRef(false)
  const origin = useRef<{ x: number; y: number }>()

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  function permission() {
    if (asked.current || reduced() || !window.DeviceOrientationEvent) return
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>
    }
    asked.current = true
    try {
      void sensor.requestPermission?.().catch(() => {})
    } catch {
      /* Pointer input remains available. */
    }
  }
  useEffect(() => {
    function orient(e: DeviceOrientationEvent) {
      if (reduced() || e.gamma === null || e.beta === null || drag.current) return
      const base = (origin.current ??= { x: e.gamma, y: e.beta })
      const clamp = (v: number) => Math.max(-1, Math.min(1, v / 23))
      const a = ((window.screen.orientation?.angle ?? 0) * Math.PI) / 180
      const dx = e.gamma - base.x,
        dy = e.beta - base.y
      const x = clamp(dx * Math.cos(a) + dy * Math.sin(a))
      const y = clamp(dy * Math.cos(a) - dx * Math.sin(a))
      stage.current?.tilt(x, y)
      const el = pack.current ?? webgl.current?.parentElement?.querySelector<HTMLElement>(':scope > .zp-rim')
      if (
        el &&
        !(matchMedia('(hover: hover)').matches && el.matches(':hover')) &&
        !el.querySelector('dialog[open]')
      )
        applyTilt(el, x, y)
    }
    window.addEventListener('deviceorientation', orient)
    return () => window.removeEventListener('deviceorientation', orient)
  }, [])
  function release() {
    stage.current?.dispose()
    stage.current = undefined
    webgl.current?.parentElement?.classList.remove('zp-live')
  }
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    let cancelled = false
    function fallback() {
      release()
      if (activeResult.current !== null) land(activeResult.current)
    }
    if (pack.current && !media.matches) {
      const image = new Image()
      image.src = photoUrl
      void Promise.all([import('./ZipPackStage'), image.decode()])
        .then(([{ createStage }]) => {
          if (cancelled || locked.current || drag.current || media.matches || !webgl.current || !pack.current)
            return
          stage.current = createStage(webgl.current, fallback, variant, image)
          webgl.current.parentElement?.classList.add('zp-live')
        })
        .catch(() => {
          if (!cancelled) fallback()
        })
    }
    function changed() {
      if (media.matches) fallback()
    }
    media.addEventListener('change', changed)
    return () => {
      cancelled = true
      media.removeEventListener('change', changed)
      release()
    }
  }, [round, variant, photoUrl])
  function stop() {
    clearTimeout(timer.current)
    cancelAnimationFrame(frame.current)
    drag.current = undefined
    stage.current?.peel(0, 1)
    activeResult.current = null
    locked.current = false
    progress.current = 0
    pack.current?.style.removeProperty('--cut')
    pack.current?.classList.remove('zp-reverse')
  }
  useEffect(() => () => stop(), [])
  function preview(result: Prize | null) {
    release()
    setRound((n) => n + 1)
    setRunning(false)
    stop()
    setPending(null)
    setPrize(result)
  }
  function peel(value: number) {
    const prev = progress.current
    if (value <= prev) return
    progress.current = value
    if (drag.current) stage.current?.peel(value, drag.current.dir)
    const el = pack.current!
    el.style.setProperty('--cut', value * 100 + '%')
    if (prev < 0.5 && value >= 0.5) navigator.vibrate?.(5)
  }
  function resetLive(err: unknown) {
    release()
    stop()
    animDone.current = false
    liveResult.current = null
    setRunning(false)
    setPending(null)
    setError(errorMessage(err))
    setRound((n) => n + 1)
  }
  function tryCompleteLive() {
    if (!animDone.current || !liveResult.current || !onDone) return
    const result = liveResult.current
    liveResult.current = null
    animDone.current = false
    if (!reduced()) navigator.vibrate?.(12)
    onDone(result)
  }
  function land(result: Prize) {
    if (isLive) {
      animDone.current = true
      clearTimeout(timer.current)
      tryCompleteLive()
      return
    }
    setRunning(false)
    activeResult.current = null
    clearTimeout(timer.current)
    setPrize(result)
    setPending(null)
    if (!reduced()) navigator.vibrate?.(12)
  }
  function open() {
    if (locked.current || prize !== null) return
    locked.current = true
    drag.current = undefined
    setError(null)
    if (isLive && onClaim && onDone) {
      animDone.current = false
      liveResult.current = null
      if (reduced()) {
        stop()
        setRunning(true)
        void onClaim()
          .then((p) => {
            if (alive.current) onDone(p)
          })
          .catch((e) => {
            if (alive.current) resetLive(e)
          })
        return
      }
      setRunning(true)
      void onClaim()
        .then((p) => {
          if (!alive.current || !locked.current) return
          liveResult.current = p
          tryCompleteLive()
        })
        .catch((e) => {
          if (alive.current) resetLive(e)
        })
      const neutralResult: Prize = 'win'
      if (stage.current) {
        activeResult.current = neutralResult
        stage.current.play({
          empty: false,
          peel,
          snap() {
            navigator.vibrate?.(10)
          },
          land: () => land(neutralResult),
          done: release,
        })
        return
      }
      const from = progress.current,
        start = performance.now()
      const duration = from === 1 ? 0 : Math.max(80, (1 - from) * 385)
      function finish(now: number) {
        const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
        peel(from + (1 - from) * t * (1.5 - 0.5 * t))
        if (t < 1) {
          frame.current = requestAnimationFrame(finish)
          return
        }
        setPending(neutralResult)
        navigator.vibrate?.(10)
        timer.current = window.setTimeout(() => land(neutralResult), 1400)
      }
      frame.current = requestAnimationFrame(finish)
      return
    }
    const result = drawPrize()
    if (reduced()) {
      stop()
      setPrize(result)
      return
    }
    setRunning(true)
    if (stage.current) {
      activeResult.current = result
      stage.current.play({
        empty: result !== 'win',
        peel,
        snap() {
          navigator.vibrate?.(10)
        },
        land: () => land(result),
        done: release,
      })
      return
    }
    const from = progress.current,
      start = performance.now()
    const duration = from === 1 ? 0 : Math.max(80, (1 - from) * 385)
    function finish(now: number) {
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
      peel(from + (1 - from) * t * (1.5 - 0.5 * t))
      if (t < 1) {
        frame.current = requestAnimationFrame(finish)
        return
      }
      setPending(result)
      navigator.vibrate?.(10)
      // Fallback for interrupted CSS animations (e.g. motion preference changes).
      timer.current = window.setTimeout(() => land(result), 1400)
    }
    frame.current = requestAnimationFrame(finish)
  }
  function begin(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || locked.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, dir: 0 }
    const coords = tilt(e)
    if (coords) stage.current?.tilt(coords.x, coords.y)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (locked.current || reduced()) return
    const coords = tilt(e)
    if (coords) stage.current?.tilt(coords.x, coords.y)
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (!d.dir && Math.abs(dx) > 4) {
      d.dir = Math.sign(dx)
      e.currentTarget.classList.toggle('zp-reverse', d.dir < 0)
    }
    peel(Math.min(1, (dx * d.dir) / (e.currentTarget.offsetWidth * 0.84)))
    if (progress.current === 1) open()
  }
  return (
    <div className="zp" data-variant={variant} onPointerUpCapture={permission} onKeyDownCapture={permission}>
      <Wordmark black={black} />
      <main aria-live="polite" data-playing={running}>
        <canvas className="zp-gl" aria-hidden="true" ref={webgl} />
        {prize === null ? (
          <>
            <div className={'zp-stage' + (pending !== null ? ' zp-opening' : '')}>
              {pending !== null && (
                <div
                  className="zp-flight"
                  onAnimationEnd={(e) => {
                    if (e.target === e.currentTarget) land(pending)
                  }}
                  aria-hidden="true"
                  ref={(node) => {
                    if (node) node.inert = true
                  }}
                >
                  <div>두구두구</div>
                  <Result prize={pending} />
                </div>
              )}
              <button
                className="zp-pack"
                ref={pack}
                aria-label="손가락으로 옆으로 뜯거나 탭해서 카드팩 열기"
                onPointerDown={begin}
                onPointerMove={move}
                onPointerLeave={(e) => {
                  neutral(e)
                  stage.current?.tilt(0, 0)
                }}
                onPointerUp={(e) => {
                  neutral(e)
                  stage.current?.tilt(0, 0)
                  if (drag.current?.id === e.pointerId) open()
                }}
                onPointerCancel={(e) => {
                  neutral(e)
                  stage.current?.tilt(0, 0)
                  if (!locked.current) stop()
                }}
                onClick={open}
                disabled={running || pending !== null}
              >
                <span aria-hidden="true" className="zp-strip" />
                <span aria-hidden="true" className="zp-fold" />
                <span aria-hidden="true" className="zp-body" />
                <span className="sr-only">
                  {black ? 'TEAM GIFTICON POUCH - 01 · SEALED DROP' : 'TEAR HERE'} 두구두구
                </span>
              </button>
            </div>
            {black ? (
              <button className="zp-cta" disabled={running} onClick={open}>
                옆으로 뜯기
                <svg viewBox="0 0 36 24" aria-hidden="true">
                  <path d="M1 12H34M23 1L34 12L23 23" stroke="currentColor" strokeWidth="2" fill="none" />
                </svg>
              </button>
            ) : (
              <p className="zp-guide">옆으로 뜯어서 확인하기</p>
            )}
            {error ? (
              <p className="zp-error" role="alert">
                {error}
              </p>
            ) : null}
          </>
        ) : (
          <Result prize={prize} />
        )}
      </main>
      {isLive ? (
        footer ? (
          <div className="zp-footer">{footer}</div>
        ) : null
      ) : (
        <nav aria-label="데모 전환">
          <button onClick={() => preview(null)}>다시 뜯기</button>
          <button onClick={() => preview('win')}>당첨 보기</button>
          <button onClick={() => preview(randomItem())}>미당첨 보기</button>
          <a href="/">목록으로</a>
        </nav>
      )}
    </div>
  )
}
