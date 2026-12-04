import { useEffect, useMemo, useRef, useState } from 'react'
import { ProgressBar, Spin, Badge, Markdown } from '../components/ui'
import { FileAttach } from '../components/FileAttach'
import { WebAssist, WebJobList } from '../components/WebAssist'
import { generateBrief, writeChapter } from '../engine/demo'
import { aiBriefs, aiWriteChapter, AiError, briefsTask, chapterTask, isAiReady, isWebMode, type AiTask, type SectionProgress } from '../engine/ai'
import { effectiveAuthor, toList } from '../lib/authors'
import { countChars } from '../lib/text'
import { charsLabel, expectedVolume, scaleDef } from '../data/scales'
import { materialStats } from '../lib/material'
import { useStore } from '../store'
import type { BookProject, Chapter } from '../types'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 화면 순서: 준비(1) → 장별 개요(7) → 쓰는 중(2) → 말투 확인(3) → 원고 확인(4) → 장별 편집(5) → 마무리(6) */
const ORDER = [1, 7, 2, 3, 4, 5, 6]
function Bars({ sub }: { sub: number }) {
  const at = ORDER.indexOf(sub) + 1
  return (
    <div className="mb-4 flex gap-1.5" aria-hidden>
      {ORDER.map((_, i) => (
        <div key={i} className={`h-[3px] flex-1 rounded-full ${i < at ? 'bg-gold' : 'bg-ink-line'}`} />
      ))}
    </div>
  )
}

