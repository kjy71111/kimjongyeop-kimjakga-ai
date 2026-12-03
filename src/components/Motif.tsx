/**
 * 오리지널 선화 모티프 — 금색 가는 선으로 그린 책·저울·모서리 장식.
 * 비트맵 이미지를 쓰지 않고 코드로만 그린다.
 */

const GOLD = '#C9A96E'

/** 사이드바·헤더 로고: 네이비 바탕 위 금색 저울 */
export function Emblem({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="12" fill="#0E1830" />
      <rect x="5" y="5" width="54" height="54" rx="8" fill="none" stroke={GOLD} strokeWidth="1.2" />
      <path d="M32 20v26M18 46h28M16 25h32" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
      <path d="M16 25l-5 11h10zM48 25l-5 11h10z" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="32" cy="18" r="2.4" fill={GOLD} />
    </svg>
  )
}

/** 네 모서리 장식(부모가 relative여야 한다) */
export function Corners({ color = GOLD, inset = 10, size = 18 }: { color?: string; inset?: number; size?: number }) {
  const s = size
  const path = `M1 ${s} V1 H${s}`
  const pos = [
    { top: inset, left: inset, rotate: 0 },
    { top: inset, right: inset, rotate: 90 },
    { bottom: inset, right: inset, rotate: 180 },
    { bottom: inset, left: inset, rotate: 270 },
  ]
  return (
    <>
      {pos.map(({ rotate, ...p }, i) => (
        <svg
          key={i}
          width={s + 2}
          height={s + 2}
          viewBox={`0 0 ${s + 2} ${s + 2}`}
          className="pointer-events-none absolute"
          style={{ ...p, transform: `rotate(${rotate}deg)` }}
          aria-hidden
        >
          <path d={path} fill="none" stroke={color} strokeWidth="1.2" />
          <circle cx="5" cy="5" r="1.4" fill={color} />
        </svg>
      ))}
    </>
  )
}

/** 히어로 오른쪽 선화: 펼친 책 위에 선 저울 */
export function BookScales({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 200" className={className} fill="none" stroke={GOLD} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {/* 바깥 원 */}
      <circle cx="120" cy="96" r="88" strokeWidth="0.8" opacity="0.55" />
      <circle cx="120" cy="96" r="80" strokeWidth="0.5" opacity="0.35" strokeDasharray="2 5" />
      {/* 저울 */}
      <path d="M120 30v92" strokeWidth="1.6" />
      <circle cx="120" cy="27" r="3.2" strokeWidth="1.4" />
      <path d="M72 46h96" strokeWidth="1.6" />
      <path d="M78 46l-14 32M78 46l14 32M162 46l-14 32M162 46l14 32" strokeWidth="1" />
      <path d="M60 78h36a18 7 0 0 1-36 0zM144 78h36a18 7 0 0 1-36 0z" strokeWidth="1.3" />
      <path d="M106 122h28l6 8h-40z" strokeWidth="1.3" />
      {/* 펼친 책 */}
      <path d="M38 146c28-10 56-10 82 4c26-14 54-14 82-4v34c-28-10-56-10-82 4c-26-14-54-14-82-4z" strokeWidth="1.5" />
      <path d="M120 150v34" strokeWidth="1.2" />
      <path d="M50 156c20-5 40-4 58 3M50 165c20-5 40-4 58 3M132 159c18-7 38-8 58-3M132 168c18-7 38-8 58-3" strokeWidth="0.8" opacity="0.8" />
    </svg>
  )
}

/** 제목 아래 짧은 골드 밑줄(가운데 마름모) */
export function GoldRule({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 10" className={className} aria-hidden>
      <path d="M0 5h52M68 5h52" stroke={GOLD} strokeWidth="1.2" />
      <path d="M60 1l4 4-4 4-4-4z" fill={GOLD} />
    </svg>
  )
}
