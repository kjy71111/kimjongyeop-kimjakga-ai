import type { FieldGroupId } from '../types'

/*
 * 연계 사이트 — 링크는 이 파일 한 곳에서만 관리한다.
 * 여기만 고치면 화면 카드와 완성 파일의 '참고 자료·더 배우기'에 함께 반영된다.
 * 추적용 매개변수(UTM 등)는 붙이지 않는다.
 */

export type SiteId =
  | 'claude-guide'
  | 'homepage'
  | 'law-home'
  | 'kimsabu'
  | 'masking'
  | 'judge-game'
  | 'courtroom-clue'
  | 'kimjakga'

export interface Site {
  id: SiteId
  name: string
  url: string
  desc: string
  emoji: string
}

export const SITES: Site[] = [
  { id: 'claude-guide', name: '클로드 완전 활용 가이드', url: 'https://claude-complete-guide-one.vercel.app', desc: '클로드를 처음부터 실무까지 배우는 강의 사이트', emoji: '🎓' },
  { id: 'homepage', name: '변호사 김종엽 · AI 용어 지도', url: 'https://my-homepage-theta-one.vercel.app', desc: 'AI 용어를 지도처럼 한눈에 정리한 개인 홈페이지', emoji: '🗺️' },
  { id: 'law-home', name: '김종엽 변호사 법률 홈페이지', url: 'https://kimjongyeop-law.vercel.app', desc: '업무 분야와 상담 안내', emoji: '⚖️' },
  { id: 'kimsabu', name: '김사부 투자비서·주식공부', url: 'https://kimsabustudy.com', desc: '투자 공부를 돕는 비서와 학습 자료', emoji: '📈' },
  { id: 'masking', name: '김사부의 서면 마스킹', url: 'https://seomyeon-masking.vercel.app', desc: '서면 속 실명·개인정보를 가리는 도구', emoji: '🕶️' },
  { id: 'judge-game', name: '당신이 판사라면?', url: 'https://kimjongyeop-judge-game.vercel.app', desc: '판례로 배우는 판결 게임', emoji: '🧑‍⚖️' },
  { id: 'courtroom-clue', name: '이의 있음!', url: 'https://kimjongyeop-courtroom-clue.vercel.app', desc: '법정 추리 보드게임', emoji: '🔎' },
  { id: 'kimjakga', name: '김작가 AI 전자책 생성기', url: 'https://kimjongyeop-kimjakga-ai.vercel.app', desc: '지금 쓰고 있는 이 앱', emoji: '📘' },
]

export const SELF_SITE: SiteId = 'kimjakga'

export function site(id: SiteId): Site {
  return SITES.find((s) => s.id === id)!
}

/** 분야(그룹·세부)별 추천 순서. 법률 그룹은 AI 용어 지도·강의 사이트를 맨 앞에. */
export function recommendedSites(group: FieldGroupId, fieldId: string): Site[] {
  let ids: SiteId[]
  if (group === 'law') {
    ids = ['homepage', 'claude-guide', 'law-home']
    if (fieldId === 'law-docs' || fieldId === 'law-ai' || fieldId === 'law-practice') ids.push('masking')
    if (['law-criminal', 'law-civil', 'law-family', 'law-rehab', 'law-precedent', 'law-life'].includes(fieldId)) ids.push('judge-game', 'courtroom-clue')
  } else if (group === 'money') {
    ids = ['kimsabu', 'claude-guide', 'homepage']
  } else if (group === 'property') {
    ids = ['law-home', 'homepage', 'claude-guide']
  } else if (group === 'ai') {
    ids = ['claude-guide', 'homepage']
  } else {
    ids = ['claude-guide', 'homepage']
  }
  return ids.map(site)
}

export const LEARN_MORE_TITLE = '참고 자료·더 배우기'

/** 완성 파일 끝 '참고 자료·더 배우기'에 넣을 사이트(이 앱 자신은 뺀다). */
export function learnMoreSites(group: FieldGroupId, fieldId: string): Site[] {
  return recommendedSites(group, fieldId).filter((s) => s.id !== SELF_SITE).slice(0, 4)
}

export function learnMoreMarkdown(sites: Site[]): string {
  const lines = ['이 책과 함께 보면 좋은 곳을 모았습니다. 주소를 그대로 입력하면 열립니다.', '']
  for (const s of sites) lines.push(`- **${s.name}** — ${s.desc}  ${s.url}`)
  return lines.join('\n')
}
