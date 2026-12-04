import { useMemo, useState } from 'react'
import { FIELD_GROUPS, fieldsOfGroup, getField, groupOf } from '../data/fields'
import { generateTopics } from '../engine/demo'
import { aiTopics, isAiReady, isWebMode, topicsTask, type AiTask } from '../engine/ai'
import { SubStepBar, Spin, Toggle, Badge } from '../components/ui'
import { WebAssist } from '../components/WebAssist'
import { useSpeech } from '../lib/speech'
import { useStore } from '../store'
import type { TopicIdea } from '../types'

const RELATIONS = [
  { id: 'done' as const, emoji: '⚖️', title: '직접 맡아 해결해 봤어요', desc: '사건과 상담에서 쌓은 순서를 그대로 전할 수 있어요' },
  { id: 'doing' as const, emoji: '📂', title: '지금 다루고 있어요', desc: '진행 중인 실무를 정리하는 기록의 책이 돼요' },
  { id: 'interested' as const, emoji: '📚', title: '공부하며 정리하는 중이에요', desc: '자료와 판례를 모아 해설하는 책으로 쓸 수 있어요' },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const DEMAND_LABEL: Record<TopicIdea['demand'], { text: string; bars: number; tone: 'red' | 'green' }> = {
  'very-high': { text: '찾는 독자 많음', bars: 3, tone: 'red' },
  high: { text: '꾸준한 수요', bars: 2, tone: 'red' },
  global: { text: '해외 사례 풍부', bars: 2, tone: 'green' },
}

function DemandBadges({ topic }: { topic: TopicIdea }) {
  const d = DEMAND_LABEL[topic.demand]
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold">
        <span className="flex items-end gap-[2px]" aria-hidden>
          {[3, 5, 7].map((h, i) => (
            <span
              key={i}
              className={`w-[2px] rounded-sm ${i < d.bars ? 'bg-gold' : 'bg-gold/25'}`}
              style={{ height: h }}
            />
          ))}
        </span>
        {d.text}
      </span>
      {topic.badges
        .filter((b) => b !== d.text)
        .map((b) => (
          <span key={b} className="rounded bg-[#eef1f7] px-1.5 py-[1px] text-[10.5px] font-semibold text-navy">
            {b}
          </span>
        ))}
    </div>
  )
}

