import { useState } from 'react'
import { errorMessage } from '../lib/api'
import { supabase } from '../lib/supabase'
import { buildChecklist, canOpen, type TabProps } from './data'

export default function OverviewTab({ data, reload }: TabProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { settings, whitelist, gifticons, participations } = data
  const wins = participations.filter((p) => p.result === 'win').length
  const checklist = buildChecklist(data)
  const ready = canOpen(data)

  const toggle = async () => {
    const next = !settings.is_open
    const question = next
      ? '이벤트를 오픈할까요?\n오픈 중에는 초대 명단과 기프티콘을 변경할 수 없어요.'
      : '이벤트를 마감할까요?\n마감하면 아직 참여하지 않은 분은 선물을 열 수 없어요.'
    if (!window.confirm(question)) return
    setBusy(true)
    setError(null)
    const { error: rpcError } = await supabase.rpc('admin_set_open', { p_is_open: next })
    if (rpcError) setError(errorMessage(rpcError))
    await reload()
    setBusy(false)
  }

  const isChoice = settings.draw_mode === 'choice'
  const guaranteedCount = gifticons.filter((g) => (g.pool ?? 'guaranteed') === 'guaranteed').length
  const chanceCount = gifticons.filter((g) => g.pool === 'chance').length

  const cards: [string, string, string][] = [
    ['초대 인원', `${whitelist.length}명`, `미참여 ${whitelist.length - participations.length}명`],
    ['참여', `${participations.length}명`, whitelist.length ? `참여율 ${Math.round((participations.length / whitelist.length) * 100)}%` : '-'],
    ['기프티콘', `${gifticons.length}장`, isChoice ? `확정 ${guaranteedCount} · 도전 ${chanceCount}` : `배정 ${wins}장 · 남음 ${gifticons.length - wins}장`],
    isChoice
      ? [
          '캡슐 선택 모드',
          `${settings.chance_rate ?? 40}% · ${settings.chance_reward_count ?? 2}장`,
          '도전 확률(비공개) · 당첨 지급 수량',
        ]
      : ['선착순 확정', `${settings.first_come_count}명`, '이후는 동적 확률 추첨'],
  ]

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value, sub]) => (
          <div key={label} className="admin-card p-4 sm:p-5">
            <p className="text-xs font-semibold text-[#5c6066]">{label}</p>
            <p className="mt-2 text-2xl font-bold tracking-[-0.03em] tabular-nums text-[#17181a]">{value}</p>
            <p className="mt-1 text-xs text-[#5c6066]">{sub}</p>
          </div>
        ))}
      </section>

      <section className="admin-card">
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">오픈 전 준비 체크리스트</h2>
        <ul className="mt-4 space-y-3">
          {checklist.map((item) => (
            <li key={item.label} className="flex items-start gap-3 text-sm">
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${item.ok ? 'bg-[#161719] text-white' : 'bg-[#fef3f2] text-[#b42318] ring-1 ring-[#b42318]/20'}`}
                aria-hidden="true"
              >
                {item.ok ? '✓' : '!'}
              </span>
              <span>
                <span className="font-semibold text-[#17181a]">{item.label}</span>
                <span className="sr-only">{item.ok ? ' 완료' : ' 미완료'}</span>
                <span className="ml-2 text-[#5c6066]">{item.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="admin-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">{settings.is_open ? '이벤트가 진행 중이에요' : '이벤트가 닫혀 있어요'}</h2>
          <p className="mt-1 text-sm text-[#5c6066]">
            {settings.is_open
              ? '마감하면 명단과 기프티콘을 다시 수정할 수 있어요. 이미 받은 결과는 계속 조회돼요.'
              : ready
                ? '준비가 끝났어요. 오픈하면 초대받은 분들이 선물을 열 수 있어요.'
                : '체크리스트의 필수 항목을 먼저 채워 주세요.'}
          </p>
          {error ? <p className="mt-2 text-sm text-[#b42318]" role="alert">{error}</p> : null}
        </div>
        <button
          type="button"
          onClick={toggle}
          disabled={busy || (!settings.is_open && !ready)}
          className={`admin-btn h-12 w-full px-6 text-[15px] sm:w-auto ${settings.is_open ? 'admin-btn-danger' : 'admin-btn-primary'}`}
        >
          {busy ? '처리 중…' : settings.is_open ? '이벤트 마감하기' : '이벤트 오픈하기'}
        </button>
      </section>
    </div>
  )
}
