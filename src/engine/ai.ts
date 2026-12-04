import type { AddonBundle, AiSettings, BookProject, Chapter, DetailPage, ResearchReport, TopicIdea } from '../types'
import { getField } from '../data/fields'
import { buildContext } from './demo'
import { buildStats } from '../lib/researchStats'
import { authorSystemBlock, effectiveAuthor } from '../lib/authors'
import { LEGAL_COMMON_RULES } from '../data/fieldsLaw'
import { markCitations } from '../lib/legal'
import { manuscriptMaterial, researchMaterial } from '../lib/material'
import { ensureSession, goGate } from '../lib/session'

export class AiError extends Error {
  status?: number
  /** 429·5xx·네트워크 오류처럼 잠시 뒤 다시 하면 될 수 있는 오류 */
  retryable: boolean
  /** 출력 한도에 걸려 응답 끝이 잘림 */
  truncated: boolean
  retryAfterMs?: number
  constructor(message: string, opts: { status?: number; retryable?: boolean; truncated?: boolean; retryAfterMs?: number } = {}) {
    super(message)
    this.name = 'AiError'
    this.status = opts.status
    this.retryable = !!opts.retryable
    this.truncated = !!opts.truncated
    this.retryAfterMs = opts.retryAfterMs
  }
}

export function isAiReady(s: AiSettings): boolean {
  if (s.provider === 'gemini') return !!s.geminiKey.trim()
  if (s.provider === 'anthropic') return !!s.anthropicKey.trim()
  if (s.provider === 'openai') return !!s.openaiKey.trim()
  return false
}

/** AI 응답 본문과 '출력 한도에서 잘렸는지' 여부 */
export interface AiResult {
  text: string
  truncated: boolean
}

/** 장 하나(최대 6,000자 안팎)를 한 번에 받을 수 있는 출력 한도 */
const GEMINI_MAX_OUTPUT = 32768 // 2.5 계열은 생각(thinking) 토큰도 이 한도에서 빠진다
const ANTHROPIC_MAX_OUTPUT = 16000
const OPENAI_MAX_OUTPUT = 16000

async function callGemini(s: AiSettings, system: string, prompt: string, json: boolean): Promise<AiResult> {
  const model = s.geminiModel || 'gemini-2.5-flash'
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(s.geminiKey.trim())}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.95,
          maxOutputTokens: GEMINI_MAX_OUTPUT,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    },
  )
  if (!res.ok) throw await errorFrom(res, 'Gemini')
  const data = await res.json()
  const cand = data?.candidates?.[0]
  const text = cand?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  const truncated = cand?.finishReason === 'MAX_TOKENS'
  if (!text) {
    if (truncated) throw new AiError('Gemini 응답이 출력 한도에서 잘려 본문이 비었어요. 분량을 줄이거나 다른 모델로 다시 시도해 주세요.', { truncated: true })
    throw new AiError('Gemini가 빈 응답을 보냈어요. 모델 이름과 키를 확인해 주세요.')
  }
  return { text, truncated }
}

async function callAnthropic(s: AiSettings, system: string, prompt: string, maxTokens = ANTHROPIC_MAX_OUTPUT): Promise<AiResult> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': s.anthropicKey.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: s.anthropicModel || 'claude-sonnet-4-5',
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
    }),
  })
  if (!res.ok) throw await errorFrom(res, 'Anthropic')
  const data = await res.json()
  const text = (data?.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')
  if (!text) throw new AiError('Anthropic이 빈 응답을 보냈어요.')
  return { text, truncated: data?.stop_reason === 'max_tokens' }
}

