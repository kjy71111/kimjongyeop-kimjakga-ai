import { useState } from 'react'
import { Cover, COVER_STYLES } from '../components/Cover'
import { suggestTitles } from '../engine/demo'
import { useStore } from '../store'

export function Step6() {
  const { project: p, patch, goStep } = useStore()
  const [showTitles, setShowTitles] = useState(false)
  const titles = suggestTitles(p)

  return (
    <div className="mx-auto w-full max-w-[900px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(5, 1)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">6단계 표지</span>
      </div>

      <h1 className="h1">표지를 만들게요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        제목과 스타일만 정하면 바로 표지가 나와요. 마음에 드는 표지를 골라 주세요.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr]">
        <div>
          <div className="overflow-hidden rounded-xl border border-ink-line shadow-lift">
            <Cover cover={p.cover} />
          </div>
          <p className="mt-2 text-center text-[11.5px] text-ink-mute">실제 표지 미리보기 (3:4)</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {COVER_STYLES.map((s) => {
              const active = p.cover.style === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => patch({ cover: { ...p.cover, style: s.id } })}
                  className={`overflow-hidden rounded-lg border text-left transition ${
                    active ? 'border-crimson ring-2 ring-crimson/20' : 'border-ink-line hover:border-ink-mute/40'
                  }`}
                >
                  <Cover cover={{ ...p.cover, style: s.id, tagline: '' }} />
                  <span className="block px-1.5 py-1 text-[10.5px] font-semibold text-ink-soft">{s.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="cover-title">
              책 제목
            </label>
            <input
              id="cover-title"
              className="field font-serif text-[16px] font-bold"
              value={p.cover.title}
              placeholder="예: 마주 앉은 순간, 굳어버리는 당신에게"
              onChange={(e) => patch({ cover: { ...p.cover, title: e.target.value }, title: e.target.value })}
            />
            <button type="button" className="mt-2 text-[12px] font-semibold text-crimson" onClick={() => setShowTitles((v) => !v)}>
              제목 후보 {showTitles ? '접기' : '보기'}
            </button>
            {showTitles && (
              <div className="mt-2 space-y-1.5">
                {titles.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => patch({ cover: { ...p.cover, title: t }, title: t })}
                    className="block w-full rounded-lg border border-ink-line bg-white px-3 py-2 text-left text-[12.5px] text-ink-soft hover:border-crimson/40"
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="label" htmlFor="cover-sub">
              부제
            </label>
            <input
              id="cover-sub"
              className="field"
              value={p.cover.subtitle}
              placeholder="예: 어색함을 내 편으로 만드는 10초의 기술"
              onChange={(e) => patch({ cover: { ...p.cover, subtitle: e.target.value } })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="cover-author">
                저자명
              </label>
              <input
                id="cover-author"
                className="field"
                value={p.cover.author}
                onChange={(e) => patch({ cover: { ...p.cover, author: e.target.value } })}
              />
            </div>
            <div>
              <label className="label" htmlFor="cover-tagline">
                표지 배지 <span className="font-normal text-ink-mute">(선택)</span>
              </label>
              <input
                id="cover-tagline"
                className="field"
                value={p.cover.tagline}
                placeholder="예: 3개월 만에 1,200명"
                onChange={(e) => patch({ cover: { ...p.cover, tagline: e.target.value } })}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-ink-line bg-paper-warm px-4 py-3">
            <p className="text-[12px] leading-relaxed text-ink-soft">
              표지는 인쇄용 PDF 첫 장에 그대로 들어가요. 제목이 길면 자동으로 글씨 크기를 줄여 드려요.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(5, 1)}>
          이전
        </button>
        <button type="button" className="btn-primary flex-1" onClick={() => goStep(7, 1)}>
          본문 디자인으로
        </button>
      </div>
    </div>
  )
}
