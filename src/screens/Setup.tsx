import { lazy, Suspense } from 'react'
import type { Participation } from '../lib/api'
import { Shell, Spinner } from '../components/Letter'
import CapsuleDemo from '../components/CapsuleDemo'
import { LoginScreen, NoticeScreen, ResultScreen } from './Screens'

const ZipPackDemo = lazy(() => import('../components/ZipPackDemo'))

const DEMOS: [string, string][] = [
  ['capsule', '4️⃣ 기본 · 프로스트 글래스 캡슐'],
  ['choice', '✨ 캡슐 선택 모드 (확정 / 도전)'],
  ['zip', '1️⃣ 시안 1 · 매트 실버 은박팩'],
  ['black', '2️⃣ 시안 2 · 매트 블랙 티타늄 팩'],
  ['login', '로그인'],
  ['win', '당첨 결과'],
  ['lose', '미당첨 결과'],
  ['not-invited', '비허용 이메일'],
  ['before', '오픈 전'],
  ['closed', '마감'],
]

/** 환경변수 미설정 시 보여 주는 설정 안내 화면 */
export function SetupGuide() {
  return (
    <Shell>
      <header className="pt-6">
        <p className="eyebrow">Setup</p>
        <h1 className="mt-3 text-[24px] font-bold leading-[1.4]">Supabase 연결이 필요해요</h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
          환경변수가 설정되지 않아 앱을 시작할 수 없어요. 아래 순서로 연결해 주세요.
        </p>
      </header>

      <ol className="mt-6 space-y-3 text-[14px] leading-relaxed text-muted">
        {[
          <>
            Supabase 프로젝트를 만들고 SQL Editor에서 <code>supabase/schema.sql</code> 전체를 실행해요.
          </>,
          <>
            SQL Editor에서 관리자 이메일을 등록해요.
            <br />
            <code>insert into admins(email) values ('you@example.com');</code>
          </>,
          <>
            Authentication에서 Email 로그인과 SMTP를 설정하고, 메일 템플릿에 <code>supabase/email-otp.html</code>을 넣어요.
          </>,
          <>
            <code>.env.example</code>을 <code>.env</code>로 복사해 <code>VITE_SUPABASE_URL</code>,{' '}
            <code>VITE_SUPABASE_ANON_KEY</code>를 채워요. (Cloudflare는 환경변수에 등록)
          </>,
          <>개발 서버를 다시 시작하거나 다시 배포해요.</>,
        ].map((step, i) => (
          <li
            key={i}
            className="flex gap-3 panel p-4 [&_code]:break-all [&_code]:rounded [&_code]:bg-[#eceef0] [&_code]:px-1.5 [&_code]:text-[12.5px]"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-white text-[12px] font-bold">
              {i + 1}
            </span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>

      <section className="mt-8">
        <p className="eyebrow">UI Preview</p>
        <p className="mt-2 text-[13.5px] text-muted">
          연결 전에도 화면 디자인은 미리 볼 수 있어요. (실제 데이터·추첨 없음)
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEMOS.map(([key, label]) => (
            <a
              key={key}
              href={`/?demo=${key}`}
              className="flex min-h-12 items-center justify-center panel px-2.5 py-2.5 text-center text-[13px] leading-snug font-semibold transition hover:bg-[#eceef0]"
            >
              {label}
            </a>
          ))}
        </div>
      </section>
    </Shell>
  )
}

function demoImage(): Promise<Blob> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900"><rect width="600" height="900" fill="#fff"/><rect x="40" y="40" width="520" height="420" rx="24" fill="#F4F1EC"/><text x="300" y="270" font-size="44" text-anchor="middle" fill="#1B1E1C" font-family="sans-serif">DEMO GIFTICON</text><text x="300" y="560" font-size="34" text-anchor="middle" fill="#222" font-family="sans-serif">아메리카노 T 2잔</text><g fill="#111">${Array.from({ length: 46 }, (_, i) => `<rect x="${72 + i * 10}" y="640" width="${(i * 7) % 3 === 0 ? 6 : 3}" height="140"/>`).join('')}</g><text x="300" y="830" font-size="26" text-anchor="middle" fill="#444" font-family="monospace">0000 0000 0000</text></svg>`
  return Promise.resolve(new Blob([svg], { type: 'image/svg+xml' }))
}

const back = (
  <a
    href="/"
    className="mt-4 block text-center text-[13px] text-muted underline underline-offset-4"
  >
    설정 안내로 돌아가기
  </a>
)

/** 환경변수 없이 화면만 확인하는 데모 모드 */
export function Demo({ kind }: { kind: string }) {
  const fixed = (r: 'win' | 'lose'): Participation => ({
    result: r,
    gifticon_path: r === 'win' ? 'demo' : null,
    gifticon_label: r === 'win' ? '스타벅스 아메리카노 T 2잔' : null,
    created_at: new Date().toISOString(),
  })

  switch (kind) {
    case 'capsule':
      return <CapsuleDemo />
    case 'choice':
      return (
        <CapsuleDemo
          choiceConfig={{
            guaranteedLabel: '확정 캡슐',
            chanceLabel: '도전 캡슐',
            guaranteedAvailable: true,
            chanceAvailable: true,
            chanceRewardCount: 2,
          }}
        />
      )
    case 'zip':
      return (
        <Suspense fallback={<Spinner />}>
          <ZipPackDemo variant="silver" />
        </Suspense>
      )
    case 'black':
      return (
        <Suspense fallback={<Spinner />}>
          <ZipPackDemo variant="black" />
        </Suspense>
      )
    case 'login':
      return (
        <LoginScreen
          onRequest={async () => undefined}
          onVerify={async () => window.alert('데모 모드에서는 로그인하지 않아요.')}
        />
      )
    case 'win':
    case 'lose':
      return (
        <ResultScreen
          name="홍길동"
          participation={fixed(kind)}
          loadImage={demoImage}
          footer={back}
        />
      )
    case 'not-invited':
      return (
        <NoticeScreen kind="not-invited" email="guest@example.com" onSignOut={() => undefined} footer={back} />
      )
    case 'before':
    case 'closed':
      return <NoticeScreen kind={kind} onRetry={() => undefined} footer={back} />
    default:
      return <SetupGuide />
  }
}
