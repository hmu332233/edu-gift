import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Spinner } from './components/Letter'
import {
  claimGift,
  downloadGifticon,
  errorMessage,
  getMyStatus,
  requestCode,
  signOut,
  useSession,
  verifyCode,
  type MyStatus,
  type Participation,
} from './lib/api'
import { isConfigured } from './lib/supabase'
import { normalizeUnboxingTheme } from './lib/theme'
import { LoginScreen, NoticeScreen, ResultScreen, UnboxingScreen } from './screens/Screens'
import { Demo, SetupGuide } from './screens/Setup'

const AdminApp = lazy(() => import('./admin/AdminApp'))

export default function App() {
  if (!isConfigured) {
    const demo = new URLSearchParams(window.location.search).get('demo')
    return demo ? <Demo kind={demo} /> : <SetupGuide />
  }
  const path = window.location.pathname.replace(/\/+$/, '')
  return path === '/admin' ? (
    <Suspense fallback={<Spinner />}>
      <AdminApp />
    </Suspense>
  ) : (
    <MainApp />
  )
}

function MainApp() {
  const { session, loading } = useSession()
  const [status, setStatus] = useState<MyStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState(false)
  const [preloadedImage, setPreloadedImage] = useState<Blob | null>(null)
  const userId = session?.user.id

  const load = useCallback(() => {
    setError(null)
    getMyStatus()
      .then(setStatus)
      .catch((e) => setError(errorMessage(e)))
  }, [])

  useEffect(() => {
    // 로그인 단계에서 3D 캡슐 모듈을 미리 받아 두어 개봉 화면 진입 시 1프레임부터 즉시 렌더한다.
    void import('./components/CapsuleStage').catch(() => {})
  }, [])

  useEffect(() => {
    if (userId) load()
    else setStatus(null)
  }, [userId, load])

  const handleDone = useCallback((p: Participation, blob?: Blob | null) => {
    setFresh(true)
    setPreloadedImage(blob ?? null)
    setStatus((prev) => (prev ? { ...prev, participation: p } : prev))
  }, [])

  if (loading) return <Spinner />
  if (!session) {
    return <LoginScreen onRequest={requestCode} onVerify={verifyCode} />
  }
  if (error) return <NoticeScreen kind="error" detail={error} onRetry={load} onSignOut={signOut} />
  if (!status) return <Spinner />

  const name = status.email.split('@')[0]
  const adminLink = status.is_admin ? (
    <a href="/admin" className="mt-4 block text-center text-[13px] text-muted underline underline-offset-4 hover:text-ink">
      관리자 페이지
    </a>
  ) : null

  // 이미 참여한 사람은 언박싱 없이, 마감 후에도 결과를 바로 본다.
  if (status.participation) {
    return (
      <ResultScreen
        name={name}
        participation={status.participation}
        loadImage={downloadGifticon}
        initialImage={preloadedImage}
        settle={fresh}
        footer={adminLink}
      />
    )
  }
  if (!status.is_whitelisted) {
    return <NoticeScreen kind="not-invited" email={status.email} onSignOut={signOut} footer={adminLink} />
  }
  if (!status.is_open) {
    return <NoticeScreen kind={status.phase === 'closed' ? 'closed' : 'before'} onRetry={load} footer={adminLink} />
  }
  const choiceConfig =
    status.draw_mode === 'choice'
      ? {
          guaranteedLabel: status.guaranteed_label?.trim() || '확정 캡슐',
          chanceLabel: status.chance_label?.trim() || '도전 캡슐',
          guaranteedAvailable: Boolean(status.guaranteed_available),
          chanceAvailable: Boolean(status.chance_available),
          chanceRewardCount: status.chance_reward_count ?? 2,
        }
      : null

  return (
    <UnboxingScreen
      theme={normalizeUnboxingTheme(status.unboxing_theme)}
      name={name}
      choiceConfig={choiceConfig}
      onClaim={claimGift}
      loadImage={downloadGifticon}
      onDone={handleDone}
      onRefreshStatus={load}
      footer={adminLink}
    />
  )
}
