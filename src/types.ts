export type Relation = 'done' | 'doing' | 'interested'

export type Demand = 'very-high' | 'high' | 'global'

export interface NicheCard {
  title: string
  /** 기본 엔진이 제목에 쓰는 짧은 명사구(없으면 title을 줄여 쓴다) */
  core?: string
  sub: string
}

export interface Angle {
  head: string
  sub: string
  hook: string
}

export interface Lexicon {
  readers: string[]
  pains: string[]
  causes: string[]
  objects: string[]
  actions: string[]
  metrics: string[]
  scenes: string[]
  myths: string[]
  wins: string[]
  angles: Angle[]
}

/** 1단계 분야 묶음(탭) */
export type FieldGroupId = 'law' | 'ai' | 'money' | 'life' | 'property' | 'biz' | 'edu' | 'health' | 'it' | 'writing'

/** 법률 분야 목차 뼈대 한 칸(프롤로그 1 + PART 5 + 에필로그 1 = 7칸) */
export interface LegalOutlineItem {
  kind: ChapterKind
  title: string
  sections: string[]
}

/** 법률 분야 전용 규칙: 목차 템플릿 · 필수 소재 · 주의 규칙 */
export interface LegalSpec {
  outlineTemplate: LegalOutlineItem[]
  mustInclude: string[]
  rules: string[]
}

export interface FieldDef {
  id: string
  label: string
  emoji: string
  desc: string
  niches: NicheCard[]
  lex: Lexicon
  /** 법률 그룹 분야만 가진다 */
  legal?: LegalSpec
}

export interface TopicIdea {
  id: string
  title: string
  subtitle: string
  demand: Demand
  badges: string[]
  target: string
  hook: string
  outline: string[]
  rank: number
}

export interface Section {
  id: string
  title: string
}

export type ChapterKind = 'prologue' | 'part' | 'epilogue'

export interface Chapter {
  id: string
  kind: ChapterKind
  title: string
  badges: string[]
  summary: string
  change: string
  sections: Section[]
  body: string
  words: number
  /** 본문을 만든 방식: AI / 기본 엔진 / AI 실패 뒤 사용자가 고른 기본 엔진 대체('예시 문장') */
  gen?: 'ai' | 'demo' | 'fallback'
  /** 마지막 AI 쓰기가 실패한 이유. 있으면 '실패 · 다시 쓰기'로 표시한다. */
  error?: string
  /** AI 응답이 출력 한도에서 잘려 끝이 비었을 수 있음 */
  truncated?: boolean
  /** 4단계 장별 개요(불릿 6~8개). 확정한 개요로만 본문을 쓴다. */
  brief?: string[]
  briefConfirmed?: boolean
}

/**
 * 자료 조사 수치의 출처.
 * - material: 작가가 준 자료에서 실제로 센 값(이때만 숫자를 보여 준다)
 * - estimate: AI 모드 — 숫자 없이 'AI 추정' 배지만
 * - none: 자료 없음 — '직접 조사 권장'
 * - off: 사용자가 그 출처를 끔
 */
export type StatSource = 'material' | 'estimate' | 'none' | 'off'

export interface StatCell {
  value: number | null
  source: StatSource
}

export interface ResearchStats {
  videos: StatCell
  comments: StatCell
  papers: StatCell
}

/**
 * 작가가 직접 붙인 파일에서 뽑은 글.
 * 읽기는 브라우저 안에서만 하고(외부 서버 업로드 없음), 뽑은 글은 이 브라우저(localStorage)에만 남는다.
 */
export interface AttachedFile {
  id: string
  name: string
  /** 소문자 확장자: txt · md · csv · json · pdf · hwpx · hwp · docx · xlsx · xls */
  ext: string
  /** 화면 배지에 쓰는 형식 이름 */
  kindLabel: string
  size: number
  /** 뽑아낸 글자 수(공백 제외) */
  chars: number
  /** 뽑아낸 글(앞부분만 보관, 최대 30,000자) */
  text: string
  /** 일부만 뽑았거나 원문을 확인해야 할 때 안내 */
  warn?: string
  /** 뽑지 못했을 때 이유 */
  error?: string
  addedAt: number
}

export interface EvidenceItem {
  label: string
  kind: string
  note: string
}

export interface ResearchReport {
  stats: ResearchStats
  /** 만든 엔진. 예전 저장본에는 없다. */
  origin?: 'ai' | 'demo'
  insight: string
  summary: string
  painPoints: string[]
  evidence: EvidenceItem[]
  differentiators: string[]
  keywords: string[]
}

