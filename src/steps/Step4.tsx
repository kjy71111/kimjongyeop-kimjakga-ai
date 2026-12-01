import { useEffect, useMemo, useRef, useState } from 'react'
import { ProgressBar, Spin, Badge, Markdown } from '../components/ui'
import { writeChapter } from '../engine/demo'
import { aiWriteChapter, isAiReady } from '../engine/ai'
import { countChars } from '../lib/text'
import { useStore } from '../store'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function Step4() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const sub = Math.min(Math.max(p.subStep, 1), 6)
  const [running, setRunning] = useState(false)
  const [doneCount, setDoneCount] = useState(() => p.chapters.filter((c) => c.body.trim()).length)
  const [currentIdx, setCurrentIdx] = useState(-1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(p.chapters.find((c) => c.body.trim())?.id ?? null)
  const stopRef = useRef(false)
  const startRef = useRef(false)

  const total = p.chapters.length
  const totalChars = useMemo(() => p.chapters.reduce((s, c) => s + c.words, 0), [p.chapters])
  const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]

  useEffect(() => {
    return () => {
      stopRef.current = true
    }
  }, [])

  useEffect(() => {
    if (sub === 2 && !startRef.current) {
      startRef.current = true
      runWriting(p.writeMode === 'one' ? 2 : p.chapters.length)
    }
    if (sub !== 2) startRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub])

  async function runWriting(limit: number) {
    setRunning(true)
    stopRef.current = false
    let count = 0
    const next = [...p.chapters]
    for (let i = 0; i < Math.min(limit, next.length); i++) {
      if (stopRef.current) break
      setCurrentIdx(i)
      await sleep(isAiReady(ai) ? 200 : 620)
      let body = ''
      try {
        body = isAiReady(ai) ? await aiWriteChapter(p, next[i], ai) : writeChapter(p, next[i], i)
      } catch (e) {
        body = writeChapter(p, next[i], i)
        if (i === 0) toast(e instanceof Error ? `${e.message} 시범 모드로 썼어요.` : '시범 모드로 썼어요.')
      }
      if (stopRef.current) break
      next[i] = { ...next[i], body, words: countChars(body) }
      count++
      setDoneCount(count)
      patch({ chapters: [...next] })
    }
    setCurrentIdx(-1)
    setRunning(false)
    startRef.current = false
    if (p.writeMode === 'one') patch({ subStep: 3 })
    else patch({ subStep: 4 })
  }

  function stop() {
    stopRef.current = true
    setRunning(false)
    patch({ subStep: 4 })
  }

  /* ---------------- 1/6 ---------------- */
  if (sub === 1) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(3, 4)} aria-label="이전 단계">
            ‹
          </button>
          <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
          <span>·</span>
          <span>쓰기 전 준비</span>
        </div>
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-[3px] flex-1 rounded-full ${i < 1 ? 'bg-ink' : 'bg-ink-line'}`} />
          ))}
        </div>

        <h1 className="h1">원고를 써 드릴게요</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">먼저 한 장만 써 보고 말투를 확인할 수도 있어요.</p>

        <div className="mt-5 rounded-2xl border border-ink-line bg-white p-1.5">
          <div className="grid grid-cols-2 gap-1">
            {[
              { id: 'one' as const, label: '한 장 먼저', desc: '프롤로그와 1장만 먼저 써요 · 3~5분' },
              { id: 'all' as const, label: '전부 쓰기', desc: `프롤로그부터 마지막 장까지 써요 · 장당 1~2분` },
            ].map((m) => {
              const active = p.writeMode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patch({ writeMode: m.id })}
                  className={`rounded-xl px-3 py-3 text-center transition ${active ? 'bg-crimson-soft ring-1 ring-crimson/30' : 'hover:bg-paper'}`}
                >
                  <span className={`block text-[14px] font-bold ${active ? 'text-crimson-deep' : 'text-ink-mute'}`}>{m.label}</span>
                </button>
              )
            })}
          </div>
        </div>
        <p className="mt-2 text-[11.5px] text-ink-mute">
          {p.writeMode === 'one' ? '프롤로그와 1장만 먼저 써요 · 3~5분' : `프롤로그부터 마지막 장까지 써요 · 장당 1~2분`}
        </p>

        <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">내 말투로 쓰고 싶다면</p>
        <details className="group rounded-2xl border border-dashed border-ink-line bg-white px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-warm text-[15px] text-ink-mute">+</span>
            <span>
              <span className="block text-[13.5px] font-semibold text-ink">내가 쓴 글 붙여넣기</span>
              <span className="mt-0.5 block text-[11.5px] text-ink-mute">블로그 글이나 예전 원고를 넣으면 그 말투를 따라서 써요</span>
            </span>
          </summary>
          <textarea
            className="field mt-3 min-h-[110px] resize-y leading-relaxed"
            placeholder="내가 쓴 글을 2~3문단 붙여넣어 주세요."
            value={p.voiceSample}
            onChange={(e) => patch({ voiceSample: e.target.value })}
          />
          <p className="mt-1 text-[11.5px] text-ink-mute">{countChars(p.voiceSample).toLocaleString('ko-KR')}자 · 시범 모드에서는 참고만 하고 기본 말투로 씁니다</p>
        </details>

        <p className="mb-2 mt-3 text-[13px] font-semibold text-ink-soft">이미 써 둔 원고가 있다면</p>
        <details className="rounded-2xl border border-dashed border-ink-line bg-white px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-warm text-[15px] text-ink-mute">+</span>
            <span>
              <span className="block text-[13.5px] font-semibold text-ink">내 원고 올리기</span>
              <span className="mt-0.5 block text-[11.5px] text-ink-mute">이미 쓴 원고(또는 PDF·글 파일)를 넣으면 장별로 나눠 넣어요</span>
            </span>
          </summary>
          <textarea
            className="field mt-3 min-h-[110px] resize-y leading-relaxed"
            placeholder="‘프롤로그’, ‘1장’ 같은 표시가 있으면 그 기준으로 나눠 넣어요."
            value={p.ownManuscript}
            onChange={(e) => patch({ ownManuscript: e.target.value })}
          />
          <label className="mt-2 inline-block cursor-pointer text-[12px] font-semibold text-ink-soft hover:text-crimson">
            파일 올리기 (.txt, .md)
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                const t = await f.text()
                patch({ ownManuscript: t.slice(0, 40000) })
                toast(`${f.name}을 반영했어요.`)
              }}
            />
          </label>
        </details>

        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(3, 4)}>
            이전
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            disabled={!p.chapters.length}
            onClick={() => {
              if (!p.writeMode) patch({ writeMode: 'all' })
              setDoneCount(0)
              patch({ subStep: 2 })
            }}
          >
            원고 쓰기 시작
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 2/6 ---------------- */
  if (sub === 2) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
          <span>·</span>
          <span>쓰는 중</span>
        </div>
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-[3px] flex-1 rounded-full ${i < 2 ? 'bg-ink' : 'bg-ink-line'}`} />
          ))}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Spin className="mt-1.5 h-6 w-6" />
            <div>
              <h1 className="h1">원고를 쓰고 있어요</h1>
              <p className="mt-1 text-[13px] text-ink-mute">
                {total}장을 한 장씩 쓰는 중 · {doneCount}/{total}장
              </p>
            </div>
          </div>
          <span className="whitespace-nowrap font-serif text-[15px] font-bold text-ink">
            {doneCount}/{total}장
          </span>
        </div>

        <div className="mt-4">
          <ProgressBar value={doneCount} total={total} />
        </div>
        <button type="button" onClick={stop} className="mt-3 rounded-lg bg-paper-warm px-3 py-1.5 text-[12px] font-semibold text-ink-soft hover:bg-[#ece7de]">
          멈추기
        </button>

        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-line bg-white">
          {p.chapters.map((c, i) => {
            const status = c.body.trim() ? 'done' : currentIdx === i && running ? 'writing' : currentIdx > i ? 'queued' : i === 0 && !running && doneCount === 0 ? 'queued' : 'queued'
            const label = status === 'done' ? '완료' : status === 'writing' ? '쓰는 중' : '기다리는 중'
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 border-b border-ink-line px-4 py-3 last:border-0">
                <div className="flex min-w-0 items-center gap-2.5">
                  {status === 'done' ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-leaf text-[10px] text-white">✓</span>
                  ) : status === 'writing' ? (
                    <Spin className="h-4 w-4" />
                  ) : (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-ink-line text-[9px] text-ink-mute">•</span>
                  )}
                  <span className="truncate text-[13px] text-ink-soft">
                    {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
                    <span className="ml-2 text-ink-mute">{c.title}</span>
                  </span>
                </div>
                <span className={`shrink-0 text-[11.5px] ${status === 'done' ? 'text-leaf' : status === 'writing' ? 'text-crimson' : 'text-ink-mute'}`}>{label}</span>
              </div>
            )
          })}
        </div>

        {!running && doneCount > 0 && (
          <div className="mt-6 flex items-center gap-3">
            <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 1 })}>
              이전
            </button>
            <button type="button" className="btn-primary flex-1" onClick={() => patch({ subStep: 4 })}>
              쓴 원고 보기
            </button>
          </div>
        )}
      </div>
    )
  }

  /* ---------------- 3/6 ---------------- */
  if (sub === 3) {
    const first = p.chapters[1] ?? p.chapters[0]
    const prologue = p.chapters[0]
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
          <span>·</span>
          <span>말투 확인</span>
        </div>
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-[3px] flex-1 rounded-full ${i < 3 ? 'bg-ink' : 'bg-ink-line'}`} />
          ))}
        </div>
        <h1 className="h1">말투가 마음에 드세요?</h1>
        <p className="mt-2 text-[14px] text-ink-mute">프롤로그와 1장을 먼저 썼어요. 이 말투로 끝까지 쓸지 정해 주세요.</p>

        <div className="mt-5 space-y-3">
          {[prologue, first].filter(Boolean).map((c) => (
            <details key={c.id} className="rounded-2xl border border-ink-line bg-white p-4" open>
              <summary className="cursor-pointer list-none text-[13.5px] font-bold text-ink">
                {c.kind === 'prologue' ? '프롤로그' : 'PART 1'} · {c.title}
              </summary>
              <div className="mt-3 max-h-[260px] overflow-y-auto pr-1 scrollbar-thin">
                <Markdown text={c.body.slice(0, 1800) + (c.body.length > 1800 ? '…' : '')} />
              </div>
            </details>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { id: 'friendly' as const, label: '조금 더 편하게' },
            { id: 'expert' as const, label: '전문가처럼' },
            { id: 'workbook' as const, label: '실습형으로' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => patch({ tone: t.id })}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                p.tone === t.id ? 'border-crimson bg-crimson-soft text-crimson-deep' : 'border-ink-line bg-white text-ink-soft'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            className="btn-quiet shrink-0"
            onClick={() => {
              setDoneCount(0)
              patch({ subStep: 2 })
            }}
          >
            다시 써 보기
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              patch({ writeMode: 'all' })
              setDoneCount(p.chapters.filter((c) => c.body.trim()).length)
              patch({ subStep: 2 })
            }}
          >
            이 말투로 전부 쓰기
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 4/6 ---------------- */
  if (sub === 4) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
          <span>·</span>
          <span>원고 확인</span>
        </div>
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-[3px] flex-1 rounded-full ${i < 4 ? 'bg-ink' : 'bg-ink-line'}`} />
          ))}
        </div>

        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
          <div>
            <h1 className="h1">원고가 나왔어요</h1>
            <p className="mt-1 text-[13px] text-ink-mute">
              {p.chapters.filter((c) => c.body.trim()).length}/{p.chapters.length}장 · {totalChars.toLocaleString('ko-KR')}자
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-line bg-white">
          {p.chapters.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setOpenId(openId === c.id ? null : c.id)}
              className="flex w-full items-center justify-between gap-3 border-b border-ink-line px-4 py-3 text-left last:border-0 hover:bg-paper"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-12 shrink-0 text-[11px] font-bold text-ink-mute">
                  {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
                </span>
                <span className="truncate text-[13px] text-ink-soft">{c.title}</span>
              </span>
              <span className="shrink-0 text-[11px] text-ink-mute">{c.words ? `${c.words.toLocaleString('ko-KR')}자` : '비어 있음'}</span>
            </button>
          ))}
        </div>

        {openId && (
          <div className="mt-4 rounded-2xl border border-ink-line bg-white p-5">
            {(() => {
              const c = p.chapters.find((x) => x.id === openId)
              if (!c) return null
              return (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="h2 text-[16px]">{c.title}</h2>
                    <button type="button" className="text-[12px] font-semibold text-crimson" onClick={() => setEditId(c.id)}>
                      편집
                    </button>
                  </div>
                  <div className="max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
                    <Markdown text={c.body} />
                  </div>
                </>
              )
            })()}
          </div>
        )}

        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 1 })}>
            이전
          </button>
          <button type="button" className="btn-quiet flex-1" onClick={() => patch({ subStep: 5 })}>
            장별로 고치기
          </button>
          <button type="button" className="btn-primary flex-1" onClick={() => patch({ subStep: 6 })}>
            다음
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 5/6 ---------------- */
  if (sub === 5) {
    const chapter = p.chapters.find((c) => c.id === editId) ?? p.chapters[0]
    return (
      <div className="mx-auto w-full max-w-[760px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
          <span>·</span>
          <span>장별 편집</span>
        </div>
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-[3px] flex-1 rounded-full ${i < 5 ? 'bg-ink' : 'bg-ink-line'}`} />
          ))}
        </div>
        <h1 className="h1">직접 고칠 수 있어요</h1>
        <p className="mt-2 text-[14px] text-ink-mute">원고는 그대로 저장돼요. 마음에 걸리는 문장만 바꿔 보세요.</p>

        <div className="scrollbar-thin mt-4 flex gap-2 overflow-x-auto pb-1">
          {p.chapters.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setEditId(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold ${
                editId === c.id ? 'border-ink bg-ink text-white' : 'border-ink-line bg-white text-ink-soft'
              }`}
            >
              {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
            </button>
          ))}
        </div>

        {chapter && (
          <div className="mt-4">
            <input
              className="field mb-2 font-semibold"
              value={chapter.title}
              onChange={(e) => patch({ chapters: p.chapters.map((x) => (x.id === chapter.id ? { ...x, title: e.target.value } : x)) })}
            />
            <textarea
              className="field min-h-[420px] resize-y font-sans text-[13.5px] leading-[1.9]"
              value={chapter.body}
              onChange={(e) => {
                const body = e.target.value
                patch({ chapters: p.chapters.map((x) => (x.id === chapter.id ? { ...x, body, words: countChars(body) } : x)) })
              }}
            />
            <p className="mt-1 text-right text-[11.5px] text-ink-mute">{chapter.words.toLocaleString('ko-KR')}자</p>
          </div>
        )}

        <div className="mt-6 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 4 })}>
            이전
          </button>
          <button type="button" className="btn-primary flex-1" onClick={() => patch({ subStep: 6 })}>
            편집 마치기
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 6/6 ---------------- */
  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <span className="font-semibold text-ink-soft">4단계 원고 쓰기</span>
        <span>·</span>
        <span>마무리</span>
      </div>
      <div className="mb-4 flex gap-1.5" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[3px] flex-1 rounded-full bg-ink" />
        ))}
      </div>

      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
        <div>
          <h1 className="h1">원고가 완성됐어요</h1>
          <p className="mt-1 text-[13px] text-ink-mute">
            {p.chapters.length}장 · {totalChars.toLocaleString('ko-KR')}자 · {topic ? `‘${topic.title}’` : ''}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {[
          { n: p.chapters.length, label: '장' },
          { n: Math.round(totalChars / 500), label: '원고지 매수' },
          { n: Math.round(totalChars / 500), label: '읽는 시간(분)' },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-ink-line bg-white px-4 py-4">
            <p className="font-serif text-[24px] font-bold leading-none text-ink">{s.n}</p>
            <p className="mt-2 text-[11.5px] text-ink-mute">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-ink-line bg-white p-5">
        <p className="text-[12.5px] font-semibold text-ink-soft">다음에 할 일</p>
        <ul className="mt-2 space-y-1.5 text-[13px] text-ink-mute">
          <li>· 5단계에서 문체를 다듬고 요약 박스를 넣을 수 있어요.</li>
          <li>· 6단계에서 표지, 7단계에서 판형을 정해요.</li>
          <li>· 8단계에서 PDF로 내려받아 판매용 파일을 만들어요.</li>
        </ul>
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 5 })}>
          이전
        </button>
        <button type="button" className="btn-primary flex-1" onClick={() => goStep(5, 1)}>
          원고 다듬으러 가기
        </button>
      </div>
      <p className="mt-3 text-center text-[11.5px] text-ink-mute">
        <Badge tone="gray">자동 저장</Badge> 원고는 이 브라우저에 저장돼요.
      </p>
    </div>
  )
}
