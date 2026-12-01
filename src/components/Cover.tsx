import type { CoverSpec, CoverStyleId } from '../types'

export const COVER_STYLES: { id: CoverStyleId; label: string; hint: string }[] = [
  { id: 'modern-white', label: '모던 화이트', hint: '깔끔한 자기계발서' },
  { id: 'deep-navy', label: '딥 네이비', hint: '신뢰감 있는 전문서' },
  { id: 'crimson', label: '크림슨 임팩트', hint: '눈에 띄는 베스트셀러' },
  { id: 'forest', label: '포레스트 그린', hint: '차분한 에세이' },
  { id: 'sand', label: '샌드 베이지', hint: '따뜻한 실용서' },
  { id: 'ink-serif', label: '잉크 세리프', hint: '문학적인 표지' },
]

const themes: Record<CoverStyleId, { bg: string; fg: string; sub: string; accent: string; font: string }> = {
  'modern-white': { bg: '#ffffff', fg: '#14161b', sub: '#5c6069', accent: '#c8102e', font: '"Noto Serif KR", serif' },
  'deep-navy': { bg: '#14203a', fg: '#f4f2ec', sub: '#b9c2d6', accent: '#d8b56a', font: '"Noto Serif KR", serif' },
  crimson: { bg: '#c8102e', fg: '#ffffff', sub: '#ffd9d3', accent: '#ffffff', font: '"Noto Serif KR", serif' },
  forest: { bg: '#17382c', fg: '#f0ece0', sub: '#b9cdc0', accent: '#d8c48d', font: '"Noto Serif KR", serif' },
  sand: { bg: '#efe6d6', fg: '#3a2f22', sub: '#6f6252', accent: '#a4603a', font: '"Noto Serif KR", serif' },
  'ink-serif': { bg: '#17181c', fg: '#f6f4ef', sub: '#a9a6a0', accent: '#f6f4ef', font: '"Noto Serif KR", serif' },
}

export function Cover({ cover, className = '' }: { cover: CoverSpec; className?: string }) {
  const t = themes[cover.style] ?? themes['modern-white']
  const title = cover.title || '책 제목을 넣어 주세요'
  const subtitle = cover.subtitle || ''
  const author = cover.author || ''
  const isLight = cover.style === 'modern-white' || cover.style === 'sand'

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden ${className}`}
      style={{ background: t.bg, color: t.fg, containerType: 'inline-size' }}
    >
      {cover.style === 'modern-white' && (
        <div className="absolute inset-0">
          <div className="absolute left-0 top-0 h-full w-[7%]" style={{ background: '#c8102e' }} />
        </div>
      )}
      {cover.style === 'ink-serif' && (
        <div className="absolute inset-[4.5%] border" style={{ borderColor: 'rgba(246,244,239,0.35)' }} />
      )}
      {cover.style === 'sand' && (
        <div className="absolute inset-x-0 top-[38%] h-[1px]" style={{ background: 'rgba(58,47,34,0.2)' }} />
      )}

      <div className="relative flex h-full flex-col justify-between p-[9cqi]">
        <div className="flex items-center gap-2" style={{ color: t.sub }}>
          <span style={{ fontSize: '2.6cqi', letterSpacing: '0.22em' }}>E-BOOK</span>
          <span className="h-[1px] flex-1" style={{ background: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.18)' }} />
        </div>

        <div className="pb-[2cqi]">
          {cover.tagline && (
            <p className="mb-[3cqi] inline-block px-2 py-1" style={{ background: t.accent, color: isLight ? '#fff' : t.bg, fontSize: '3.1cqi', fontWeight: 700 }}>
              {cover.tagline}
            </p>
          )}
          <h1
            className="font-bold leading-[1.28] tracking-tight"
            style={{ fontFamily: t.font, fontSize: title.length > 24 ? '8.6cqi' : '10.4cqi' }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-[4cqi] leading-[1.6]" style={{ color: t.sub, fontSize: '3.6cqi' }}>
              {subtitle}
            </p>
          )}
        </div>

        <div>
          <div className="mb-[3cqi] h-[1px] w-[22%]" style={{ background: t.accent }} />
          <p style={{ color: t.sub, fontSize: '3.2cqi' }}>{author}</p>
        </div>
      </div>
    </div>
  )
}