async function callOpenAI(s: AiSettings, system: string, prompt: string, json: boolean): Promise<AiResult> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${s.openaiKey.trim()}` },
    body: JSON.stringify({
      model: s.openaiModel || 'gpt-4o-mini',
      temperature: 0.95,
      max_completion_tokens: OPENAI_MAX_OUTPUT,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  })
  if (!res.ok) throw await errorFrom(res, 'OpenAI')
  const data = await res.json()
  const choice = data?.choices?.[0]
  const text = choice?.message?.content ?? ''
  if (!text) throw new AiError('OpenAI가 빈 응답을 보냈어요.')
  return { text, truncated: choice?.finish_reason === 'length' }
}

async function errorFrom(res: Response, who: string): Promise<AiError> {
  let detail = ''
  try {
    const j = await res.clone().json()
    detail = j?.error?.message ?? j?.message ?? JSON.stringify(j).slice(0, 200)
  } catch {
    detail = await res.text().catch(() => '')
  }
  const status = res.status
  const ra = Number(res.headers.get('retry-after'))
  const retryAfterMs = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 10_000) : undefined
  const retryable = status === 429 || status === 408 || status >= 500
  let msg: string
  if (status === 401 || status === 403) msg = `${who} 키가 거부되었어요. 키를 다시 확인해 주세요. (${status})`
  else if (status === 400 && /api key not valid|invalid_api_key|incorrect api key/i.test(detail)) msg = `${who} 키가 올바르지 않아요. 키를 다시 확인해 주세요. (400)`
  else if (status === 404) msg = `${who}에서 모델을 찾지 못했어요. 모델 이름을 확인해 주세요. (404)`
  else if (status === 429) msg = `${who} 사용 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요. (429)`
  else if (status >= 500) msg = `${who} 서버가 잠시 응답하지 않아요. 잠시 뒤 다시 시도해 주세요. (${status})`
  else msg = `${who} 오류 ${status}: ${detail.slice(0, 160)}`
  return new AiError(msg, { status, retryable, retryAfterMs })
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 429·5xx·네트워크 오류는 1.5초 → 4초 간격으로 최대 2번 더 시도한다. 키·모델 오류는 바로 실패. */
async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  const delays = [1500, 4000]
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (e) {
      // fetch 자체가 실패(오프라인·CORS·DNS)하면 TypeError가 난다
      const err =
        e instanceof AiError
          ? e
          : e instanceof TypeError
            ? new AiError('AI 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', { retryable: true })
            : e
      const canRetry = err instanceof AiError && err.retryable && attempt < retries
      if (!canRetry) throw err
      await wait(Math.max(err.retryAfterMs ?? 0, delays[attempt] ?? 4000))
    }
  }
}

/** 본문과 잘림 여부를 함께 돌려준다(원고 쓰기·다듬기용). */
export async function callAiFull(settings: AiSettings, system: string, prompt: string, opts?: { json?: boolean; maxTokens?: number }): Promise<AiResult> {
  // 전용 코드가 중지·만료되면 AI 호출을 열지 않는다(서버에 60초에 한 번만 확인).
  if (!(await ensureSession())) {
    goGate()
    throw new AiError('전용 코드 사용 기간이 끝났거나 중지되었습니다. 코드를 다시 확인해 주세요.')
  }
  const json = !!opts?.json
  switch (settings.provider) {
    case 'gemini':
      return withRetry(() => callGemini(settings, system, prompt, json))
    case 'anthropic':
      return withRetry(() => callAnthropic(settings, system, prompt, opts?.maxTokens ?? ANTHROPIC_MAX_OUTPUT))
    case 'openai':
      return withRetry(() => callOpenAI(settings, system, prompt, json))
    default:
      throw new AiError('AI 키가 연결되어 있지 않아요. 설정에서 키를 넣거나 기본 엔진을 사용해 주세요.')
  }
}

/** 본문만 필요할 때. JSON 응답이 잘렸으면 해석할 수 없으므로 오류로 알린다. */
export async function callAi(settings: AiSettings, system: string, prompt: string, opts?: { json?: boolean; maxTokens?: number }): Promise<string> {
  const r = await callAiFull(settings, system, prompt, opts)
  if (r.truncated && opts?.json) throw new AiError('AI 응답이 출력 한도에서 잘렸어요. 다시 시도해 주세요.', { truncated: true })
  return r.text
}

function parseJson<T>(text: string): T {
  let t = text.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  const first = t.indexOf('{')
  const firstArr = t.indexOf('[')
  const start = first === -1 ? firstArr : firstArr === -1 ? first : Math.min(first, firstArr)
  const lastObj = t.lastIndexOf('}')
  const lastArr = t.lastIndexOf(']')
  const end = Math.max(lastObj, lastArr)
  if (start >= 0 && end > start) t = t.slice(start, end + 1)
  try {
    return JSON.parse(t) as T
  } catch {
    throw new AiError('AI 응답을 읽지 못했어요. 다시 시도해 주세요.')
  }
}

const SYSTEM = `당신은 한국에서 실제로 잘 팔리는 전자책을 기획하고 집필하는 전문 작가입니다.
- 문장은 자연스러운 한국어로 쓰고, 번역투와 상투적인 AI 말투를 쓰지 않습니다.
- 추상적인 조언 대신 구체적인 장면, 숫자, 행동을 씁니다.
- 존재하지 않는 논문이나 통계를 인용하지 않습니다.
- 판례·조문을 언급하면 사건번호·조문번호 바로 뒤에 [근거 확인 필요]를 붙이고, 확실하지 않은 번호는 지어내지 않습니다.
- 요청한 JSON 형식을 정확히 지킵니다.`

/** 모든 호출에 같은 시스템 프롬프트: 작가 규칙 + 이 책의 저자 프로필(책별 예외 반영). */
export function systemFor(p: BookProject): string {
  return SYSTEM + legalSystemBlock(p) + authorSystemBlock(effectiveAuthor(p))
}

/** 법률 분야 책에만 붙는 규칙 블록: 공통 주의 규칙 + 분야 규칙 + 필수 소재 */
export function legalSystemBlock(p: BookProject): string {
  const legal = getField(p.fieldId).legal
  if (!legal) return ''
  const rules = [...LEGAL_COMMON_RULES, ...legal.rules].map((r) => `- ${r}`).join('\n')
  return `

