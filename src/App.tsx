import { useCallback, useEffect, useState } from 'react'
import AdminApp from './admin/AdminApp'
import { Spinner } from './components/Letter'
import {
  claimGift,
  downloadGifticon,
  errorMessage,
  getMyStatus,
  resolveDisplayName,
  signInWithGoogle,
  signOut,
  useSession,
  type MyStatus,
  type Participation,
} from './lib/api'
import { detectInApp } from './lib/inapp'
import { isConfigured, signupRejected } from './lib/supabase'
import { normalizeUnboxingTheme } from './lib/theme'
import { InAppScreen, LoginScreen, NoticeScreen, ResultScreen, UnboxingScreen } from './screens/Screens'
import { Demo, SetupGuide } from './screens/Setup'

export default function App() {
  if (!isConfigured) {
    const demo = new URLSearchParams(window.location.search).get('demo')
    return demo ? <Demo kind={demo} /> : <SetupGuide />
  }
  const path = window.location.pathname.replace(/\/+$/, '')
  return path === '/admin' ? <AdminApp /> : <MainApp />
}

function MainApp() {
  const { session, loading } = useSession()
  const [status, setStatus] = useState<MyStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState(false)
  const userId = session?.user.id

  const load = useCallback(() => {
    setError(null)
    getMyStatus()
      .then(setStatus)
      .catch((e) => setError(errorMessage(e)))
  }, [])

  useEffect(() => {
    if (userId) load()
    else setStatus(null)
  }, [userId, load])

  const handleDone = useCallback((p: Participation) => {
    setFresh(true)
    setStatus((prev) => (prev ? { ...prev, participation: p } : prev))
  }, [])

  if (loading) return <Spinner />
  if (!session) {
    if (detectInApp(navigator.userAgent)) return <InAppScreen />
    if (signupRejected) return <NoticeScreen kind="not-invited" onSignOut={signInWithGoogle} />
    return <LoginScreen onLogin={signInWithGoogle} />
  }
  if (error) return <NoticeScreen kind="error" detail={error} onRetry={load} onSignOut={signOut} />
  if (!status) return <Spinner />

  const name = resolveDisplayName(session.user, status.email)
  const adminLink = status.is_admin ? (
    <a href="/admin" className="mt-4 block text-center text-[13px] text-white/60 underline underline-offset-4 hover:text-amber-200">
      관리자 페이지
    </a>
  ) : null

  // 이미 참여한 사람은 언박싱 없이, 마감 후에도 결과를 바로 본다.
  if (status.participation) {
    return (
      <ResultScreen
        name={name}
        title={status.event_title}
        message={status.thanks_message}
        participation={status.participation}
        loadImage={downloadGifticon}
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
  return (
    <UnboxingScreen
      theme={normalizeUnboxingTheme(status.unboxing_theme)}
      name={name}
      onClaim={claimGift}
      onDone={handleDone}
      footer={adminLink}
    />
  )
}
