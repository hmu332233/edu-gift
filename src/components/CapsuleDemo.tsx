import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { errorMessage, type CapsuleChoice, type Participation } from '../lib/api'
import { pickFortune, YEAR_END_FORTUNES } from '../lib/fortune'
import { playFlip, playLand, playPop, playSelect, playTwist, prefetchSounds, unlockSound } from '../lib/sound'
import { CapsuleModel } from './Capsule'
import type { CapsuleStage } from './CapsuleStage'
import InteractiveCard from './InteractiveCard'
import '../capsule.css'

export interface CapsuleChoiceConfig {
  guaranteedLabel: string
  chanceLabel: string
  guaranteedAvailable: boolean
  chanceAvailable: boolean
  chanceRewardCount?: number
}

export interface CapsuleProps {
  name?: string
  choiceConfig?: CapsuleChoiceConfig | null
  onClaim?: (choice?: CapsuleChoice) => Promise<Participation>
  loadImage?: (path: string) => Promise<Blob>
  onDone?: (p: Participation, preloadedImage?: Blob | null) => void
  onRefreshStatus?: () => void
  footer?: ReactNode
}

type Prize = 'win' | 'empty'
const storageKey = 'edu-gift-capsule-demo'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (v: number) => Math.min(1, Math.max(-1, v))

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

