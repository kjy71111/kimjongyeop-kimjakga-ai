import type { BookProject } from '../types'
import { getField } from '../data/fields'

/*
 * 법률 인용 안전장치(로컬, AI 호출 없음)
 * 1) 본문의 판례번호·조문을 찾아 바로 뒤에 [근거 확인 필요]를 붙인다(이미 붙어 있으면 그대로).
 * 2) 찾아낸 인용을 장 위치와 함께 모아 '사실 확인 체크리스트'를 만든다.
 * 3) 사람 실명처럼 보이는 표현을 찾아 경고만 한다(자동 삭제하지 않음).
 */

export const CHECK_MARK = '[근거 확인 필요]'

// 사건부호: 긴 것부터(가합·고단 등이 한 글자 부호보다 먼저 맞도록)
const CASE_CODES = [
  '가합', '가단', '가소', '고합', '고단', '고정', '고약', '구합', '구단', '드합', '드단', '느합', '느단',
  '카합', '카단', '카기', '재다', '재도', '초기', '회합', '회단', '하합', '하단', '개회', '헌마', '헌바', '헌가', '헌라',
  '다', '나', '도', '노', '두', '누', '므', '르', '스', '브', '마', '라', '그', '후', '허', '모', '오', '구',
]
const CASE_RE = new RegExp(
  `(?<![0-9])(?:19|20)\\d{2}(?:${CASE_CODES.join('|')})\\d{1,6}(?![0-9])(?:\\s?(?:전원합의체\\s?)?(?:판결|결정))?`,
  'g',
)
// 「법령명」 또는 '○○법/령/규칙' + 제n조(의n)(제n항)(제n호)(본문·단서)
const STATUTE_RE =
  /(?:(?:「[^」\n]{1,40}」|[가-힣]{1,20}(?:법|령|규칙))\s?)?제\s?\d{1,4}\s?조(?:의\s?\d{1,3})?(?:\s?제\s?\d{1,3}\s?항)?(?:\s?제\s?\d{1,3}\s?호)?(?:\s?(?:본문|단서|전단|후단))?/g

export type CitationKind = 'case' | 'statute'

export interface Citation {
  kind: CitationKind
  text: string
  index: number
  end: number
}

/** 한 덩어리 글에서 판례·조문 인용을 찾는다(제목 줄 포함, 위치순). */
export function findCitations(text: string): Citation[] {
  const out: Citation[] = []
  for (const m of text.matchAll(CASE_RE)) out.push({ kind: 'case', text: m[0], index: m.index!, end: m.index! + m[0].length })
  for (const m of text.matchAll(STATUTE_RE)) {
    const s = m.index!
    const e = s + m[0].length
    // 판례번호 안쪽과 겹치면 건너뛴다
    if (out.some((c) => c.kind === 'case' && s < c.end && e > c.index)) continue
    out.push({ kind: 'statute', text: m[0].trim(), index: s, end: e })
  }
  return out.sort((a, b) => a.index - b.index)
}

