import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { CapsuleModel, ClosedCapsule } from '../components/Capsule'
import CapsuleDemo, { type CapsuleChoiceConfig } from '../components/CapsuleDemo'
import Gifticon from '../components/Gifticon'
import InteractiveCard from '../components/InteractiveCard'
import { ResultConfetti, Shell, Spinner } from '../components/Letter'
import { errorMessage, participationGifticons, type CapsuleChoice, type Participation } from '../lib/api'
import { pickFortune } from '../lib/fortune'
import { DEFAULT_UNBOXING_THEME, type UnboxingTheme } from '../lib/theme'

const ZipPackDemo = lazy(() => import('../components/ZipPackDemo'))

const CODE_LENGTH = 6
const RESEND_SECONDS = 60

/* ② 로그인: 이메일 → 메일로 받은 인증번호 */
export function LoginScreen({
  onRequest,
  onVerify,
}: {
  onRequest: (email: string) => Promise<void>
  onVerify: (email: string, code: string) => Promise<void>
}) {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (wait === 0) return
    const id = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => window.clearTimeout(id)
  }, [wait])

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const address = email.trim().toLowerCase()
  const send = () =>
    run(async () => {
      await onRequest(address)
      setCode('')
      setStep('code')
      setWait(RESEND_SECONDS)
    })
  const verify = (value: string) =>
    run(async () => {
      try {
        await onVerify(address, value)
      } catch (e) {
        setCode('')
        throw e
      }
    })

  return (
    <ClosedCapsule title="EDU Gift" subtitle="기프티콘 뽑기">
      <form
        className="cps-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (step === 'email') void send()
          else if (code.length === CODE_LENGTH) void verify(code)
        }}
      >
        <div key={step} className="cps-step-in">
          {step === 'email' ? (
            <input
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              required
              aria-label="회사 이메일"
              placeholder="회사 이메일"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          ) : (
            <input
              type="text"
              name="code"
              className="cps-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              aria-label="인증번호 6자리"
              placeholder="인증번호 6자리"
              value={code}
              onChange={(e) => {
                const next = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
                setCode(next)
                if (next.length === CODE_LENGTH && next !== code) void verify(next)
              }}
            />
          )}
          <button type="submit" className="btn-primary" disabled={busy || (step === 'code' && code.length !== CODE_LENGTH)}>
            {step === 'email' ? (busy ? '보내는 중…' : '인증번호 받기') : busy ? '확인하는 중…' : '확인'}
          </button>
          {error ? <p role="alert">{error}</p> : null}
          {step === 'email' ? (
            error ? null : <p>초대받은 이메일로 인증번호를 보내드려요.</p>
          ) : (
            <>
              {error ? null : (
                <p role="status">
                  <b>{address}</b>로 보냈어요.
                  <br />
                  PC에서 메일을 확인해도 돼요.
                </p>
              )}
              <div>
                <button type="button" disabled={busy || wait > 0} onClick={() => void send()}>
                  {wait > 0 ? `다시 받기 (${wait}초)` : '다시 받기'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStep('email')
                    setError(null)
                  }}
                >
                  이메일 바꾸기
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </ClosedCapsule>
  )
}

export function UnboxingScreen({
  theme = DEFAULT_UNBOXING_THEME,
  name,
  choiceConfig,
  onClaim,
  loadImage,
  onDone,
  onRefreshStatus,
  footer,
}: {
  theme?: UnboxingTheme
  name: string
  choiceConfig?: CapsuleChoiceConfig | null
  onClaim: (choice?: CapsuleChoice) => Promise<Participation>
  loadImage?: (path: string) => Promise<Blob>
  onDone: (p: Participation, preloadedImage?: Blob | null) => void
  onRefreshStatus?: () => void
  footer?: ReactNode
}) {
  if (!choiceConfig && (theme === 'silver' || theme === 'black')) {
    return (
      <Suspense fallback={<Spinner />}>
        <ZipPackDemo
          variant={theme}
          name={name}
          onClaim={() => onClaim()}
          onDone={(p) => onDone(p)}
          footer={footer}
        />
      </Suspense>
    )
  }
  return (
    <CapsuleDemo
      name={name}
      choiceConfig={choiceConfig}
      onClaim={onClaim}
      loadImage={loadImage}
      onDone={onDone}
      onRefreshStatus={onRefreshStatus}
      footer={footer}
    />
  )
}