export function Step1() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const field = p.fieldId ? getField(p.fieldId) : null
  const [loading, setLoading] = useState(false)
  const [showAll, setShowAll] = useState(false)
  // 분야 탭: 이미 고른 분야가 있으면 그 묶음, 없으면 법률부터
  const [group, setGroup] = useState(() => (p.fieldId ? groupOf(p.fieldId) : FIELD_GROUPS[0].id))
  // 후보가 많으면(18·24개) 처음엔 8개만 보여 주고 '더 보기'
  const shownTopics = showAll ? p.topics : p.topics.filter((t, i) => i < 8 || t.id === p.selectedTopicId)
  const [target, setTarget] = useState<'experience' | 'niche'>('experience')
  const webOn = isWebMode(ai)
  /** 구독 웹 연동: 이번에 받을 작업(프롬프트) */
  const [webTask, setWebTask] = useState<AiTask<TopicIdea[]> | null>(null)
  const [webOpen, setWebOpen] = useState(false)

  const speech = useSpeech((text) => {
    if (target === 'experience') patch((prev) => ({ experience: (prev.experience ? prev.experience + ' ' : '') + text }))
    else patch((prev) => ({ niche: (prev.niche ? prev.niche + ' ' : '') + text }))
  })

  const sub = Math.min(Math.max(p.subStep, 1), 6)
  const selectedTopic = useMemo(() => p.topics.find((t) => t.id === p.selectedTopicId) ?? null, [p.topics, p.selectedTopicId])

  const canNext = sub === 1 ? !!p.fieldId : sub === 2 ? !!p.niche.trim() : sub === 3 ? !!p.relation : sub === 4 ? true : true

  async function findTopics() {
    if (loading) return
    if (p.experience.trim().length < 2) {
      toast('내 경험이나 강점을 한 줄만 적어 주세요. (없으면 “없음”이라고 적어도 괜찮아요)')
      return
    }
    setLoading(true)
    try {
      if (webOn) {
        // 구독 웹 연동: 프롬프트를 만들어 패널을 연다(받은 답변을 붙여넣으면 반영)
        setWebTask(topicsTask(p))
        setWebOpen(true)
        return
      }
      let topics: TopicIdea[]
      if (isAiReady(ai)) {
        topics = await aiTopics(p, ai)
      } else {
        await sleep(1100)
        topics = generateTopics(p)
      }
      if (!topics.length) throw new Error('주제를 만들지 못했어요.')
      patch({ topics, selectedTopicId: null, subStep: 5 })
    } catch (e) {
      const msg = e instanceof Error ? e.message : '주제를 찾지 못했어요.'
      toast(`${msg} 기본 엔진 결과로 대신 채웠어요.`)
      patch({ topics: generateTopics(p), subStep: 5 })
    } finally {
      setLoading(false)
    }
  }

  function pickTopic(t: TopicIdea) {
    patch((prev) => ({
      selectedTopicId: t.id,
      title: prev.title || t.title,
      cover: { ...prev.cover, title: prev.cover.title || t.title, subtitle: prev.cover.subtitle || t.subtitle },
    }))
  }

  const nav = (label: string, onNext: () => void, disabled = false, wide = false) => (
    <div className="mt-8 flex items-center gap-3">
      <button
        type="button"
        className="btn-ghost shrink-0"
        onClick={() => (sub > 1 ? patch({ subStep: sub - 1 }) : goStep(1, 1))}
      >
        이전
      </button>
      <button type="button" className={`btn-primary ${wide ? 'flex-1' : 'min-w-[180px] flex-1'}`} onClick={onNext} disabled={disabled}>
        {label}
      </button>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => patch({ subStep: Math.max(1, sub - 1) })} aria-label="이전">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">1단계 주제 정하기</span>
        <span>·</span>
        <span>{['분야', '독자의 문제', '나의 자리', '저자 이력', '후보 받기', '하나 고르기'][sub - 1]}</span>
      </div>

      <SubStepBar total={6} current={sub} />

      {sub === 1 && (
        <>
          <h1 className="h1">어느 분야의 이야기를 책으로 묶을까요?</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            오래 다뤄 온 일일수록 독자가 믿고 읽습니다. 실무에 가장 가까운 분야 하나를 고르세요.
          </p>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="분야 묶음">
            {FIELD_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={group === g.id}
                onClick={() => setGroup(g.id)}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  group === g.id ? 'border-navy bg-navy text-paper' : 'border-ink-line bg-paper-card text-ink-soft hover:bg-paper'
                }`}
              >
                <span className="mr-1">{g.emoji}</span>
                {g.label}
                <span className={`ml-1 text-[11px] ${group === g.id ? 'text-white/70' : 'text-ink-mute'}`}>{fieldsOfGroup(g.id).length}</span>
              </button>
            ))}
          </div>
          {group === 'law' && (
            <p className="mt-3 rounded-xl bg-paper-warm px-4 py-2.5 text-[12px] leading-relaxed text-ink-mute">
              법률 분야는 판례·조문 인용에 <b className="text-ink-soft">[근거 확인 필요]</b> 표시가 자동으로 붙고, 완성 파일 앞에 ‘법률 자문이 아님’ 고지와 끝에 사실 확인 체크리스트가 들어가요.
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {fieldsOfGroup(group).map((f) => {
              const active = p.fieldId === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => patch({ fieldId: f.id, niche: f.id === 'custom' ? p.niche : '', subStep: 2 })}
                  className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 transition ${
                    active ? 'border-gold bg-gold-tint shadow-sm' : 'border-ink-line bg-paper-card hover:border-ink-mute/40 hover:bg-paper'
                  }`}
                >
                  <span className="text-[26px] leading-none">{f.emoji}</span>
                  <span className="text-center text-[12.5px] font-semibold leading-tight text-ink">{f.label}</span>
                  {f.legal && <span className="text-center text-[10.5px] leading-tight text-ink-mute">{f.desc}</span>}
                </button>
              )
            })}
          </div>
          {nav('다음', () => patch({ subStep: 2 }), !canNext)}
        </>
      )}

      {sub === 2 && field && (
        <>
          <h1 className="h1">
            이 책은 누구의
            <br className="sm:hidden" /> 어떤 문제를 풀까요?
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            독자 한 사람의 문제를 좁게 잡을수록 목차가 선명해집니다. 가장 자주 받는 질문을 고르세요.
          </p>
          <div className="mt-6 space-y-2.5">
            {field.niches.map((n) => {
              const active = p.niche === n.title
              return (
                <button
                  key={n.title}
                  type="button"
                  onClick={() => patch({ niche: n.title })}
                  className={`w-full rounded-2xl border px-5 py-4 text-left transition ${
                    active ? 'border-gold bg-paper-card shadow-sm ring-1 ring-gold/20' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
                  }`}
                >
                  <span className="block text-[14px] font-bold leading-snug text-ink">“{n.title}”</span>
                  <span className="mt-1 block text-[12.5px] text-ink-mute">{n.sub}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-5">
            <label className="label" htmlFor="niche-custom">
              직접 적기
            </label>
            <div className="flex gap-2">
              <input
                id="niche-custom"
                className="field"
                placeholder="예: 첫 변론기일 전에 무엇을 준비할지 모르겠어요"
                value={p.niche}
                onChange={(e) => patch({ niche: e.target.value })}
              />
              <button
                type="button"
                onClick={() => {
                  setTarget('niche')
                  speech.listening ? speech.stop() : speech.start()
                }}
                className={`btn-quiet shrink-0 px-3 ${speech.listening ? 'text-gold' : ''}`}
                title="녹음해서 채우기"
              >
                🎙
              </button>
            </div>
            {speech.error && <p className="mt-2 text-[12px] text-point">{speech.error}</p>}
          </div>

          {nav('다음', () => patch({ subStep: 3 }), !canNext)}
        </>
      )}

      {sub === 3 && (
        <>
          <h1 className="h1">
            이 문제를
            <br /> 어디에서 보셨나요?
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            직접 맡은 사건이 없어도 괜찮습니다. 부족한 근거는 2단계에서 모읍니다.
          </p>
          <div className="mt-6 space-y-2.5">
            {RELATIONS.map((r) => {
              const active = p.relation === r.id
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => patch({ relation: r.id })}
                  className={`flex w-full items-start gap-4 rounded-2xl border px-5 py-4 text-left transition ${
                    active ? 'border-gold bg-paper-card shadow-sm ring-1 ring-gold/20' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
                  }`}
                >
                  <span className="text-[24px] leading-none">{r.emoji}</span>
                  <span>
                    <span className="block text-[14.5px] font-bold text-ink">{r.title}</span>
                    <span className="mt-1 block text-[12.5px] leading-relaxed text-ink-mute">{r.desc}</span>
                  </span>
                </button>
              )
            })}
          </div>
          {nav('다음', () => patch({ subStep: 4 }), !canNext)}
        </>
      )}

      {sub === 4 && (
        <>
          <h1 className="h1">저자 이력을 한 줄 적어 주세요</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            경력·강의·상담 경험이 한 줄만 있어도 책의 목소리가 달라집니다.
          </p>

          {field && p.niche && (
            <div className="mt-5 rounded-xl bg-paper-warm px-4 py-3 text-[12.5px] leading-relaxed text-ink-soft">
              고른 문제 — “{p.niche}”
            </div>
          )}

          <div className="mt-5">
            <label className="label" htmlFor="exp">
              경력·강의·상담 경험 <span className="font-normal text-ink-mute">(선택)</span>
            </label>
            <textarea
              id="exp"
              className="field min-h-[132px] resize-y leading-relaxed"
              placeholder="예: 형사 사건 12년, 첫 상담에서 같은 질문을 수백 번 받음 · 변호사 대상 AI 실무 강의"
              value={p.experience}
              onChange={(e) => patch({ experience: e.target.value })}
            />
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTarget('experience')
                  speech.listening ? speech.stop() : speech.start()
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                  speech.listening ? 'border-gold bg-gold-soft text-gold' : 'border-ink-line bg-paper-card text-ink-soft hover:border-ink-mute/50'
                }`}
              >
                {speech.listening ? <span className="h-2 w-2 animate-pulse rounded-full bg-gold" /> : <span>🎙</span>}
                {speech.listening ? '듣고 있어요 · 멈추기' : '녹음해서 채우기'}
              </button>
              <span className="text-[11.5px] text-ink-mute">
                {speech.supported ? '말하면 글로 적어 드려요' : '이 브라우저는 음성 인식을 지원하지 않아요'}
              </span>
            </div>
            {speech.error && <p className="mt-2 text-[12px] text-point">{speech.error}</p>}
          </div>

          <div className="mt-5">
            <Toggle
              checked={p.mixGlobal}
              onChange={(v) => patch({ mixGlobal: v })}
              title="해외 실무서의 각도도 섞기"
              desc="영미권 실무서·강의에서 자주 쓰는 구성을 참고해요"
            />
          </div>

          <p className="mb-2 mt-5 text-[13px] font-semibold text-ink-soft">받아 볼 후보 수</p>
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-ink-line bg-paper-card p-1.5">
            {([10, 18, 24] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => patch({ topicCount: n })}
                className={`rounded-xl px-2 py-2 text-center text-[13px] font-bold transition ${p.topicCount === n ? 'bg-paper-warm text-ink shadow-sm' : 'text-ink-mute hover:bg-paper'}`}
              >
                {n}개{n === 18 && <span className="ml-1 text-[10.5px] font-semibold text-gold">기본</span>}
              </button>
            ))}
          </div>

          <div className="mt-8 flex items-center gap-3">
            <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 3 })}>
              이전
            </button>
            <button type="button" className="btn-primary flex-1" onClick={findTopics} disabled={loading}>
              {loading ? (
                <>
                  <Spin className="h-4 w-4 border-white/40 border-t-white" />
                  후보를 고르고 있어요
                </>
              ) : webOn ? (
                `후보 ${p.topicCount}개 프롬프트 만들기`
              ) : (
                `후보 ${p.topicCount}개 받기`
              )}
            </button>
          </div>
          {webOn && (
            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
              구독 웹 연동 모드예요. 버튼을 누르면 지금까지 적은 내용이 모두 담긴 프롬프트가 복사되고 AI 웹이 열립니다. 답변을 붙여넣으면 후보로 채워 드려요.
            </p>
          )}
        </>
      )}

      {sub === 5 && (
        <>
          <h1 className="h1">책이 될 만한 후보예요</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            {p.topics.length}개 후보 중 하나를 누르면 독자·각도·목차 뼈대를 보여 드려요.
          </p>
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {shownTopics.map((t) => {
              const active = p.selectedTopicId === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTopic(t)}
                  className={`rounded-2xl border px-4 py-4 text-left transition ${
                    active ? 'border-gold bg-gold-tint/50 ring-1 ring-gold/20' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
                  }`}
                >
                  <span className="block text-[14px] font-bold leading-snug text-ink">{t.title}</span>
                  <span className="mt-1 block text-[12px] leading-relaxed text-ink-mute">{t.subtitle}</span>
                  <DemandBadges topic={t} />
                </button>
              )
            })}
          </div>
          {p.topics.length > 8 && (
            <button type="button" className="btn-quiet mt-3 w-full" onClick={() => setShowAll(!showAll)}>
              {showAll ? '접기' : `나머지 ${p.topics.length - 8}개 더 보기`}
            </button>
          )}
          {nav('다음', () => patch({ subStep: 6 }), !p.selectedTopicId)}
        </>
      )}

      {sub === 6 && (
        <>
          <h1 className="h1">이 후보로 정할까요?</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            카드를 누르면 기획 메모가 열립니다. 마음에 들면 확정하세요.
          </p>
          <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="grid gap-2.5">
              {shownTopics.map((t) => {
                const active = p.selectedTopicId === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickTopic(t)}
                    className={`rounded-2xl border px-4 py-4 text-left transition ${
                      active ? 'border-gold bg-gold-tint/50 ring-1 ring-gold/20' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-[14px] font-bold leading-snug text-ink">{t.title}</span>
                      {active && <span className="mt-0.5 shrink-0 text-[11px] font-bold text-gold">선택</span>}
                    </span>
                    <span className="mt-1 block text-[12px] leading-relaxed text-ink-mute">{t.subtitle}</span>
                    <DemandBadges topic={t} />
                  </button>
                )
              })}
            </div>

            <div className="lg:sticky lg:top-6 lg:self-start">
              {selectedTopic ? (
                <div className="rounded-2xl border border-ink-line bg-paper-card p-5 shadow-card">
                  <p className="eyebrow mb-2">기획 메모</p>
                  <h2 className="h2 mb-3 text-[16px] leading-snug">{selectedTopic.title}</h2>
                  <div className="space-y-3 text-[13px] leading-relaxed text-ink-soft">
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">읽을 사람</p>
                      <p>{selectedTopic.target}</p>
                    </div>
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">이 책만의 각도</p>
                      <p>{selectedTopic.hook}</p>
                    </div>
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">목차 뼈대</p>
                      <ul className="space-y-1">
                        {selectedTopic.outline.map((o) => (
                          <li key={o} className="flex gap-1.5">
                            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gold/60" />
                            <span className="text-[12.5px]">{o}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-ink-line bg-white/60 px-6 py-10 text-center">
                  <p className="text-[12.5px] leading-relaxed text-ink-mute">
                    후보를 누르면
                    <br />
                    기획 메모가 열려요
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 flex items-center gap-3">
            <button type="button" className="btn-ghost shrink-0" onClick={() => patch({ subStep: 5 })}>
              이전
            </button>
            <button
              type="button"
              className="btn-primary flex-1"
              disabled={!selectedTopic}
              onClick={() => {
                if (!selectedTopic) return
                patch((prev) => ({
                  title: selectedTopic.title,
                  cover: { ...prev.cover, title: selectedTopic.title, subtitle: selectedTopic.subtitle },
                }))
                goStep(2, 1)
              }}
            >
              이 후보로 확정
            </button>
          </div>
        </>
      )}

      {sub === 4 && (
        <p className="mt-6 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-mute">
          <Badge tone="green">TIP</Badge> 이력이 아직 없다면 “없음”도 괜찮아요. 2단계 근거 자료로 보완합니다.
        </p>
      )}

      <WebAssist
        open={webOpen}
        onClose={() => setWebOpen(false)}
        task={webTask}
        jobKey="topics"
        onApply={(topics) => {
          if (!topics.length) return '후보를 찾지 못했어요.'
          patch({ topics, selectedTopicId: null, subStep: 5 })
          setWebOpen(false)
          return `후보 ${topics.length}개를 채웠어요.`
        }}
      />
    </div>
  )
}
