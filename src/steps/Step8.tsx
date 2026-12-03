import { useState } from 'react'
import { Cover } from '../components/Cover'
import { PAPER, bookFont, marginMm } from '../components/PrintBook'
import { buildHtml, buildMarkdown, buildTxt, downloadText, safeName } from '../lib/export'
import { buildBookPdf, savePdfFile } from '../lib/bookPdf'
import { useStore } from '../store'
import { LegalCheck } from '../components/LegalCheck'
import { SiteCards } from '../components/SiteCards'
import { groupOf } from '../data/fields'
import { SELF_SITE, recommendedSites } from '../data/links'

export function Step8({ onDetail, onAddons }: { onDetail: () => void; onAddons: () => void }) {
  const { project: p, patch, goStep, toast } = useStore()
  const totalChars = p.chapters.reduce((s, c) => s + c.words, 0)
  const written = p.chapters.filter((c) => c.body.trim()).length
  const name = safeName(p.cover.title || p.title)
  const size = PAPER[p.design.size]
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  async function makePdf() {
    if (busy) return
    setBusy(true)
    setProgress({ done: 0, total: 0 })
    try {
      const { blob, pages } = await buildBookPdf(p, (prog) => setProgress(prog))
      const how = await savePdfFile(blob, `${name}.pdf`)
      const mb = blob.size / (1024 * 1024)
      const sizeLabel = mb >= 1 ? `${mb.toFixed(1)}MB` : `${Math.max(1, Math.round(blob.size / 1024))}KB`
      if (how === 'share') toast(`PDF ${pages}쪽을 만들었어요. 공유 화면에서 ‘파일에 저장’을 골라 주세요.`)
      else if (how === 'open') toast(`PDF ${pages}쪽을 새 창에서 열었어요. 화면에서 저장해 주세요.`)
      else toast(`PDF ${pages}쪽(${sizeLabel})을 내려받았어요.`)
    } catch (err) {
      console.error('[bookPdf]', err)
      toast('PDF를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-mute">
        <button type="button" className="rounded p-1 hover:bg-paper-warm" onClick={() => goStep(7, 1)} aria-label="이전 단계">
          ‹
        </button>
        <span className="font-semibold text-ink-soft">8단계 출간 파일</span>
      </div>

      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-[12px] text-white">✓</span>
        <div>
          <h1 className="h1">출간 파일이 준비됐어요</h1>
          <p className="mt-1 text-[13px] text-ink-mute">
            {p.cover.title || p.title} · {p.chapters.length}장 · {totalChars.toLocaleString('ko-KR')}자
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-[180px_1fr]">
        <div>
          <div className="overflow-hidden rounded-lg border border-ink-line shadow-card">
            <Cover cover={p.cover} />
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              { n: p.chapters.length, l: '장' },
              { n: written, l: '완성된 장' },
              { n: totalChars, l: '글자' },
            ].map((s) => (
              <div key={s.l} className="rounded-xl border border-ink-line bg-paper-card px-3 py-3">
                <p className="font-serif text-[20px] font-bold leading-none text-ink">{s.n.toLocaleString('ko-KR')}</p>
                <p className="mt-1.5 text-[11px] text-ink-mute">{s.l}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-ink-line bg-paper-card px-4 py-3 text-[12px] leading-relaxed text-ink-soft">
            판형 {size.label} · 여백 {marginMm(p.design.margin)}mm · {bookFont(p.design.font).includes('Sans') ? '고딕' : p.design.font === 'batang' ? '바탕' : '명조'}
            <br />
            ‘PDF 파일 내려받기’를 누르면 판매용 PDF가 바로 저장돼요. 휴대폰에서도 됩니다.
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        <button type="button" className="btn-primary sm:col-span-2" disabled={busy} onClick={makePdf}>
          {busy ? (
            <>
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
              PDF 만드는 중{progress.total ? ` ${progress.done}/${progress.total}쪽` : '…'}
            </>
          ) : (
            '📥 PDF 파일 내려받기'
          )}
        </button>
        <button
          type="button"
          className="btn-ghost hidden sm:inline-flex"
          disabled={busy}
          onClick={() => {
            toast('인쇄 창에서 ‘PDF로 저장’을 고를 수 있어요. (PC)')
            setTimeout(() => window.print(), 350)
          }}
        >
          🖨 인쇄하기
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            downloadText(`${name}.md`, buildMarkdown(p), 'text/markdown;charset=utf-8')
            toast('Markdown 파일을 내려받았어요.')
          }}
        >
          .md 내려받기
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            downloadText(`${name}.html`, buildHtml(p), 'text/html;charset=utf-8')
            toast('HTML 파일을 내려받았어요.')
          }}
        >
          .html 내려받기
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            downloadText(`${name}.txt`, buildTxt(p), 'text/plain;charset=utf-8')
            toast('텍스트 파일을 내려받았어요.')
          }}
        >
          .txt 내려받기
        </button>
        <button type="button" className="btn-quiet" onClick={() => goStep(4, 5)}>
          원고 더 고치기
        </button>
      </div>

      <LegalCheck compact />

      <div className="mt-6 rounded-2xl border border-ink-line bg-paper-card p-5">
        <p className="text-[12px] font-semibold text-ink-soft">함께 보면 좋은 사이트</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute">
          {p.design.learnMore !== false ? '완성 파일 끝 ‘참고 자료·더 배우기’에도 이 사이트들이 들어가 있어요(7단계에서 끌 수 있어요).' : '완성 파일에는 넣지 않았어요(7단계에서 켤 수 있어요).'}
        </p>
        <SiteCards className="mt-3" sites={recommendedSites(groupOf(p.fieldId), p.fieldId).filter((s) => s.id !== SELF_SITE).slice(0, 4)} />
      </div>

      <div className="mt-7 rounded-2xl border border-ink-line bg-paper-warm p-5">
        <p className="text-[12px] font-semibold text-ink-soft">이 책으로 더 할 수 있는 일</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute">
          완성된 책을 그대로 써서 판매 상세페이지와 추가 상품(워크시트·체크리스트)을 만들 수 있어요.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button type="button" className="btn-ghost" onClick={onDetail}>
            📄 상세페이지 만들기
          </button>
          <button type="button" className="btn-ghost" onClick={onAddons}>
            🎁 추가 상품 기획하기
          </button>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button type="button" className="btn-ghost shrink-0" onClick={() => goStep(7, 1)}>
          이전
        </button>
        <button
          type="button"
          className="btn-primary flex-1"
          onClick={() => {
            patch((prev) => ({ cover: { ...prev.cover, title: prev.cover.title || prev.title }, updatedAt: Date.now() }))
            toast('저장했어요. 왼쪽 ‘내 책 목록’에서 다시 열 수 있어요.')
          }}
        >
          이 책 저장하기
        </button>
      </div>
    </div>
  )
}
