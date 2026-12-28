export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

/** 문제가 없으면 null, 있으면 사유 문자열 */
export function validateImageMeta(type: string, size: number): string | null {
  if (!ALLOWED_IMAGE_TYPES[type]) return 'PNG, JPEG, WEBP 형식만 올릴 수 있어요.'
  if (size <= 0) return '빈 파일이에요.'
  if (size > MAX_IMAGE_BYTES) return '5MB 이하 이미지만 올릴 수 있어요.'
  return null
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function extensionFor(type: string): string {
  return ALLOWED_IMAGE_TYPES[type] ?? 'png'
}

export function formatBytes(size: number | null): string {
  if (size == null) return '-'
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)}KB`
  return `${(size / 1024 / 1024).toFixed(1)}MB`
}
