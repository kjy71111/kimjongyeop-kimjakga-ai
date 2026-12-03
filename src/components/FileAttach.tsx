import { useEffect, useRef, useState } from 'react'
import type { AttachedFile } from '../types'
import { ATTACH_ACCEPT, MAX_FILES, MAX_FILE_BYTES, formatBytes, isSupported, makeAttachment } from '../lib/fileExtract'
import { Spin } from './ui'

/*
 * 파일 첨부 상자 — 끌어다 놓기 + 파일 선택, 여러 개 한꺼번에.
 * 파일은 브라우저 안에서만 읽고(외부 서버 업로드 없음), 뽑은 글만 앱에 남긴다.
 */

interface Props {
  files: AttachedFile[]
  onChange: (files: AttachedFile[]) => void
  /** 큰 화면에서 상자를 더 낮게 */
  compact?: boolean
  /** 상자 위 제목(없으면 기본 문구) */
  title?: string
  hint?: string
}

const BADGE: Record<string, string> = {
  PDF: 'bg-point/10 text-point',
  한글: 'bg-gold-soft text-gold-deep',
  워드: 'bg-[#e8eef6] text-navy',
  엑셀: 'bg-leaf/10 text-leaf',
}

export function FileAttach({ files, onChange, compact = false, title, hint }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [reading, setReading] = useState<string[]>([])
  const [preview, setPreview] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // 파일을 잃어버리지 않도록 항상 최신 목록을 본다(짧은 시간에 여러 번 붙여도 누적)
  const filesRef = useRef(files)
  useEffect(() => {
    filesRef.current = files
  }, [files])

  const okFiles = files.filter((f) => !f.error && f.text.trim())
  const totalChars = okFiles.reduce((n, f) => n + f.chars, 0)

  async function add(list: File[] | FileList) {
    const arr = Array.from(list)
    const accepted: File[] = []
    const skipped: string[] = []
    for (const f of arr) {
      if (!isSupported(f.name)) skipped.push(`${f.name} — 지원하지 않는 형식`)
      else if (f.size > MAX_FILE_BYTES) skipped.push(`${f.name} — 25MB 초과`)
      else if (filesRef.current.length + accepted.length >= MAX_FILES) skipped.push(`${f.name} — 파일은 ${MAX_FILES}개까지`)
      else accepted.push(f)
    }
    if (skipped.length) setNotice(skipped.slice(0, 3).join(' / ') + (skipped.length > 3 ? ` 외 ${skipped.length - 3}건` : ''))
    else setNotice(null)
    if (!accepted.length) return

    const keys = accepted.map((f, i) => `${f.name}-${Date.now()}-${i}`)
    setReading((prev) => [...prev, ...keys])
    const out: AttachedFile[] = []
    for (let i = 0; i < accepted.length; i++) {
      const a = await makeAttachment(accepted[i])
      out.push(a)
      setReading((prev) => prev.filter((k) => k !== keys[i]))
    }
    const next = [...filesRef.current, ...out]
    filesRef.current = next
    onChange(next)
    const failed = out.filter((f) => f.error).length
    if (failed) setNotice(`${failed}개 파일은 글자를 뽑지 못했어요. 아래 안내를 확인해 주세요.`)
  }

  function remove(id: string) {
    if (preview === id) setPreview(null)
    const next = filesRef.current.filter((f) => f.id !== id)
    filesRef.current = next
    onChange(next)
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ATTACH_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const list = e.target.files
          if (list?.length) void add(list)
          e.target.value = ''
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          if (e.dataTransfer?.files?.length) void add(e.dataTransfer.files)
        }}
        className={`block w-full rounded-xl border border-dashed text-left transition ${
          drag ? 'border-gold bg-gold-tint' : 'border-gold-line/70 bg-paper/70 hover:border-gold hover:bg-gold-tint/40'
        } ${compact ? 'px-3.5 py-3' : 'px-4 py-3.5'}`}
      >
        <span className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-soft text-gold-deep" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 8.4l-9.6 9.6a5 5 0 0 1-7.1-7.1L13.6 1.6a3.4 3.4 0 0 1 4.8 4.8l-9.3 9.3a1.8 1.8 0 0 1-2.6-2.6L14.4 5" />
            </svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-ink">{title ?? '파일로 첨부하기'}</span>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-mute">
              {hint ?? '끌어다 놓거나 눌러서 고르세요 · PDF · 한글(hwp·hwpx) · 워드 · 엑셀 · 텍스트'}
            </span>
            <span className="mt-2 inline-block rounded-lg border border-gold-line bg-paper-card px-3 py-1.5 text-[12px] font-semibold text-gold-deep">
              파일 선택
            </span>
          </span>
        </span>
        <span className="mt-2 block text-[11px] leading-relaxed text-ink-mute">
          파일은 이 브라우저 안에서만 읽어요. 외부 서버로 보내지 않고, 뽑은 글은 이 기기에만 저장돼요.
        </span>
      </button>

      {reading.length > 0 && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-ink-line bg-paper-card px-3 py-2.5 text-[12px] text-ink-soft">
          <Spin className="h-3.5 w-3.5" />
          글자를 뽑고 있어요… {reading.length > 1 ? `${reading.length}개 남음` : ''}
        </div>
      )}

      {notice && <p className="mt-2 text-[11.5px] leading-relaxed text-gold-deep">{notice}</p>}

      {files.length > 0 && (
        <>
          <ul className="mt-2 space-y-1.5">
            {files.map((f) => {
              const open = preview === f.id
              return (
                <li key={f.id} className="rounded-xl border border-ink-line bg-paper-card px-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-bold ${BADGE[f.kindLabel] ?? 'bg-paper-warm text-ink-soft'}`}>
                      {f.kindLabel}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-ink" title={f.name}>
                        {f.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        {f.error ? '읽지 못함' : `${f.chars.toLocaleString('ko-KR')}자`} · {formatBytes(f.size)}
                      </p>
                      {f.error && <p className="mt-1 text-[11.5px] leading-relaxed text-point">{f.error}</p>}
                      {f.warn && !f.error && <p className="mt-1 text-[11px] leading-relaxed text-gold-deep">{f.warn}</p>}
                      {!!f.text && (
                        <button
                          type="button"
                          className="mt-1.5 text-[11px] font-semibold text-gold-deep underline underline-offset-2"
                          onClick={() => setPreview(open ? null : f.id)}
                          aria-expanded={open}
                        >
                          {open ? '내용 접기' : '뽑은 내용 보기'}
                        </button>
                      )}
                      {open && (
                        <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-paper px-2.5 py-2 text-[11px] leading-relaxed text-ink-soft">
                          {f.text.slice(0, 800)}
                          {f.text.length > 800 ? '\n…' : ''}
                        </pre>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`${f.name} 빼기`}
                      className="shrink-0 rounded-md p-1 text-[13px] leading-none text-ink-mute transition hover:bg-paper-warm hover:text-point"
                      onClick={() => remove(f.id)}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-1.5 text-[11px] text-ink-mute">
            첨부 {okFiles.length}개 · 모두 합쳐 {totalChars.toLocaleString('ko-KR')}자
            {totalChars > 0 ? ' — 목차·초고·퇴고에 함께 전달돼요' : ''}
          </p>
        </>
      )}
    </div>
  )
}
