import { useState } from 'react'
import { Spin, Toggle, Markdown, Badge } from '../components/ui'
import { polishChapters, generateOutline } from '../engine/demo'
import { aiPolish, isAiReady } from '../engine/ai'
import { countChars } from '../lib/text'
import { useStore } from '../store'

const TONES = [
  { id: 'friendly' as const, label: '친근한 대화체', sample: '이건 정말 많이들 물어보세요. 저도 그랬고요.' },
  { id: 'expert' as const, label: '전문가 신뢰체', sample: '이 문제의 원인은 의지가 아니라 기준의 부재입니다.' },
  { id: 'workbook' as const, label: '실전 워크북체', sample: '① 오늘 할 일을 세 개만 적습니다. ② 20분 타이머를 켭니다.' },
]

export function Step5() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const [working, setWorking] = useState(false)
  const [previewId, setPreviewId] = useState<string>(p.chapters[1]?.id ?? p.chapters[0]?.id ?? '')
  const after = p.chapters.reduce((s, c) => s + c.words, 0)
  const preview = p.chapters.find((c) => c.id === previewId) ?? p.chapters[0]

  async function apply() {
    if (working) return
    setWorking(true)
    try {
      if (isAiReady(ai)) {
        const map = await aiPolish(p, ai)
        const chapters = p.chapters.map((c) => {
          const body = map[c.id] ?? c.body
          return { ...c, body, words: countChars(body) }
        })
        patch({ chapters, polish: { ...p.polish, appliedAt: Date.now() } })
      } else {
        await new Promise((r) => setTimeout(r, 1200))
        patch({ chapters: polishChapters(p), polish: { ...p.polish, appliedAt: Date.now() } })
      }
      toast('원고를 다듬었어요.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : '다듬지 못했어요.'
      toast(`${msg} 시범 모드로 다듬었어요.`)
      patch({ chapters: polishChapters(p), polish: { ...p.polish, appliedAt: Date.now() } })
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(4, 6)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">5단계 원고 다듬기</span>
      </div>

      <h1 className="h1">문체를 고르고 다듬어요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        같은 내용도 말투에 따라 읽히는 속도가 달라져요. 읽는 사람을 떠올리며 골라 주세요.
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
                active ? 'border-crimson bg-crimson-tint/50 ring-1 ring-crimson/20' : 'border-ink-line bg-white hover:border-ink-mute/40'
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
        <button type="button" className="btn-primary" onClick={apply} disabled={working}>
          {working ? (
            <>
              <Spin className="h-4 w-4 border-white/40 border-t-white" />
              다듬는 중이에요
            </>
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

      <div className="mt-6 rounded-2xl border border-ink-line bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] font-semibold text-ink-soft">미리 보기</p>
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto">
            {p.chapters.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPreviewId(c.id)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                  previewId === c.id ? 'bg-ink text-white' : 'bg-paper-warm text-ink-mute'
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
