import { useMemo } from 'react'
import { formatTime, type TabProps } from './data'

interface ResultsTabProps extends TabProps {
  onInspectGifticon?: (id: string) => void
}

function shortGifticonId(id: string): string {
  return id.replace(/-/g, '').slice(0, 4).toUpperCase()
}

export default function ResultsTab({ data, reload, onInspectGifticon }: ResultsTabProps) {
  const labels = useMemo(() => new Map(data.gifticons.map((g) => [g.id, g.label])), [data.gifticons])
  const assignedByEmail = useMemo(() => {
    const map = new Map<string, string[]>()
    data.participationGifticons.forEach((pg) => {
      const list = map.get(pg.email) ?? []
      list.push(pg.gifticon_id)
      map.set(pg.email, list)
    })
    return map
  }, [data.participationGifticons])
  const firstCome = data.settings.first_come_count
  const wins = data.participations.filter((p) => p.result === 'win').length

  return (
    <section className="admin-card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">
          참여 결과 {data.participations.length}명 <span className="text-sm font-normal text-[#5c6066]">· 당첨 {wins}명</span>
        </h2>
        <button type="button" className="admin-btn admin-btn-secondary" onClick={() => void reload()}>
          새로고침
        </button>
      </div>
      {data.participations.length === 0 ? (
        <p className="border-t border-[#17181a]/[0.07] px-5 py-10 text-center text-sm text-[#5c6066]">아직 참여한 사람이 없어요.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-y border-[#17181a]/[0.07] bg-[#f5f6f7] text-xs text-[#5c6066]">
              <tr>
                <th className="px-5 py-2.5 font-semibold">순번</th>
                <th className="px-3 py-2.5 font-semibold">이메일</th>
                <th className="px-3 py-2.5 font-semibold">배정 방식</th>
                <th className="px-3 py-2.5 font-semibold">당첨 여부</th>
                <th className="px-3 py-2.5 font-semibold">기프티콘 라벨</th>
                <th className="px-5 py-2.5 font-semibold">참여 시각</th>
              </tr>
            </thead>
            <tbody>
              {data.participations.map((p) => {
                const win = p.result === 'win'
                return (
                  <tr key={p.email} className="border-b border-[#17181a]/[0.05] last:border-0">
                    <td className="px-5 py-2.5 tabular-nums">{p.seq}</td>
                    <td className="px-3 py-2.5">
                      {p.email}
                    </td>
                    <td className="px-3 py-2.5">
                      {p.choice
                        ? p.choice === 'guaranteed'
                          ? data.settings.guaranteed_label?.trim() || '확정 캡슐'
                          : data.settings.chance_label?.trim() || '도전 캡슐'
                        : p.seq <= firstCome
                          ? '선착순'
                          : '랜덤'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${win ? 'bg-[#161719] text-white' : 'bg-[#eceef0] text-[#5c6066]'}`}>
                        {win ? '당첨' : '미당첨'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {(() => {
                        const ids = assignedByEmail.get(p.email) ?? (p.gifticon_id ? [p.gifticon_id] : [])
                        if (ids.length === 0) return <span className="text-[#5c6066]">-</span>
                        return (
                          <div className="flex flex-col gap-1">
                            {ids.map((gid) => (
                              <div key={gid} className="flex flex-wrap items-center gap-2">
                                <span>{labels.get(gid) || `기프티콘 #${shortGifticonId(gid)}`}</span>
                                {onInspectGifticon ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectGifticon(gid)}
                                    className="text-xs font-semibold text-[#5c6066] underline underline-offset-2 transition hover:text-[#17181a]"
                                  >
                                    관리에서 보기 ↗
                                  </button>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )
                      })()}
                    </td>
                    <td className="px-5 py-2.5 tabular-nums text-[#5c6066]">{formatTime(p.created_at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
