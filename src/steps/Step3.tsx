import { useEffect, useMemo, useRef, useState } from 'react'
import { SubStepBar, Spin, Badge } from '../components/ui'
import { WebAssist } from '../components/WebAssist'
import { applyOutlineCommand, generateOutline, interviewQuestions } from '../engine/demo'
import { aiOutline, isAiReady, isWebMode, outlineTask, type AiTask } from '../engine/ai'
import { useSpeech } from '../lib/speech'
import { materialStats } from '../lib/material'
import { BOOK_SCALES, scaleDef } from '../data/scales'
import { useStore } from '../store'
import type { Chapter } from '../types'

const SKIP = [
  '자료 조사 내용과 일반론으로만 채워져요',
  '같은 분야 다른 책과 비슷해져요',
  '프롤로그가 흔한 소개 글로 시작해요',
]
const ANSWER = ['내가 겪은 장면과 말이 각 장에 들어가요', '남들이 쓸 수 없는 책이 돼요', '상세페이지·광고에 쓸 내 이야기도 생겨요']

export function Step3() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const sub = Math.min(Math.max(p.subStep, 1), 4)
  const [qi, setQi] = useState(0)
  const [building, setBuilding] = useState(false)
  const [answer, setAnswer] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [command, setCommand] = useState('')
  const [commandMsg, setCommandMsg] = useState('')
  const ranRef = useRef(false)
  const webOn = isWebMode(ai)
  const [webTask, setWebTask] = useState<AiTask<Chapter[]> | null>(null)
  const [webOpen, setWebOpen] = useState(false)

  const questions = useMemo(() => interviewQuestions(p), [p])
  const scale = scaleDef(p.bookScale)
  const speech = useSpeech((text) => setAnswer((prev) => (prev ? prev + ' ' : '') + text))

  useEffect(() => {
    if (sub !== 2) return
    if (p.interview.length !== questions.length) {
      patch({ interview: questions.map((q, i) => ({ q, a: p.interview[i]?.a ?? '' })) })
    }
  }, [sub, questions, p.interview, patch])

  useEffect(() => {
    // 구독 웹 연동 모드에서는 자동으로 만들지 않는다(프롬프트 화면에서 사용자가 누른다)
    if (sub === 3 && !webOn && !building && !ranRef.current) {
      ranRef.current = true
      build()
    }
    if (sub !== 3) ranRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub])

  async function build() {
    const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
    if (!topic) {
      toast('주제가 없어요. 1단계로 돌아가 주세요.')
      return
    }
    if (webOn) {
      setWebTask(outlineTask(p, topic))
      setWebOpen(true)
      return
    }
    setBuilding(true)
    try {
      const wanted = scaleDef(p.bookScale).chapters
      const chapters = isAiReady(ai) ? await aiOutline(p, topic, ai) : await new Promise<Chapter[]>((r) => setTimeout(() => r(generateOutline(p, topic)), 1800))
      patch({ chapters, outlineConfirmed: false })
      if (isAiReady(ai) && chapters.length !== wanted) {
        toast(`AI가 ${chapters.length}장으로 만들었어요(목표 ${wanted}장). ‘장 추가’로 채우거나 다시 만들어 주세요.`)
      }
      setTimeout(() => patch({ subStep: 4 }), 350)
    } catch (e) {
      const msg = e instanceof Error ? e.message : '목차를 만들지 못했어요.'
      toast(`${msg} 기본 엔진 결과로 채웠어요.`)
      patch({ chapters: generateOutline(p, topic), outlineConfirmed: false })
      setTimeout(() => patch({ subStep: 4 }), 350)
    } finally {
      setBuilding(false)
    }
  }

  function saveAnswer(skip = false) {
    const next = [...(p.interview.length ? p.interview : questions.map((q) => ({ q, a: '' })))]
    next[qi] = { q: next[qi].q, a: skip ? next[qi].a : answer }
    patch({ interview: next })
    setAnswer('')
    if (speech.listening) speech.stop()
    if (qi < questions.length - 1) setQi(qi + 1)
    else patch({ subStep: 3 })
  }

  function move(index: number, dir: -1 | 1) {
    const next = [...p.chapters]
    const target = next[index + dir]
    if (!target || target.kind !== 'part' || next[index].kind !== 'part') return
    ;[next[index], next[index + dir]] = [next[index + dir], next[index]]
    patch({ chapters: next, outlineConfirmed: false })
  }

  function remove(id: string) {
    patch({ chapters: p.chapters.filter((c) => c.id !== id), outlineConfirmed: false })
  }

  function applyCommand() {
    const { chapters, message } = applyOutlineCommand(p.chapters, command)
    patch({ chapters, outlineConfirmed: false })
    setCommandMsg(message)
    if (message.includes('수정할') || message.includes('적어 주시면')) return
    setCommand('')
  }

  const partCount = p.chapters.filter((c) => c.kind === 'part').length

  /* ---------------- 1/4 ---------------- */
  if (sub === 1) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-1">
          <p className="eyebrow">3단계 · 목차 설계</p>
        </div>
        <SubStepBar total={4} current={1} />
        <h1 className="h1">
          목차를 짜기 전에
          <br /> 저자 인터뷰부터
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
          질문에 하나씩 답하면 내 이야기가 들어간 목차가 나와요. 최대 8개, 모르면 넘어가도 돼요.
        </p>

        <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">책 규모</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {BOOK_SCALES.map((s) => {
            const active = scale.id === s.id
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => patch({ bookScale: s.id })}
                className={`rounded-2xl border px-3 py-3 text-left transition ${
                  active ? 'border-gold/50 bg-gold-tint/60 shadow-sm' : 'border-ink-line bg-paper-card hover:border-gold/30'
                }`}
              >
                <span className={`block text-[13.5px] font-bold ${active ? 'text-gold-deep' : 'text-ink-soft'}`}>{s.label}</span>
                <span className={`mt-0.5 block text-[11.5px] leading-snug ${active ? 'text-ink-soft' : 'text-ink-mute'}`}>
                  {s.chapters}장 · {s.pages}
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
          프롤로그·에필로그를 더해 {scale.chapters}장, PART {scale.parts}개예요. 4단계에서 장별 분량을 정하면 전체 쪽수가 정해집니다.
        </p>
        {partCount > 0 && partCount !== scale.parts && BOOK_SCALES.some((s) => s.id !== scale.id && s.parts === partCount) && (
          <p className="mt-1 text-[11.5px] leading-relaxed text-gold-deep">
            지금 목차는 다른 규모(PART {partCount}개)로 만든 것이에요. 이 규모로 다시 만들면 목차가 새로 만들어집니다.
          </p>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-ink-line bg-paper-card p-4">
            <p className="mb-3 text-[12.5px] font-bold text-ink-soft">건너뛰면</p>
            <ul className="space-y-2">
              {SKIP.map((s) => (
                <li key={s} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-mute">
                  <span className="mt-[1px] text-[12px]">✕</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-gold/25 bg-gold-tint/60 p-4">
            <p className="mb-3 text-[12.5px] font-bold text-gold-deep">답하면</p>
            <ul className="space-y-2">
              {ANSWER.map((s) => (
                <li key={s} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                  <span className="mt-[1px] text-[12px] text-gold">✓</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-4 text-[12px] text-ink-mute">말로 답해도 돼요. 모르는 질문은 넘어가도 괜찮아요.</p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(2, 1)}>
            이전
          </button>
          <button
            type="button"
            className="btn-quiet flex-1"
            onClick={() => {
              patch({ interviewSkipped: true })
              patch({ subStep: 3 })
            }}
          >
            인터뷰 없이 목차 짜기
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              setQi(0)
              patch({ subStep: 2 })
            }}
          >
            인터뷰 시작
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 2/4 ---------------- */
  if (sub === 2) {
    const q = questions[qi] ?? questions[0]
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-1">
          <p className="eyebrow">3단계 · 저자 인터뷰</p>
        </div>
        <SubStepBar total={4} current={2} />
        <div className="flex items-center justify-between">
          <h1 className="h1">질문 {qi + 1} / {questions.length}</h1>
          <span className="text-[12px] text-ink-mute">최대 8개 · 넘어가도 돼요</span>
        </div>

        <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-5">
          <p className="font-serif text-[17px] font-bold leading-relaxed text-ink">{q}</p>
          <textarea
            className="field mt-4 min-h-[130px] resize-y leading-relaxed"
            placeholder="생각나는 대로 적어 주세요. 짧아도 괜찮아요."
            value={answer || p.interview[qi]?.a || ''}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => (speech.listening ? speech.stop() : speech.start())}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                speech.listening ? 'border-gold bg-gold-soft text-gold' : 'border-ink-line bg-paper-card text-ink-soft'
              }`}
            >
              {speech.listening ? <span className="h-2 w-2 animate-pulse rounded-full bg-gold" /> : <span>🎙</span>}
              {speech.listening ? '듣고 있어요 · 멈추기' : '녹음해서 채우기'}
            </button>
            <button type="button" className="text-[12px] font-semibold text-ink-mute hover:text-ink" onClick={() => saveAnswer(true)}>
              건너뛰기
            </button>
          </div>
          {speech.error && <p className="mt-2 text-[12px] text-point">{speech.error}</p>}
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => (qi > 0 ? setQi(qi - 1) : patch({ subStep: 1 }))}>
            이전
          </button>
          <button type="button" className="btn-primary flex-1" onClick={() => saveAnswer(false)}>
            {qi < questions.length - 1 ? '다음 질문' : '인터뷰 마치고 목차 짜기'}
          </button>
        </div>
      </div>
    )
  }

  /* ---------------- 3/4 ---------------- */
  if (sub === 3) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-1">
          <p className="eyebrow">3단계 · 목차 설계</p>
        </div>
        <SubStepBar total={4} current={3} />
        {webOn ? (
          <>
            <h1 className="h1">목차 프롬프트를 만들어요</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
              구독 중인 AI 웹에 붙여넣을 지시문을 만들어 드려요. 2단계 인사이트·인터뷰 답변·첨부 자료까지 모두 들어갑니다.
            </p>
            <div className="mt-5 rounded-2xl border border-gold-line bg-gold-tint/50 px-5 py-5">
              <p className="text-[13px] font-bold text-ink">받은 답변은 목차로 바로 채워져요</p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                프롤로그 + PART {scale.parts}개 + 에필로그, 장마다 {scale.sections[0]}~{scale.sections[1]}개 절이 담긴 JSON을 받아옵니다. 앱이 그대로 목차 카드로 바꿔 줍니다.
              </p>
              <button type="button" className="btn-primary mt-4 w-full py-3 text-[13.5px]" onClick={() => build()}>
                📋 목차 프롬프트 만들기
              </button>
            </div>
            <button
              type="button"
              className="btn-quiet mt-3 w-full"
              onClick={() => {
                const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
                if (!topic) return
                patch({ chapters: generateOutline(p, topic), outlineConfirmed: false, subStep: 4 })
                toast('기본 엔진 목차로 채웠어요.')
              }}
            >
              기본 엔진 목차로 그냥 채우기
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <Spin className="mt-1.5 h-6 w-6" />
              <div>
                <h1 className="h1">목차를 설계하고 있어요</h1>
                <p className="mt-1 text-[13px] text-ink-mute">
                  {scale.label} · {scale.chapters}장 · 30초~1분쯤 걸려요
                </p>
              </div>
            </div>
            <div className="mt-6 space-y-2.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-[62px] rounded-xl" style={{ animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
          </>
        )}

        <WebAssist
          open={webOpen}
          onClose={() => setWebOpen(false)}
          task={webTask}
          jobKey="outline"
          onApply={(chapters) => {
            if (!chapters.length) return '목차를 찾지 못했어요.'
            patch({ chapters, outlineConfirmed: false })
            setWebOpen(false)
            setTimeout(() => patch({ subStep: 4 }), 350)
            const wanted = scaleDef(p.bookScale).chapters
            return chapters.length === wanted
              ? `목차 ${chapters.length}장을 채웠어요.`
              : `목차 ${chapters.length}장을 채웠어요. 목표는 ${wanted}장이에요 — ‘장 추가’로 채우거나 다시 받아 보세요.`
          }}
        />
      </div>
    )
  }

  /* ---------------- 4/4 ---------------- */
  const card = (c: Chapter, index: number) => {
    const partNo = p.chapters.slice(0, p.chapters.indexOf(c)).filter((x) => x.kind === 'part').length + 1
    return (
      <div key={c.id} className="rounded-2xl border border-ink-line bg-paper-card p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold tracking-wide text-ink-mute">
                {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${partNo}`}
              </span>
              {c.badges.map((b) => (
                <Badge key={b} tone={b === '내 경험' ? 'navy' : b === '반전' ? 'red' : b === '데이터' ? 'gold' : b === '실전' ? 'green' : 'gray'}>
                  {b}
                </Badge>
              ))}
            </div>
            {editing === c.id ? (
              <div className="mt-1.5 flex gap-2">
                <input
                  autoFocus
                  className="field py-2 text-[14px]"
                  value={c.title}
                  onChange={(e) => patch({ chapters: p.chapters.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)) })}
                  onKeyDown={(e) => e.key === 'Enter' && setEditing(null)}
                />
                <button type="button" className="btn-quiet shrink-0 px-3 py-1 text-[12px]" onClick={() => setEditing(null)}>
                  확인
                </button>
              </div>
            ) : (
              <button type="button" className="mt-1 block text-left text-[14.5px] font-bold leading-snug text-ink hover:text-gold" onClick={() => setEditing(c.id)}>
                {c.title}
              </button>
            )}
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-mute">{c.summary}</p>
            <p className="mt-1.5 text-[12px] font-semibold text-gold">→ {c.change}</p>
            {c.sections.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.sections.map((s) => (
                  <span key={s.id} className="rounded-md bg-paper px-2 py-0.5 text-[11px] text-ink-mute">
                    {s.title}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-1 text-[12px] text-ink-mute">
            {c.kind === 'part' && (
              <>
                <button type="button" className="rounded px-1.5 py-0.5 hover:bg-paper-warm hover:text-ink" onClick={() => move(index, -1)} aria-label="위로">
                  ↑
                </button>
                <button type="button" className="rounded px-1.5 py-0.5 hover:bg-paper-warm hover:text-ink" onClick={() => move(index, 1)} aria-label="아래로">
                  ↓
                </button>
              </>
            )}
            {c.kind === 'part' && (
              <button type="button" className="rounded px-1.5 py-0.5 hover:bg-gold-soft hover:text-gold" onClick={() => remove(c.id)} aria-label="삭제">
                ✕
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="mb-1 flex items-center gap-2 text-[12px] text-ink-mute">
        <span className="font-semibold text-ink-soft">3단계 목차 설계</span>
        <span>·</span>
        <span>{p.outlineConfirmed ? '확정한 목차' : '목차'}</span>
      </div>
      <SubStepBar total={4} current={4} />

      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
        <div>
          <h1 className="h1">{p.outlineConfirmed ? '이 목차로 확정했어요' : '목차 초안이 나왔어요'}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-mute">
            <span>
              총 {p.chapters.length}장 · {scale.label} · PART {partCount}개
            </span>
            <button type="button" className="text-[11.5px] font-semibold text-gold underline" onClick={() => patch({ subStep: 1 })}>
              규모 바꾸기
            </button>
          </p>
          {materialStats(p.research.attachments).count > 0 && (
            <p className="mt-1 text-[12px] text-ink-mute">
              📎 첨부한 자료 {materialStats(p.research.attachments).count}개(
              {materialStats(p.research.attachments).chars.toLocaleString('ko-KR')}자)를 근거로 목차를 만들었어요.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-4">
        <p className="text-[11px] font-semibold text-ink-mute">책 제목</p>
        <input
          className="mt-1 w-full bg-transparent font-serif text-[16px] font-bold text-ink outline-none"
          value={p.title}
          onChange={(e) => patch((prev) => ({ title: e.target.value, cover: { ...prev.cover, title: e.target.value } }))}
        />
        <p className="mt-0.5 text-[12px] text-ink-mute">{p.cover.subtitle || p.topics.find((t) => t.id === p.selectedTopicId)?.subtitle}</p>
      </div>

      <div className="mt-3 space-y-2.5">{p.chapters.map(card)}</div>
      <button
        type="button"
        onClick={() => {
          const uid = () => Math.random().toString(36).slice(2, 9)
          const epilogueAt = p.chapters.findIndex((c) => c.kind === 'epilogue')
          const insertAt = epilogueAt >= 0 ? epilogueAt : p.chapters.length
          const next = [...p.chapters]
          next.splice(insertAt, 0, {
            id: 'ch-' + uid(),
            kind: 'part',
            title: '새로운 장',
            badges: ['실전'],
            summary: '이 장에서 다룰 내용을 적어 주세요.',
            change: '이 장을 읽고 달라질 점을 적어 주세요.',
            sections: [
              { id: 'sec-' + uid(), title: '새 절' },
              { id: 'sec-' + uid(), title: '새 절 2' },
            ],
            body: '',
            words: 0,
          })
          patch({ chapters: next, outlineConfirmed: false })
        }}
        className="mt-2 w-full rounded-xl border border-dashed border-ink-line py-2.5 text-[12.5px] font-semibold text-ink-mute transition hover:border-gold/40 hover:text-gold"
      >
        ＋ 장 추가
      </button>

      <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-4">
        <p className="mb-1 text-[12.5px] font-semibold text-ink-soft">고칠 곳이 있나요</p>
        <p className="mb-2 text-[11.5px] text-ink-mute">말로 하듯 편하게 적어 주세요. 한 번에 하나만 반영돼요.</p>
        <textarea
          className="field min-h-[92px] resize-y leading-relaxed"
          placeholder={'예: 06장을 02장 다음으로 옮겨 줘\n예: 3장 삭제, 2장 제목을 ○○으로 바꿔 줘'}
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              speech.listening ? speech.stop() : speech.start()
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
              speech.listening ? 'border-gold bg-gold-soft text-gold' : 'border-ink-line bg-paper-card text-ink-soft'
            }`}
          >
            {speech.listening ? <span className="h-2 w-2 animate-pulse rounded-full bg-gold" /> : <span>🎙</span>}
            {speech.listening ? '듣고 있어요 · 멈추기' : '녹음해서 채우기'}
          </button>
          <button type="button" className="btn-quiet px-4 py-1.5 text-[12px]" onClick={applyCommand}>
            반영
          </button>
        </div>
        {commandMsg && <p className="mt-2 text-[12px] text-ink-soft">{commandMsg}</p>}
        {speech.listening && (
          <p className="mt-2 text-[11.5px] text-ink-mute">말한 내용이 위 칸에 그대로 적혀요. 다 되면 ‘반영’을 눌러 주세요.</p>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 1 })}>
          이전
        </button>
        {p.outlineConfirmed ? (
          <button type="button" className="btn-primary flex-1" onClick={() => goStep(4, 1)}>
            원고 쓰러 가기
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              if (!p.chapters.length) {
                toast('목차가 비어 있어요.')
                return
              }
              patch({ outlineConfirmed: true, cover: { ...p.cover, title: p.title || p.cover.title } })
            }}
          >
            이 목차로 확정
          </button>
        )}
      </div>
    </div>
  )
}