[법률 분야 규칙 — 반드시 지킵니다]
${rules}
[이 분야 책에 꼭 들어갈 소재] ${legal.mustInclude.join(', ')}`
}

function legalOutlineHint(p: BookProject): string {
  const legal = getField(p.fieldId).legal
  if (!legal) return ''
  const lines = legal.outlineTemplate.map((t, i) => {
    const head = t.kind === 'prologue' ? '프롤로그' : t.kind === 'epilogue' ? '에필로그' : `PART ${i}`
    return `- ${head}: ${t.title}${t.sections.length ? ` (절: ${t.sections.join(' / ')})` : ''}`
  })
  return `\n아래 법률 분야 목차 뼈대를 기본으로 삼으세요. 제목 표현은 주제에 맞게 다듬어도 되지만 구조와 순서는 유지합니다.\n${lines.join('\n')}\n`
}

const TONE_TEXT = (p: BookProject) =>
  p.tone === 'friendly' ? '친근한 대화체(~해요)' : p.tone === 'workbook' ? '실전 워크북체(짧은 문장, 체크리스트)' : '전문가 신뢰체(~합니다)'

/**
 * 작가가 붙인 자료(붙여넣은 글 + 2단계에서 첨부한 파일) 발췌.
 * 목차·초고·퇴고가 같은 자료를 보게 한다. 길이는 호출마다 다르게 준다(비용·입력 한도).
 */
function materialBlock(p: BookProject, cap: number, label = '작가가 준 자료(발췌)'): string {
  const m = researchMaterial(p, cap)
  return m ? `\n${label}:\n${m}\n` : ''
}

function manuscriptBlock(p: BookProject, cap: number): string {
  const m = manuscriptMaterial(p, cap)
  return m ? `\n작가가 이미 써 둔 원고(발쵸) — 말투·사실은 이 글과 어긋나지 않게 하세요:\n${m}\n` : ''
}

function projectBrief(p: BookProject): string {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  const answers = p.interview
    .filter((x) => x.a.trim())
    .map((x) => `- Q: ${x.q}\n  A: ${x.a}`)
    .join('\n')
  return [
    `분야: ${field.label}`,
    `독자의 고민: ${c.kw}`,
    `작가의 경험·강점: ${p.experience.trim() || '(없음)'}`,
    `주제와의 관계: ${p.relation === 'done' ? '이미 해냄' : p.relation === 'doing' ? '지금 해내는 중' : '관심 있음'}`,
    p.cover.title ? `책 제목(가제): ${p.cover.title}` : '',
    p.voiceSample.trim() ? `작가가 쓴 글(말투 참고): ${p.voiceSample.slice(0, 1200)}` : '',
    answers ? `인터뷰 답변:\n${answers}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/* ---------------- 1단계 ---------------- */
