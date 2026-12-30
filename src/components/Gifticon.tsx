import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { errorMessage, type ParticipationGifticon } from '../lib/api'
import { extensionFor } from '../lib/files'
import InteractiveCard from './InteractiveCard'

interface Props {
  items: ParticipationGifticon[]
  /** 원본 이미지를 그대로 내려받는다(리사이즈·오버레이 없음) */
  loadImage: (path: string) => Promise<Blob>
  /** 캡슐 개봉 중 미리 받아둔 첫 번째 이미지가 있으면 즉시 표시해 로딩 깜빡임을 없앤다 */
  initialBlob?: Blob | null
}

export default function Gifticon({ items, loadImage, initialBlob }: Props) {
  const [index, setIndex] = useState(0)
  const [blobs, setBlobs] = useState<Record<number, Blob>>(() =>
    initialBlob ? { 0: initialBlob } : ({} as Record<number, Blob>),
  )
  const [urls, setUrls] = useState<Record<number, string>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [zoom, setZoom] = useState(false)
  const [scale, setScale] = useState<1 | 1.5 | 'original'>(1)
  const [saved, setSaved] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const safeIndex = Math.min(index, Math.max(0, items.length - 1))
  const current = items[safeIndex]
  const blob = blobs[safeIndex] ?? null
  const url = urls[safeIndex] ?? null
  const error = errors[safeIndex] ?? null

  useEffect(() => {
    let alive = true
    const created: string[] = []
    setErrors({})

    items.forEach((item, i) => {
      if (i === 0 && initialBlob && attempt === 0) {
        const objectUrl = URL.createObjectURL(initialBlob)
        created.push(objectUrl)
        setBlobs((prev) => ({ ...prev, 0: initialBlob }))
        setUrls((prev) => ({ ...prev, 0: objectUrl }))
        return
      }
      loadImage(item.path)
        .then((b) => {
          if (!alive) return
          const objectUrl = URL.createObjectURL(b)
          created.push(objectUrl)
          setBlobs((prev) => ({ ...prev, [i]: b }))
          setUrls((prev) => ({ ...prev, [i]: objectUrl }))
        })
        .catch((e) => {
          if (alive) setErrors((prev) => ({ ...prev, [i]: errorMessage(e) }))
        })
    })

    return () => {
      alive = false
      created.forEach((u) => URL.revokeObjectURL(u))
    }
    // loadImage 와 items 는 호출부에서 안정적으로 유지된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, initialBlob, items.map((x) => x.path).join('|')])

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(false)
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [zoom])

  // 모바일에서 파일 공유 시트를 쓸 수 있으면 저장 버튼이 공유 시트를 연다
  const shareFile = useMemo(() => {
    if (!blob) return null
    const touch = window.matchMedia?.('(pointer: coarse)').matches
    if (!touch || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return null
    const suffix = items.length > 1 ? `-${safeIndex + 1}` : ''
    const file = new File([blob], `gifticon${suffix}.${extensionFor(blob.type)}`, { type: blob.type })
    try {
      return navigator.canShare({ files: [file] }) ? file : null
    } catch {
      return null
    }
  }, [blob, items.length, safeIndex])

  const openZoom = useCallback(() => {
    setScale(1)
    setZoom(true)
  }, [])

  const save = useCallback(async () => {
    if (!blob || !url) return
    const suffix = items.length > 1 ? `-${safeIndex + 1}` : ''
    const filename = `gifticon${suffix}.${extensionFor(blob.type)}`
    if (shareFile) {
      try {
        await navigator.share({ files: [shareFile] })
        setSaved(true)
        return
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setSaved(true)
  }, [blob, url, shareFile, items.length, safeIndex])

  const label = current?.label?.trim() || ''

  return (
    <>
      <InteractiveCard aria-label={label || '기프티콘'}>
        <div className={`cps-stage ${items.length > 1 ? 'cps-stage-multi' : ''}`}>
          {url ? (
            <button
              type="button"
              onClick={openZoom}
              className="flex h-full w-full items-center justify-center"
              aria-label="기프티콘 크게 보기"
            >
              <img src={url} alt={label || `기프티콘 ${safeIndex + 1}`} />
            </button>
          ) : error ? (
            <div className="px-3 py-8 text-center">
              <p className="text-sm leading-relaxed text-muted">
                선물 이미지를 불러오지 못했어요.
                <br />
                {error}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="mt-4 h-11 rounded-full border border-ink/15 px-5 text-sm font-semibold"
              >
                다시 불러오기
              </button>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center" role="status" aria-label="선물 이미지를 불러오는 중">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-ink/15 border-t-ink" />
            </div>
          )}

          {items.length > 1 ? (
            <div className="cps-pager" role="tablist" aria-label="받은 기프티콘 전환">
              {items.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={safeIndex === i}
                  onClick={() => {
                    setIndex(i)
                    setSaved(false)
                  }}
                >
                  {i + 1}번
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="cps-actions">
          <button type="button" disabled={!url} onClick={openZoom}>
            크게 보기
          </button>
          <button type="button" className="cps-btn-primary" disabled={!url} onClick={save}>
            {shareFile ? '저장 / 공유' : items.length > 1 ? `${safeIndex + 1}번 저장` : '이미지 저장'}
          </button>
        </div>
      </InteractiveCard>
      <p className="cps-result-hint" aria-live="polite">
        {saved ? '저장을 요청했어요. ' : ''}
        {items.length > 1 ? `총 ${items.length}장 당첨 · ` : ''}
        {label ? `${label} · ` : ''}iPhone은 이미지를 길게 눌러 저장할 수 있어요.
      </p>

      {zoom && url
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="기프티콘 크게 보기"
              className="fixed inset-0 z-50 flex flex-col bg-white"
            >
              <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-white pt-[env(safe-area-inset-top)]">
                <img
                  src={url}
                  alt="기프티콘 이미지"
                  className="mx-auto block h-auto max-w-none"
                  style={{ width: scale === 'original' ? 'auto' : scale === 1 ? '100%' : '150%' }}
                />
              </div>
              <div className="border-t border-neutral-200 bg-white px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
                {items.length > 1 ? (
                  <div className="mb-3 flex justify-center gap-1.5">
                    {items.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setIndex(i)}
                        className={`h-9 rounded-full px-4 text-xs font-semibold ${
                          safeIndex === i ? 'bg-ink text-white' : 'bg-[#eceef0] text-ink'
                        }`}
                      >
                        기프티콘 {i + 1} / {items.length}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                  <p className="text-[12.5px] text-muted">매장에서 화면 밝기를 높여 보여 주세요.</p>
                  <div
                    className="flex shrink-0 overflow-hidden rounded-full border border-ink/15"
                    role="group"
                    aria-label="확대 배율"
                  >
                    {([1, 1.5, 'original'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={scale === value}
                        onClick={() => setScale(value)}
                        className={`h-11 min-w-[56px] px-3 text-sm font-semibold ${scale === value ? 'bg-ink text-white' : 'bg-white text-ink'}`}
                      >
                        {value === 'original' ? '원본 크기' : value === 1 ? '화면 맞춤' : '확대 1.5x'}
                      </button>
                    ))}
                  </div>
                </div>
                <button type="button" className="btn-primary" onClick={() => setZoom(false)}>
                  닫기
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
