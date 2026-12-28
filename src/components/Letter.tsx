import { useState, type PointerEvent, type ReactNode } from 'react'
import { isSoundMuted, playSparkle, toggleSoundMuted } from '../lib/sound'
import FxCanvas from './FxCanvas'

export function Shell({ children, className = '' }: { children: ReactNode; className?: string }) {
  const [muted, setMuted] = useState(isSoundMuted)
  return (
    <div className="stage">
      <FxCanvas />
      <div className="mast">
        <span>
          <i className="spark" /> YEAR END GIFT
        </span>
        <button
          type="button"
          aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
          onClick={() => {
            const next = toggleSoundMuted()
            setMuted(next)
            if (!next) playSparkle(2)
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d={muted ? 'M2 10h16' : 'M2 9v2M6 5v10M10 2v16M14 6v8M18 8v4'} />
          </svg>
          {muted ? 'OFF' : 'ON'}
        </button>
      </div>
      <main className={`scene ${className}`}>{children}</main>
    </div>
  )
}

export function Spinner({ label = '불러오는 중이에요' }: { label?: string }) {
  return (
    <Shell className="items-center justify-center">
      <i className="spark animate-spin" />
      <p className="mt-4 text-sm" role="status">
        {label}
      </p>
    </Shell>
  )
}

interface ResultCardProps {
  name: string
  title: string
  message: string
  children?: ReactNode
  interactive?: boolean
  settle?: boolean
}

function FoilCard({ children, settle }: { children: ReactNode; settle: boolean }) {
  const reset = (e: PointerEvent<HTMLDivElement>) => {
    for (const key of ['--rx', '--ry', '--shine']) e.currentTarget.style.removeProperty(key)
  }
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const card = e.currentTarget
    const rect = card.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    card.style.setProperty('--rx', -y * 9 + 'deg')
    card.style.setProperty('--ry', x * 12 + 'deg')
    card.style.setProperty('--shine', 50 - x * 90 - y * 35 + '%')
  }
  return (
    <div
      className={settle ? 'ticket pop-in' : 'ticket'}
      onPointerMove={tilt}
      onPointerLeave={reset}
      onPointerCancel={reset}
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse') reset(e)
      }}
    >
      <div className="prize">
        <div className="foil-band" aria-hidden="true">
          <i className="spark" /> GIFT POP <span>✦</span>
        </div>
        {children}
      </div>
    </div>
  )
}

export default function LetterCard({
  name,
  title,
  message,
  children,
  settle = false,
  interactive = false,
}: ResultCardProps) {
  const messageCard = (
    <section className="thanks">
      <h2>{title}</h2>
      <p>{message}</p>
    </section>
  )

  return (
    <article className={interactive ? 'result celebration' : 'result'}>
      <header className={settle ? 'arrival' : ''}>
        <strong className="pop">
          {children ? 'Bingo' : 'Cheers'}
          <span>!</span>
        </strong>
        <h1>
          {name} 님, {children ? '선물 당첨!' : '올해도 고생했어요!'}
        </h1>
      </header>
      {children &&
        (interactive ? <FoilCard settle={settle}>{children}</FoilCard> : <div className="prize">{children}</div>)}
      {messageCard}
    </article>
  )
}
