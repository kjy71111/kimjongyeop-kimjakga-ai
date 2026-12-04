import { useState } from 'react'
import { SubStepBar, Spin, Toggle, Badge } from '../components/ui'
import { FileAttach } from '../components/FileAttach'
import { WebAssist } from '../components/WebAssist'
import { generateResearch } from '../engine/demo'
import { aiResearch, aiExternal, isAiReady, isWebMode, researchTask, type AiTask } from '../engine/ai'
import { useStore } from '../store'
import type { ResearchReport } from '../types'
import { normalizeStats, STAT_BADGE, STAT_HINT } from '../lib/researchStats'
import { materialStats } from '../lib/material'

const DEPTHS = [
  { id: 'light' as const, label: '가볍게', desc: '핵심만 빠르게 · 1분쯤' },
  { id: 'normal' as const, label: '보통', desc: '근거와 사례까지 · 2분쯤' },
  { id: 'deep' as const, label: '깊게', desc: '원인·사례를 여러 층으로 · 3분쯤' },
]

export function Step2() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const [researching, setResearching] = useState(false)
  const [editingTopic, setEditingTopic] = useState(false)
  const [failMsg, setFailMsg] = useState<string | null>(null)
  const webOn = isWebMode(ai)
  const [webTask, setWebTask] = useState<AiTask<ResearchReport> | null>(null)
  const [webOpen, setWebOpen] = useState(false)
  const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
  const attached = materialStats(p.research.attachments)
  const hasMaterial = !!p.research.ownMaterial.trim() || attached.count > 0

  async function runResearch() {
    if (!topic || researching) return
    if (webOn) {
      setWebTask(researchTask(p, topic))
      setWebOpen(true)
      return
    }
    setResearching(true)
    setFailMsg(null)
    try {
      const report = isAiReady(ai) ? await aiResearch(p, topic, ai) : await new Promise<ResearchReport>((r) => setTimeout(() => r(generateResearch(p, topic)), 1700))
      patch({ research: { ...p.research, done: true, report }, subStep: 2 })
    } catch (e) {
      // 자동으로 예시 리포트를 채우지 않는다. 사용자가 고르게 한다.
      setFailMsg(e instanceof Error ? e.message : '자료 조사를 완료하지 못했어요.')
    } finally {
      setResearching(false)
    }
  }

  function fillExample() {
    if (!topic) return
    setFailMsg(null)
    patch({ research: { ...p.research, done: true, report: generateResearch(p, topic) }, subStep: 2 })
    toast('기본 엔진 예시 리포트로 채웠어요.')
  }

  if (p.subStep >= 2 && p.research.report) {
    const r = p.research.report
    const st = normalizeStats(r.stats, p)
    const cells = [
      { label: '영상', unit: '개', cell: st.videos },
      { label: '댓글', unit: '개', cell: st.comments },
      { label: '논문', unit: '편', cell: st.papers },
    ]
    const counted = cells.filter((c) => c.cell.source === 'material')
    const statLine = counted.length
      ? '내 자료 기준 · ' + counted.map((c) => `${c.label} ${c.cell.value}${c.unit}`).join(' · ')
      : (r.origin ? r.origin === 'ai' : aiExternal(ai))
        ? 'AI 추정 리포트 · 실제 검색 수치 없음'
        : '예시 리포트 · 자료 없음(직접 조사 권장)'
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
          <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => patch({ subStep: 1 })} aria-label="이전">
            ‹
          </button>
          <span className="font-semibold text-ink-soft">2단계 근거 모으기</span>
          <span>·</span>
          <span>보고서</span>
        </div>
        <SubStepBar total={2} current={2} />

        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
          <div>
            <h1 className="h1">근거 자료를 정리했어요</h1>
            <p className="mt-1 text-[13px] text-ink-mute">{statLine}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {cells.map((s) => {
            const b = STAT_BADGE[s.cell.source]
            return (
              <div key={s.label} className="rounded-2xl border border-ink-line bg-paper-card px-3 py-4 sm:px-4">
                <p className="font-serif text-[26px] font-bold leading-none text-ink">{s.cell.value ?? '—'}</p>
                <p className="mt-2 text-[11.5px] text-ink-mute">{s.label}</p>
                <div className="mt-2">
                  <Badge tone={b.tone}>{b.text}</Badge>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-ink-mute">{STAT_HINT[s.cell.source]}</p>
              </div>
            )
          })}
        </div>

        <p className="mt-3 rounded-xl bg-paper-warm px-4 py-3 text-[12px] leading-relaxed text-ink-mute">
          이 앱은 유튜브·논문을 직접 검색하지 않아요. 숫자는 <b>붙여넣거나 첨부한 내 자료</b>에서 센 것만 보여 드려요.
          {(r.origin ? r.origin === 'ai' : aiExternal(ai))
            ? ' 아래 인사이트는 AI가 추정한 내용이니, 인용하기 전에 원문을 직접 확인해 주세요.'
            : ' 기본 엔진의 아래 내용은 예시 문장이에요. 댓글·논문을 직접 모아 붙여넣으면 실제 근거로 바뀝니다.'}
        </p>

        <div className="mt-4 rounded-2xl border border-ink-line bg-paper-card p-5">
          <p className="text-[12px] font-semibold text-ink-soft">리서치 지도</p>
          <h2 className="mt-1 font-serif text-[17px] font-bold text-ink">통합 인사이트</h2>
          <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">{r.insight}</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[11.5px] font-bold text-gold">독자의 진짜 고민</p>
              <ul className="space-y-1.5">
                {r.painPoints.slice(0, 5).map((x) => (
                  <li key={x} className="flex gap-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gold/60" />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-[11.5px] font-bold text-leaf">이 책의 차별화 포인트</p>
              <ul className="space-y-1.5">
                {r.differentiators.map((x) => (
                  <li key={x} className="flex gap-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-leaf/60" />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {r.evidence.map((e) => (
              <div key={e.label} className="rounded-xl border border-ink-line bg-paper/60 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="navy">{e.kind}</Badge>
                  <p className="text-[12.5px] font-semibold text-ink">{e.label}</p>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-mute">{e.note}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {r.keywords.slice(0, 8).map((k) => (
              <span key={k} className="chip">
                #{k}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 1 })}>
            이전
          </button>
          <button type="button" className="btn-primary flex-1" onClick={() => goStep(3, 1)}>
            목차 짜러 가기
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(1, 6)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">2단계 근거 모으기</span>
        <span>·</span>
        <span>조사 방법</span>
      </div>
      <SubStepBar total={2} current={1} />

      <h1 className="h1">
        어떤 근거로
        <br className="sm:hidden" /> 책을 받칠까요?
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">많이 볼수록 책에 살이 붙어요. 필요한 만큼만 고르세요.</p>

      <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card px-5 py-4">
        <p className="text-[11.5px] font-semibold text-ink-mute">조사할 주제</p>
        {editingTopic ? (
          <div className="mt-2">
            <input
              className="field"
              value={p.title}
              onChange={(e) => patch((prev) => ({ title: e.target.value, cover: { ...prev.cover, title: e.target.value } }))}
            />
            <button type="button" className="mt-2 text-[12px] font-semibold text-gold" onClick={() => setEditingTopic(false)}>
              저장
            </button>
          </div>
        ) : (
          <div className="mt-1 flex items-start justify-between gap-3">
            <p className="text-[14px] font-bold leading-snug text-ink">{p.title || topic?.title}</p>
            <button type="button" className="shrink-0 rounded-lg bg-paper-warm px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft" onClick={() => setEditingTopic(true)}>
              주제 글 고치기
            </button>
          </div>
        )}
      </div>

      <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">어디서 모을까요</p>
      <div className="space-y-2.5">
        <Toggle
          checked={p.research.youtube}
          onChange={(v) => patch({ research: { ...p.research, youtube: v, done: false } })}
          title="유튜브 댓글"
          desc="독자가 쓰는 말을 반영해요 · 직접 모은 댓글·영상 링크를 아래에 붙이면 개수를 세요"
        />
        <Toggle
          checked={p.research.papers}
          onChange={(v) => patch({ research: { ...p.research, papers: v, done: false } })}
          title="전 세계 논문"
          desc="연구 관점을 반영해요 · DOI·논문 목록을 아래에 붙이면 편수를 세요"
        />
      </div>

      <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">얼마나 깊게 볼까요</p>
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-ink-line bg-paper-card p-1.5">
        {DEPTHS.map((d) => {
          const active = p.research.depth === d.id
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => patch({ research: { ...p.research, depth: d.id, done: false } })}
              className={`rounded-xl px-2 py-2.5 text-center transition ${active ? 'bg-paper-warm shadow-sm' : 'hover:bg-paper'}`}
            >
              <span className={`block text-[13px] font-bold ${active ? 'text-ink' : 'text-ink-mute'}`}>{d.label}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[11.5px] text-ink-mute">{DEPTHS.find((d) => d.id === p.research.depth)?.desc}</p>

      <p className="mb-2 mt-6 text-[13px] font-semibold text-ink-soft">따로 모아 둔 자료가 있다면</p>
      <div className="rounded-2xl border border-ink-line bg-paper-card p-4">
        <FileAttach
          files={p.research.attachments}
          onChange={(next) => patch({ research: { ...p.research, attachments: next, done: false } })}
          title="갖고 있는 자료 파일을 그대로 첨부"
          hint="텍스트 · PDF · 한글(hwp·hwpx) · 워드(docx) · 엑셀(xlsx·xls) · 여러 개 한꺼번에"
        />
        <details className="group mt-3" open={!!(p.research.ownMaterial || attached.count)}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-semibold text-ink-soft">
            <span>글로 복사해 붙여넣기 · 직접 고치기</span>
            <span className="text-[11px] font-normal text-ink-mute">
              {p.research.ownMaterial ? p.research.ownMaterial.length.toLocaleString('ko-KR') + '자' : '접기/펼치기'}
            </span>
          </summary>
          <textarea
            className="field mt-2 min-h-[120px] resize-y leading-relaxed"
            placeholder="블로그 글, 상담 메모, 기존 원고 등 아무 내용이나 붙여넣어 주세요."
            value={p.research.ownMaterial}
            onChange={(e) => patch({ research: { ...p.research, ownMaterial: e.target.value, done: false } })}
          />
        </details>
        {hasMaterial && (
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
            {attached.count > 0 && `첨부한 파일 ${attached.count}개에서 ${attached.chars.toLocaleString('ko-KR')}자를 읽었어요. `}
            이 자료에서 센 숫자만 ‘내 자료’로 표시해요. AI 리포트를 만들 때도 이 내용을 먼저 읽힙니다.
          </p>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(1, 6)}>
          이전
        </button>
        <button type="button" className="btn-primary flex-1" onClick={runResearch} disabled={researching || (!p.research.youtube && !p.research.papers && !hasMaterial)}>
          {researching ? (
            <>
              <Spin className="h-4 w-4 border-white/40 border-t-white" />
              자료를 모으고 있어요
            </>
          ) : webOn ? (
            '자료 조사 프롬프트 만들기'
          ) : (
            '자료 조사 시작'
          )}
        </button>
      </div>
      {failMsg && !researching && (
        <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft/40 p-4">
          <p className="text-[13px] font-bold text-gold-deep">AI가 자료 조사를 끝내지 못했어요</p>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">{failMsg}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={runResearch}>
              다시 시도
            </button>
            <button type="button" className="btn-ghost" onClick={fillExample}>
              기본 엔진 예시로 채우기
            </button>
          </div>
        </div>
      )}
      {researching && (
        <p className="mt-3 text-center text-[12px] text-ink-mute">자료를 정리하고 인사이트를 만드는 중이에요.</p>
      )}
      {webOn && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
          구독 웹 연동 모드예요. 버튼을 누르면 조사 조건과 첨부한 자료가 모두 담긴 프롬프트가 복사되고 AI 웹이 열립니다.
        </p>
      )}

      <WebAssist
        open={webOpen}
        onClose={() => setWebOpen(false)}
        task={webTask}
        jobKey="research"
        onApply={(report) => {
          patch({ research: { ...p.research, done: true, report }, subStep: 2 })
          setWebOpen(false)
          return '자료 조사 리포트를 반영했어요.'
        }}
      />
    </div>
  )
}
