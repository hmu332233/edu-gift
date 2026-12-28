import { useState } from 'react'
import LetterCard from '../components/Letter'
import { DEFAULT_MESSAGE, DEFAULT_TITLE, errorMessage } from '../lib/api'
import { supabase } from '../lib/supabase'
import { normalizeUnboxingTheme, UNBOXING_THEMES, type UnboxingTheme } from '../lib/theme'
import type { TabProps } from './data'

export default function SettingsTab({ data, reload }: TabProps) {
  const { settings } = data
  const savedTheme = normalizeUnboxingTheme(settings.unboxing_theme)
  const [title, setTitle] = useState(settings.event_title ?? '')
  const [message, setMessage] = useState(settings.thanks_message ?? '')
  const [firstCome, setFirstCome] = useState(String(settings.first_come_count))
  const [theme, setTheme] = useState<UnboxingTheme>(savedTheme)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirm, setConfirm] = useState('')
  const [resetMsg, setResetMsg] = useState<string | null>(null)

  const firstComeLocked = settings.is_open || data.participations.length > 0
  const firstComeNum = Number(firstCome)
  const firstComeValid = Number.isInteger(firstComeNum) && firstComeNum >= 0
  const dirty =
    title !== (settings.event_title ?? '') ||
    message !== (settings.thanks_message ?? '') ||
    firstComeNum !== settings.first_come_count ||
    theme !== savedTheme

  const save = async () => {
    if (!firstComeValid) return setError('선착순 인원은 0 이상의 정수로 입력해 주세요.')
    setBusy(true)
    setError(null)
    setNotice(null)
    const patch: Record<string, unknown> = {
      event_title: title.trim(),
      thanks_message: message.trim(),
      unboxing_theme: theme,
    }
    if (!firstComeLocked) patch.first_come_count = firstComeNum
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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        <section className="admin-card space-y-4">
          <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">카드 내용</h2>
          <div>
            <label htmlFor="event-title" className="text-sm font-semibold text-[#17181a]">이벤트 제목</label>
            <input id="event-title" className="admin-input mt-1" value={title} maxLength={60} placeholder={DEFAULT_TITLE} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label htmlFor="thanks-message" className="text-sm font-semibold text-[#17181a]">감사 메시지</label>
            <textarea id="thanks-message" className="admin-input mt-1 h-44 leading-relaxed" value={message} maxLength={600} placeholder={DEFAULT_MESSAGE} onChange={(e) => setMessage(e.target.value)} />
            <p className="mt-1 text-xs text-[#5c6066]">모든 참여자의 카드에 똑같이 보여요. 줄바꿈은 그대로 반영돼요. ({message.length}/600)</p>
          </div>
          <div>
            <label htmlFor="first-come" className="block text-sm font-semibold text-[#17181a]">선착순 확정 인원</label>
            <input
              id="first-come"
              type="number"
              min={0}
              inputMode="numeric"
              className="admin-input mt-1 w-32"
              value={firstCome}
              disabled={firstComeLocked}
              onChange={(e) => setFirstCome(e.target.value)}
            />
            <p className="mt-1 text-xs text-[#5c6066]">
              {firstComeLocked ? '이벤트가 열려 있거나 참여 기록이 있으면 바꿀 수 없어요.' : '먼저 연 순서대로 이 인원까지는 반드시 선물을 받아요.'}
            </p>
          </div>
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

      <aside className="min-w-0">
        <p className="admin-eyebrow mb-3">실시간 미리보기</p>
        <div className="admin-preview p-3 sm:p-4">
          <div className="mx-auto max-w-[360px]">
            <LetterCard name="홍길동" title={title.trim() || DEFAULT_TITLE} message={message.trim() || DEFAULT_MESSAGE} />
          </div>
        </div>
        <p className="mt-2 text-xs text-[#5c6066]">당첨자의 화면에는 기프티콘이 먼저 보이고, 그 아래에 감사 메시지가 표시돼요.</p>
      </aside>
    </div>
  )
}