/** 인용 바로 뒤에 [근거 확인 필요]가 없으면 붙인다. 제목(#) 줄은 건드리지 않는다. 여러 번 불러도 결과가 같다. */
export function markCitations(md: string): string {
  if (!md) return md
  return md
    .split('\n')
    .map((line) => {
      if (/^\s*#/.test(line)) return line
      const cites = findCitations(line)
      if (!cites.length) return line
      let out = ''
      let last = 0
      // 인용마다 하나씩 붙인다(이어진 인용 '제750조, 제751조'도 각각)
      cites.forEach((c) => {
        out += line.slice(last, c.end)
        last = c.end
        const after = line.slice(c.end)
        if (/^\s*[)）」』"”']*\s*\[근거 확인 필요\]/.test(after)) return
        // 닫는 괄호·따옴표 뒤에 붙인다
        const closing = /^[)）」』"”']+/.exec(after)?.[0] ?? ''
        out += closing + ' ' + CHECK_MARK
        last += closing.length
      })
      return out + line.slice(last)
    })
    .join('\n')
}

export interface ChecklistItem {
  chapterIndex: number
  kind: CitationKind
  text: string
  context: string
}

/** 책 전체의 인용 목록(같은 장의 같은 인용은 한 번만). */
export function collectCitations(p: BookProject): ChecklistItem[] {
  const out: ChecklistItem[] = []
  p.chapters.forEach((c, ci) => {
    const seen = new Set<string>()
    // 제목(#) 줄은 길이를 유지한 채 비워서 위치가 어긋나지 않게 한다
    const body = (c.body || '').replace(/^\s*#.*$/gm, (h) => ' '.repeat(h.length))
    for (const cite of findCitations(body)) {
      const key = cite.text.replace(/\s/g, '')
      if (seen.has(key)) continue
      seen.add(key)
      const ctx = body.slice(Math.max(0, cite.index - 28), cite.end + 20).replace(/\[근거 확인 필요\]/g, '').replace(/\s+/g, ' ').trim()
      out.push({ chapterIndex: ci, kind: cite.kind, text: cite.text, context: ctx })
    }
  })
  return out
}

/* ---------- 실명 경고 ---------- */

const SURNAMES = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부복태목형피두감음빈동온호범좌팽승간상갈시화견당'
// 이름 뒤에 오는 호칭(“홍길동 씨”, “김철수님”, “이영희 의뢰인”)
const NAME_RE = new RegExp(`(?<![가-힣])([${SURNAMES}][가-힣]{1,2})\\s?(씨|님|의뢰인|피고인|피의자|원고|피고|고소인)`, 'g')
// 이름처럼 보이지만 이름이 아닌 말
const NOT_NAME = new Set([
  '담당', '상대', '국선', '사선', '전담', '주임', '부장', '해당', '당시', '이번', '우리', '모든', '여러', '다른', '고객', '선배', '후배',
  '정말', '조금', '오늘', '이분', '저분', '그분', '김모', '이모', '박모', '최모', '정모', '강모', '조모', '윤모', '장모', '임모',
  '사장', '원장', '회장', '과장', '대리', '차장', '실장', '팀장', '이사', '대표', '고소', '고발', '피해', '가해', '변호', '선생',
  '이혼', '전처', '전남', '시부', '시모', '장인', '부모', '자녀', '형제', '남편', '아내', '아들', '동생', '조부', '조카', '친구',
])

export interface NameHit {
  chapterIndex: number
  name: string
  snippet: string
}

/** 실명으로 보이는 표현(가명 A씨·갑·을, 김모 씨 등은 제외). 경고용이라 틀릴 수 있다. */
export function findRealNameHints(p: BookProject): NameHit[] {
  const out: NameHit[] = []
  p.chapters.forEach((c, ci) => {
    const seen = new Set<string>()
    for (const m of (c.body || '').matchAll(NAME_RE)) {
      const name = m[1]
      if (NOT_NAME.has(name) || /모$/.test(name) || /^[가-힣]○+$/.test(name) || seen.has(name)) continue
      seen.add(name)
      const i = m.index!
      out.push({ chapterIndex: ci, name, snippet: (c.body || '').slice(Math.max(0, i - 16), i + m[0].length + 16).replace(/\s+/g, ' ') })
    }
  })
  return out
}

/* ---------- 완성 파일용 고지·체크리스트 ---------- */

/** 법률 고지 페이지를 넣을 책인가: 법률 분야이거나, 본문에 판례·조문 인용이 있으면. */
export function needsLegalNotice(p: BookProject): boolean {
  if (getField(p.fieldId).legal) return true
  return p.chapters.some((c) => findCitations(c.body || '').length > 0)
}

export const LEGAL_NOTICE_TITLE = '이 책을 읽기 전에'

export function legalNoticeMarkdown(p: BookProject): string {
  const author = p.cover.author?.trim()
  return [
    '이 책은 **AI가 쓴 초안을 바탕으로** 만든 책이며, 일반적인 법률 정보를 담고 있습니다.',
    '',
    '- 이 책은 **법률 자문이 아닙니다.** 개별 사건에 대한 판단은 사실관계에 따라 달라지므로, 실제 사건은 변호사 등 전문가와 상담하시기 바랍니다.',
    `- 본문에 인용된 판례·조문에는 ${CHECK_MARK} 표시가 붙어 있습니다. **인용은 반드시 원문(법령·판결문)으로 직접 확인**해 주세요.`,
    '- 법령과 판례는 바뀔 수 있습니다. 이 책의 내용은 글을 쓴 시점을 기준으로 합니다.',
    '- 책 속 사례의 인물은 모두 가명이며, 사건을 특정할 수 있는 정보는 바꾸어 썼습니다.',
    '',
    `책 끝의 **사실 확인 체크리스트**에 본문에서 찾아낸 인용을 모두 모아 두었습니다.${author ? ` — ${author}` : ''}`,
  ].join('\n')
}

export const CHECKLIST_TITLE = '사실 확인 체크리스트'

export function checklistMarkdown(p: BookProject, labelOf: (index: number) => string): string {
  const items = collectCitations(p)
  if (!items.length) {
    return ['본문에서 판례번호나 조문 인용을 찾지 못했습니다.', '', '- □ 본문에 쓴 법률 내용이 최신 법령과 맞는지 확인했다', '- □ 사례 인물이 모두 가명인지 확인했다'].join('\n')
  }
  const lines = [`본문에서 찾은 인용 ${items.length}건입니다. 원문으로 확인한 뒤 □에 표시하세요.`, '']
  items.forEach((it) => {
    lines.push(`- □ **${it.text.replace(/\s*\[근거 확인 필요\]/g, '')}** (${it.kind === 'case' ? '판례' : '조문'} · ${labelOf(it.chapterIndex)}) — …${it.context}…`)
  })
  lines.push('', '- □ 사례 인물이 모두 가명인지 확인했다', '- □ 법령이 개정되지 않았는지 확인했다')
  return lines.join('\n')
}