const chapLabel = (chapters: Chapter[], c: Chapter, i: number) =>
  c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`

export function Step4() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const sub = Math.min(Math.max(p.subStep, 1), 7)
  const [running, setRunning] = useState(false)
  const [doneCount, setDoneCount] = useState(() => p.chapters.filter((c) => c.body.trim()).length)
  const [currentIdx, setCurrentIdx] = useState(-1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(p.chapters.find((c) => c.body.trim())?.id ?? null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [section, setSection] = useState<SectionProgress | null>(null)
  const [briefing, setBriefing] = useState(false)
  const [briefFail, setBriefFail] = useState<string | null>(null)
  const webOn = isWebMode(ai)
  const [webTask, setWebTask] = useState<AiTask<Record<string, string[]>> | null>(null)
  const [webOpen, setWebOpen] = useState(false)
  /** 편집 중인 개요 원문(줄바꿈 유지). 포커스를 벗어날 때 목록으로 저장한다. */
  const [briefDraft, setBriefDraft] = useState<Record<string, string>>({})
  const stopRef = useRef(false)
  const startRef = useRef(false)

  const total = p.chapters.length
  const volume = useMemo(() => expectedVolume(p), [p])
  const scale = scaleDef(p.bookScale)
  const totalChars = useMemo(() => p.chapters.reduce((s, c) => s + c.words, 0), [p.chapters])
  const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]

  useEffect(() => {
    return () => {
      stopRef.current = true
    }
  }, [])

  useEffect(() => {
    if (sub === 2 && !webOn && !startRef.current) {
      startRef.current = true
      runWriting(p.writeMode === 'one' ? 2 : p.chapters.length)
    }
    if (sub !== 2) startRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub])

  const aiOn = isAiReady(ai)

  /** 한 장을 쓴다. AI가 실패하면 본문을 바꾸지 않고 error만 남긴다(자동 대체 없음). */
  async function writeOne(ch: Chapter, i: number, proj: BookProject = p): Promise<Partial<Chapter>> {
    if (!aiOn) {
      const body = writeChapter(proj, ch, i)
      return { body, words: countChars(body), gen: 'demo', error: undefined, truncated: false }
    }
    try {
      const r = await aiWriteChapter(proj, ch, ai, setSection)
      setSection(null)
      return { body: r.text, words: countChars(r.text), gen: 'ai', error: undefined, truncated: r.truncated }
    } catch (e) {
      setSection(null)
      return { error: e instanceof Error ? e.message : 'AI가 이 장을 쓰지 못했어요.' }
    }
  }

  function applyDelta(id: string, delta: Partial<Chapter>) {
    patch((prev) => ({ chapters: prev.chapters.map((c) => (c.id === id ? { ...c, ...delta } : c)) }))
  }

  async function runWriting(limit: number) {
    setRunning(true)
    stopRef.current = false
    let count = 0
    let failed = 0
    let cut = 0
    const next = [...p.chapters]
    for (let i = 0; i < Math.min(limit, next.length); i++) {
      if (stopRef.current) break
      setCurrentIdx(i)
      await sleep(aiOn ? 200 : 620)
      const delta = await writeOne(next[i], i, { ...p, chapters: next }) // 방금 쓴 앞 장들을 반영(앞 장 요약)
      if (stopRef.current) break
      next[i] = { ...next[i], ...delta }
      if (delta.error) failed++
      else {
        count++
        if (delta.truncated) cut++
      }
      setDoneCount(count)
      applyDelta(next[i].id, delta)
    }
    setCurrentIdx(-1)
    setRunning(false)
    startRef.current = false
    if (failed) toast(`${failed}개 장을 AI가 쓰지 못했어요. ‘다시 쓰기’로 다시 시도해 주세요.`)
    else if (cut) toast(`${cut}개 장의 끝이 출력 한도에서 잘렸을 수 있어요. 확인 후 다시 쓰기를 눌러 주세요.`)
    if (p.writeMode === 'one' && !failed) patch({ subStep: 3 })
    else patch({ subStep: 4 })
  }

  async function retryChapter(id: string) {
    const i = p.chapters.findIndex((c) => c.id === id)
    if (i < 0 || busyId) return
    setBusyId(id)
    const delta = await writeOne(p.chapters[i], i)
    applyDelta(id, delta)
    setBusyId(null)
    if (delta.error) toast(delta.error)
    return !delta.error
  }

  async function retryAllFailed() {
    const ids = p.chapters.filter((c) => c.error).map((c) => c.id)
    for (const id of ids) {
      const i = p.chapters.findIndex((c) => c.id === id)
      setBusyId(id)
      const delta = await writeOne(p.chapters[i], i)
      applyDelta(id, delta)
    }
    setBusyId(null)
  }

  /** 사용자가 고를 때만: 기본 엔진 문장으로 채우고 '예시 문장'으로 표시 */
  function fallbackChapter(id: string) {
    const i = p.chapters.findIndex((c) => c.id === id)
    if (i < 0) return
    const body = writeChapter(p, p.chapters[i], i)
    applyDelta(id, { body, words: countChars(body), gen: 'fallback', error: undefined, truncated: false })
    toast('기본 엔진 예시 문장으로 채웠어요. 판매 전에 꼭 고쳐 써 주세요.')
  }

  const failedChapters = p.chapters.filter((c) => c.error)

  /* ---------- 장별 개요 ---------- */
  const writeLimit = p.writeMode === 'one' ? Math.min(2, total) : total
  const needBrief = p.chapters.slice(0, writeLimit)
  const allConfirmed = needBrief.length > 0 && needBrief.every((c) => c.briefConfirmed && (c.brief?.length ?? 0) > 0)

  /** 확정하지 않은 장만 개요를 만든다. AI가 실패하면 자동으로 채우지 않고 고르게 한다. */
  async function makeBriefs(useDemo = false) {
    if (briefing) return
    const targets = p.chapters.filter((c) => !c.briefConfirmed)
    if (!targets.length) return
    if (webOn && !useDemo) {
      setWebTask(briefsTask(p, targets))
      setWebOpen(true)
      return
    }
    setBriefing(true)
    setBriefFail(null)
    try {
      let map: Record<string, string[]> = {}
      if (aiOn && !useDemo) map = await aiBriefs(p, targets, ai)
      else {
        await sleep(500)
        p.chapters.forEach((c, i) => {
          if (!c.briefConfirmed) map[c.id] = generateBrief(p, c, i)
        })
      }
      const missing = targets.filter((c) => !map[c.id]?.length).length
      patch((prev) => ({ chapters: prev.chapters.map((c) => (map[c.id]?.length && !c.briefConfirmed ? { ...c, brief: map[c.id] } : c)) }))
      if (missing) setBriefFail(`${missing}개 장의 개요를 받지 못했어요. 다시 만들거나 직접 적어 주세요.`)
    } catch (e) {
      setBriefFail(e instanceof Error ? e.message : '개요를 만들지 못했어요.')
    } finally {
      setBriefing(false)
    }
  }

  function commitBrief(id: string) {
    const text = briefDraft[id]
    if (text === undefined) return
    applyDelta(id, { brief: toList(text), briefConfirmed: false })
    setBriefDraft((d) => {
      const n = { ...d }
      delete n[id]
      return n
    })
  }

  useEffect(() => {
    // 개요 화면에 처음 들어왔고 개요가 하나도 없으면 바로 만든다
    // (구독 웹 연동 모드에서는 사용자가 버튼을 누를 때 만든다)
    if (sub === 7 && !webOn && !p.chapters.some((c) => c.brief?.length) && !briefing) makeBriefs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub])

  const author = effectiveAuthor(p)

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
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>쓰기 전 준비</span>
        </div>
        <Bars sub={1} />

        <h1 className="h1">초고 집필을 시작해요</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
          {webOn ? '구독 웹 연동 모드예요. 장별 개요를 먼저 확정한 뒤, 장마다 프롬프트를 복사해 본문을 받아 넣습니다.' : '먼저 한 장만 써 보고 말투를 확인할 수도 있어요.'}
        </p>

        {!webOn && (
          <>
            <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-1.5">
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
                      className={`rounded-xl px-3 py-3 text-center transition ${active ? 'bg-gold-soft ring-1 ring-gold/30' : 'hover:bg-paper'}`}
                    >
                      <span className={`block text-[14px] font-bold ${active ? 'text-gold-deep' : 'text-ink-mute'}`}>{m.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <p className="mt-2 text-[11.5px] text-ink-mute">
              {p.writeMode === 'one' ? '프롤로그와 1장만 먼저 써요 · 3~5분' : `프롤로그부터 마지막 장까지 써요 · 장당 1~2분`}
            </p>
          </>
        )}

        <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">장별 목표 분량</p>
        <div className="grid grid-cols-5 gap-1.5 rounded-2xl border border-ink-line bg-paper-card p-1.5">
          {([4000, 5000, 6000, 8000, 10000] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => patch({ targetChars: n })}
              className={`rounded-xl px-1 py-2.5 text-center transition ${p.targetChars === n ? 'bg-paper-warm shadow-sm' : 'hover:bg-paper'}`}
            >
              <span className={`block text-[11.5px] font-bold sm:text-[13.5px] ${p.targetChars === n ? 'text-ink' : 'text-ink-mute'}`}>
                {n.toLocaleString('ko-KR')}자
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-xl bg-paper-warm px-3.5 py-2.5 text-[12px] leading-relaxed text-ink-mute">
          <span className="font-semibold text-ink-soft">예상 전체 분량</span>
          <span>
            {scale.label} {volume.chapters}장 · {charsLabel(volume.chars)} · 약 {volume.pages.toLocaleString('ko-KR')}쪽 안팎
          </span>
        </p>
        <p className="mt-2 text-[11.5px] text-ink-mute">
          {webOn
            ? '프롬프트에 장별 목표 분량이 함께 적혀 나갑니다. 웹에서 받은 글이 더 길거나 짧아도 그대로 들어가요.'
            : aiOn
              ? '절마다 나눠 써서 이어 붙여요. 8,000자·10,000자는 한 장을 여러 조각으로 나눠 받아요.'
              : '기본 엔진은 예시 문장이라 목표 분량보다 짧게 나와요. 긴 책은 AI 모드로 쓰세요.'}
        </p>

        <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">저자 프로필</p>
        {author ? (
          <div className="rounded-2xl border border-ink-line bg-paper-card px-5 py-4 text-[12.5px] leading-relaxed text-ink-soft">
            <b className="text-ink">{author.name || '이름 없음'}</b> · 대표 문장 {author.signatureSentences.length}개
            {author.avoidPhrases.length > 0 && ` · 피할 표현 ${author.avoidPhrases.length}개`}
            {author.signatureSentences.length < 3 && (
              <p className="mt-1 text-[12px] text-[#8a6520]">대표 문장이 3개보다 적어요. ‘내 저자 프로필’에서 채우면 말투가 더 닮아요.</p>
            )}
            <p className="mt-1 text-[11.5px] text-ink-mute">AI가 쓰는 모든 글에 이 프로필이 함께 전달돼요.</p>
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-ink-line bg-paper-card px-5 py-4 text-[12.5px] leading-relaxed text-ink-mute">
            아직 저자 프로필이 없어요. 왼쪽 메뉴 ‘내 저자 프로필’에서 어조·대표 문장을 적어 두면 ‘내 책처럼’ 써요. 없어도 진행할 수 있어요.
          </p>
        )}

        {materialStats(p.research.attachments).count > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-paper-warm px-4 py-3 text-[12px] leading-relaxed text-ink-mute">
            <span aria-hidden>📎</span>
            <span>
              2단계에서 첨부한 자료 {materialStats(p.research.attachments).count}개(
              {materialStats(p.research.attachments).chars.toLocaleString('ko-KR')}자)가 이 책의 초고에 참고자료로 함께 전달돼요.
            </span>
          </p>
        )}

        <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">내 말투로 쓰고 싶다면</p>        <details className="group rounded-2xl border border-dashed border-ink-line bg-paper-card px-5 py-4">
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
          <p className="mt-1 text-[11.5px] text-ink-mute">{countChars(p.voiceSample).toLocaleString('ko-KR')}자 · 기본 엔진에서는 참고만 하고 기본 말투로 씁니다</p>
        </details>

        <p className="mb-2 mt-3 text-[13px] font-semibold text-ink-soft">이미 써 둔 원고가 있다면</p>
        <details className="rounded-2xl border border-dashed border-ink-line bg-paper-card px-5 py-4">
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
          <p className="mt-1 text-[11.5px] text-ink-mute">{countChars(p.ownManuscript).toLocaleString('ko-KR')}자</p>
          <div className="mt-3">
            <FileAttach
              files={p.manuscriptFiles}
              onChange={(next) => patch({ manuscriptFiles: next })}
              compact
              title="원고 파일 첨부"
              hint="내가 쓴 원고·메모 파일을 그대로 · PDF · 한글 · 워드 · 엑셀 · 텍스트"
            />
            {materialStats(p.manuscriptFiles).count > 0 && (
              <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
                원고 파일에서 뽑은 글은 장을 나눌 때 함께 쓰고, AI가 쓰는 초고에도 참고자료로 전달해요.
              </p>
            )}
          </div>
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
              patch({ subStep: 7 })
            }}
          >
            장별 개요 만들기
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 장별 개요 ---------------- */
  if (sub === 7) {
    return (
      <div className="mx-auto w-full max-w-[760px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => patch({ subStep: 1 })} aria-label="이전">
            ‹
          </button>
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>장별 개요</span>
        </div>
        <Bars sub={7} />
        <h1 className="h1">장별 개요부터 확정해요</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
          장별로 {scale.id === 'practical' ? '6~8' : '8~10'}개 불릿이에요. 고치고 ‘확정’하면 그 개요대로 본문을 써요. 개요를 먼저 정하면 원고 밀도가 올라가요.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" disabled={briefing} onClick={() => makeBriefs()}>
            {briefing ? (
              <>
                <Spin className="h-4 w-4" /> 개요 만드는 중
              </>
            ) : webOn ? (
              '📋 확정 안 한 장 개요 프롬프트 만들기'
            ) : (
              '확정 안 한 장 개요 다시 만들기'
            )}
          </button>
          <button
            type="button"
            className="btn-quiet"
            disabled={briefing}
            onClick={() => patch((prev) => ({ chapters: prev.chapters.map((c) => (c.brief?.length ? { ...c, briefConfirmed: true } : c)) }))}
          >
            모두 확정
          </button>
        </div>

        {briefFail && !briefing && (
          <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft/40 p-4">
            <p className="text-[13px] font-bold text-gold-deep">개요를 다 만들지 못했어요</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">{briefFail}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => makeBriefs()}>
                다시 시도
              </button>
              {aiOn && (
                <button type="button" className="btn-ghost" onClick={() => makeBriefs(true)}>
                  기본 엔진 예시 개요로 채우기
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mt-5 space-y-3">
          {p.chapters.map((c, i) => {
            const n = c.brief?.length ?? 0
            return (
              <div key={c.id} className={`rounded-2xl border bg-paper-card p-4 ${c.briefConfirmed ? 'border-leaf/40' : 'border-ink-line'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13.5px] font-bold text-ink">
                    <span className="mr-2 text-[11px] text-ink-mute">{chapLabel(p.chapters, c, i)}</span>
                    {c.title}
                  </p>
                  <span className="flex items-center gap-1.5">
                    <Badge tone={n >= 6 ? 'green' : 'gold'}>불릿 {n}개</Badge>
                    <button
                      type="button"
                      disabled={!n}
                      onClick={() => applyDelta(c.id, { briefConfirmed: !c.briefConfirmed })}
                      className={`rounded-full px-3 py-1 text-[12px] font-semibold disabled:opacity-40 ${c.briefConfirmed ? 'bg-leaf text-white' : 'bg-paper-warm text-ink-soft'}`}
                    >
                      {c.briefConfirmed ? '✓ 확정됨' : '확정'}
                    </button>
                  </span>
                </div>
                <textarea
                  className="field mt-2.5 min-h-[150px] resize-y text-[13px] leading-[1.8]"
                  placeholder={briefing ? '개요를 만들고 있어요…' : '한 줄에 불릿 하나씩 적어 주세요.'}
                  value={briefDraft[c.id] ?? (c.brief ?? []).join('\n')}
                  onChange={(e) => setBriefDraft((d) => ({ ...d, [c.id]: e.target.value }))}
                  onBlur={() => commitBrief(c.id)}
                />
              </div>
            )
          })}
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 1 })}>
            이전
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            disabled={!allConfirmed || briefing}
            onClick={() => {
              setDoneCount(0)
              patch({ subStep: 2 })
            }}
          >
            {allConfirmed ? '확정한 개요로 본문 쓰기' : `개요를 확정해 주세요 (${needBrief.filter((c) => c.briefConfirmed).length}/${needBrief.length})`}
          </button>
        </div>

        <WebAssist
          open={webOpen}
          onClose={() => setWebOpen(false)}
          task={webTask}
          jobKey="briefs"
          onApply={(map) => {
            const ids = Object.keys(map)
            if (!ids.length) return '개요를 찾지 못했어요.'
            patch((prev) => ({
              chapters: prev.chapters.map((c) => (map[c.id]?.length ? { ...c, brief: map[c.id], briefConfirmed: true } : c)),
            }))
            setWebOpen(false)
            return `${ids.length}장의 개요를 채우고 확정 표시했어요. 고칠 장은 아래 칸에서 고친 뒤 ‘확정’을 다시 눌러 주세요.`
          }}
        />
      </div>
    )
  }

  /* ---------------- 2/6 (구독 웹 연동: 장별로 받아 넣기) ---------------- */
  if (sub === 2 && webOn) {
    const written = p.chapters.filter((c) => c.body.trim()).length
    const jobs = p.chapters.map((c, i) => ({
      id: c.id,
      label: chapLabel(p.chapters, c, i),
      title: c.title,
      task: chapterTask(p, c),
      done: c.body.trim() ? `${c.words.toLocaleString('ko-KR')}자` : undefined,
      onApply: (body: string) => {
        const chars = countChars(body)
        if (chars < 200) {
          throw new AiError(
            `붙여넣은 글이 너무 짧아요(${chars.toLocaleString('ko-KR')}자). AI가 “요청을 이해하지 못했습니다” 같은 답을 보낸 것은 아닌지 확인하고, 본문 전체를 다시 붙여넣어 주세요.`,
          )
        }
        applyDelta(c.id, { body, words: chars, gen: 'ai' as const, error: undefined, truncated: false })
        return '본문을 넣었어요. 다음 장으로 이어가세요.'
      },
    }))
    return (
      <div className="mx-auto w-full max-w-[760px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>웹에서 장별로 받기</span>
        </div>
        <Bars sub={2} />

        <h1 className="h1">장마다 프롬프트를 복사해 받아 넣어요</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
          구독 웹 연동 모드예요. 장 하나에 프롬프트 한 번 · 붙여넣기 한 번이면 본문이 들어갑니다. 장별 개요와 앞 장 요약이 함께 들어가서 같은 이야기가 반복되지 않아요.
        </p>
        <div className="mt-4">
          <ProgressBar value={written} total={p.chapters.length} />
          <p className="mt-1.5 text-[11.5px] text-ink-mute">
            {written}/{p.chapters.length}장 반영됨
          </p>
        </div>

        <div className="mt-4">
          <WebJobList
            jobs={jobs}
            intro="남은 장부터 하나씩 하면 돼요. 적용하면 다음 장 버튼이 나옵니다."
            footer={
              <div className="flex items-center gap-3">
                <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 7 })}>
                  개요로
                </button>
                <button type="button" className="btn-primary flex-1" onClick={() => patch({ subStep: 4 })} disabled={!written}>
                  쓴 원고 보기
                </button>
              </div>
            }
          />
        </div>
      </div>
    )
  }

  /* ---------------- 2/6 ---------------- */
  if (sub === 2) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>쓰는 중</span>
        </div>
        <Bars sub={2} />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Spin className="mt-1.5 h-6 w-6" />
            <div>
              <h1 className="h1">초고를 쓰는 중이에요</h1>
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

        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-line bg-paper-card">
          {p.chapters.map((c, i) => {
            const status = currentIdx === i && running ? 'writing' : c.error ? 'failed' : c.body.trim() ? 'done' : 'queued'
            const label = status === 'done' ? '완료' : status === 'writing' ? '쓰는 중' : status === 'failed' ? '실패' : '기다리는 중'
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 border-b border-ink-line px-4 py-3 last:border-0">
                <div className="flex min-w-0 items-center gap-2.5">
                  {status === 'done' ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-leaf text-[10px] text-white">✓</span>
                  ) : status === 'writing' ? (
                    <Spin className="h-4 w-4" />
                  ) : status === 'failed' ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gold text-[10px] text-white">!</span>
                  ) : (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-ink-line text-[9px] text-ink-mute">•</span>
                  )}
                  <span className="truncate text-[13px] text-ink-soft">
                    {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
                    <span className="ml-2 text-ink-mute">{c.title}</span>
                    {status === 'writing' && section && section.total > 1 && (
                      <span className="ml-2 text-[11px] text-gold">
                        절 {section.index + 1}/{section.total} · {section.title}
                      </span>
                    )}
                  </span>
                </div>
                <span className={`shrink-0 text-[11.5px] ${status === 'done' ? 'text-leaf' : status === 'writing' || status === 'failed' ? 'text-gold' : 'text-ink-mute'}`}>{label}</span>
              </div>
            )
          })}
        </div>

        {!running && (doneCount > 0 || failedChapters.length > 0) && (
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
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>말투 확인</span>
        </div>
        <Bars sub={3} />
        <h1 className="h1">이 문장 톤으로 갈까요?</h1>
        <p className="mt-2 text-[14px] text-ink-mute">프롤로그와 1장을 먼저 썼어요. 이 말투로 끝까지 쓸지 정해 주세요.</p>

        <div className="mt-5 space-y-3">
          {[prologue, first].filter(Boolean).map((c) => (
            <details key={c.id} className="rounded-2xl border border-ink-line bg-paper-card p-4" open>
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
                p.tone === t.id ? 'border-gold bg-gold-soft text-gold-deep' : 'border-ink-line bg-paper-card text-ink-soft'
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
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>원고 확인</span>
        </div>
        <Bars sub={4} />

        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
          <div>
            <h1 className="h1">초고가 나왔어요</h1>
            <p className="mt-1 text-[13px] text-ink-mute">
              {p.chapters.filter((c) => c.body.trim()).length}/{p.chapters.length}장 · {totalChars.toLocaleString('ko-KR')}자
            </p>
          </div>
        </div>

        {failedChapters.length > 0 && (
          <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft/40 p-4">
            <p className="text-[13px] font-bold text-gold-deep">{failedChapters.length}개 장을 AI가 쓰지 못했어요</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">
              {failedChapters[0].error} 다른 문장을 자동으로 넣지 않았어요. 다시 쓰거나, 원하면 장마다 ‘기본 엔진으로 대체’를 눌러 예시 문장으로 채울 수 있어요.
            </p>
            <button type="button" className="btn-primary mt-3 w-full sm:w-auto" disabled={!!busyId} onClick={retryAllFailed}>
              {busyId ? '다시 쓰는 중…' : '실패한 장 모두 다시 쓰기'}
            </button>
          </div>
        )}

        {webOn && p.chapters.some((c) => !c.body.trim()) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gold-line bg-gold-tint/50 px-4 py-3">
            <p className="text-[12.5px] leading-relaxed text-ink-soft">
              아직 비어 있는 장이 {p.chapters.filter((c) => !c.body.trim()).length}개 있어요. 웹에서 받아 넣으면 여기에 바로 보입니다.
            </p>
            <button type="button" className="btn-primary shrink-0 py-2 text-[12.5px]" onClick={() => patch({ subStep: 2 })}>
              빈 장 웹에서 받기
            </button>
          </div>
        )}

        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-line bg-paper-card">
          {p.chapters.map((c, i) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-ink-line px-4 py-3 last:border-0 hover:bg-paper">
              <button type="button" onClick={() => setOpenId(openId === c.id ? null : c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className="w-12 shrink-0 text-[11px] font-bold text-ink-mute">
                  {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
                </span>
                <span className="truncate text-[13px] text-ink-soft">{c.title}</span>
              </button>
              <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                {busyId === c.id ? (
                  <>
                    <Spin className="h-4 w-4" />
                    <span className="text-[11px] text-gold">쓰는 중</span>
                  </>
                ) : c.error ? (
                  <>
                    <Badge tone="red">실패</Badge>
                    <button type="button" className="text-[11.5px] font-semibold text-gold disabled:opacity-40" disabled={!!busyId} onClick={() => retryChapter(c.id)}>
                      다시 쓰기
                    </button>
                    <button type="button" className="text-[11.5px] text-ink-mute underline disabled:opacity-40" disabled={!!busyId} onClick={() => fallbackChapter(c.id)}>
                      기본 엔진으로 대체
                    </button>
                  </>
                ) : (
                  <>
                    {c.gen === 'fallback' && <Badge tone="gold">예시 문장</Badge>}
                    {c.truncated && (
                      <>
                        <Badge tone="gold">끝이 잘렸을 수 있음</Badge>
                        <button type="button" className="text-[11.5px] font-semibold text-gold disabled:opacity-40" disabled={!!busyId} onClick={() => retryChapter(c.id)}>
                          다시 쓰기
                        </button>
                      </>
                    )}
                    <span className="text-[11px] text-ink-mute">{c.words ? `${c.words.toLocaleString('ko-KR')}자` : '비어 있음'}</span>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>

        {openId && (
          <div className="mt-4 rounded-2xl border border-ink-line bg-paper-card p-5">
            {(() => {
              const c = p.chapters.find((x) => x.id === openId)
              if (!c) return null
              return (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="h2 text-[16px]">{c.title}</h2>
                    <button type="button" className="text-[12px] font-semibold text-gold" onClick={() => setEditId(c.id)}>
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
          <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
          <span>·</span>
          <span>장별 편집</span>
        </div>
        <Bars sub={5} />
        <h1 className="h1">장별로 직접 손보세요</h1>
        <p className="mt-2 text-[14px] text-ink-mute">원고는 그대로 저장돼요. 마음에 걸리는 문장만 바꿔 보세요.</p>

        <div className="scrollbar-thin mt-4 flex gap-2 overflow-x-auto pb-1">
          {p.chapters.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setEditId(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold ${
                editId === c.id ? 'border-navy bg-navy text-paper' : 'border-ink-line bg-paper-card text-ink-soft'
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
        <span className="font-semibold text-ink-soft">4단계 초고 집필</span>
        <span>·</span>
        <span>마무리</span>
      </div>
      <Bars sub={6} />

      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
        <div>
          <h1 className="h1">초고를 마쳤어요</h1>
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
          <div key={s.label} className="rounded-2xl border border-ink-line bg-paper-card px-4 py-4">
            <p className="font-serif text-[24px] font-bold leading-none text-ink">{s.n}</p>
            <p className="mt-2 text-[11.5px] text-ink-mute">{s.label}</p>
          </div>
        ))}
      </div>

      {(failedChapters.length > 0 || p.chapters.some((c) => c.gen === 'fallback')) && (
        <p className="mt-4 rounded-xl border border-gold/30 bg-gold-soft/40 px-4 py-3 text-[12px] leading-relaxed text-gold-deep">
          {failedChapters.length > 0 && `아직 ${failedChapters.length}개 장이 실패 상태예요. `}
          {p.chapters.some((c) => c.gen === 'fallback') && '‘예시 문장’으로 채운 장이 있어요. 판매 전에 꼭 직접 고쳐 써 주세요.'}
        </p>
      )}

      <div className="mt-4 rounded-2xl border border-ink-line bg-paper-card p-5">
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
