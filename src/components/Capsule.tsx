import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { CapsuleStage } from './CapsuleStage'
import '../capsule.css'

export function CapsuleModel() {
  return (
    <span className="cps-model" aria-hidden="true">
      <i className="cps-shade" />
      <i className="cps-base" />
      <i className="cps-dome" />
      <i className="cps-ring" />
    </span>
  )
}

const clamp = (v: number) => Math.min(1, Math.max(-1, v))

/** 여는 화면과 같은 자리에 닫힌 캡슐을 보여 주는 화면 */
export function ClosedCapsule({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<CapsuleStage>()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const drop = () => {
      stage.current?.dispose()
      stage.current = undefined
    }
    void import('./CapsuleStage')
      .then(({ createCapsule }) => {
        if (cancelled || !canvas.current) return
        stage.current = createCapsule(canvas.current, {
          still: matchMedia('(prefers-reduced-motion: reduce)').matches,
          closedOnly: true,
          onFailure: () => {
            drop()
            setReady(false)
          },
        })
        setReady(true)
      })
      .catch(() => {
        // WebGL 을 쓸 수 없으면 CSS 캡슐이 그대로 보인다.
      })
    return () => {
      cancelled = true
      drop()
    }
  }, [])

  const look = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = e.currentTarget.getBoundingClientRect()
    stage.current?.tilt(
      clamp(((e.clientX - box.left) / box.width) * 2 - 1),
      clamp(((e.clientY - box.top) / box.height) * 2 - 1),
    )
  }

  return (
    <div
      className="cps"
      data-state="closed"
      data-webgl={ready}
      onPointerMove={look}
      onPointerLeave={() => stage.current?.tilt(0, 0)}
    >
      <header>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>
      <canvas aria-hidden="true" ref={canvas} />
      <main>
        <div className="cps-orb cps-still">
          <CapsuleModel />
        </div>
        {children}
      </main>
    </div>
  )
}
