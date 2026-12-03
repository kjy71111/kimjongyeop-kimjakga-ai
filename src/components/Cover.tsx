import type { CoverSpec, CoverStyleId } from '../types'

export const COVER_STYLES: { id: CoverStyleId; label: string; hint: string }[] = [
  { id: 'deep-navy', label: '네이비 골드', hint: '신뢰감 있는 전문서' },
  { id: 'modern-white', label: '아이보리 클래식', hint: '단정한 실무서' },
  { id: 'crimson', label: '버건디 포인트', hint: '눈에 띄는 강의 교재' },
  { id: 'forest', label: '딥 슬레이트', hint: '차분한 해설서' },
  { id: 'sand', label: '샌드 리넨', hint: '따뜻한 안내서' },
  { id: 'ink-serif', label: '잉크 세리프', hint: '문학적인 표지' },
]

// id는 저장된 책과 호환되도록 그대로 두고, 색만 새 팔레트로 바꿨다.
const themes: Record<CoverStyleId, { bg: string; fg: string; sub: string; accent: string; font: string }> = {
  'modern-white': { bg: '#FBF8F1', fg: '#14213D', sub: '#5B6476', accent: '#9A7742', font: '"Noto Serif KR", serif' },
  'deep-navy': { bg: '#0E1830', fg: '#F6F3EC', sub: '#B8C0D0', accent: '#C9A96E', font: '"Noto Serif KR", serif' },
  crimson: { bg: '#9A3B2B', fg: '#FBF8F1', sub: '#EBD3CB', accent: '#F6F3EC', font: '"Noto Serif KR", serif' },
  forest: { bg: '#26324A', fg: '#F6F3EC', sub: '#C2C8D4', accent: '#C9A96E', font: '"Noto Serif KR", serif' },
  sand: { bg: '#EFEAE0', fg: '#14213D', sub: '#5B6476', accent: '#9A7742', font: '"Noto Serif KR", serif' },
  'ink-serif': { bg: '#14213D', fg: '#F6F3EC', sub: '#A9B0BE', accent: '#F6F3EC', font: '"Noto Serif KR", serif' },
}

export function Cover({ cover, className = '' }: { cover: CoverSpec; className?: string }) {
  const t = themes[cover.style] ?? themes['deep-navy']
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
          <div className="absolute left-0 top-0 h-full w-[6%]" style={{ background: '#0E1830' }} />
          <div className="absolute top-0 h-full w-[0.6%]" style={{ left: '6%', background: '#C9A96E' }} />
        </div>
      )}
      {cover.style === 'deep-navy' && (
        <>
          <div className="absolute inset-[5%] border" style={{ borderColor: 'rgba(201,169,110,0.55)' }} />
          <div className="absolute inset-[6.4%] border" style={{ borderColor: 'rgba(201,169,110,0.25)' }} />
        </>
      )}
      {cover.style === 'ink-serif' && (
        <div className="absolute inset-[4.5%] border" style={{ borderColor: 'rgba(246,244,239,0.35)' }} />
      )}
      {cover.style === 'sand' && (
        <div className="absolute inset-x-0 top-[38%] h-[1px]" style={{ background: 'rgba(58,47,34,0.2)' }} />
      )}

      <div className="relative flex h-full flex-col justify-between p-[9cqi]">
        <div className="flex items-center gap-2" style={{ color: t.sub }}>
          <span style={{ fontSize: '2.6cqi', letterSpacing: '0.22em' }}>PRACTICE BOOK</span>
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
