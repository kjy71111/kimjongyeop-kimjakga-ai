import type { BookProject, BookScale, Chapter } from '../types'

/**
 * 책 규모 — 3단계 목차 설계에서 고른다.
 * - parts: PART 수(프롤로그·에필로그를 더해 장이 된다)
 * - sections: PART 하나에 붙는 절 수 범위. 분량이 클수록 절을 늘려 한 번에 받는 글을 짧게 나눈다.
 */
export interface BookScaleDef {
  id: BookScale
  label: string
  short: string
  /** 프롤로그 + PART + 에필로그 = 장 수 */
  chapters: number
  parts: number
  /** 화면에 보여 줄 쪽수(장별 목표 분량 5,000자 기준) */
  pages: string
  /** 한 줄 설명 */
  desc: string
  sections: [number, number]
}

export const BOOK_SCALES: BookScaleDef[] = [
  {
    id: 'practical',
    label: '실용 전자책',
    short: '실용',
    chapters: 7,
    parts: 5,
    pages: '약 50~70쪽',
    desc: '짧게 읽히는 실용서 · 7장',
    sections: [2, 2],
  },
  {
    id: 'standard',
    label: '표준 단행본',
    short: '단행본',
    chapters: 15,
    parts: 13,
    pages: '약 150~200쪽',
    desc: '서점에서 보는 단행본 분량 · 15장',
    sections: [3, 4],
  },
  {
    id: 'expert',
    label: '전문서·완전판',
    short: '전문서',
    chapters: 22,
    parts: 20,
    pages: '약 250~350쪽',
    desc: '실무서·전문서 분량 · 22장',
    sections: [4, 5],
  },
]

export function scaleDef(id?: BookScale | null): BookScaleDef {
  return BOOK_SCALES.find((s) => s.id === id) ?? BOOK_SCALES[0]
}

/** 한 장에 요구할 글자 수. 앞뒤 장(프롤로그·에필로그)은 본문보다 짧게 잡는다. */
export function chapterTargetChars(targetChars: number, kind: Chapter['kind']): number {
  if (kind === 'prologue') return Math.min(targetChars, 4000)
  if (kind === 'epilogue') return Math.min(targetChars, 3000)
  return targetChars
}

/** 책 전체 예상 글자 수·쪽수(공백 제외 글자 수 기준, 한 쪽 650자 안팎) */
export function expectedVolume(p: BookProject, chapters = p.chapters.length || scaleDef(p.bookScale).chapters) {
  const parts = Math.max(chapters - 2, 0)
  const chars = chapterTargetChars(p.targetChars, 'prologue') + parts * p.targetChars + chapterTargetChars(p.targetChars, 'epilogue')
  return { chapters, chars, pages: Math.round(chars / 650 / 10) * 10 }
}

/** '약 12만 자' 처럼 읽기 좋게 */
export function charsLabel(chars: number): string {
  if (chars >= 10000) {
    const man = chars / 10000
    return `약 ${man >= 10 ? Math.round(man) : man.toFixed(1).replace(/\.0$/, '')}만 자`
  }
  return `약 ${chars.toLocaleString('ko-KR')}자`
}
