export interface InviteEntry {
  email: string
}

export interface InviteParseResult {
  /** 새로 등록할 항목 */
  valid: InviteEntry[]
  /** 붙여넣은 내용 안에서 중복된 이메일 */
  duplicates: string[]
  /** 이미 명단에 있는 이메일 */
  existing: string[]
  /** 이메일로 해석할 수 없는 조각 */
  invalid: string[]
}

const EMAIL_RE = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

/**
 * 줄바꿈/쉼표/세미콜론/탭으로 구분된 초대 명단에서 이메일만 뽑는다.
 *   "hong@a.com" / "홍길동, hong@a.com" / "홍길동 <hong@a.com>" / "a@a.com, b@a.com"
 */
export function parseInvites(text: string, existingEmails: Iterable<string> = []): InviteParseResult {
  const existingSet = new Set([...existingEmails].map(normalizeEmail))
  const seen = new Set<string>()
  const result: InviteParseResult = { valid: [], duplicates: [], existing: [], invalid: [] }

  const add = (rawEmail: string) => {
    const email = normalizeEmail(rawEmail)
    if (seen.has(email)) {
      if (!result.duplicates.includes(email)) result.duplicates.push(email)
      return
    }
    seen.add(email)
    if (existingSet.has(email)) result.existing.push(email)
    else result.valid.push({ email })
  }

  for (const line of text.split(/\r?\n/)) {
    const emails: string[] = []
    const others: string[] = []
    for (const piece of line.split(/[,;\t]/).map((p) => p.trim()).filter(Boolean)) {
      const found = piece
        .split(/\s+/)
        .map((t) => t.replace(/^[<(["']+|[>)\]"']+$/g, ''))
        .filter((t) => EMAIL_RE.test(t))
      if (found.length) emails.push(...found)
      else others.push(piece)
    }
    emails.forEach(add)
    if (emails.length !== 1) result.invalid.push(...others)
  }
  return result
}
