import { useEffect, useState } from 'react'
import { Spinner } from '../components/Letter'
import { errorMessage, getMyStatus, signInWithGoogle, signOut, useSession, type MyStatus } from '../lib/api'
import { detectInApp } from '../lib/inapp'
import { signupRejected } from '../lib/supabase'
import { InAppScreen, LoginScreen, NoticeScreen } from '../screens/Screens'
import { useAdminData } from './data'
import GifticonsTab from './GifticonsTab'
import OverviewTab from './OverviewTab'
import ResultsTab from './ResultsTab'
import SettingsTab from './SettingsTab'
import WhitelistTab from './WhitelistTab'
import './admin.css'

const TABS = [
  ['overview', '개요'],
  ['whitelist', '초대 명단'],
  ['gifticons', '기프티콘 관리'],
  ['results', '참여 결과'],
  ['settings', '설정'],
] as const
type TabKey = (typeof TABS)[number][0]

export default function AdminApp() {
  const { session, loading } = useSession()
  const [status, setStatus] = useState<MyStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabKey>('overview')
  const [focusGifticonId, setFocusGifticonId] = useState<string | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    if (!userId) {
      setStatus(null)
      return
    }
    setStatusError(null)
    getMyStatus()
      .then(setStatus)
      .catch((e) => setStatusError(errorMessage(e)))
  }, [userId])

  const isAdmin = Boolean(status?.is_admin)
  const { data, error, reload } = useAdminData(isAdmin)

  if (loading) return <Spinner />
  if (!session) {
    if (detectInApp(navigator.userAgent)) return <InAppScreen />
    if (signupRejected) return <NoticeScreen kind="not-invited" onSignOut={signInWithGoogle} />
    return <LoginScreen onLogin={signInWithGoogle} />
  }
  if (statusError) return <NoticeScreen kind="error" detail={statusError} onSignOut={signOut} />
  if (!status) return <Spinner />

  // 일반 사용자 차단 (데이터 자체도 RLS 로 막혀 있다)
  if (!isAdmin) {
    return (
      <NoticeScreen
        kind="not-invited"
        email={status.email}
        detail="이 페이지는 관리자만 볼 수 있어요."
        onSignOut={signOut}
        footer={
          <a href="/" className="btn-primary">
            선물 보러 가기
          </a>
        }
      />
    )
  }

  return (
    <div className="admin-shell">
      <header className="sticky top-0 z-20 border-b border-[#17181a]/[0.07] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="admin-eyebrow">Year End Gift · Admin</p>
            <h1 className="mt-1 text-xl font-bold tracking-[-0.03em] text-[#17181a]">연말 선물 관리</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {data ? (
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${data.settings.is_open ? 'bg-[#161719] text-white' : 'bg-[#eceef0] text-[#5c6066]'}`}>
                {data.settings.is_open ? '진행 중' : '닫힘'}
              </span>
            ) : null}
            <span className="hidden text-[#5c6066] sm:inline">{status.email}</span>
            <a href="/" className="text-[#17181a] underline underline-offset-4 transition hover:text-[#5c6066]">내 선물</a>
            <button type="button" onClick={signOut} className="text-[#17181a] underline underline-offset-4 transition hover:text-[#5c6066]">
              로그아웃
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4" role="tablist" aria-label="관리 메뉴">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`h-11 shrink-0 border-b-2 px-3 text-sm font-semibold transition ${tab === key ? 'border-[#17181a] text-[#17181a]' : 'border-transparent text-[#5c6066] hover:text-[#17181a]'}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {error ? (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#b42318]/25 bg-[#fef3f2] px-4 py-3 text-sm text-[#b42318]" role="alert">
            <span>데이터를 불러오지 못했어요. {error}</span>
            <button type="button" className="shrink-0 font-semibold underline underline-offset-2" onClick={() => void reload()}>
              다시 시도
            </button>
          </div>
        ) : null}
        {!data ? (
          error ? null : <p className="py-16 text-center text-sm text-[#5c6066]">불러오는 중이에요…</p>
        ) : tab === 'overview' ? (
          <OverviewTab data={data} reload={reload} />
        ) : tab === 'whitelist' ? (
          <WhitelistTab data={data} reload={reload} />
        ) : tab === 'gifticons' ? (
          <GifticonsTab data={data} reload={reload} focusId={focusGifticonId} onFocusHandled={() => setFocusGifticonId(null)} />
        ) : tab === 'results' ? (
          <ResultsTab
            data={data}
            reload={reload}
            onInspectGifticon={(id) => {
              setFocusGifticonId(id)
              setTab('gifticons')
            }}
          />
        ) : (
          <SettingsTab data={data} reload={reload} />
        )}
      </main>
    </div>
  )
}
