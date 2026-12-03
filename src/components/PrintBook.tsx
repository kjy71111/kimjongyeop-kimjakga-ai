import type { BookProject } from '../types'
import { backExtras, chapterLabel, exportBody, frontExtras } from '../lib/export'
import { Markdown } from './ui'

const SIZES = {
  a4: { w: 210, h: 297, label: 'A4 · 210×297mm' },
  b5: { w: 176, h: 250, label: 'B5 · 176×250mm' },
  ebook: { w: 152, h: 229, label: '전자책 6:9 · 152×229mm' },
}

export const PAPER = SIZES

export function marginMm(m: BookProject['design']['margin']): number {
  return m === 'narrow' ? 14 : m === 'wide' ? 26 : 20
}

export function bookFont(f: BookProject['design']['font']): string {
  if (f === 'sans') return "'Noto Sans KR', sans-serif"
  if (f === 'batang') return "'Gowun Batang', 'Noto Serif KR', serif"
  return "'Noto Serif KR', 'Gowun Batang', serif"
}

/** 인쇄(PDF 저장) 전용 조판. 화면에서는 숨겨져 있다. */
export function PrintBook({ project: p }: { project: BookProject }) {
  const size = SIZES[p.design.size] ?? SIZES.b5
  const m = marginMm(p.design.margin)
  const accent = p.design.accent
  const font = bookFont(p.design.font)

  return (
    <div className="print-only" style={{ fontFamily: font, color: '#1b1b1f', background: '#fff' }}>
      <style>{`@page { size: ${size.w}mm ${size.h}mm; margin: ${m}mm; }`}</style>

      {p.design.titlePage && (
        <section className="print-break" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: `${size.h - m * 2}mm` }}>
          {p.cover.tagline && (
            <span style={{ display: 'inline-block', background: accent, color: '#fff', padding: '3px 10px', fontSize: '10pt', letterSpacing: '0.1em', marginBottom: '10mm', alignSelf: 'flex-start' }}>
              {p.cover.tagline}
            </span>
          )}
          <h1 style={{ fontSize: '26pt', lineHeight: 1.32, margin: '0 0 6mm', fontWeight: 700 }}>{p.cover.title || p.title}</h1>
          {p.cover.subtitle && <p style={{ fontSize: '12pt', color: '#555', margin: '0 0 12mm', lineHeight: 1.6 }}>{p.cover.subtitle}</p>}
          <div style={{ width: '18mm', height: '1px', background: accent, marginBottom: '6mm' }} />
          <p style={{ fontSize: '11pt', color: '#666' }}>{p.cover.author}</p>
        </section>
      )}

      {frontExtras(p).map((x) => (
        <section key={x.id} className="print-break" style={{ fontSize: '10.5pt', lineHeight: p.design.lineHeight }}>
          <p style={{ fontSize: '9pt', letterSpacing: '0.16em', color: accent, fontWeight: 700, marginBottom: '2mm' }}>{x.label}</p>
          <h2 style={{ fontSize: '15pt', fontWeight: 700, margin: '0 0 6mm', lineHeight: 1.4 }}>{x.title}</h2>
          <Markdown text={x.body} className="print-body" />
        </section>
      ))}

      <section className="print-break">
        <h2 style={{ fontSize: '15pt', fontWeight: 700, borderBottom: '1px solid #ddd', paddingBottom: '3mm', marginBottom: '6mm' }}>목차</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {p.chapters.map((c, i) => (
            <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '6mm', fontSize: '10.5pt', padding: '2mm 0', borderBottom: '1px dotted #e5e5e5' }}>
              <span>
                <span style={{ color: accent, fontWeight: 700, marginRight: '3mm' }}>{chapterLabel(p, i)}</span>
                {c.title}
              </span>
            </li>
          ))}
          {backExtras(p).map((x) => (
            <li key={x.id} style={{ fontSize: '10.5pt', padding: '2mm 0', borderBottom: '1px dotted #e5e5e5' }}>
              <span style={{ color: accent, fontWeight: 700, marginRight: '3mm' }}>{x.label}</span>
              {x.title}
            </li>
          ))}
        </ul>
      </section>

      {p.chapters.map((c, i) => (
        <section key={c.id} className="print-chapter" style={{ fontSize: '10.5pt', lineHeight: p.design.lineHeight }}>
          <p style={{ fontSize: '9pt', letterSpacing: '0.16em', color: accent, fontWeight: 700, marginBottom: '2mm' }}>{chapterLabel(p, i)}</p>
          <h2 style={{ fontSize: '17pt', fontWeight: 700, margin: '0 0 6mm', lineHeight: 1.4 }}>{c.title}</h2>
          <Markdown text={exportBody(c.body)} className="print-body" />
        </section>
      ))}

      {backExtras(p).map((x) => (
        <section key={x.id} className="print-chapter" style={{ fontSize: '10.5pt', lineHeight: p.design.lineHeight }}>
          <p style={{ fontSize: '9pt', letterSpacing: '0.16em', color: accent, fontWeight: 700, marginBottom: '2mm' }}>{x.label}</p>
          <h2 style={{ fontSize: '17pt', fontWeight: 700, margin: '0 0 6mm', lineHeight: 1.4 }}>{x.title}</h2>
          <Markdown text={x.body} className="print-body" />
        </section>
      ))}
    </div>
  )
}
