import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { errorMessage, type CapsuleChoice } from '../lib/api'
import { extensionFor, formatBytes, sha256Hex, validateImageMeta } from '../lib/files'
import { BUCKET, supabase } from '../lib/supabase'
import type { GifticonRow, TabProps } from './data'

interface UploadLog {
  name: string
  ok: boolean
  message: string
}

/** 바코드 노출을 막기 위해 기본은 블러. 클릭하면 확인할 수 있다. */
function Thumb({ row }: { row: GifticonRow }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    let alive = true
    let objectUrl: string | null = null
    supabase.storage
      .from(BUCKET)
      .download(row.storage_path)
      .then(({ data, error }) => {
        if (!alive) return
        if (error || !data) return setFailed(true)
        objectUrl = URL.createObjectURL(data)
        setUrl(objectUrl)
      })
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [row.storage_path])

  return (
    <button
      type="button"
      onClick={() => setRevealed((v) => !v)}
      className="relative block aspect-[3/4] w-full overflow-hidden rounded-2xl border border-[#17181a]/[0.06] bg-[#f5f6f7]"
      aria-pressed={revealed}
      aria-label={revealed ? '이미지 다시 가리기' : '가려진 이미지 확인하기'}
    >
      {url ? (
        <img src={url} alt="" className={`h-full w-full object-contain transition ${revealed ? '' : 'scale-110 blur-xl'}`} />
      ) : (
        <span className="flex h-full items-center justify-center text-xs text-[#5c6066]">{failed ? '불러오기 실패' : '불러오는 중…'}</span>
      )}
      {url && !revealed ? (
        <span className="absolute inset-0 flex items-center justify-center bg-[#17181a]/[0.06]">
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#17181a] shadow-sm">눌러서 확인</span>
        </span>
      ) : null}
    </button>
  )
}

interface GifticonsTabProps extends TabProps {
  focusId?: string | null
  onFocusHandled?: () => void
}

function shortGifticonId(id: string): string {
  return id.replace(/-/g, '').slice(0, 4).toUpperCase()
}

