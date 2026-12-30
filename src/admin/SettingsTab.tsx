import { useState } from 'react'
import { errorMessage, type DrawMode } from '../lib/api'
import { supabase } from '../lib/supabase'
import { normalizeUnboxingTheme, UNBOXING_THEMES, type UnboxingTheme } from '../lib/theme'
import type { TabProps } from './data'

export default function SettingsTab({ data, reload }: TabProps) {
  const { settings } = data
  const savedTheme = normalizeUnboxingTheme(settings.unboxing_theme)
  const savedMode: DrawMode = settings.draw_mode === 'choice' ? 'choice' : 'classic'
  const savedRate = settings.chance_rate ?? 40
  const savedRewardCount = settings.chance_reward_count ?? 2
  const savedGuaranteedLabel = settings.guaranteed_label?.trim() || '확정 캡슐'
  const savedChanceLabel = settings.chance_label?.trim() || '도전 캡슐'

  const [drawMode, setDrawMode] = useState<DrawMode>(savedMode)
  const [firstCome, setFirstCome] = useState(String(settings.first_come_count))
  const [chanceRate, setChanceRate] = useState(String(savedRate))
  const [rewardCount, setRewardCount] = useState(String(savedRewardCount))
  const [guaranteedLabel, setGuaranteedLabel] = useState(savedGuaranteedLabel)
  const [chanceLabel, setChanceLabel] = useState(savedChanceLabel)
  const [theme, setTheme] = useState<UnboxingTheme>(savedTheme)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirm, setConfirm] = useState('')
  const [resetMsg, setResetMsg] = useState<string | null>(null)

  const ruleLocked = settings.is_open || data.participations.length > 0
  const firstComeNum = Number(firstCome)
  const firstComeValid = Number.isInteger(firstComeNum) && firstComeNum >= 0
  const rateNum = Number(chanceRate)
  const rateValid = Number.isInteger(rateNum) && rateNum >= 1 && rateNum <= 100
  const rewardNum = Number(rewardCount)
  const rewardValid = Number.isInteger(rewardNum) && rewardNum >= 1 && rewardNum <= 5
  const dirty =
    drawMode !== savedMode ||
    firstComeNum !== settings.first_come_count ||
    rateNum !== savedRate ||
    rewardNum !== savedRewardCount ||
    guaranteedLabel.trim() !== savedGuaranteedLabel ||
    chanceLabel.trim() !== savedChanceLabel ||
    theme !== savedTheme

  const save = async () => {
    if (drawMode === 'classic' && !firstComeValid) {
      return setError('선착순 인원은 0 이상의 정수로 입력해 주세요.')
    }
    if (drawMode === 'choice' && !rateValid) {
      return setError('도전 캡슐 확률은 1~100 사이의 정수로 입력해 주세요.')
    }
    if (drawMode === 'choice' && !rewardValid) {
      return setError('도전 캡슐 지급 장수는 1~5 사이의 정수로 입력해 주세요.')
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    const patch: Record<string, unknown> = {
      unboxing_theme: theme,
      guaranteed_label: guaranteedLabel.trim() || '확정 캡슐',
      chance_label: chanceLabel.trim() || '도전 캡슐',
    }
    if (!ruleLocked) {
      patch.draw_mode = drawMode
      patch.first_come_count = firstComeValid ? firstComeNum : settings.first_come_count
      patch.chance_rate = rateValid ? rateNum : savedRate
      patch.chance_reward_count = rewardValid ? rewardNum : savedRewardCount
    }
    const { error: updateError } = await supabase.from('settings').update(patch).eq('id', 1)
    if (updateError) setError(errorMessage(updateError))
    else setNotice('저장했어요.')
    await reload()
    setBusy(false)
  }

  const reset = async () => {
    setBusy(true)
    setResetMsg(null)
    const { data: result, error: rpcError } = await supabase.rpc('admin_reset_event', { p_confirm: confirm })
    if (rpcError) setResetMsg(errorMessage(rpcError))
    else {
      setResetMsg(`참여 기록 ${(result as { deleted: number }).deleted}건을 삭제했어요.`)
      setConfirm('')
    }
    await reload()
    setBusy(false)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="admin-card space-y-5">
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">이벤트 설정</h2>

        <div>
          <span className="block text-sm font-semibold text-[#17181a]">추첨 방식</span>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="추첨 방식">
            {(
              [
                ['classic', '선착순 + 전체 추첨 (기본)', '선착순 인원은 100% 당첨, 이후는 남은 수량 비율로 추첨'],
                ['choice', '캡슐 선택 모드 (확정 / 도전)', '시작할 때 100% 확정 캡슐과 확률 도전 캡슐 중 선택'],
              ] as const
            ).map(([mode, title, desc]) => {
              const selected = drawMode === mode
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={ruleLocked}
                  onClick={() => setDrawMode(mode)}
                  className={`rounded-2xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'border-[#17181a] bg-[#f5f6f7] ring-2 ring-[#17181a]/15'
                      : 'border-[#17181a]/[0.12] bg-white hover:border-[#17181a]/35'
                  }`}
                >
                  <p className="text-[13.5px] font-bold text-[#17181a]">{title}</p>
                  <p className="mt-1 text-[12px] leading-snug text-[#5c6066]">{desc}</p>
                </button>
              )
            })}
          </div>
          {ruleLocked ? (
            <p className="mt-1.5 text-xs text-[#5c6066]">이벤트가 열려 있거나 참여 기록이 있으면 추첨 방식을 바꿀 수 없어요.</p>
          ) : null}
        </div>

        {drawMode === 'classic' ? (
          <div>
            <label htmlFor="first-come" className="block text-sm font-semibold text-[#17181a]">선착순 확정 인원</label>
            <input
              id="first-come"
              type="number"
              min={0}
              inputMode="numeric"
              className="admin-input mt-1 w-32"
              value={firstCome}
              disabled={ruleLocked}
              onChange={(e) => setFirstCome(e.target.value)}
            />
            <p className="mt-1 text-xs text-[#5c6066]">
              {ruleLocked ? '이벤트가 열려 있거나 참여 기록이 있으면 바꿀 수 없어요.' : '먼저 연 순서대로 이 인원까지는 반드시 선물을 받아요.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl border border-[#17181a]/[0.08] bg-[#f8f9fa] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="chance-rate" className="block text-sm font-semibold text-[#17181a]">
                  도전 캡슐 당첨 확률 (%)
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id="chance-rate"
                    type="number"
                    min={1}
                    max={100}
                    inputMode="numeric"
                    className="admin-input w-28"
                    value={chanceRate}
                    disabled={ruleLocked}
                    onChange={(e) => setChanceRate(e.target.value)}
                  />
                  <span className="text-sm font-semibold text-[#5c6066]">%</span>
                </div>
              </div>
              <div>
                <label htmlFor="chance-reward" className="block text-sm font-semibold text-[#17181a]">
                  도전 당첨 시 지급 장수
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id="chance-reward"
                    type="number"
                    min={1}
                    max={5}
                    inputMode="numeric"
                    className="admin-input w-28"
                    value={rewardCount}
                    disabled={ruleLocked}
                    onChange={(e) => setRewardCount(e.target.value)}
                  />
                  <span className="text-sm font-semibold text-[#5c6066]">장</span>
                </div>
              </div>
            </div>
            <p className="text-xs text-[#5c6066]">
              확률 숫자는 사용자에게 숨겨지며, 도전 풀 잔여 수량이 지급 장수 미만이면 자동으로 소진 처리돼요.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="guaranteed-label" className="block text-xs font-semibold text-[#17181a]">
                  확정 캡슐 이름 (100%)
                </label>
                <input
                  id="guaranteed-label"
                  type="text"
                  maxLength={20}
                  className="admin-input mt-1"
                  value={guaranteedLabel}
                  onChange={(e) => setGuaranteedLabel(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="chance-label" className="block text-xs font-semibold text-[#17181a]">
                  도전 캡슐 이름 (확률)
                </label>
                <input
                  id="chance-label"
                  type="text"
                  maxLength={20}
                  className="admin-input mt-1"
                  value={chanceLabel}
                  onChange={(e) => setChanceLabel(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
        <div>
          <span className="text-sm font-semibold text-[#17181a]">언박싱 테마</span>
          <p className="mt-1 text-xs text-[#5c6066]">
            기본은 프로스트 글래스 캡슐(시안 4)이며, 원하면 시안 1(매트 실버)이나 시안 2(매트 블랙)로 바꿀 수 있어요.
          </p>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="언박싱 테마">
            {UNBOXING_THEMES.map((option) => {
              const selected = theme === option.id
              const isDefault = option.id === 'capsule'
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(option.id)}
                  className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition ${
                    selected
                      ? 'border-[#17181a] bg-[#f5f6f7] ring-2 ring-[#17181a]/20'
                      : 'border-[#17181a]/[0.12] bg-white hover:border-[#17181a]/35'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f0f1f3]">
                    <img
                      src={option.previewImage}
                      alt={`${option.name} 미리보기`}
                      className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.03]"
                    />
                    <span
                      className={`absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        selected
                          ? 'bg-[#161719] text-white'
                          : isDefault
                            ? 'bg-white/95 text-[#17181a] shadow-sm'
                            : 'bg-[#161719]/75 text-white'
                      }`}
                    >
                      {option.badge}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <span className="text-[13px] font-bold text-[#17181a]">{option.name}</span>
                    <span className="text-[11.5px] leading-snug text-[#5c6066]">{option.description}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        {error ? <p className="text-sm text-[#b42318]" role="alert">{error}</p> : null}
        {notice ? <p className="text-sm font-medium text-[#17181a]" role="status">{notice}</p> : null}
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy || !dirty} onClick={save}>
          {busy ? '저장 중…' : '저장하기'}
        </button>
      </section>

      <section className="admin-card border-[#b42318]/25 bg-[#fef3f2]/40">
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#b42318]">테스트 리셋</h2>
        <p className="mt-1 text-sm leading-relaxed text-[#5c6066]">
          모든 참여 기록({data.participations.length}건)을 삭제하고 기프티콘 배정을 해제해요. 되돌릴 수 없어요. 이벤트가 닫혀 있을 때만 할 수 있어요.
        </p>
        <label htmlFor="reset-confirm" className="mt-3 block text-sm font-semibold text-[#17181a]">
          계속하려면 <code className="rounded bg-[#fef3f2] px-1.5 py-0.5 font-semibold text-[#b42318]">RESET</code>을 입력해 주세요
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input id="reset-confirm" className="admin-input w-full sm:w-40" value={confirm} autoComplete="off" onChange={(e) => setConfirm(e.target.value)} disabled={settings.is_open} />
          <button type="button" className="admin-btn admin-btn-danger" disabled={busy || settings.is_open || confirm !== 'RESET'} onClick={reset}>
            참여 기록 삭제
          </button>
        </div>
        {resetMsg ? <p className="mt-3 text-sm text-[#17181a]" role="status">{resetMsg}</p> : null}
      </section>
    </div>
  )
}
