import { useState } from 'react'
import { Spin, Toggle, Markdown, Badge, ProgressBar } from '../components/ui'
import { WebJobList } from '../components/WebAssist'
import { polishChapters, generateOutline } from '../engine/demo'
import { aiPolishChapter, AiError, isAiReady, isWebMode, polishTask } from '../engine/ai'
import { countChars } from '../lib/text'
import { useStore } from '../store'
import { StyleCheck } from '../components/StyleCheck'
import { LegalCheck } from '../components/LegalCheck'

const TONES = [
  { id: 'friendly' as const, label: '친근한 대화체', sample: '이건 정말 많이들 물어보세요. 저도 그랬고요.' },
  { id: 'expert' as const, label: '전문가 신뢰체', sample: '이 문제의 원인은 의지가 아니라 기준의 부재입니다.' },
  { id: 'workbook' as const, label: '실전 워크북체', sample: '① 오늘 할 일을 세 개만 적습니다. ② 20분 타이머를 켭니다.' },
]

export function Step5() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const [working, setWorking] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; title: string } | null>(null)
  /** 장 id → 실패 이유. 실패한 장은 원문을 그대로 둔다. */
  const [failed, setFailed] = useState<Record<string, string>>({})
  const [previewId, setPreviewId] = useState<string>(p.chapters[1]?.id ?? p.chapters[0]?.id ?? '')
  const webOn = isWebMode(ai)
  const [webListOpen, setWebListOpen] = useState(false)
  /** 구독 웹 연동에서 다듬은 장 (장 id → 적용 문구) */
  const [webDone, setWebDone] = useState<Record<string, string>>({})
  const after = p.chapters.reduce((s, c) => s + c.words, 0)
  const preview = p.chapters.find((c) => c.id === previewId) ?? p.chapters[0]

  /**
   * AI 모드: 장마다 따로 호출한다(원고 전체를 한 번에 보내지 않음).
   * 실패·잘림·분량 급감은 적용하지 않고 원문을 지킨 뒤 '실패한 장만 다시' 할 수 있게 남긴다.
   */
  async function apply(onlyIds?: string[]) {
    if (working) return
    if (webOn) {
      setWebListOpen(true)
      return
    }
    setWorking(true)
    try {
      if (!isAiReady(ai)) {
        await new Promise((r) => setTimeout(r, 1200))
        patch({ chapters: polishChapters(p), polish: { ...p.polish, appliedAt: Date.now() } })
        toast('원고를 다듬었어요.')
        return
      }
      const targets = p.chapters.filter((c) => c.body.trim() && !c.error && (!onlyIds || onlyIds.includes(c.id)))
      const nextFailed: Record<string, string> = onlyIds ? { ...failed } : {}
      let ok = 0
      for (let i = 0; i < targets.length; i++) {
        const ch = targets[i]
        setProgress({ done: i, total: targets.length, title: ch.title })
        try {
          const r = await aiPolishChapter(p, ch, ai)
          const before = countChars(ch.body)
          const afterChars = countChars(r.text)
          if (r.truncated) nextFailed[ch.id] = '응답이 출력 한도에서 잘려 적용하지 않았어요.'
          else if (afterChars < before * 0.5) nextFailed[ch.id] = `분량이 크게 줄어(${before.toLocaleString('ko-KR')}→${afterChars.toLocaleString('ko-KR')}자) 적용하지 않았어요.`
          else {
            delete nextFailed[ch.id]
            ok++
            patch((prev) => ({ chapters: prev.chapters.map((c) => (c.id === ch.id ? { ...c, body: r.text, words: afterChars } : c)) }))
          }
        } catch (e) {
          nextFailed[ch.id] = e instanceof Error ? e.message : '다듬지 못했어요.'
        }
        setFailed({ ...nextFailed })
      }
      setProgress({ done: targets.length, total: targets.length, title: '' })
      if (ok) patch({ polish: { ...p.polish, appliedAt: Date.now() } })
      const nFail = Object.keys(nextFailed).length
      toast(nFail ? `${ok}개 장을 다듬었고, ${nFail}개 장은 원문 그대로 두었어요.` : `${ok}개 장을 모두 다듬었어요.`)
    } finally {
      setWorking(false)
      setProgress(null)
    }
  }

  const failedList = p.chapters.filter((c) => failed[c.id])

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(4, 6)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">5단계 퇴고·문체</span>
      </div>

      <h1 className="h1">문체를 정하고 퇴고해요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        같은 내용도 문체에 따라 신뢰가 달라집니다. 읽을 사람을 떠올리며 고르세요.
      </p>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
        {TONES.map((t) => {
          const active = p.tone === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => patch({ tone: t.id })}
              className={`rounded-2xl border px-4 py-4 text-left transition ${
                active ? 'border-gold bg-gold-tint/50 ring-1 ring-gold/20' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
              }`}
            >
              <span className="block text-[13.5px] font-bold text-ink">{t.label}</span>
              <span className="mt-2 block text-[12px] leading-relaxed text-ink-mute">“{t.sample}”</span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 space-y-2.5">
        <Toggle
          checked={p.polish.readability}
          onChange={(v) => patch({ polish: { ...p.polish, readability: v } })}
          title="가독성 다듬기"
          desc="긴 문장을 끊고 문단을 짧게 나눠요"
        />
        <Toggle
          checked={p.polish.summaryBox}
          onChange={(v) => patch({ polish: { ...p.polish, summaryBox: v } })}
          title="요약 박스 삽입"
          desc="각 장 끝에 세 줄 요약을 붙여요"
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={() => apply()} disabled={working}>
          {working ? (
            <>
              <Spin className="h-4 w-4 border-white/40 border-t-white" />
              다듬는 중이에요
            </>
          ) : webOn ? (
            '📋 웹에서 장별로 다듬기'
          ) : (
            '다듬기 적용'
          )}
        </button>
        {p.polish.appliedAt && (
          <span className="text-[12px] text-ink-mute">
            마지막 적용 {new Date(p.polish.appliedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} · {after.toLocaleString('ko-KR')}자
          </span>
        )}
      </div>

      {webOn && (
        <div className="mt-4">
          <p className="text-[12px] leading-relaxed text-ink-mute">
            구독 웹 연동 모드예요. 장마다 프롬프트를 복사해 다듬은 본문을 받아 넣습니다. 원본은 ‘프롬프트 미리보기’ 안에 들어 있어서, 마음에 안 들면 4단계에서 다시 고치면 돼요.
          </p>
          {webListOpen ? (
            <div className="mt-3">
              <WebJobList
                jobs={p.chapters
                  .filter((c) => c.body.trim())
                  .map((c, i) => ({
                    id: c.id,
                    label: c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${i + 1}`,
                    title: c.title,
                    task: polishTask(p, c),
                    done: webDone[c.id],
                    onApply: (body: string) => {
                      const before = countChars(c.body)
                      const afterChars = countChars(body)
                      if (afterChars < 200) {
                        throw new AiError(
                          `붙여넣은 글이 너무 짧아요(${afterChars.toLocaleString('ko-KR')}자). AI 답변 전체를 복사했는지 확인하고 다시 붙여넣어 주세요.`,
                        )
                      }
                      patch((prev) => ({
                        chapters: prev.chapters.map((x) => (x.id === c.id ? { ...x, body, words: afterChars } : x)),
                        polish: { ...prev.polish, appliedAt: Date.now() },
                      }))
                      const note = `${afterChars.toLocaleString('ko-KR')}자로 다듬었어요.`
                      setWebDone((d) => ({ ...d, [c.id]: note }))
                      return afterChars < before * 0.5 ? `${note} 분량이 절반보다 많이 줄었으니 한 번 확인해 보세요.` : note
                    },
                  }))}
                intro="다듬을 장이 없으면 4단계에서 초고를 먼저 써 주세요."
              />
              <button type="button" className="btn-quiet mt-3 w-full" onClick={() => setWebListOpen(false)}>
                목록 접기
              </button>
            </div>
          ) : (
            <button type="button" className="btn-ghost mt-2 w-full" onClick={() => setWebListOpen(true)} disabled={!p.chapters.some((c) => c.body.trim())}>
              장별 다듬기 목록 펼치기
            </button>
          )}
        </div>
      )}

      {progress && (
        <div className="mt-4 rounded-2xl border border-ink-line bg-paper-card p-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-[12px] text-ink-mute">
            <span className="truncate">{progress.title ? `‘${progress.title}’ 다듬는 중` : '마무리 중'}</span>
            <span className="shrink-0 font-semibold text-ink">
              {progress.done}/{progress.total}장
            </span>
          </div>
          <ProgressBar value={progress.done} total={progress.total} />
        </div>
      )}

      {failedList.length > 0 && !working && (
        <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft/40 p-4">
          <p className="text-[13px] font-bold text-gold-deep">{failedList.length}개 장은 원문 그대로 두었어요</p>
          <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-ink-mute">
            {failedList.map((c) => (
              <li key={c.id}>
                · <b className="text-ink-soft">{c.title}</b> — {failed[c.id]}
              </li>
            ))}
          </ul>
          <button type="button" className="btn-primary mt-3 w-full sm:w-auto" onClick={() => apply(failedList.map((c) => c.id))}>
            실패한 장만 다시 다듬기
          </button>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-ink-line bg-paper-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] font-semibold text-ink-soft">미리 보기</p>
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto">
            {p.chapters.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPreviewId(c.id)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                  previewId === c.id ? 'bg-navy text-paper' : 'bg-paper-warm text-ink-mute'
                }`}
              >
                {c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[460px] overflow-y-auto pr-1 scrollbar-thin">
          {preview ? <Markdown text={preview.body} /> : <p className="text-[13px] text-ink-mute">원고가 아직 없어요.</p>}
        </div>
      </div>

      <StyleCheck />
      <LegalCheck />

      {!p.chapters.some((c) => c.body.trim()) && (
        <button
          type="button"
          className="btn-quiet mt-3 w-full"
          onClick={() => {
            const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
            if (topic) patch({ chapters: generateOutline(p, topic) })
          }}
        >
          목차부터 다시 만들기
        </button>
      )}

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(4, 6)}>
          이전
        </button>
        <button type="button" className="btn-primary flex-1" onClick={() => goStep(6, 1)}>
          표지 만들러 가기
        </button>
      </div>
      <p className="mt-3 text-center text-[11.5px] text-ink-mute">
        <Badge tone="gray">TIP</Badge> 말투를 바꾸면 현재 원고를 기준으로 다시 다듬어요.
      </p>
    </div>
  )
}
