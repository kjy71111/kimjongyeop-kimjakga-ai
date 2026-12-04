import { useMemo, useState } from 'react'
import { Badge, ProgressBar, Spin } from './ui'
import { WebJobList } from './WebAssist'
import { useStore } from '../store'
import { aiStyleCheck, isAiReady, isWebMode, styleTask, type StyleFix } from '../engine/ai'
import { effectiveAuthor } from '../lib/authors'
import { findAvoidHits, findRepeats } from '../lib/consistency'
import { countChars } from '../lib/text'

type FixState = StyleFix & { status: 'open' | 'applied' | 'ignored' }

/** 5단계 '문체 일관성 교정' — 프로필과 어긋난 문장만 고치고, 장 간 반복·중복을 표시한다. */
export function StyleCheck() {
  const { project: p, patch, ai, toast, authors } = useStore()
  const author = useMemo(() => effectiveAuthor(p, authors), [p, authors])
  const aiOn = isAiReady(ai)
  const webOn = isWebMode(ai)
  const [fixes, setFixes] = useState<Record<string, FixState[]>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null)
  const [checked, setChecked] = useState(false)

  const written = useMemo(() => p.chapters.filter((c) => c.body.trim()), [p.chapters])
  const label = (id: string) => {
    const i = p.chapters.findIndex((c) => c.id === id)
    const c = p.chapters[i]
    if (!c) return ''
    return c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : `PART ${p.chapters.slice(0, i).filter((x) => x.kind === 'part').length + 1}`
  }

  // 로컬 검사는 원고가 바뀌면 다시 계산(검사 버튼을 누른 뒤부터 표시)
  const avoidHits = useMemo(() => (checked ? findAvoidHits(written, author?.avoidPhrases ?? []) : []), [checked, written, author?.avoidPhrases])
  const repeats = useMemo(() => (checked ? findRepeats(written) : []), [checked, written])

  async function run() {
    setChecked(true)
    if (!aiOn || !author) return
    const next: Record<string, FixState[]> = {}
    const errs: Record<string, string> = {}
    for (let i = 0; i < written.length; i++) {
      setProg({ done: i, total: written.length })
      try {
        next[written[i].id] = (await aiStyleCheck(p, written[i], ai)).map((f) => ({ ...f, status: 'open' }))
      } catch (e) {
        errs[written[i].id] = e instanceof Error ? e.message : '검사하지 못했어요.'
      }
      setFixes({ ...next })
      setErrors({ ...errs })
    }
    setProg(null)
  }

  function apply(chapterId: string, idx: number) {
    const f = fixes[chapterId]?.[idx]
    const c = p.chapters.find((x) => x.id === chapterId)
    if (!f || !c) return
    if (!c.body.includes(f.original)) {
      toast('원문이 그사이 바뀌어 이 문장을 찾지 못했어요.')
      return
    }
    const body = c.body.replace(f.original, f.revised)
    patch((prev) => ({ chapters: prev.chapters.map((x) => (x.id === chapterId ? { ...x, body, words: countChars(body) } : x)) }))
    setStatus(chapterId, idx, 'applied')
  }

  function setStatus(chapterId: string, idx: number, status: FixState['status']) {
    setFixes((prev) => ({ ...prev, [chapterId]: prev[chapterId].map((f, i) => (i === idx ? { ...f, status } : f)) }))
  }

  const openCount = Object.values(fixes).flat().filter((f) => f.status === 'open').length

  return (
    <section className="mt-6 rounded-2xl border border-ink-line bg-paper-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2 text-[16px]">문체 일관성 교정</h2>
        {author ? <Badge tone="navy">{author.name || '저자'} 프로필 기준</Badge> : <Badge tone="gray">저자 프로필 없음</Badge>}
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute">
        저자 프로필과 어긋난 문장만 골라 고칠 문장을 제안해요(전체를 다시 쓰지 않아요). 장 사이에 반복되는 문장과 피해야 할 표현도 함께 표시해요.
      </p>
      {!author && <p className="mt-2 text-[12px] text-[#8a6520]">‘내 저자 프로필’을 만들면 AI 교정이 켜져요. 반복 문장 검사는 지금도 할 수 있어요.</p>}
      {author && !aiOn && !webOn && <p className="mt-2 text-[12px] text-ink-mute">기본 엔진에서는 반복 문장·피할 표현 검사만 해요. AI 키를 연결하거나 구독 웹 연동을 고르면 문장 교정 제안도 받아요.</p>}

      <button type="button" className="btn-primary mt-3" onClick={run} disabled={!!prog || !written.length}>
        {prog ? (
          <>
            <Spin className="h-4 w-4 border-white/40 border-t-white" /> 검사하는 중 {prog.done}/{prog.total}장
          </>
        ) : checked ? (
          '다시 검사'
        ) : (
          '일관성 검사하기'
        )}
      </button>
      {prog && <ProgressBar className="mt-3" value={prog.done} total={prog.total} />}

      {checked && !prog && (
        <div className="mt-5 space-y-5">
          {/* AI 교정 제안 */}
          {(aiOn || webOn) && author && (
            <div>
              <p className="text-[12.5px] font-bold text-ink-soft">
                프로필과 어긋난 문장 {Object.values(fixes).flat().length}개 · 남은 것 {openCount}개
              </p>
              {Object.entries(errors).map(([id, msg]) => (
                <p key={id} className="mt-1 text-[12px] text-gold">
                  {label(id)}: {msg}
                </p>
              ))}
              <div className="mt-2 space-y-2">
                {Object.entries(fixes).flatMap(([cid, list]) =>
                  list.map((f, i) => (
                    <div key={cid + i} className={`rounded-xl border px-4 py-3 ${f.status === 'open' ? 'border-ink-line' : 'border-ink-line/50 opacity-60'}`}>
                      <p className="text-[11px] font-semibold text-ink-mute">
                        {label(cid)} · {f.reason}
                      </p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute line-through decoration-gold/40">{f.original}</p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-ink">{f.revised}</p>
                      {f.status === 'open' ? (
                        <div className="mt-2 flex gap-3">
                          <button type="button" className="text-[12px] font-semibold text-gold" onClick={() => apply(cid, i)}>
                            적용
                          </button>
                          <button type="button" className="text-[12px] text-ink-mute underline" onClick={() => setStatus(cid, i, 'ignored')}>
                            무시
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 text-[11.5px] text-ink-mute">{f.status === 'applied' ? '적용함' : '무시함'}</p>
                      )}
                    </div>
                  )),
                )}
              </div>
            </div>
          )}

          {/* 피해야 할 표현 */}
          {webOn && author && (
            <div>
              <p className="text-[12.5px] font-bold text-ink-soft">구독 웹으로 문장 교정 받기</p>
              <p className="mb-2 mt-1 text-[11.5px] leading-relaxed text-ink-mute">
                장마다 프롬프트를 복사해 교정안을 받아오면, 아래 ‘적용’ 버튼으로 원문에서 그 문장만 바꿀 수 있어요.
              </p>
              <WebJobList
                jobs={written.map((c, i) => ({
                  id: c.id,
                  label: label(c.id) || `장 ${i + 1}`,
                  title: c.title,
                  task: styleTask(p, c),
                  done: fixes[c.id] ? `제안 ${fixes[c.id].length}개` : undefined,
                  onApply: (list: StyleFix[]) => {
                    setFixes((prev) => ({ ...prev, [c.id]: list.map((f) => ({ ...f, status: 'open' as const })) }))
                    setErrors((prev) => {
                      const n = { ...prev }
                      delete n[c.id]
                      return n
                    })
                    return list.length ? `문장 ${list.length}개를 제안받았어요. 아래에서 골라 적용하세요.` : '어긋난 문장을 찾지 못했어요(원문 그대로 찾을 수 있는 문장만 보여 줍니다).'
                  },
                }))}
              />
            </div>
          )}

          <div>
            <p className="text-[12.5px] font-bold text-ink-soft">피해야 할 표현 {avoidHits.reduce((n, h) => n + h.count, 0)}회</p>
            {avoidHits.length === 0 ? (
              <p className="mt-1 text-[12px] text-ink-mute">{author?.avoidPhrases.length ? '없어요.' : '프로필에 피해야 할 표현이 없어요.'}</p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-ink-mute">
                {avoidHits.map((h, i) => (
                  <li key={i}>
                    · <b className="text-ink-soft">{label(h.chapterId)}</b> “{h.phrase}” {h.count}회 — …{h.snippet}…
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 장 간 반복 */}
          <div>
            <p className="text-[12.5px] font-bold text-ink-soft">장 사이 반복·중복 문장 {repeats.length}쌍</p>
            {repeats.length === 0 ? (
              <p className="mt-1 text-[12px] text-ink-mute">거의 같은 문장이 다른 장에서 반복되지 않아요.</p>
            ) : (
              <div className="mt-1.5 space-y-2">
                {repeats.map((r, i) => (
                  <div key={i} className="rounded-xl bg-paper-warm px-4 py-2.5 text-[12px] leading-relaxed text-ink-mute">
                    <Badge tone="gold">유사도 {Math.round(r.score * 100)}%</Badge>
                    <p className="mt-1">
                      <b className="text-ink-soft">{label(r.a.chapterId)}</b> {r.a.sentence}
                    </p>
                    <p className="mt-0.5">
                      <b className="text-ink-soft">{label(r.b.chapterId)}</b> {r.b.sentence}
                    </p>
                  </div>
                ))}
                <p className="text-[11.5px] text-ink-mute">한쪽을 4단계 ‘장별로 고치기’에서 지우거나 바꿔 주세요.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
