import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { UnboxingTheme } from '../lib/theme'

export interface Settings {
  id: number
  is_open: boolean
  event_title: string | null
  thanks_message: string | null
  first_come_count: number
  unboxing_theme?: UnboxingTheme | null
  updated_at: string
}
export interface WhitelistRow {
  email: string
  created_at: string
}
export interface GifticonRow {
  id: string
  storage_path: string
  sha256: string
  label: string | null
  content_type: string | null
  size_bytes: number | null
  created_at: string
}
export interface ParticipationRow {
  email: string
  seq: number
  result: 'win' | 'lose'
  gifticon_id: string | null
  created_at: string
}
export interface AdminData {
  settings: Settings
  whitelist: WhitelistRow[]
  gifticons: GifticonRow[]
  participations: ParticipationRow[]
}

export interface TabProps {
  data: AdminData
  reload: () => Promise<void>
}

async function fetchAll(): Promise<AdminData> {
  const [s, w, g, p] = await Promise.all([
    supabase.from('settings').select('*').eq('id', 1).single(),
    supabase.from('whitelist').select('*').order('created_at').order('email'),
    supabase.from('gifticons').select('*').order('created_at').order('id'),
    supabase.from('participations').select('*').order('seq'),
  ])
  const failed = [s, w, g, p].find((r) => r.error)
  if (failed?.error) throw failed.error
  return {
    settings: s.data as Settings,
    whitelist: (w.data ?? []) as WhitelistRow[],
    gifticons: (g.data ?? []) as GifticonRow[],
    participations: (p.data ?? []) as ParticipationRow[],
  }
}

export function useAdminData(enabled: boolean) {
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setData(await fetchAll())
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    if (enabled) void reload()
  }, [enabled, reload])

  return { data, error, reload }
}

export interface ChecklistItem {
  ok: boolean
  label: string
  detail: string
}

/** admin_set_open 의 오픈 검증과 동일한 조건 + 안내용 항목 */
export function buildChecklist(data: AdminData): ChecklistItem[] {
  const w = data.whitelist.length
  const g = data.gifticons.length
  const f = data.settings.first_come_count
  return [
    { ok: w > 0, label: '초대 명단 등록', detail: `${w}명 등록됨` },
    { ok: g >= f, label: `기프티콘이 선착순 인원(${f}명) 이상`, detail: `${g}장 등록됨` },
    { ok: g <= w, label: '기프티콘이 초대 인원 이하', detail: `${g}장 / ${w}명` },
    {
      ok: Boolean(data.settings.event_title?.trim() && data.settings.thanks_message?.trim()),
      label: '이벤트 제목 · 감사 메시지 작성',
      detail: '설정 탭에서 편집',
    },
  ]
}

export const canOpen = (data: AdminData) => buildChecklist(data).slice(0, 3).every((c) => c.ok)

export function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