export interface CoverSpec {
  title: string
  subtitle: string
  author: string
  style: CoverStyleId
  tagline: string
}

export type CoverStyleId = 'modern-white' | 'deep-navy' | 'crimson' | 'forest' | 'sand' | 'ink-serif'

export type PaperSize = 'a4' | 'b5' | 'ebook'

export interface DesignSpec {
  size: PaperSize
  font: 'serif' | 'sans' | 'batang'
  margin: 'narrow' | 'normal' | 'wide'
  accent: string
  lineHeight: number
  titlePage: boolean
  /** 완성 파일 끝에 '참고 자료·더 배우기'(연계 사이트)를 넣을지. 없으면 넣는다(기본 켬). */
  learnMore?: boolean
}

export interface DetailPage {
  headline: string
  subhead: string
  promises: string[]
  story: string[]
  forWhom: string[]
  faq: { q: string; a: string }[]
  price: string
  cta: string
}

export interface AddonProduct {
  kind: string
  title: string
  purpose: string
  items: string[]
}

export interface AddonBundle {
  intro: string
  products: AddonProduct[]
  bundleTitle: string
  bundleCopy: string
  price: string
}

export interface InterviewAnswer {
  q: string
  a: string
}

/** 저자 프로필 — 여러 책에서 재사용한다. */
export interface AuthorProfile {
  id: string
  name: string
  /** 어조: 기본 문체 + 자유 서술 */
  tone: 'friendly' | 'expert' | 'workbook'
  toneNote: string
  readers: string
  career: string
  expertise: string
  /** 대표 문장(3개 이상 권장) */
  signatureSentences: string[]
  favoritePhrases: string[]
  avoidPhrases: string[]
  bookPurpose: string
  updatedAt: number
}

/** 책별 예외 설정 — 비어 있는 칸은 공용 프로필 값을 따른다. */
export type AuthorOverride = Partial<Omit<AuthorProfile, 'id' | 'updatedAt'>>

export type TopicCount = 10 | 18 | 24

/** 장별 목표 분량(공백 제외 글자 수) */
export type TargetChars = 4000 | 5000 | 6000 | 8000 | 10000

/** 책 규모 — 3단계에서 고른다. PART 수와 장마다 붙는 절 수가 달라진다. */
export type BookScale = 'practical' | 'standard' | 'expert'

export interface BookProject {
  id: string
  createdAt: number
  updatedAt: number
  title: string
  step: number
  subStep: number
  fieldId: string
  customFieldLabel: string
  niche: string
  relation: Relation | null
  experience: string
  mixGlobal: boolean
  topics: TopicIdea[]
  selectedTopicId: string | null
  research: {
    youtube: boolean
    papers: boolean
    depth: 'light' | 'normal' | 'deep'
    ownMaterial: string
    /** 붙인 파일에서 뽑은 자료(2단계) */
    attachments: AttachedFile[]
    done: boolean
    report: ResearchReport | null
  }
  interview: InterviewAnswer[]
  interviewSkipped: boolean
  outlineConfirmed: boolean
  chapters: Chapter[]
  writeMode: 'one' | 'all' | null
  voiceSample: string
  ownManuscript: string
  /** 이미 써 둔 원고 파일(4단계) */
  manuscriptFiles: AttachedFile[]
  tone: 'friendly' | 'expert' | 'workbook'
  polish: { readability: boolean; summaryBox: boolean; appliedAt: number | null }
  cover: CoverSpec
  design: DesignSpec
  detailPage: DetailPage | null
  addons: AddonBundle | null
  /** 이 책에 쓰는 저자 프로필(없으면 null) */
  authorId: string | null
  authorOverride: AuthorOverride
  topicCount: TopicCount
  /** 책 규모(실용 전자책·표준 단행본·전문서) */
  bookScale: BookScale
  /** 장별 목표 분량 */
  targetChars: TargetChars
}

export type AiProvider = 'demo' | 'web' | 'gemini' | 'anthropic' | 'openai'

/** 구독 웹 연동에서 쓰는 AI 서비스 */
export type AiWebTarget = 'claude' | 'chatgpt' | 'gemini'

export interface AiSettings {
  provider: AiProvider
  /** 구독 웹 연동에서 프롬프트를 복사해 갈 서비스 */
  webTarget: AiWebTarget
  /** 키 보관: 이 브라우저에 저장(local) / 이번 세션만(session, 탭을 닫으면 사라짐) */
  keyStorage: 'local' | 'session'
  geminiKey: string
  geminiModel: string
  anthropicKey: string
  anthropicModel: string
  openaiKey: string
  openaiModel: string
}
