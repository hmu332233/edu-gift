// Google OAuth 는 임베디드 웹뷰(인앱 브라우저)에서 차단된다(disallowed_useragent).

const RULES: [RegExp, string][] = [
  [/KAKAOTALK/i, '카카오톡'],
  [/Slack/i, 'Slack'],
  [/\bLine\//i, 'LINE'],
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/i, 'Facebook'],
  [/NAVER\(inapp/i, '네이버 앱'],
  [/DaumApps/i, '다음 앱'],
  [/everytimeApp|BAND\/|Whale\/.*inapp/i, '앱 내 브라우저'],
  [/; wv\)/i, '앱 내 브라우저'],
]

/** 인앱 브라우저면 앱 이름, 아니면 null */
export function detectInApp(userAgent: string): string | null {
  for (const [re, name] of RULES) if (re.test(userAgent)) return name
  return null
}

/** 외부 브라우저로 여는 딥링크(가능한 경우에만) */
export function externalBrowserUrl(userAgent: string, url: string): string | null {
  if (/KAKAOTALK/i.test(userAgent)) return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
  if (/\bLine\//i.test(userAgent)) {
    const u = new URL(url)
    u.searchParams.set('openExternalBrowser', '1')
    return u.toString()
  }
  if (/Android/i.test(userAgent)) {
    const u = new URL(url)
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;end`
  }
  return null
}
