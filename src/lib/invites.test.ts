import { describe, expect, it } from 'vitest'
import { parseInvites } from './invites'
import { validateImageMeta, MAX_IMAGE_BYTES } from './files'
import { detectInApp } from './inapp'

describe('parseInvites', () => {
  it('줄바꿈/쉼표 혼합, 대소문자·공백 정규화', () => {
    const r = parseInvites('  Hong@A.com \nkim@a.com, lee@a.com;park@a.com')
    expect(r.valid.map((v) => v.email)).toEqual(['hong@a.com', 'kim@a.com', 'lee@a.com', 'park@a.com'])
    expect(r.invalid).toEqual([])
  })

  it('이름은 버리고 이메일만 남김', () => {
    const r = parseInvites('홍길동, hong@a.com\n김 철수 <kim@a.com>\nlee@a.com\t이영희')
    expect(r.valid).toEqual([
      { email: 'hong@a.com' },
      { email: 'kim@a.com' },
      { email: 'lee@a.com' },
    ])
  })

  it('중복/기존/오류 분류', () => {
    const r = parseInvites('a@a.com\nA@a.com\nb@a.com\nnot-an-email\nc@a', ['B@a.com'])
    expect(r.valid.map((v) => v.email)).toEqual(['a@a.com'])
    expect(r.duplicates).toEqual(['a@a.com'])
    expect(r.existing).toEqual(['b@a.com'])
    expect(r.invalid).toEqual(['not-an-email', 'c@a'])
  })
})

describe('validateImageMeta', () => {
  it('PNG/JPEG/WEBP 5MB 이하만 허용', () => {
    expect(validateImageMeta('image/png', 1000)).toBeNull()
    expect(validateImageMeta('image/webp', MAX_IMAGE_BYTES)).toBeNull()
    expect(validateImageMeta('image/gif', 1000)).toMatch(/형식/)
    expect(validateImageMeta('image/jpeg', MAX_IMAGE_BYTES + 1)).toMatch(/5MB/)
    expect(validateImageMeta('image/jpeg', 0)).toMatch(/빈 파일/)
  })
})

describe('detectInApp', () => {
  it('인앱 브라우저 감지', () => {
    expect(detectInApp('Mozilla/5.0 (iPhone) AppleWebKit Mobile KAKAOTALK 10.0')).toBe('카카오톡')
    expect(detectInApp('Mozilla/5.0 (Linux; Android 14) Line/14.1.0')).toBe('LINE')
    expect(detectInApp('Mozilla/5.0 (iPhone) Instagram 300.0')).toBe('Instagram')
    expect(detectInApp('Mozilla/5.0 (Linux; Android 14; wv) Chrome/120 Mobile Safari')).toBe('앱 내 브라우저')
  })
  it('일반 브라우저는 통과', () => {
    expect(detectInApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605 Version/17.0 Mobile Safari/604.1')).toBeNull()
    expect(detectInApp('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131 Safari/537.36')).toBeNull()
  })
})
