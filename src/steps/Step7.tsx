import { Cover } from '../components/Cover'
import { Markdown } from '../components/ui'
import { PAPER, bookFont, marginMm } from '../components/PrintBook'
import { useStore } from '../store'
import type { DesignSpec, PaperSize } from '../types'

const FONTS: { id: DesignSpec['font']; label: string; sample: string }[] = [
  { id: 'serif', label: '명조 (Noto Serif)', sample: '가나다라 마바사' },
  { id: 'batang', label: '바탕 (Gowun Batang)', sample: '가나다라 마바사' },
  { id: 'sans', label: '고딕 (Noto Sans)', sample: '가나다라 마바사' },
]
const MARGINS: { id: DesignSpec['margin']; label: string }[] = [
  { id: 'narrow', label: '좁게' },
  { id: 'normal', label: '보통' },
  { id: 'wide', label: '넓게' },
]
const ACCENTS = ['#9A7742', '#0E1830', '#9A3B2B', '#26324A', '#14213D']

export function Step7() {
  const { project: p, patch, goStep } = useStore()
  const body = p.chapters.find((c) => c.kind === 'part') ?? p.chapters[0]
  const size = PAPER[p.design.size]
  const ratio = size.w / size.h
  const m = marginMm(p.design.margin)

  const setDesign = (d: Partial<DesignSpec>) => patch({ design: { ...p.design, ...d } })

  return (
    <div className="mx-auto w-full max-w-[900px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(6, 1)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">7단계 본문 조판</span>
      </div>

      <h1 className="h1">본문 조판을 정해요</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">판형과 글꼴을 정하면 PDF에 그대로 적용돼요.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_minmax(0,360px)]">
        <div className="space-y-5">
          <div>
            <p className="label">판형</p>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(PAPER) as PaperSize[]).map((id) => {
                const active = p.design.size === id
                const s = PAPER[id]
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDesign({ size: id })}
                    className={`rounded-xl border px-2 py-3 text-center transition ${
                      active ? 'border-gold bg-gold-tint' : 'border-ink-line bg-paper-card hover:border-ink-mute/40'
                    }`}
                  >
                    <span
                      className="mx-auto block border border-ink-mute/40 bg-white"
                      style={{ width: `${18 * (s.w / 210)}px`, height: `${18 * (s.h / 210)}px`, minWidth: 14, minHeight: 18 }}
                    />
                    <span className="mt-2 block text-[11.5px] font-bold text-ink">{id === 'a4' ? 'A4' : id === 'b5' ? 'B5' : '전자책 6:9'}</span>
                    <span className="mt-0.5 block text-[10px] text-ink-mute">
                      {s.w}×{s.h}mm
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <p className="label">글꼴</p>
            <div className="grid grid-cols-3 gap-2">
              {FONTS.map((f) => {
                const active = p.design.font === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDesign({ font: f.id })}
                    className={`rounded-xl border px-2 py-2.5 transition ${active ? 'border-gold bg-gold-tint' : 'border-ink-line bg-paper-card'}`}
                  >
                    <span className="block text-[13px] text-ink" style={{ fontFamily: bookFont(f.id) }}>
                      {f.sample}
                    </span>
                    <span className="mt-1 block text-[10px] text-ink-mute">{f.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">여백</p>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-ink-line bg-paper-card p-1.5">
                {MARGINS.map((mg) => {
                  const active = p.design.margin === mg.id
                  return (
                    <button
                      key={mg.id}
                      type="button"
                      onClick={() => setDesign({ margin: mg.id })}
                      className={`rounded-lg py-1.5 text-[12px] font-semibold ${active ? 'bg-paper-warm text-ink shadow-sm' : 'text-ink-mute'}`}
                    >
                      {mg.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <div>
              <p className="label">포인트 컬러</p>
              <div className="flex items-center gap-2 rounded-xl border border-ink-line bg-paper-card px-3 py-2.5">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDesign({ accent: c })}
                    aria-label={c}
                    className={`h-6 w-6 rounded-full border ${p.design.accent === c ? 'ring-2 ring-offset-2 ring-ink/20' : 'border-black/10'}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="label">
              줄 간격 <span className="font-normal text-ink-mute">{p.design.lineHeight.toFixed(1)}</span>
            </p>
            <input
              type="range"
              min={1.4}
              max={2.2}
              step={0.1}
              value={p.design.lineHeight}
              onChange={(e) => setDesign({ lineHeight: Number(e.target.value) })}
              className="w-full accent-[color:var(--accent)]"
              style={{ accentColor: p.design.accent }}
            />
          </div>

          <label className="flex items-center gap-2 text-[12.5px] text-ink-soft">
            <input
              type="checkbox"
              checked={p.design.titlePage}
              onChange={(e) => setDesign({ titlePage: e.target.checked })}
              className="h-4 w-4 rounded border-ink-line"
            />
            PDF 맨 앞에 표지 1쪽 넣기
          </label>

          <label className="flex items-start gap-2 text-[12.5px] text-ink-soft">
            <input
              type="checkbox"
              checked={p.design.learnMore !== false}
              onChange={(e) => setDesign({ learnMore: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-ink-line"
            />
            <span>
              완성 파일 끝에 ‘참고 자료·더 배우기’ 넣기
              <span className="block text-[11.5px] text-ink-mute">분야에 맞는 연계 사이트 2~4곳의 이름·설명·주소가 들어가요.</span>
            </span>
          </label>

          <div className="rounded-2xl border border-ink-line bg-paper-warm px-4 py-3 text-[12px] leading-relaxed text-ink-soft">
            {size.label} · 여백 {m}mm · {FONTS.find((f) => f.id === p.design.font)?.label}
            <br />
            인쇄(PDF 저장)에서 이 설정이 그대로 적용돼요.
          </div>
        </div>

        <div>
          <div className="rounded-xl border border-ink-line bg-paper-card p-3 shadow-card">
            <div
              className="relative mx-auto overflow-hidden bg-white shadow-sm"
              style={{ width: '100%', aspectRatio: `${ratio}`, maxWidth: 340 }}
            >
              <div
                style={{
                  padding: `${(m / size.w) * 100}%`,
                  fontFamily: bookFont(p.design.font),
                  lineHeight: p.design.lineHeight,
                  fontSize: '11px',
                  color: '#1b1b1f',
                }}
              >
                <p style={{ color: p.design.accent, fontSize: '8px', letterSpacing: '0.16em', fontWeight: 700, marginBottom: 6 }}>
                  PART 1
                </p>
                <p style={{ fontSize: '15px', fontWeight: 700, marginBottom: 8, lineHeight: 1.4 }}>{body?.title ?? '본문 제목'}</p>
                <div className="book-page" style={{ fontSize: '9.5px' }}>
                  <Markdown text={(body?.body || '').slice(0, 620)} />
                </div>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-ink-mute">{size.label}</p>
          </div>

          {p.design.titlePage && (
            <div className="mt-3 rounded-xl border border-ink-line p-2 shadow-card">
              <div style={{ width: '70%', margin: '0 auto' }}>
                <Cover cover={p.cover} />
              </div>
              <p className="mt-2 text-center text-[11px] text-ink-mute">표지 (PDF 첫 장)</p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(6, 1)}>
          이전
        </button>
        <button type="button" className="btn-primary flex-1" onClick={() => goStep(8, 1)}>
          완성 파일 만들기
        </button>
      </div>
    </div>
  )
}
