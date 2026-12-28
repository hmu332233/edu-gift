import { useMemo, useState } from 'react'
import { errorMessage } from '../lib/api'
import { parseInvites } from '../lib/invites'
import { supabase } from '../lib/supabase'
import type { TabProps } from './data'

export default function WhitelistTab({ data, reload }: TabProps) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const locked = data.settings.is_open

  const parsed = useMemo(
    () => parseInvites(text, data.whitelist.map((w) => w.email)),
    [text, data.whitelist],
  )
  const joined = useMemo(() => new Set(data.participations.map((p) => p.email)), [data.participations])

  const register = async () => {
    if (parsed.valid.length === 0) return
    setBusy(true)
    setError(null)
    setNotice(null)
    const { error: insertError } = await supabase.from('whitelist').insert(parsed.valid)
    if (insertError) setError(errorMessage(insertError))
    else {
      setNotice(`${parsed.valid.length}명을 등록했어요.`)
      setText('')
    }
    await reload()
    setBusy(false)
  }

  const remove = async (email: string) => {
    if (!window.confirm(`${email} 님을 초대 명단에서 삭제할까요?`)) return
    setError(null)
    setNotice(null)
    const { error: deleteError } = await supabase.from('whitelist').delete().eq('email', email)
    if (deleteError) setError(errorMessage(deleteError))
    await reload()
  }

  return (
    <div className="space-y-6">
      {locked ? (
        <p className="rounded-2xl border border-[#17181a]/10 bg-[#eef0f2] px-4 py-3 text-sm text-[#17181a]">
          이벤트가 진행 중이라 명단을 변경할 수 없어요. 마감 후 수정할 수 있어요.
        </p>
      ) : null}

      <section className="admin-card">
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">일괄 등록</h2>
        <p className="mt-1 text-sm text-[#5c6066]">
          이메일을 줄바꿈이나 쉼표로 구분해 붙여넣어 주세요. 이름을 함께 붙여넣어도 이메일만 저장돼요.
        </p>
        <label htmlFor="invite-text" className="sr-only">초대할 이메일 목록</label>
        <textarea
          id="invite-text"
          className="admin-input mt-3 h-40 font-mono"
          placeholder={'hong@example.com\nkim@example.com\nlee@example.com, park@example.com'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={locked}
        />
        {text.trim() ? (
          <div className="mt-3 space-y-1 text-sm">
            <p><b className="text-[#17181a]">등록 가능 {parsed.valid.length}명</b></p>
            {parsed.existing.length ? <p className="text-[#5c6066]">이미 등록됨 {parsed.existing.length}명 · {parsed.existing.join(', ')}</p> : null}
            {parsed.duplicates.length ? <p className="text-[#8a5300]">붙여넣은 내용 중 중복 {parsed.duplicates.length}건 · {parsed.duplicates.join(', ')}</p> : null}
            {parsed.invalid.length ? <p className="text-[#b42318]">이메일 형식 오류 {parsed.invalid.length}건 · {parsed.invalid.join(', ')}</p> : null}
          </div>
        ) : null}
        {error ? <p className="mt-3 text-sm text-[#b42318]" role="alert">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm font-medium text-[#17181a]" role="status">{notice}</p> : null}
        <button type="button" className="admin-btn admin-btn-primary mt-4" disabled={locked || busy || parsed.valid.length === 0} onClick={register}>
          {busy ? '등록 중…' : `${parsed.valid.length}명 등록하기`}
        </button>
      </section>

      <section className="admin-card overflow-hidden p-0">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">초대 명단 {data.whitelist.length}명</h2>
          <p className="text-sm text-[#5c6066]">참여 {joined.size}명</p>
        </div>
        {data.whitelist.length === 0 ? (
          <p className="border-t border-[#17181a]/[0.07] px-5 py-10 text-center text-sm text-[#5c6066]">아직 초대한 사람이 없어요. 위에서 이메일을 등록해 주세요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-y border-[#17181a]/[0.07] bg-[#f5f6f7] text-xs text-[#5c6066]">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">이메일</th>
                  <th className="px-3 py-2.5 font-semibold">참여 여부</th>
                  <th className="px-5 py-2.5 text-right font-semibold">관리</th>
                </tr>
              </thead>
              <tbody>
                {data.whitelist.map((row) => {
                  const done = joined.has(row.email)
                  return (
                    <tr key={row.email} className="border-b border-[#17181a]/[0.05] last:border-0">
                      <td className="px-5 py-2.5 font-mono text-[13px]">{row.email}</td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${done ? 'bg-[#161719] text-white' : 'bg-[#eceef0] text-[#5c6066]'}`}>
                          {done ? '참여 완료' : '미참여'}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          className="text-xs font-semibold text-[#b42318] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#5c6066]/60 disabled:no-underline"
                          disabled={locked || done}
                          title={done ? '참여 기록이 있어 삭제할 수 없어요' : locked ? '진행 중에는 삭제할 수 없어요' : undefined}
                          onClick={() => void remove(row.email)}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
