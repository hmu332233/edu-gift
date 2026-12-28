import { useCallback, useEffect, useState, type ReactNode } from 'react'
import CapsuleDemo from '../components/CapsuleDemo'
import { triggerFx } from '../components/FxCanvas'
import GiftBox from '../components/GiftBox'
import Gifticon from '../components/Gifticon'
import LetterCard, { Shell } from '../components/Letter'
import ZipPackDemo from '../components/ZipPackDemo'
import { DEFAULT_MESSAGE, DEFAULT_TITLE, errorMessage, type Participation } from '../lib/api'
import { detectInApp, externalBrowserUrl } from '../lib/inapp'
import { DEFAULT_UNBOXING_THEME, type UnboxingTheme } from '../lib/theme'

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 rounded-full bg-white p-[2px]" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
      />
    </svg>
  )
}

/* ② 로그인 */
export function LoginScreen({ onLogin }: { onLogin: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const login = async () => {
    setBusy(true)
    setError(null)
    try {
      await onLogin()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <Shell>
      <header className="headline">
        <h1 className="pop">Gift Pop<span>!</span></h1>
        <p>한 해를 함께한 당신을 위한 선물</p>
      </header>
      <GiftBox />
      <div className="controls">
        <p>초대받은 Google 계정으로 열어 보세요.</p>
        {error ? (
          <p className="mb-3 text-center text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="pop-btn" onClick={login} disabled={busy}>
          <GoogleMark />
          {busy ? 'Google로 이동하는 중…' : 'Google로 시작하기'}
        </button>
      </div>
    </Shell>
  )
}

/* ① 인앱 브라우저 안내 */
export function InAppScreen({
  userAgent = navigator.userAgent,
  url = window.location.href,
}: {
  userAgent?: string
  url?: string
}) {
  const [copied, setCopied] = useState(false)
  const appName = detectInApp(userAgent) ?? '앱 내 브라우저'
  const external = externalBrowserUrl(userAgent, url)
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = url
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2500)
  }

  return (
    <Shell>
      <header className="pt-8 text-center">
        <p className="eyebrow event-accent">Gift Pop!</p>
        <h1 className="mt-4 text-[25px] font-bold leading-[1.35]">
          다른 브라우저에서
          <br />
          열어 주세요
        </h1>
      </header>
      <div className="flex flex-1 flex-col justify-center py-6">
        <div className="rounded-[24px] border event-panel p-6 backdrop-blur-xl">
          <p className="text-[15px] leading-[1.8] event-copy">
            지금은 <strong className="event-accent">{appName}</strong> 안에서 열려 있어요. Google 정책상 앱 내
            브라우저에서는 로그인이 차단돼요.
          </p>
          <ol className="mt-4 space-y-2 text-[14.5px] leading-relaxed event-copy">
            <li>
              1. 아래 <b className="event-accent">링크 복사</b>를 눌러요.
            </li>
            <li>2. {isIOS ? 'Safari' : 'Chrome'} 같은 기본 브라우저를 열어요.</li>
            <li>3. 주소창에 붙여넣고 이동해요.</li>
          </ol>
          <p className="mt-4 text-[13px] leading-relaxed event-copy">
            화면 구석의 ⋯ 또는 공유 메뉴에서 ‘{isIOS ? 'Safari로 열기' : '다른 브라우저로 열기'}’를 선택해도 돼요.
          </p>
        </div>
      </div>
      <div className="grid gap-3">
        <button type="button" className="pop-btn" onClick={copy} aria-live="polite">
          {copied ? '링크를 복사했어요 ✓' : '링크 복사'}
        </button>
        {external ? (
          <a className="btn-glass" href={external}>
            외부 브라우저로 열기
          </a>
        ) : null}
      </div>
    </Shell>
  )
}

export function UnboxingScreen({
  theme = DEFAULT_UNBOXING_THEME,
  name,
  onClaim,
  onDone,
  footer,
}: {
  theme?: UnboxingTheme
  name: string
  onClaim: () => Promise<Participation>
  onDone: (p: Participation) => void
  footer?: ReactNode
}) {
  if (theme === 'silver' || theme === 'black') {
    return <ZipPackDemo variant={theme} name={name} onClaim={onClaim} onDone={onDone} footer={footer} />
  }
  return <CapsuleDemo name={name} onClaim={onClaim} onDone={onDone} footer={footer} />
}

/* ⑤ 당첨 카드 / ⑥ 연말 감사 카드 */
export function ResultScreen({
  name,
  title,
  message,
  participation,
  loadImage,
  settle,
  footer,
}: {
  name: string
  title: string | null
  message: string | null
  participation: Participation
  loadImage: (path: string) => Promise<Blob>
  settle?: boolean
  footer?: ReactNode
}) {
  const path = participation.result === 'win' ? participation.gifticon_path : null
  const load = useCallback(() => loadImage(path ?? ''), [loadImage, path])

  // 결과 진입 시 화려한 입장 폭죽 한 번 더!
  useEffect(() => {
    if (!settle) return
    const t = window.setTimeout(() => {
      triggerFx('mini', window.innerWidth * 0.12, window.innerHeight * 0.38)
      triggerFx('mini', window.innerWidth * 0.88, window.innerHeight * 0.38)
    }, 180)
    return () => window.clearTimeout(t)
  }, [settle])

  return (
    <Shell className="justify-center">
      <LetterCard
        interactive
        name={name}
        title={title?.trim() || DEFAULT_TITLE}
        message={message?.trim() || DEFAULT_MESSAGE}
        settle={settle}
      >
        {path ? <Gifticon label={participation.gifticon_label} loadImage={load} /> : null}
      </LetterCard>
      {footer}
    </Shell>
  )
}

/* ⑦ 안내 화면 */
export type NoticeKind = 'not-invited' | 'before' | 'closed' | 'error'

const NOTICES: Record<NoticeKind, { title: ReactNode; body: ReactNode }> = {
  'not-invited': {
    title: (
      <>
        초대 명단에서
        <br />
        계정을 찾지 못했어요
      </>
    ),
    body: '이 선물은 초대받은 팀원분들께만 열려 있어요. 회사 계정 등 다른 Google 계정으로 다시 로그인하거나, 담당자에게 초대 여부를 확인해 주세요.',
  },
  before: {
    title: (
      <>
        선물을 정성껏
        <br />
        준비하고 있어요
      </>
    ),
    body: '아직 선물 상자가 열리기 전이에요. 안내받은 시간에 다시 찾아와 주세요.',
  },
  closed: {
    title: (
      <>
        올해의 선물 이벤트가
        <br />
        마무리되었어요
      </>
    ),
    body: '이벤트가 마감되어 지금은 상자를 열 수 없어요. 한 해 동안 함께해 주셔서 진심으로 고맙습니다. 따뜻한 연말 보내세요.',
  },
  error: {
    title: (
      <>
        잠시 문제가
        <br />
        생겼어요
      </>
    ),
    body: '정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
  },
}

export function NoticeScreen({
  kind,
  email,
  detail,
  onRetry,
  onSignOut,
  footer,
}: {
  kind: NoticeKind
  email?: string
  detail?: string | null
  onRetry?: () => void
  onSignOut?: () => void
  footer?: ReactNode
}) {
  const notice = NOTICES[kind]
  return (
    <Shell>
      <header className="pt-8 text-center">
        <p className="eyebrow event-accent">Gift Pop!</p>
      </header>
      <div className="flex flex-1 flex-col justify-center py-6">
        <div className="rounded-[24px] border event-panel px-6 py-8 text-center backdrop-blur-xl">
          <i className="spark mx-auto block" />
          <h1 className="mt-5 text-[23px] font-bold leading-[1.4]">{notice.title}</h1>
          <p className="mt-4 text-[15px] leading-[1.8] event-copy">{notice.body}</p>
          {detail ? <p className="mt-3 break-words text-[13px] event-accent">{detail}</p> : null}
          {email ? (
            <p className="mt-5 break-all rounded-xl event-tag px-3 py-2 text-[13px]">
              로그인한 계정 · {email}
            </p>
          ) : null}
        </div>
      </div>
      <div className="grid gap-3">
        {onRetry ? (
          <button type="button" className="pop-btn" onClick={onRetry}>
            다시 확인하기
          </button>
        ) : null}
        {onSignOut ? (
          <button type="button" className="btn-glass" onClick={onSignOut}>
            다른 계정으로 로그인
          </button>
        ) : null}
        {footer}
      </div>
    </Shell>
  )
}
