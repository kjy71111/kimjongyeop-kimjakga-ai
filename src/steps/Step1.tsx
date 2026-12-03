import { useMemo, useState } from 'react'
import { FIELD_GROUPS, fieldsOfGroup, getField, groupOf } from '../data/fields'
import { generateTopics } from '../engine/demo'
import { aiTopics, isAiReady } from '../engine/ai'
import { SubStepBar, Spin, Toggle, Badge } from '../components/ui'
import { useSpeech } from '../lib/speech'
import { useStore } from '../store'
import type { TopicIdea } from '../types'

const RELATIONS = [
  { id: 'done' as const, emoji: '🏆', title: '네, 이미 해냈어요', desc: '깊은 고민을 하는 사람에게 내 방법을 알려 줄 수 있어요' },
  { id: 'doing' as const, emoji: '🏃', title: '지금 해내는 중이에요', desc: '한 걸음 앞서 걸은 사람의 기록으로 쓸 수 있어요' },
  { id: 'interested' as const, emoji: '🔎', title: '관심만 있어요', desc: '자료와 연구를 모아 정리하는 책으로 쓸 수 있어요' },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const DEMAND_LABEL: Record<TopicIdea['demand'], { text: string; bars: number; tone: 'red' | 'green' }> = {
  'very-high': { text: '수요 매우 높음', bars: 3, tone: 'red' },
  high: { text: '수요 높음', bars: 2, tone: 'red' },
  global: { text: '해외에서 인기', bars: 2, tone: 'green' },
}

function DemandBadges({ topic }: { topic: TopicIdea }) {
  const d = DEMAND_LABEL[topic.demand]
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-crimson">
        <span className="flex items-end gap-[2px]" aria-hidden>
          {[3, 5, 7].map((h, i) => (
            <span
              key={i}
              className={`w-[2px] rounded-sm ${i < d.bars ? 'bg-crimson' : 'bg-crimson/25'}`}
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
      toast(`${msg} 시범 모드 결과로 대신 채웠어요.`)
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
        <span className="font-semibold text-ink-soft">1단계 팔리는 주제</span>
        <span>·</span>
        <span>{['분야', '세부 분야', '나와의 관계', '조금 더', '주제 찾기', '주제 고르기'][sub - 1]}</span>
      </div>

      <SubStepBar total={6} current={sub} />

      {sub === 1 && (
        <>
          <h1 className="h1">어떤 분야의 책을 쓰고 싶으세요?</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            팔리는 책은 대개 내가 가장 많이 겪어 본 분야에서 나와요. 가까운 것 하나를 골라 주세요.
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
                  group === g.id ? 'border-ink bg-ink text-white' : 'border-ink-line bg-white text-ink-soft hover:bg-paper'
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
                    active ? 'border-ink bg-paper-warm shadow-sm' : 'border-ink-line bg-white hover:border-ink-mute/40 hover:bg-paper'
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
            어떤 고민을 가진 사람을
            <br className="sm:hidden" /> 도와주고 싶으세요?
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            고민이 좁고 깊을수록 책이 잘 팔려요. 가장 가까운 하나를 골라 주세요.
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
                    active ? 'border-ink bg-white shadow-sm ring-1 ring-ink/10' : 'border-ink-line bg-white hover:border-ink-mute/40'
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
                placeholder="예: 외국계 회사에서 영어 회의가 늘 두렵습니다"
                value={p.niche}
                onChange={(e) => patch({ niche: e.target.value })}
              />
              <button
                type="button"
                onClick={() => {
                  setTarget('niche')
                  speech.listening ? speech.stop() : speech.start()
                }}
                className={`btn-quiet shrink-0 px-3 ${speech.listening ? 'text-crimson' : ''}`}
                title="녹음해서 채우기"
              >
                🎙
              </button>
            </div>
            {speech.error && <p className="mt-2 text-[12px] text-crimson">{speech.error}</p>}
          </div>

          {nav('다음', () => patch({ subStep: 3 }), !canNext)}
        </>
      )}

      {sub === 3 && (
        <>
          <h1 className="h1">
            이 고민,
            <br /> 직접 겪어 보셨나요?
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            꼭 겪어 봐도 괜찮아요. 모자란 부분은 2단계 자료 조사로 채워요.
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
                    active ? 'border-ink bg-white shadow-sm ring-1 ring-ink/10' : 'border-ink-line bg-white hover:border-ink-mute/40'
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
          <h1 className="h1">조금 더 알려 주세요</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            내 경험이 한 줄만 들어가도 책이 남의 책이 아니게 돼요.
          </p>

          {field && p.niche && (
            <div className="mt-5 rounded-xl bg-paper-warm px-4 py-3 text-[12.5px] leading-relaxed text-ink-soft">
              선택한 고민 — “{p.niche}”
            </div>
          )}

          <div className="mt-5">
            <label className="label" htmlFor="exp">
              내 경험이나 강점 <span className="font-normal text-ink-mute">(선택)</span>
            </label>
            <textarea
              id="exp"
              className="field min-h-[132px] resize-y leading-relaxed"
              placeholder="예: 연기 강사 11년, 소심해서 발표 때 목소리 떨린 사람들 수백 명 가르침"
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
                  speech.listening ? 'border-crimson bg-crimson-soft text-crimson' : 'border-ink-line bg-white text-ink-soft hover:border-ink-mute/50'
                }`}
              >
                {speech.listening ? <span className="h-2 w-2 animate-pulse rounded-full bg-crimson" /> : <span>🎙</span>}
                {speech.listening ? '듣고 있어요 · 멈추기' : '녹음해서 채우기'}
              </button>
              <span className="text-[11.5px] text-ink-mute">
                {speech.supported ? '말하면 글로 적어 드려요' : '이 브라우저는 음성 인식을 지원하지 않아요'}
              </span>
            </div>
            {speech.error && <p className="mt-2 text-[12px] text-crimson">{speech.error}</p>}
          </div>

          <div className="mt-5">
            <Toggle
              checked={p.mixGlobal}
              onChange={(v) => patch({ mixGlobal: v })}
              title="해외에서 잘 팔리는 주제도 섞기"
              desc="미국 아마존 베스트셀러 흐름을 참고해요"
            />
          </div>

          <p className="mb-2 mt-5 text-[13px] font-semibold text-ink-soft">주제 후보 개수</p>
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-ink-line bg-white p-1.5">
            {([10, 18, 24] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => patch({ topicCount: n })}
                className={`rounded-xl px-2 py-2 text-center text-[13px] font-bold transition ${p.topicCount === n ? 'bg-paper-warm text-ink shadow-sm' : 'text-ink-mute hover:bg-paper'}`}
              >
                {n}개{n === 18 && <span className="ml-1 text-[10.5px] font-semibold text-crimson">기본</span>}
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
                  주제를 찾고 있어요
                </>
              ) : (
                `주제 ${p.topicCount}개 찾기`
              )}
            </button>
          </div>
        </>
      )}

      {sub === 5 && (
        <>
          <h1 className="h1">이런 주제는 어떠세요?</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            {p.topics.length}개 중 하나를 고르면, 왜 팔리는지 자세히 보여 드려요.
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
                    active ? 'border-crimson bg-crimson-tint/50 ring-1 ring-crimson/20' : 'border-ink-line bg-white hover:border-ink-mute/40'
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
          <h1 className="h1">이 주제로 책을 쓸까요?</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
            카드를 누르면 왜 팔리는지 자세히 볼 수 있어요. 마음에 들면 그대로 확정해 주세요.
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
                      active ? 'border-crimson bg-crimson-tint/50 ring-1 ring-crimson/20' : 'border-ink-line bg-white hover:border-ink-mute/40'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-[14px] font-bold leading-snug text-ink">{t.title}</span>
                      {active && <span className="mt-0.5 shrink-0 text-[11px] font-bold text-crimson">선택</span>}
                    </span>
                    <span className="mt-1 block text-[12px] leading-relaxed text-ink-mute">{t.subtitle}</span>
                    <DemandBadges topic={t} />
                  </button>
                )
              })}
            </div>

            <div className="lg:sticky lg:top-6 lg:self-start">
              {selectedTopic ? (
                <div className="rounded-2xl border border-ink-line bg-white p-5 shadow-card">
                  <p className="eyebrow mb-2">왜 팔리는지</p>
                  <h2 className="h2 mb-3 text-[16px] leading-snug">{selectedTopic.title}</h2>
                  <div className="space-y-3 text-[13px] leading-relaxed text-ink-soft">
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">타깃 독자</p>
                      <p>{selectedTopic.target}</p>
                    </div>
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">핵심 후킹 포인트</p>
                      <p>{selectedTopic.hook}</p>
                    </div>
                    <div>
                      <p className="mb-1 text-[11.5px] font-bold text-ink-mute">예상 목차 방향</p>
                      <ul className="space-y-1">
                        {selectedTopic.outline.map((o) => (
                          <li key={o} className="flex gap-1.5">
                            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-crimson/60" />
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
                    왼쪽에서 주제를 누르면
                    <br />
                    왜 팔리는지 자세히 보여요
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
              이 주제로 결정
            </button>
          </div>
        </>
      )}

      {sub === 4 && (
        <p className="mt-6 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-mute">
          <Badge tone="green">TIP</Badge> “없음”이라고 적어도 괜찮아요. 자료 조사로 채워 드려요.
        </p>
      )}
    </div>
  )
}
