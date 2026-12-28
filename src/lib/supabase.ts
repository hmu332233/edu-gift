import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const isConfigured = Boolean(url && anonKey && !url.includes('YOUR-PROJECT-REF'))

export const signupRejected = `${window.location.search}${window.location.hash}`.includes('NOT_INVITED')
if (signupRejected) window.history.replaceState(null, '', window.location.pathname)

// 미설정 시에는 App 이 설정 안내 화면만 렌더링하므로 이 클라이언트는 사용되지 않는다.
export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, anonKey!)
  : (null as unknown as SupabaseClient)

export const BUCKET = 'gifticons'
