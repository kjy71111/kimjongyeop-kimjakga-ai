import { useState } from 'react'
import { Spin, Badge } from '../components/ui'
import { WebAssist } from '../components/WebAssist'
import { generateAddons } from '../engine/demo'
import { addonsTask, aiAddons, isAiReady, isWebMode, type AiTask } from '../engine/ai'
import { downloadText, safeName } from '../lib/export'
import { useStore } from '../store'
import type { AddonBundle } from '../types'

const KIND_TONE: Record<string, 'red' | 'green' | 'navy' | 'gold' | 'gray'> = {
  워크시트: 'red',
  체크리스트: 'green',
  '보너스 부록': 'gold',
}

export function AddonsView() {
  const { project: p, patch, goStep, ai, toast } = useStore()
  const [working, setWorking] = useState(false)
  const webOn = isWebMode(ai)
  const [webTask, setWebTask] = useState<AiTask<AddonBundle> | null>(null)
  const [webOpen, setWebOpen] = useState(false)
  const topic = p.topics.find((t) => t.id === p.selectedTopicId) ?? p.topics[0]
  const addons = p.addons
  const ready = p.chapters.some((c) => c.body.trim())

  async function make() {
    if (!topic || working) return
    if (webOn) {
      setWebTask(addonsTask(p, topic))
      setWebOpen(true)
      return
    }
    setWorking(true)
    try {
      const result = isAiReady(ai) ? await aiAddons(p, topic, ai) : await new Promise<AddonBundle>((r) => setTimeout(() => r(generateAddons(p, topic)), 1200))
      patch({ addons: result })
      toast('추가 상품을 기획했어요.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : '추가 상품을 만들지 못했어요.'
      toast(`${msg} 기본 엔진 결과로 채웠어요.`)
      patch({ addons: generateAddons(p, topic) })
    } finally {
      setWorking(false)
    }
  }

  function copyAll() {
    if (!addons) return
    const text = [
      addons.intro,
      '',
      ...addons.products.flatMap((x) => [`■ ${x.kind} — ${x.title}`, x.purpose, ...x.items.map((i) => `· ${i}`), '']),
      `■ ${addons.bundleTitle}`,
      addons.bundleCopy,
      addons.price,
    ].join('\n')
    downloadText(`${safeName(p.title)}_추가상품.txt`, text)
    toast('추가 상품 기획을 파일로 내려받았어요.')
  }

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <div className="flex items-center gap-2 text-[12px] text-ink-mute">
        <span className="font-semibold text-ink-soft">추가 상품</span>
        <span>·</span>
        <span>워크시트·체크리스트·부록 기획</span>
      </div>

      <h1 className="h1 mt-2">책과 함께 낼 실습 자료를 기획해요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        한 권으로 끝내지 않도록, 바로 쓸 수 있는 실습 자료를 붙여 드려요. 묶음 가격까지 제안해요.
      </p>

      {!ready && (
        <div className="mt-6 rounded-2xl border border-dashed border-ink-line bg-paper-card px-5 py-8 text-center">
          <p className="text-[13.5px] font-semibold text-ink">먼저 원고가 있어야 해요</p>
          <p className="mt-1 text-[12.5px] text-ink-mute">원고의 목차와 내용을 기준으로 상품을 기획해요.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => goStep(4, 1)}>
            원고 쓰러 가기
          </button>
        </div>
      )}

      {ready && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" onClick={make} disabled={working}>
            {working ? (
              <>
                <Spin className="h-4 w-4 border-white/40 border-t-white" />
                기획하고 있어요
              </>
            ) : addons ? (
              '다시 기획하기'
            ) : webOn ? (
              '추가 상품 프롬프트 만들기'
            ) : (
              '추가 상품 기획하기'
            )}
          </button>
          {addons && (
            <button type="button" className="btn-ghost" onClick={copyAll}>
              파일로 내려받기
            </button>
          )}
          {addons && <Badge tone="green">기획 완료</Badge>}
        </div>
      )}

      <WebAssist
        open={webOpen}
        onClose={() => setWebOpen(false)}
        task={webTask}
        jobKey="addons"
        onApply={(result) => {
          patch({ addons: result })
          setWebOpen(false)
          toast('추가 상품 기획을 반영했어요.')
          return '추가 상품 기획을 반영했어요.'
        }}
      />

      {addons && (
        <>
          <p className="mt-5 rounded-2xl bg-paper-warm px-5 py-4 text-[13px] leading-relaxed text-ink-soft">{addons.intro}</p>
          <div className="mt-4 grid gap-3">
            {addons.products.map((x) => (
              <div key={x.title} className="rounded-2xl border border-ink-line bg-paper-card p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={KIND_TONE[x.kind] ?? 'gray'}>{x.kind}</Badge>
                  <h3 className="text-[14px] font-bold text-ink">{x.title}</h3>
                </div>
                <p className="mt-1.5 text-[12.5px] text-ink-mute">{x.purpose}</p>
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {x.items.map((i) => (
                    <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-mute/50" />
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-2xl bg-navy px-6 py-6 text-white">
            <p className="text-[11px] font-semibold text-white/60">묶음 상품</p>
            <h3 className="mt-1 font-serif text-[19px] font-bold">{addons.bundleTitle}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-white/80">{addons.bundleCopy}</p>
            <p className="mt-4 text-[13.5px] font-bold">{addons.price}</p>
          </div>
        </>
      )}
    </div>
  )
}