export async function aiTopics(p: BookProject, s: AiSettings): Promise<TopicIdea[]> {
  const prompt = `${projectBrief(p)}

위 독자를 위한 전자책 주제 ${p.topicCount}개를 만들어 주세요. 서로 다른 각도(진단, 반전, 실전, 감정, 시스템, 사례집, 서식·체크리스트)를 섞고, 제목이 서로 겹치지 않게 하며,
한국 아마존·교보·밀리의서재·크몽 전자책 시장에서 실제로 검색될 법한 제목으로 쓰세요.
${getField(p.fieldId).legal ? '법률 분야이므로 사례집·서식집·체크리스트·Q&A 각도를 고루 넣고, "무조건 이기는" 같은 결과를 장담하는 제목은 쓰지 마세요.\n' : ''}
JSON만 출력:
{"topics":[{"title":"...","subtitle":"...","target":"타깃 독자 한 줄","hook":"왜 팔리는지 한 줄","demand":"very-high|high|global","outline":["프롤로그 — ...","PART 1 — ...","PART 2 — ...","PART 3 — ...","PART 4 — ...","PART 5 — ..."]}]}
${p.topicCount}개를 정확히 채우세요.`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  const data = parseJson<{ topics: Omit<TopicIdea, 'id' | 'badges' | 'rank'>[] }>(text)
  return (data.topics ?? []).slice(0, p.topicCount).map((t, i) => ({
    id: `topic-${i + 1}`,
    title: t.title,
    subtitle: t.subtitle ?? '',
    target: t.target ?? '',
    hook: t.hook ?? '',
    demand: (t.demand === 'very-high' || t.demand === 'high' || t.demand === 'global' ? t.demand : 'high') as TopicIdea['demand'],
    badges: [t.demand === 'very-high' ? '찾는 독자 많음' : t.demand === 'global' ? '해외 사례 풍부' : '꾸준한 수요'],
    outline: t.outline ?? [],
    rank: i + 1,
  }))
}