/* ⑤ 당첨 / ⑥ 미당첨 */
export function ResultScreen({
  name,
  participation,
  loadImage,
  initialImage,
  settle,
  footer,
}: {
  name: string
  participation: Participation
  loadImage: (path: string) => Promise<Blob>
  initialImage?: Blob | null
  settle?: boolean
  footer?: ReactNode
}) {
  const items = participation.result === 'win' ? participationGifticons(participation) : []
  const won = items.length > 0
  const fortune = won ? undefined : pickFortune(`${name}:${participation.created_at}`)

  return (
    <div className={`cps cps-result ${settle ? 'cps-result-in' : ''}`} data-state={won ? 'win' : 'empty'}>
      {settle && won ? <ResultConfetti /> : null}
      <header>
        <h1>EDU Gift</h1>
        <p className="cps-result-sub">
          {won
            ? items.length > 1
              ? `선물 ${items.length}장에 당첨됐어요!`
              : '선물에 당첨됐어요!'
            : '기프티콘 대신 연말 예언이 들었어요'}
        </p>
      </header>
      <main aria-live="polite">
        {won ? (
          <Gifticon items={items} loadImage={loadImage} initialBlob={initialImage} />
        ) : (
          <InteractiveCard>
            <div className="cps-stage cps-fortune-stage">
              <p>{fortune}</p>
            </div>
          </InteractiveCard>
        )}
      </main>
      {footer ? <div className="cps-footer">{footer}</div> : null}
    </div>
  )
}

/* ⑦ 안내 화면 */
export type NoticeKind = 'not-invited' | 'not-admin' | 'before' | 'closed' | 'error'

const NOTICES: Record<NoticeKind, { title: ReactNode; body: ReactNode }> = {
  'not-invited': {
    title: (
      <>
        초대 명단에서
        <br />
        계정을 찾지 못했어요
      </>
    ),
    body: '이 선물은 초대받은 분들께만 열려 있어요. 초대받은 이메일로 다시 로그인하거나, 담당자에게 초대 여부를 확인해 주세요.',
  },
  'not-admin': {
    title: '관리자만 볼 수 있어요',
    body: '관리자로 등록된 계정으로 로그인해 주세요.',
  },
  before: {
    title: (
      <>
        아직
        <br />
        열리지 않았어요
      </>
    ),
    body: '안내받은 시간에 다시 찾아와 주세요.',
  },
  closed: {
    title: (
      <>
        이벤트가
        <br />
        마감됐어요
      </>
    ),
    body: '지금은 선물을 열 수 없어요.',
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
      <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
        <div className="page-capsule ui-rise">
          <CapsuleModel />
        </div>
        <h1 className="ui-rise ui-rise-1 mt-10 text-[24px] font-bold leading-[1.4] tracking-[-0.035em]">{notice.title}</h1>
        <p className="ui-rise ui-rise-2 mt-4 text-balance text-[15px] leading-[1.75] text-muted">{notice.body}</p>
        {detail ? <p className="ui-rise ui-rise-2 mt-3 break-words text-[13px] text-danger">{detail}</p> : null}
        {email ? (
          <p className="ui-rise ui-rise-3 mt-5 break-all rounded-full bg-[#eceef0] px-4 py-2 text-[13px] text-muted">로그인한 계정 · {email}</p>
        ) : null}
      </div>
      <div className="ui-rise ui-rise-3 grid gap-2.5">
        {onRetry ? (
          <button type="button" className="btn-primary" onClick={onRetry}>
            다시 확인하기
          </button>
        ) : null}
        {onSignOut ? (
          <button type="button" className="btn-secondary" onClick={onSignOut}>
            다른 계정으로 로그인
          </button>
        ) : null}
        {footer}
      </div>
    </Shell>
  )
}
