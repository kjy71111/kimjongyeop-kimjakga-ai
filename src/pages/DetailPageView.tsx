import { useState } from 'react'
import { Spin, Badge } from '../components/ui'
import { Cover } from '../components/Cover'
import { WebAssist } from '../components/WebAssist'
import { generateDetail } from '../engine/demo'
import { aiDetail, detailTask, isAiReady, isWebMode, type AiTask } from '../engine/ai'
import { downloadText, safeName } from '../lib/export'
import { useStore } from '../store'
import type { DetailPage } from '../types'

export function DetailPageView() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const [working, setWorking] = useState(false)
  const webOn = isWebMode(ai)
  const [webTask, setWebTask] = useState<AiTask<DetailPage> | null>(null)
  const [webOpen, setWebOpen] = useState(false)
  const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
  const detail = p.detailPage
  const ready = p.chapters.some((c) => c.body.trim())

  async function make() {
    if (!topic || working) return
    if (webOn) {
      setWebTask(detailTask(p, topic))
      setWebOpen(true)
      return
    }
    setWorking(true)
    try {
      const result = isAiReady(ai) ? await aiDetail(p, topic, ai) : await new Promise<DetailPage>((r) => setTimeout(() => r(generateDetail(p, topic)), 1300))
      patch({ detailPage: result })
      toast('상세페이지 문구를 만들었어요.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : '상세페이지를 만들지 못했어요.'
      toast(`${msg} 기본 엔진 결과로 채웠어요.`)
      patch({ detailPage: generateDetail(p, topic) })
    } finally {
      setWorking(false)
    }
  }

  function copyAll() {
    if (!detail) return
    const text = [
      detail.headline,
      '',
      detail.subhead,
      '',
      '■ 이 책에서 얻는 것',
      ...detail.promises.map((x) => `· ${x}`),
      '',
      '■ 이런 분께',
      ...detail.forWhom.map((x) => `· ${x}`),
      '',
      ...detail.story,
      '',
      '■ 자주 묻는 질문',
      ...detail.faq.map((f) => `Q. ${f.q}\nA. ${f.a}`),
      '',
      `가격: ${detail.price}`,
      detail.cta,
    ].join('\n')
    downloadText(`${safeName(p.title)}_상세페이지.txt`, text)
    toast('상세페이지 문구를 파일로 내려받았어요.')
  }

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <div className="flex items-center gap-2 text-[12px] text-ink-mute">
        <span className="font-semibold text-ink-soft">상세페이지</span>
        <span>·</span>
        <span>완성된 책으로 판매 문구 만들기</span>
      </div>

      <h1 className="h1 mt-2">판매 페이지 문안을 만들어요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        책의 제목·목차·본문을 그대로 읽고, 판매 문구와 FAQ를 만들어 드려요.
      </p>

      {!ready && (
        <div className="mt-6 rounded-2xl border border-dashed border-ink-line bg-paper-card px-5 py-8 text-center">
          <p className="text-[13.5px] font-semibold text-ink">먼저 원고가 있어야 해요</p>
          <p className="mt-1 text-[12.5px] text-ink-mute">4단계에서 원고를 쓰고 오시면 상세페이지를 만들 수 있어요.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => goStep(4, 1)}>
            원고 쓰러 가기
          </button>
        </div>
      )}

      {ready && (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" onClick={make} disabled={working}>
              {working ? (
                <>
                  <Spin className="h-4 w-4 border-white/40 border-t-white" />
                  쓰고 있어요
                </>
              ) : detail ? (
                '다시 만들기'
              ) : webOn ? (
                '상세페이지 프롬프트 만들기'
              ) : (
                '상세페이지 만들기'
              )}
            </button>
            {detail && (
              <button type="button" className="btn-ghost" onClick={copyAll}>
                문구 복사·내려받기
              </button>
            )}
            {detail && <Badge tone="green">생성 완료</Badge>}
          </div>

          <WebAssist
            open={webOpen}
            onClose={() => setWebOpen(false)}
            task={webTask}
            jobKey="detail"
            onApply={(result) => {
              patch({ detailPage: result })
              setWebOpen(false)
              toast('상세페이지 문구를 반영했어요.')
              return '상세페이지 문구를 반영했어요.'
            }}
          />

          {!detail && !working && (
            <div className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-5">
              <p className="text-[12.5px] leading-relaxed text-ink-mute">
                만들면 이런 것들이 나와요 — 한 줄 헤드라인, 이 책에서 얻는 것 5개, 타깃 독자, 본문 스토리 3문단, FAQ 5개, 가격 문구, CTA.
              </p>
            </div>
          )}

          {detail && (
            <div className="mt-6 overflow-hidden rounded-2xl border border-ink-line bg-paper-card">
              <div className="border-b border-ink-line bg-paper/60 px-6 py-8 text-center">
                <p className="eyebrow mb-2">전자책</p>
                <h2 className="mx-auto max-w-[560px] font-serif text-[24px] font-bold leading-[1.4] text-ink sm:text-[27px]">
                  {detail.headline}
                </h2>
                <p className="mx-auto mt-3 max-w-[560px] text-[13.5px] leading-relaxed text-ink-soft">{detail.subhead}</p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <span className="chip">{p.chapters.length}장</span>
                  <span className="chip">{p.chapters.reduce((s, c) => s + c.words, 0).toLocaleString('ko-KR')}자</span>
                  <span className="chip">{p.cover.author}</span>
                </div>
              </div>

              <div className="grid gap-6 px-6 py-7 sm:grid-cols-[150px_1fr]">
                <div
                  className="cursor-pointer"
                  onClick={() => goStep(6, 1)}
                  title="표지 고치러 가기"
                >
                  <div className="overflow-hidden rounded-md border border-ink-line">
                    <Cover cover={p.cover} />
                  </div>
                </div>
                <div>
                  <h3 className="font-serif text-[16px] font-bold text-ink">이 책에서 얻는 것</h3>
                  <ul className="mt-2 space-y-1.5">
                    {detail.promises.map((x) => (
                      <li key={x} className="flex gap-2 text-[13px] leading-relaxed text-ink-soft">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gold" />
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="border-t border-ink-line px-6 py-6">
                <h3 className="font-serif text-[16px] font-bold text-ink">이런 분께 필요해요</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {detail.forWhom.map((x) => (
                    <div key={x} className="rounded-xl bg-paper px-4 py-3 text-[12.5px] leading-relaxed text-ink-soft">
                      {x}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-ink-line px-6 py-6">
                <h3 className="font-serif text-[16px] font-bold text-ink">왜 이 책이어야 할까요</h3>
                <div className="mt-2 space-y-3">
                  {detail.story.map((s) => (
                    <p key={s} className="text-[13.5px] leading-[1.95] text-ink-soft">
                      {s}
                    </p>
                  ))}
                </div>
              </div>

              <div className="border-t border-ink-line px-6 py-6">
                <h3 className="font-serif text-[16px] font-bold text-ink">자주 묻는 질문</h3>
                <div className="mt-3 divide-y divide-ink-line">
                  {detail.faq.map((f) => (
                    <details key={f.q} className="group py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-ink">
                        <span>Q. {f.q}</span>
                        <span className="text-ink-mute group-open:rotate-45 transition">+</span>
                      </summary>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">A. {f.a}</p>
                    </details>
                  ))}
                </div>
              </div>

              <div className="border-t border-ink-line bg-paper/60 px-6 py-7 text-center">
                <p className="text-[13px] text-ink-mute">{detail.price}</p>
                <p className="mt-3 inline-block rounded-xl bg-gold px-8 py-3 text-[14px] font-bold text-white">{detail.cta}</p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