/* ---------------- 2단계 ---------------- */
export async function aiResearch(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<ResearchReport> {
  const depth = p.research.depth === 'light' ? '가볍게(핵심만)' : p.research.depth === 'deep' ? '깊게(원인·사례·근거를 여러 층으로)' : '보통'
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

자료 조사 리포트를 만들어 주세요. 깊이: ${depth}.
당신은 지금 유튜브나 논문을 실제로 검색할 수 없습니다. 검색한 것처럼 쓰지 마세요.
${p.research.youtube ? '독자가 댓글에서 쓸 법한 표현을 "가설"로 제시하세요. 실제로 확인한 것처럼 단정하지 마세요.' : ''}
${p.research.papers ? '널리 알려진 이론·관점만 일반론으로 언급하고, 특정 논문 제목·저자·연도·수치를 지어내지 마세요. 연구 관련 evidence의 kind는 "근거 확인 필요"로 쓰세요.' : ''}
${p.research.ownMaterial.trim() || p.research.attachments?.length ? materialBlock(p, 6000) : ''}

JSON만 출력:
{"insight":"통합 인사이트 3~4문장","summary":"요약 2~3문장","painPoints":["5개"],"evidence":[{"label":"...","kind":"독자 언어|연구 자료|1차 자료","note":"2문장"}],"differentiators":["4개"],"keywords":["7개"]}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  const data = parseJson<Omit<ResearchReport, 'stats'>>(text)
  // 수치는 AI에게 받지 않는다. 작가 자료에서 센 값만 쓰고 나머지는 'AI 추정' 배지.
  return { ...data, stats: buildStats(p, true), origin: 'ai' }
}

/* ---------------- 3단계 ---------------- */
export async function aiOutline(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<Chapter[]> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}
자료 조사 인사이트: ${p.research.report?.insight ?? ''}
${materialBlock(p, 3000)}
이 책의 목차를 만들어 주세요. 프롤로그 1개 + PART 5개 + 에필로그 1개.
${legalOutlineHint(p)}각 PART는 2~3개의 절을 갖고, 배지는 "공감","내 경험","반전","실전","데이터" 중 1~2개를 고르세요.

JSON만 출력:
{"chapters":[{"kind":"prologue|part|epilogue","title":"...","badges":["공감"],"summary":"이 장의 핵심 내용 1~2문장","change":"→ 변화 포인트 한 문장","sections":["절 제목","절 제목"]}]}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  const data = parseJson<{ chapters: Omit<Chapter, 'id' | 'body' | 'words'>[] }>(text)
  const uid = () => 'ch-' + Math.random().toString(36).slice(2, 9)
  return (data.chapters ?? []).map((c) => ({
    id: uid(),
    kind: c.kind === 'prologue' || c.kind === 'epilogue' ? c.kind : 'part',
    title: c.title,
    badges: c.badges ?? [],
    summary: c.summary ?? '',
    change: c.change ?? '',
    sections: (c.sections ?? []).map((t) => ({ id: 'sec-' + Math.random().toString(36).slice(2, 8), title: typeof t === 'string' ? t : t.title })),
    body: '',
    words: 0,
  }))
}

/* ---------------- 4단계 ---------------- */
const kindLabel = (c: Chapter) => (c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : '본문')