export default function GifticonsTab({ data, reload, focusId, onFocusHandled }: GifticonsTabProps) {
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [uploadPool, setUploadPool] = useState<CapsuleChoice>('guaranteed')
  const [logs, setLogs] = useState<UploadLog[]>([])
  const [error, setError] = useState<string | null>(null)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const locked = data.settings.is_open
  const isChoiceMode = data.settings.draw_mode === 'choice'

  useEffect(() => {
    if (!focusId) return
    setHighlightedId(focusId)
    const el = document.getElementById(`gifticon-${focusId}`)
    if (el) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
    }
    onFocusHandled?.()
    const timer = window.setTimeout(() => setHighlightedId((cur) => (cur === focusId ? null : cur)), 3000)
    return () => window.clearTimeout(timer)
  }, [focusId, onFocusHandled])

  const assigned = useMemo(() => {
    const map = new Map<string, string>()
    data.participations.forEach((p) => p.gifticon_id && map.set(p.gifticon_id, p.email))
    data.participationGifticons.forEach((pg) => map.set(pg.gifticon_id, pg.email))
    return map
  }, [data.participations, data.participationGifticons])

  const upload = async (files: File[]) => {
    if (locked || busy || files.length === 0) return
    setBusy(true)
    setError(null)
    const known = new Set(data.gifticons.map((g) => g.sha256))
    const results: UploadLog[] = []

    for (const file of files) {
      const push = (ok: boolean, message: string) => results.push({ name: file.name, ok, message })
      const invalid = validateImageMeta(file.type, file.size)
      if (invalid) {
        push(false, invalid)
        continue
      }
      try {
        const sha256 = await sha256Hex(await file.arrayBuffer())
        if (known.has(sha256)) {
          push(false, '이미 등록된 이미지예요(중복).')
          continue
        }
        const path = `${sha256}.${extensionFor(file.type)}`
        // 원본 바이트 그대로 업로드(리사이즈·재인코딩 없음)
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
        if (uploadError && !/exists|duplicate/i.test(uploadError.message)) throw uploadError
        const { error: insertError } = await supabase.from('gifticons').insert({
          storage_path: path,
          sha256,
          // 파일명에는 내부 정보가 섞일 수 있어 수신자용 라벨로 쓰지 않는다(필요하면 '라벨 수정'으로 입력)
          label: null,
          pool: isChoiceMode ? uploadPool : 'guaranteed',
          content_type: file.type,
          size_bytes: file.size,
        })
        if (insertError) {
          if (insertError.code !== '23505') await supabase.storage.from(BUCKET).remove([path])
          throw insertError
        }
        known.add(sha256)
        push(true, '업로드했어요.')
      } catch (e) {
        push(false, errorMessage(e))
      }
    }
    setLogs(results)
    await reload()
    setBusy(false)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void upload(Array.from(e.dataTransfer.files))
  }

  const rename = async (row: GifticonRow) => {
    const label = window.prompt('받는 분에게 보이는 라벨을 입력해 주세요.', row.label ?? '')
    if (label === null) return
    setError(null)
    const { error: updateError } = await supabase.from('gifticons').update({ label: label.trim() || null }).eq('id', row.id)
    if (updateError) setError(errorMessage(updateError))
    await reload()
  }

  const togglePool = async (row: GifticonRow) => {
    const next: CapsuleChoice = (row.pool ?? 'guaranteed') === 'guaranteed' ? 'chance' : 'guaranteed'
    setError(null)
    const { error: updateError } = await supabase.from('gifticons').update({ pool: next }).eq('id', row.id)
    if (updateError) setError(errorMessage(updateError))
    await reload()
  }

  const remove = async (row: GifticonRow) => {
    if (!window.confirm(`'${row.label ?? '기프티콘'}'을 삭제할까요? 되돌릴 수 없어요.`)) return
    setError(null)
    // DB 행을 먼저 지운다(배정된 기프티콘은 FK 로 차단됨). 성공한 경우에만 파일 삭제.
    const { error: deleteError } = await supabase.from('gifticons').delete().eq('id', row.id)
    if (deleteError) setError(errorMessage(deleteError))
    else {
      const { error: storageError } = await supabase.storage.from(BUCKET).remove([row.storage_path])
      if (storageError) setError(`목록에서는 삭제했지만 파일 삭제에 실패했어요. ${errorMessage(storageError)}`)
    }
    await reload()
  }

  return (
    <div className="space-y-6">
      {locked ? (
        <p className="rounded-2xl border border-[#17181a]/10 bg-[#eef0f2] px-4 py-3 text-sm text-[#17181a]">
          이벤트가 진행 중이라 기프티콘을 변경할 수 없어요. 마감 후 수정할 수 있어요.
        </p>
      ) : null}

      <section className="admin-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">기프티콘 올리기</h2>
          {isChoiceMode ? (
            <div className="inline-flex rounded-full bg-[#eceef0] p-1 text-xs font-semibold" role="radiogroup" aria-label="업로드할 캡슐 풀">
              {(
                [
                  ['guaranteed', `${data.settings.guaranteed_label?.trim() || '확정 캡슐'} (100%)`],
                  ['chance', `${data.settings.chance_label?.trim() || '도전 캡슐'} (확률)`],
                ] as const
              ).map(([pool, text]) => (
                <button
                  key={pool}
                  type="button"
                  role="radio"
                  aria-checked={uploadPool === pool}
                  onClick={() => setUploadPool(pool)}
                  className={`rounded-full px-3 py-1 transition ${uploadPool === pool ? 'bg-[#161719] text-white' : 'text-[#5c6066]'}`}
                >
                  {text}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (!locked) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`mt-3 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center transition ${dragging ? 'border-[#17181a] bg-[#f0f1f3]' : 'border-[#17181a]/15 bg-[#f5f6f7]/80'} ${locked ? 'opacity-50' : ''}`}
        >
          <p className="text-sm font-semibold text-[#17181a]">이미지를 여기로 끌어다 놓으세요</p>
          <p className="mt-1 text-xs text-[#5c6066]">PNG · JPEG · WEBP, 장당 5MB 이하 · 여러 장 가능 · 같은 이미지는 자동으로 걸러져요 · 파일명은 받는 분에게 보이지 않아요</p>
          <button type="button" className="admin-btn admin-btn-primary mt-4" disabled={locked || busy} onClick={() => inputRef.current?.click()}>
            {busy ? '올리는 중…' : '파일 선택'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            aria-label="기프티콘 이미지 파일 선택"
            onChange={(e) => {
              void upload(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </div>
        {logs.length ? (
          <ul className="mt-4 space-y-1 text-sm" aria-live="polite">
            {logs.map((log, i) => (
              <li key={i} className={log.ok ? 'text-[#17181a]' : 'text-[#b42318]'}>
                <span className="font-semibold">{log.ok ? '완료' : '제외'}</span> · <span className="break-all">{log.name}</span> — {log.message}
              </li>
            ))}
          </ul>
        ) : null}
        {error ? <p className="mt-3 text-sm text-[#b42318]" role="alert">{error}</p> : null}
      </section>

      <section>
        <h2 className="text-lg font-bold tracking-[-0.025em] text-[#17181a]">
          등록된 기프티콘 {data.gifticons.length}장 <span className="text-sm font-normal text-[#5c6066]">· 배정 {assigned.size}장</span>
        </h2>
        {data.gifticons.length === 0 ? (
          <p className="admin-card mt-3 py-10 text-center text-sm text-[#5c6066]">아직 올린 기프티콘이 없어요.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {data.gifticons.map((row) => {
              const owner = assigned.get(row.id)
              const highlighted = highlightedId === row.id
              return (
                <li
                  key={row.id}
                  id={`gifticon-${row.id}`}
                  className={`admin-card p-3 transition ${highlighted ? 'ring-2 ring-[#17181a] ring-offset-2 ring-offset-[#f5f6f7]' : ''}`}
                >
                  <Thumb row={row} />
                  <p className="mt-2 truncate text-sm font-semibold text-[#17181a]" title={row.label ?? ''}>
                    {row.label || `기프티콘 #${shortGifticonId(row.id)}`}
                  </p>
                  {isChoiceMode ? (
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        row.pool === 'chance' ? 'bg-[#161719] text-white' : 'bg-[#eceef0] text-[#17181a]'
                      }`}
                    >
                      {row.pool === 'chance'
                        ? data.settings.chance_label?.trim() || '도전 캡슐'
                        : data.settings.guaranteed_label?.trim() || '확정 캡슐'}
                    </span>
                  ) : null}
                  <p className="text-xs text-[#5c6066]">{formatBytes(row.size_bytes)}</p>
                  <p className={`mt-1 truncate text-xs font-semibold ${owner ? 'text-[#17181a]' : 'text-[#5c6066]'}`} title={owner}>
                    {owner ? `배정됨 · ${owner}` : '미배정'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
                    <button type="button" className="text-[#17181a] underline-offset-2 hover:underline disabled:text-[#5c6066]/60" disabled={locked} onClick={() => void rename(row)}>
                      라벨 수정
                    </button>
                    {isChoiceMode ? (
                      <button
                        type="button"
                        className="text-[#5c6066] underline-offset-2 hover:text-[#17181a] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={locked || Boolean(owner)}
                        onClick={() => void togglePool(row)}
                      >
                        풀 이동
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="text-[#b42318] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#5c6066]/60 disabled:no-underline"
                      disabled={locked || Boolean(owner)}
                      title={owner ? '배정된 기프티콘은 삭제할 수 없어요' : undefined}
                      onClick={() => void remove(row)}
                    >
                      삭제
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