async function blobToHtmlImage(blob: Blob): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(blob)
  try {
    return await loadHtmlImage(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function saved(): Prize | null {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === 'win' || value === 'empty') return value
  } catch {
    /* Private browsing can disable storage. */
  }
  return null
}
function draw(): Prize {
  const result = saved() ?? (Math.random() < 2 / 3 ? 'win' : 'empty')
  try {
    localStorage.setItem(storageKey, result)
  } catch {
    /* Storage is optional. */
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

function Result({ prize, count = 1 }: { prize: Prize; count?: number }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [idx, setIdx] = useState(0)
  if (prize !== 'win')
    return (
      <InteractiveCard>
        <div className="cps-stage cps-fortune-stage">
          <p>{YEAR_END_FORTUNES[0]}</p>
        </div>
      </InteractiveCard>
    )
  const multi = count > 1
  return (
    <>
      <InteractiveCard>
        <div className={`cps-stage ${multi ? 'cps-stage-multi' : ''}`}>
          <img src={coupon} alt={`데모 아메리카노 기프티콘 ${multi ? idx + 1 : ''}`.trim()} />
          {multi ? (
            <div className="cps-pager" role="tablist" aria-label="받은 기프티콘 전환">
              {Array.from({ length: count }, (_, i) => (
                <button key={i} type="button" role="tab" aria-selected={idx === i} onClick={() => setIdx(i)}>
                  {i + 1}번
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="cps-actions">
          <button type="button" onClick={() => modal.current?.showModal()}>
            크게 보기
          </button>
          <a href={coupon} download={multi ? `edu-gift-${idx + 1}.svg` : 'edu-gift.svg'}>
            {multi ? `${idx + 1}번 저장` : '이미지 저장'}
          </a>
        </div>
      </InteractiveCard>
      <dialog ref={modal} aria-label="기프티콘 원본" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <img src={coupon} alt="데모 아메리카노 기프티콘 원본" />
        <button type="button" onClick={() => modal.current?.close()}>
          닫기
        </button>
      </dialog>
    </>
  )
}

export default function CapsuleDemo({
  name,
  choiceConfig,
  onClaim,
  loadImage,
  onDone,
  onRefreshStatus,
  footer,
}: CapsuleProps = {}) {
  const isLive = Boolean(onClaim && onDone)
  const hasChoice = Boolean(choiceConfig)
  const [choice, setChoice] = useState<CapsuleChoice>(() => {
    if (!choiceConfig) return 'guaranteed'
    if (choiceConfig.guaranteedAvailable) return 'guaranteed'
    if (choiceConfig.chanceAvailable) return 'chance'
    return 'guaranteed'
  })
  const [prize, setPrize] = useState<Prize | null>(() => (isLive || hasChoice ? null : saved()))
  const [opening, setOpening] = useState(false)
  const [round, setRound] = useState(0)
  const [ready, setReady] = useState(false)
  const [flipDir, setFlipDir] = useState<1 | -1>(1)
  const [error, setError] = useState<string | null>(null)
  const surface = useRef<HTMLCanvasElement>(null)
  const stage = useRef<CapsuleStage>()
  const drag = useRef<{ id: number; x: number; moved: boolean }>()
  const timers = useRef<number[]>([])
  const pending = useRef<Prize | null>(null)
  const animDone = useRef(false)
  const liveResult = useRef<Participation | null>(null)
  const preloadedBlob = useRef<Blob | null>(null)
  const alive = useRef(true)
  const asked = useRef(false)
  const busy = useRef(false)
  const closed = prize === null

  const allSoldOut = Boolean(
    choiceConfig && !choiceConfig.guaranteedAvailable && !choiceConfig.chanceAvailable,
  )

  // 한쪽 캡슐이 소진되면 남은 캡슐로 자동 전환
  useEffect(() => {
    if (!choiceConfig) return
    if (choice === 'guaranteed' && !choiceConfig.guaranteedAvailable && choiceConfig.chanceAvailable) {
      setChoice('chance')
    } else if (choice === 'chance' && !choiceConfig.chanceAvailable && choiceConfig.guaranteedAvailable) {
      setChoice('guaranteed')
    }
  }, [choice, choiceConfig])

  // 3D 캡슐 재질·빛을 선택한 캡슐(확정/도전)에 맞춰 부드럽게 전환
  useEffect(() => {
    if (!hasChoice || !ready) return
    stage.current?.setVariant(choice, false)
  }, [choice, hasChoice, ready])

  useEffect(() => {
    alive.current = true
    prefetchSounds()
    return () => {
      alive.current = false
    }
  }, [])

  function clear() {
    timers.current.forEach((id) => clearTimeout(id))
    timers.current = []
    stage.current?.dispose()
    stage.current = undefined
    drag.current = undefined
  }
  function preview(value: Prize | null) {
    clear()
    busy.current = false
    pending.current = null
    animDone.current = false
    liveResult.current = null
    preloadedBlob.current = null
    try {
      if (value === null) localStorage.removeItem(storageKey)
    } catch {
      /* Storage is optional. */
    }
    setReady(false)
    setPrize(value)
    setOpening(false)
    setError(null)
    setRound((r) => r + 1)
  }
  function resetLive(err: unknown) {
    clear()
    busy.current = false
    pending.current = null
    animDone.current = false
    liveResult.current = null
    preloadedBlob.current = null
    setReady(false)
    setOpening(false)
    const msg = errorMessage(err)
    setError(msg)
    if (msg.includes('소진')) onRefreshStatus?.()
    setRound((r) => r + 1)
  }
  function tryCompleteLive() {
    if (!animDone.current || !liveResult.current || !onDone) return
    const result = liveResult.current
    const blob = preloadedBlob.current
    liveResult.current = null
    preloadedBlob.current = null
    animDone.current = false
    if (!reduced()) {
      navigator.vibrate?.(18)
      playLand()
    }
    onDone(result, blob)
  }
  function finish() {
    if (isLive) {
      animDone.current = true
      tryCompleteLive()
      return
    }
    if (pending.current === null) return
    setPrize(pending.current)
    pending.current = null
    setOpening(false)
    if (!reduced()) {
      navigator.vibrate?.(18)
      playLand()
    }
  }
  useEffect(() => {
    let cancelled = false
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    function fallback() {
      clear()
      setReady(false)
      finish()
    }
    function change() {
      // An opening in flight resolves at once; the still capsule is rebuilt.
      if (pending.current !== null || (isLive && busy.current)) fallback()
      else if (stage.current) setRound((r) => r + 1)
    }
    media.addEventListener('change', change)
    if (closed) {
      void import('./CapsuleStage')
        .then(({ createCapsule }) => {
          if (cancelled || busy.current || !surface.current) return
          stage.current = createCapsule(surface.current, { still: media.matches, onFailure: fallback })
          if (hasChoice) stage.current.setVariant(choice, true)
          setReady(true)
        })
        .catch(() => {
          if (!cancelled) fallback()
        })
    }
    return () => {
      cancelled = true
      media.removeEventListener('change', change)
      clear()
    }
  }, [round])

  function askMotion() {
    if (asked.current || reduced() || !window.DeviceOrientationEvent) return
    asked.current = true
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>
    }
    try {
      void sensor.requestPermission?.().catch(() => {})
    } catch {
      /* Pointer input remains available. */
    }
  }
  useEffect(() => {
    let baseline: { x: number; y: number } | undefined
    function orient(e: DeviceOrientationEvent) {
      if (reduced() || e.beta === null || e.gamma === null || drag.current || busy.current) return
      baseline ??= { x: e.gamma, y: e.beta }
      const a = ((window.screen.orientation?.angle ?? 0) * Math.PI) / 180
      const x = e.gamma - baseline.x,
        y = e.beta - baseline.y
      stage.current?.tilt(
        clamp((x * Math.cos(a) + y * Math.sin(a)) / 23),
        clamp((y * Math.cos(a) - x * Math.sin(a)) / 23),
      )
    }
    window.addEventListener('deviceorientation', orient)
    return () => window.removeEventListener('deviceorientation', orient)
  }, [])

  function open() {
    if (busy.current || prize !== null || allSoldOut) return
    busy.current = true
    drag.current = undefined
    setError(null)
    unlockSound()
    const selectedChoice: CapsuleChoice | undefined = hasChoice ? choice : undefined
    if (isLive && onClaim && onDone) {
      animDone.current = false
      liveResult.current = null
      preloadedBlob.current = null
      if (reduced()) {
        clear()
        setReady(false)
        setOpening(true)
        void onClaim(selectedChoice)
          .then((p) => {
            if (alive.current) onDone(p)
          })
          .catch((e) => {
            if (alive.current) resetLive(e)
          })
        return
      }
      setOpening(true)
      navigator.vibrate?.([8, 46, 8, 46, 10])
      playTwist()
      const claimPromise = onClaim(selectedChoice)
        .then(async (p) => {
          if (!alive.current || !busy.current) return
          liveResult.current = p
          if (p.result === 'win' && p.gifticon_path && loadImage) {
            const blob = await Promise.race([
              loadImage(p.gifticon_path).catch(() => null),
              new Promise<null>((r) => window.setTimeout(() => r(null), 2400)),
            ])
            if (!alive.current || !busy.current) return
            preloadedBlob.current = blob
            const img = blob ? await blobToHtmlImage(blob) : null
            if (!alive.current || !busy.current) return
            stage.current?.setCardFront({ kind: 'win', image: img, label: p.gifticon_label })
          } else {
            stage.current?.setCardFront({
              kind: 'empty',
              fortune: pickFortune(`${name ?? ''}:${p.created_at}`),
            })
          }
          tryCompleteLive()
        })
        .catch((e) => {
          if (alive.current) resetLive(e)
        })
      const snap = () => {
        navigator.vibrate?.([22, 28, 10])
        playPop()
      }
      const onFlip = () => {
        navigator.vibrate?.(14)
        playFlip(liveResult.current?.result === 'win')
      }
      if (stage.current) {
        stage.current.play(
          snap,
          finish,
          () => {
            stage.current?.dispose()
            stage.current = undefined
            setReady(false)
          },
          { ready: claimPromise, onFlip, onDirection: setFlipDir },
        )
      } else {
        timers.current.push(window.setTimeout(snap, 440), window.setTimeout(finish, 1140))
      }
      return
    }
    const result: Prize = hasChoice
      ? choice === 'guaranteed'
        ? 'win'
        : Math.random() < 0.45
          ? 'win'
          : 'empty'
      : draw()
    pending.current = result
    if (reduced()) {
      clear()
      setReady(false)
      finish()
      return
    }
    setOpening(true)
    navigator.vibrate?.([8, 46, 8, 46, 10])
    playTwist()
    const snap = () => {
      navigator.vibrate?.([22, 28, 10])
      playPop()
    }
    const onFlip = () => {
      navigator.vibrate?.(14)
      playFlip(result === 'win')
    }
    if (stage.current) {
      const frontReady =
        result === 'win'
          ? loadHtmlImage(coupon).then((img) => {
              stage.current?.setCardFront({ kind: 'win', image: img })
            })
          : Promise.resolve(stage.current.setCardFront({ kind: 'empty', fortune: YEAR_END_FORTUNES[0] }))
      stage.current.play(
        snap,
        finish,
        () => {
          stage.current?.dispose()
          stage.current = undefined
          setReady(false)
        },
        { ready: frontReady, onFlip, onDirection: setFlipDir },
      )
    } else {
      timers.current.push(window.setTimeout(snap, 440), window.setTimeout(finish, 1140))
    }
  }
  // The whole screen steers the light; only the capsule itself can be twisted.
  function look(e: PointerEvent<HTMLElement>) {
    if (busy.current || reduced() || e.pointerType === 'touch') return
    const box = e.currentTarget.getBoundingClientRect()
    stage.current?.tilt(
      clamp(((e.clientX - box.left) / box.width) * 2 - 1),
      clamp(((e.clientY - box.top) / box.height) * 2 - 1),
    )
  }
  function twist(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (busy.current || reduced() || d?.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 6) d.moved = true
    const amount = clamp(dx / (e.currentTarget.offsetWidth * 0.62))
    stage.current?.twist(amount)
    stage.current?.tilt(amount * 0.5, 0)
    e.currentTarget.style.setProperty('--twist', amount * 26 + 'deg')
    if (Math.abs(amount) >= 1) open()
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== e.pointerId) return
    drag.current = undefined
    e.currentTarget.style.removeProperty('--twist')
    if (busy.current) return
    stage.current?.twist(0)
    stage.current?.tilt(0, 0)
  }
  const chanceRewardCount = choiceConfig?.chanceRewardCount ?? 1
  const demoWinCount = hasChoice && choice === 'chance' ? chanceRewardCount : 1
  const subtitle = !closed
    ? prize === 'win'
      ? demoWinCount > 1
        ? `선물 ${demoWinCount}장에 당첨됐어요!`
        : '선물에 당첨됐어요!'
      : '기프티콘 대신 연말 예언이 들었어요'
    : hasChoice
      ? '어떤 캡슐을 열어볼까요?'
      : name
        ? `${name} 님의 선물`
        : '01 / 01'

  function pickChoice(next: CapsuleChoice) {
    if (opening || next === choice) return
    unlockSound()
    if (!reduced()) {
      navigator.vibrate?.(8)
      playSelect(next)
    }
    setChoice(next)
    setError(null)
  }

  return (
    <div
      className={`cps ${hasChoice ? 'cps-has-choice' : ''} ${!closed ? 'cps-result cps-result-in' : ''}`}
      style={{ '--flip-dir': flipDir } as CSSProperties}
      data-state={closed ? (opening ? 'opening' : 'closed') : prize}
      data-variant={hasChoice ? choice : 'guaranteed'}
      data-webgl={ready}
      onPointerUpCapture={askMotion}
      onKeyDownCapture={askMotion}
      onPointerMove={look}
      onPointerLeave={() => !busy.current && !drag.current && stage.current?.tilt(0, 0)}
    >
      <div className="cps-measure" aria-hidden="true" />
      <header>
        <h1>EDU Gift</h1>
        <p className={!closed ? 'cps-result-sub' : undefined}>{subtitle}</p>
      </header>
      <canvas aria-hidden="true" ref={surface} />
      <main aria-live="polite">
        {closed ? (
          <>
            <button
              className="cps-orb"
              aria-label="캡슐을 탭하거나 옆으로 비틀어 열기"
              tabIndex={-1}
              disabled={opening || allSoldOut}
              onClick={(e) => {
                // Pointer taps are resolved on pointerup; this is the keyboard path.
                if (e.detail === 0) open()
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || busy.current || allSoldOut) return
                unlockSound()
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { id: e.pointerId, x: e.clientX, moved: false }
              }}
              onPointerMove={twist}
              onPointerUp={(e) => {
                const tapped = drag.current?.id === e.pointerId && !drag.current.moved
                release(e)
                if (tapped) open()
              }}
              onPointerCancel={release}
            >
              <CapsuleModel />
            </button>
            {choiceConfig ? (
              <div className="cps-choice-cards" role="radiogroup" aria-label="캡슐 선택">
                <button
                  type="button"
                  role="radio"
                  className="cps-pick cps-pick-guaranteed"
                  aria-checked={choice === 'guaranteed'}
                  disabled={opening || !choiceConfig.guaranteedAvailable}
                  onClick={() => pickChoice('guaranteed')}
                >
                  <span className="cps-pick-orb cps-pick-orb-pearl" aria-hidden="true" />
                  <span className="cps-pick-text">
                    <strong>{choiceConfig.guaranteedLabel}</strong>
                    <small>{choiceConfig.guaranteedAvailable ? '100% 무조건 당첨' : '소진됨'}</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  className="cps-pick cps-pick-chance"
                  aria-checked={choice === 'chance'}
                  disabled={opening || !choiceConfig.chanceAvailable}
                  onClick={() => pickChoice('chance')}
                >
                  <span className="cps-pick-orb cps-pick-orb-obsidian" aria-hidden="true" />
                  <span className="cps-pick-text">
                    <strong>{choiceConfig.chanceLabel}</strong>
                    <small>
                      {choiceConfig.chanceAvailable
                        ? chanceRewardCount > 1
                          ? `${chanceRewardCount}장 랜덤 도전`
                          : '랜덤 확률 도전'
                        : '소진됨'}
                    </small>
                  </span>
                </button>
              </div>
            ) : null}
            <button
              className={`cps-open ${hasChoice && choice === 'chance' ? 'cps-open-chance' : ''}`}
              disabled={opening || allSoldOut}
              onPointerDown={unlockSound}
              onClick={open}
            >
              {allSoldOut
                ? '모든 선물 소진'
                : opening
                  ? '열리는 중…'
                  : choiceConfig
                    ? `${choice === 'guaranteed' ? choiceConfig.guaranteedLabel : choiceConfig.chanceLabel} 열기`
                    : '열어보기'}
            </button>
            {error ? (
              <p className="cps-error" role="alert">
                {error}
              </p>
            ) : null}
          </>
        ) : (
          <Result key={round} prize={prize} count={demoWinCount} />
        )}
      </main>
      {isLive ? (
        footer ? (
          <div className="cps-footer">{footer}</div>
        ) : null
      ) : (
        <nav aria-label="데모 전환">
          <button onClick={() => preview(null)}>다시 뽑기</button>
          <button onClick={() => preview('win')}>당첨 보기</button>
          <button onClick={() => preview('empty')}>미당첨 보기</button>
          <a href="/">목록으로</a>
        </nav>
      )}
    </div>
  )
}
