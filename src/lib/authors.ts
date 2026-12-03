import type { AuthorOverride, AuthorProfile, BookProject } from '../types'

/*
 * 저자 프로필 저장소.
 * - 프로필은 책과 따로 저장해 여러 책에서 재사용한다(localStorage 'kimjakga.authors.v1').
 * - 책마다 authorOverride로 일부 칸만 덮어쓸 수 있다(책별 예외 설정). 빈 칸은 공용 값을 따른다.
 * - AI 프롬프트는 effectiveAuthor(p)를 읽으므로 호출하는 쪽이 프로필을 넘길 필요가 없다.
 */

const KEY = 'kimjakga.authors.v1'

export function newAuthor(name = '김종엽'): AuthorProfile {
  return {
    id: 'au-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    tone: 'expert',
    toneNote: '',
    readers: '',
    career: '',
    expertise: '',
    signatureSentences: [],
    favoritePhrases: [],
    avoidPhrases: [],
    bookPurpose: '',
    updatedAt: Date.now(),
  }
}

export function readAuthors(): AuthorProfile[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.map((a) => ({ ...newAuthor(), ...a })) : []
  } catch {
    return []
  }
}

export function writeAuthors(list: AuthorProfile[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

const isEmpty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length === 0)

/** 공용 프로필 + 책별 예외 → 이 책에 실제로 적용할 프로필. 프로필이 없으면 null. */
export function mergeAuthor(base: AuthorProfile | null, override: AuthorOverride | undefined): AuthorProfile | null {
  if (!base) return null
  const out: AuthorProfile = { ...base }
  for (const [k, v] of Object.entries(override ?? {})) {
    if (!isEmpty(v)) (out as unknown as Record<string, unknown>)[k] = v
  }
  return out
}

export function effectiveAuthor(p: BookProject, list: AuthorProfile[] = readAuthors()): AuthorProfile | null {
  const base = list.find((a) => a.id === p.authorId) ?? null
  return mergeAuthor(base, p.authorOverride)
}

/** 덮어쓴 칸 이름 목록(화면 표시용) */
export function overriddenKeys(override: AuthorOverride | undefined): string[] {
  return Object.entries(override ?? {})
    .filter(([, v]) => !isEmpty(v))
    .map(([k]) => k)
}

export const TONE_LABEL: Record<AuthorProfile['tone'], string> = {
  friendly: '친근한 대화체(~해요)',
  expert: '전문가 신뢰체(~합니다)',
  workbook: '실전 워크북체(짧은 문장, 체크리스트)',
}

/** 시스템 프롬프트에 넣을 저자 블록. 프로필이 없으면 빈 문자열. */
export function authorSystemBlock(a: AuthorProfile | null): string {
  if (!a) return ''
  const lines = [
    '',
    '[저자 프로필 — 이 책은 아래 저자가 직접 쓴 책처럼 읽혀야 합니다]',
    `- 저자: ${a.name || '(이름 없음)'}`,
    `- 어조: ${TONE_LABEL[a.tone]}${a.toneNote.trim() ? ` / ${a.toneNote.trim()}` : ''}`,
    a.readers.trim() && `- 독자층: ${a.readers.trim()}`,
    a.career.trim() && `- 경력: ${a.career.trim()}`,
    a.expertise.trim() && `- 전문 분야: ${a.expertise.trim()}`,
    a.bookPurpose.trim() && `- 책의 목적: ${a.bookPurpose.trim()}`,
    a.favoritePhrases.length > 0 && `- 즐겨 쓰는 표현(자연스러울 때만): ${a.favoritePhrases.join(', ')}`,
    a.avoidPhrases.length > 0 && `- 절대 쓰지 않는 표현: ${a.avoidPhrases.join(', ')}`,
    a.signatureSentences.length > 0 &&
      `- 저자의 대표 문장(문장 길이·리듬·어미를 이 문장들에 맞추되, 그대로 베끼지는 않습니다):\n${a.signatureSentences.map((x) => `  · ${x}`).join('\n')}`,
  ]
  return lines.filter(Boolean).join('\n')
}

/** 여러 줄 입력 → 목록 */
export const toList = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((x) => x.replace(/^\s*[-•·*]\s*/, '').trim())
    .filter(Boolean)
