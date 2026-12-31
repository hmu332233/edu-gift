import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BUCKET, supabase } from './supabase'
import type { UnboxingTheme } from './theme'

export type DrawMode = 'classic' | 'choice'
export type CapsuleChoice = 'guaranteed' | 'chance'

export interface ParticipationGifticon {
  path: string
  label: string | null
}

export interface Participation {
  result: 'win' | 'lose'
  gifticon_path: string | null
  gifticon_label: string | null
  gifticons?: ParticipationGifticon[] | null
  created_at: string
}

export function participationGifticons(p: Participation): ParticipationGifticon[] {
  if (p.gifticons && p.gifticons.length > 0) return p.gifticons
  if (p.gifticon_path) return [{ path: p.gifticon_path, label: p.gifticon_label }]
  return []
}

export interface MyStatus {
  email: string
  is_admin: boolean
  is_whitelisted: boolean
  is_open: boolean
  phase: 'open' | 'before' | 'closed'
  unboxing_theme?: UnboxingTheme | null
  draw_mode?: DrawMode | null
  chance_reward_count?: number | null
  guaranteed_label?: string | null
  chance_label?: string | null
  guaranteed_available?: boolean | null
  chance_available?: boolean | null
  participation: Participation | null
}

const ERROR_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: '로그인이 필요해요. 다시 로그인해 주세요.',
  NOT_WHITELISTED: '초대 명단에서 계정을 찾지 못했어요.',
  NOT_INVITED: '초대 명단에 없는 이메일이에요. 초대받은 이메일이 맞는지 확인해 주세요.',
  EVENT_CLOSED: '지금은 선물을 열 수 없어요. 이벤트가 열려 있는지 확인해 주세요.',
  NOT_ADMIN: '관리자만 할 수 있는 작업이에요.',
  EVENT_OPEN_LOCKED: '이벤트가 열려 있는 동안에는 변경할 수 없어요. 먼저 마감해 주세요.',
  FIRST_COME_LOCKED: '이벤트가 열려 있거나 참여 기록이 있으면 추첨 규칙을 바꿀 수 없어요.',
  OPEN_CHECK_FAILED: '오픈 조건을 충족하지 못했어요.',
  CONFIRM_MISMATCH: '확인 문구가 일치하지 않아요.',
  POOL_EMPTY: '선택한 캡슐의 기프티콘이 모두 소진됐어요. 남은 캡슐을 선택해 주세요.',
  INVALID_CHOICE: '열어볼 캡슐을 먼저 선택해 주세요.',
}

const AUTH_MESSAGES: Record<string, string> = {
  otp_expired: '인증번호가 맞지 않거나 만료됐어요.',
  over_email_send_rate_limit: '메일 요청이 많아요. 잠시 후 다시 시도해 주세요.',
  over_request_rate_limit: '요청이 많아요. 잠시 후 다시 시도해 주세요.',
  email_address_invalid: '이메일 주소를 확인해 주세요.',
  validation_failed: '이메일 주소를 확인해 주세요.',
}

export function errorMessage(error: unknown): string {
  const e = error as { message?: string; hint?: string; code?: string } | null
  const raw = e?.message ?? ''
  for (const key of Object.keys(ERROR_MESSAGES)) {
    if (raw.includes(key)) return e?.hint ? `${ERROR_MESSAGES[key]} (${e.hint})` : ERROR_MESSAGES[key]
  }
  if (e?.code && AUTH_MESSAGES[e.code]) return AUTH_MESSAGES[e.code]
  if (/^Error sending/i.test(raw)) return '인증번호 메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.'
  if (e?.code === '23503') return '참여 기록과 연결되어 있어 삭제할 수 없어요.'
  if (e?.code === '23505') return '이미 등록된 항목이에요.'
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw)) return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.'
  return raw || '알 수 없는 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'
}

export async function getMyStatus(): Promise<MyStatus> {
  const { data, error } = await supabase.rpc('get_my_status')
  if (error) throw error
  return data as MyStatus
}

export async function claimGift(choice?: CapsuleChoice): Promise<Participation> {
  const { data, error } = await supabase.rpc('claim_gift', choice ? { p_choice: choice } : {})
  if (error) throw error
  return data as Participation
}

export async function downloadGifticon(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path)
  if (error) throw error
  return data
}

export async function requestCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email })
  if (error) throw error
}

export async function verifyCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

export function useSession(): { session: Session | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setLoading(false)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])
  return { session, loading }
}