/** 4-2 장별 개요: 장마다 불릿 6~8개. 한 번 호출로 모든 장의 개요를 받는다(출력이 짧다). */
export async function aiBriefs(p: BookProject, chapters: Chapter[], s: AiSettings): Promise<Record<string, string[]>> {
  const list = chapters
    .map((c) => `- id:${c.id} | ${kindLabel(c)} | ${c.title} | 핵심: ${c.summary} | 절: ${c.sections.map((x) => x.title).join(' / ') || '(없음)'}`)
    .join('\n')
  const prompt = `${projectBrief(p)}
${materialBlock(p, 2500)}
아래 장들의 '장별 개요'를 만들어 주세요. 개요는 본문을 쓰기 전 설계도입니다.
- 장마다 불릿 6~8개. 각 불릿은 이 장에서 실제로 다룰 내용 한 가지(주장·사례·방법·체크 포인트)를 한 문장으로.
- 절이 있으면 절 순서를 따라 불릿을 배치합니다.
- 장끼리 같은 사례·같은 조언이 겹치지 않게 나눕니다.

장 목록:
${list}

JSON만 출력: {"chapters":[{"id":"...","bullets":["...","..."]}]}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  const data = parseJson<{ chapters: { id: string; bullets: string[] }[] }>(text)
  const map: Record<string, string[]> = {}
  for (const c of data.chapters ?? []) if (Array.isArray(c.bullets)) map[c.id] = c.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 8)
  return map
}

/** 앞 장들의 요약: 확정한 개요를 쓴다(추가 AI 호출 없음). 반복을 줄이는 데 쓴다. */
function previousDigest(p: BookProject, chapter: Chapter): string {
  const idx = p.chapters.findIndex((c) => c.id === chapter.id)
  const prev = p.chapters.slice(0, Math.max(idx, 0)).filter((c) => c.body.trim())
  if (!prev.length) return ''
  return prev
    .map((c) => {
      const pts = c.brief?.length ? c.brief.slice(0, 8).join(' / ') : c.body.replace(/\s+/g, ' ').slice(0, 200)
      return `- ${c.title}: ${pts}`
    })
    .join('\n')
    .slice(0, 6000)
}

export interface SectionProgress {
  index: number
  total: number
  title: string
}

/**
 * 4-3 본문: 절 단위로 나눠 호출하고 이어 붙인다.
 * 장 목표 분량(4,000~6,000자)을 절 수로 나눠 절마다 요구하고, 앞 절 끝부분과 앞 장 요약을 넘겨 흐름을 잇고 반복을 줄인다.
 * 한 절이라도 실패하면 장 전체를 실패로 돌린다(부분 원고를 섞지 않음).
 */
export async function aiWriteChapter(
  p: BookProject,
  chapter: Chapter,
  s: AiSettings,
  onSection?: (sp: SectionProgress) => void,
): Promise<AiResult> {
  const sections = chapter.sections.length ? chapter.sections.map((x) => x.title) : [chapter.title]
  const single = !chapter.sections.length
  const perSection = Math.round(p.targetChars / sections.length / 100) * 100
  const brief = chapter.brief?.length ? chapter.brief.map((b) => `- ${b}`).join('\n') : '(개요 없음 — 핵심 내용과 절 구성을 따르세요)'
  const digest = previousDigest(p, chapter)
  const parts: string[] = []
  let truncated = false

  for (let i = 0; i < sections.length; i++) {
    onSection?.({ index: i, total: sections.length, title: sections[i] })
    const prevTail = parts.length ? parts[parts.length - 1].slice(-900) : ''
    const prompt = `${projectBrief(p)}
${materialBlock(p, 1500)}${manuscriptBlock(p, 1200)}
책의 한 장을 절 단위로 쓰고 있습니다.
장 제목: ${chapter.title} (${kindLabel(chapter)})
핵심 내용: ${chapter.summary}
변화 포인트: ${chapter.change}
장 전체 개요(확정본):
${brief}
절 구성: ${sections.join(' / ')}
${digest ? `\n앞 장에서 이미 다룬 내용(같은 사례·같은 조언을 반복하지 마세요):\n${digest}\n` : ''}${prevTail ? `\n바로 앞 절의 끝부분(자연스럽게 이어 쓰세요):\n…${prevTail}\n` : ''}
이번에 쓸 부분: ${single ? '장 전체' : `${i + 1}/${sections.length}번째 절 「${sections[i]}」`}

조건:
- 분량: 약 ${perSection.toLocaleString('ko-KR')}자(공백 포함). 개요 중 이 절에 해당하는 불릿을 빠짐없이 구체적으로 풉니다.
- 문체: ${TONE_TEXT(p)} (이 책에서 고른 문체가 저자 기본 어조보다 우선)
- 문단은 4~6문장. 구체적인 장면·숫자·행동을 씁니다.
${i === sections.length - 1 ? '- 이 장의 마지막 부분이므로 "이번 주에 해볼 것" 목록 3개로 마무리합니다.\n' : ''}- 마크다운 본문만 출력합니다. 장 제목(#)과 절 제목(##)은 쓰지 않습니다(앱이 붙입니다).`
    const r = await callAiFull(s, systemFor(p), prompt)
    if (r.truncated) truncated = true
    parts.push(r.text.trim().replace(/^#{1,3}\s.*\n+/, ''))
  }

  const joined = single ? parts[0] : sections.map((t, i) => `## ${t}\n\n${parts[i]}`).join('\n\n')
  // 판례·조문 인용에 [근거 확인 필요]를 빠짐없이(AI가 빠뜨려도 로컬에서 붙인다)
  return { text: markCitations(joined), truncated }
}

/**
 * 5단계 — 한 장씩 다듬는다. 원고 전체를 한 번에 보내면 입력이 잘리고 출력 한도에 걸리므로 장 단위로 호출한다.
 * JSON으로 감싸지 않고 마크다운 본문만 받는다(긴 본문을 JSON 문자열로 받으면 이스케이프가 깨지기 쉽다).
 */
export async function aiPolishChapter(p: BookProject, chapter: Chapter, s: AiSettings): Promise<AiResult> {
  const tone = TONE_TEXT(p)
  const prompt = `${projectBrief(p)}
${materialBlock(p, 1200)}

아래는 책의 한 장입니다. ${tone}로 다듬어 주세요.
장 제목: ${chapter.title}

조건:
- 의미·사례·숫자는 유지하고 문장만 다듬습니다. 내용을 새로 지어내지 않습니다.
- 분량은 원문과 비슷하게 유지합니다(크게 줄이지 않습니다).
- ${p.polish.readability ? '문단을 짧게 나누고 긴 문장을 끊어 가독성을 높입니다.' : '문단 구조는 유지합니다.'}
- ${p.polish.summaryBox ? '장 끝에 "> **이 장의 요약**" 아래로 3줄 요약을 붙입니다.' : '요약 박스는 넣지 않습니다.'}
- "## 절 제목" 같은 마크다운 구조는 그대로 둡니다. 장 제목(#)은 쓰지 않습니다.
- [근거 확인 필요] 표시는 지우지 않습니다.
- 다듬은 본문(마크다운)만 출력하고, 설명이나 머리말을 붙이지 않습니다.

원문:
${chapter.body}`
  const r = await callAiFull(s, systemFor(p), prompt)
  return { text: markCitations(r.text.trim()), truncated: r.truncated }
}

export interface StyleFix {
  original: string
  revised: string
  reason: string
}

/**
 * 5단계 문체 일관성 교정: 저자 프로필과 어긋난 문장만 골라 고친 문장을 제안받는다(전체를 다시 쓰지 않음).
 * 원문에 그대로 있는 문장만 돌려준다(적용할 때 정확히 찾아 바꿀 수 있도록).
 */
export async function aiStyleCheck(p: BookProject, chapter: Chapter, s: AiSettings): Promise<StyleFix[]> {
  const prompt = `${projectBrief(p)}

아래 원고에서 '저자 프로필'(시스템 지시)과 어긋나는 문장만 찾아 고쳐 주세요.
어긋남의 예: 피해야 할 표현 사용, 정해진 어조와 다른 어미, 대표 문장과 너무 다른 리듬, 번역투·상투적인 AI 말투.
- 문제없는 문장은 건드리지 않습니다. 최대 12개.
- original은 원고에 있는 문장을 한 글자도 바꾸지 말고 그대로 옮깁니다.
- revised는 의미를 유지하고 저자 말투로 고친 문장, reason은 짧은 이유.

장 제목: ${chapter.title}
원고:
${chapter.body}

JSON만 출력: {"fixes":[{"original":"...","revised":"...","reason":"..."}]}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  const data = parseJson<{ fixes: StyleFix[] }>(text)
  return (data.fixes ?? [])
    .filter((f) => f && typeof f.original === 'string' && typeof f.revised === 'string' && f.original.trim() && f.original !== f.revised && chapter.body.includes(f.original))
    .slice(0, 12)
}

/* ---------------- 상세페이지 / 추가상품 ---------------- */
export async function aiDetail(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<DetailPage> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 전자책의 판매 상세페이지 카피를 써 주세요. 과장하지 말고, 독자가 바로 공감할 언어로 쓰세요.

JSON만 출력:
{"headline":"...","subhead":"...","promises":["5개"],"story":["3문단"],"forWhom":["4개"],"faq":[{"q":"...","a":"..."}],"price":"...","cta":"..."}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  return parseJson<DetailPage>(text)
}

export async function aiAddons(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<AddonBundle> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 책과 함께 팔 수 있는 추가 상품(워크시트·체크리스트·보너스 부록)을 기획해 주세요.

JSON만 출력:
{"intro":"...","products":[{"kind":"워크시트","title":"...","purpose":"...","items":["6개"]},{"kind":"체크리스트","title":"...","purpose":"...","items":["10개"]},{"kind":"보너스 부록","title":"...","purpose":"...","items":["5개"]}],"bundleTitle":"...","bundleCopy":"...","price":"..."}`
  const text = await callAi(s, systemFor(p), prompt, { json: true })
  return parseJson<AddonBundle>(text)
}

export async function aiTest(s: AiSettings): Promise<string> {
  const out = await callAi(s, 'You are a helpful assistant.', '한국어로 "연결되었습니다"라고만 답하세요.')
  return out.trim().slice(0, 40)
}
