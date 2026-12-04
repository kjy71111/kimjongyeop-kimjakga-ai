import type { AddonBundle, AiSettings, BookProject, Chapter, DetailPage, ResearchReport, TopicIdea } from '../types'
import { getField } from '../data/fields'
import { buildContext } from './demo'
import { buildStats } from '../lib/researchStats'
import { authorSystemBlock, effectiveAuthor } from '../lib/authors'
import { LEGAL_COMMON_RULES } from '../data/fieldsLaw'
import { markCitations } from '../lib/legal'
import { manuscriptMaterial, researchMaterial } from '../lib/material'
import { chapterTargetChars, scaleDef } from '../data/scales'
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

/** API 키를 넣은 모드인지(구독 웹 연동은 키를 쓰지 않으므로 false). */
export function isAiReady(s: AiSettings): boolean {
  if (s.provider === 'gemini') return !!s.geminiKey.trim()
  if (s.provider === 'anthropic') return !!s.anthropicKey.trim()
  if (s.provider === 'openai') return !!s.openaiKey.trim()
  return false
}

/** 구독 웹 연동 모드인지 — 프롬프트를 복사해 웹에서 답을 받아 붙여넣는다. */
export function isWebMode(s: AiSettings): boolean {
  return s.provider === 'web'
}

/** AI가 실제 결과를 만드는 모드인지(내 API 키 또는 구독 웹 연동). 기본 엔진과 구분할 때 쓴다. */
export function aiExternal(s: AiSettings): boolean {
  return isAiReady(s) || isWebMode(s)
}

/** AI 응답 본문과 '출력 한도에서 잘렸는지' 여부 */
export interface AiResult {
  text: string
  truncated: boolean
}

/** 한 번의 호출로 받을 수 있는 글자 수 상한(넘으면 절을 나눠 여러 번 부른다) */
const MAX_CHARS_PER_CALL = 3500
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
    case 'web':
      throw new AiError('구독 웹 연동 모드예요. 이 단계에서는 프롬프트를 복사해 웹에서 답을 받아 붙여넣어 주세요.')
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

/* ================================================================== */
/* AI 작업 단위 — 자동 실행(내 API 키)과 구독 웹 연동이 같은 지시문을 쓴다 */
/* ================================================================== */

/**
 * 한 번의 AI 작업. 같은 `system`·`prompt`를
 *  - 내 API 키 모드에서는 그대로 호출하고,
 *  - 구독 웹 연동 모드에서는 복사해 갈 완성문으로 보여 주고,
 *  - 붙여넣은 답변은 `parse`로 결과로 바꾼다.
 */
export interface AiTask<T> {
  /** 화면에 보여 줄 작업 이름 (예: '1단계 · 주제 후보 18개') */
  label: string
  /** 무엇을 하는 단계인지 한 줄 설명 */
  hint?: string
  system: string
  prompt: string
  /** JSON 답변을 요구하는 단계 */
  json: boolean
  /** AI 답변 글을 결과로 바꾼다. 읽지 못하면 AiError(친절한 안내)를 던진다. */
  parse: (text: string) => T
}

/** 구독 웹 연동에서 복사해 갈 완성문: 시스템 지시 + 작업 지시. */
export function webPromptText(task: AiTask<unknown>): string {
  const tail = task.json
    ? '\n\n(설명이나 인사말 없이 위 형식의 JSON만 출력합니다. 코드 블록으로 감싸도 됩니다.)'
    : '\n\n(본문만 출력하고 인사말이나 설명은 붙이지 마세요.)'
  return `${task.system}\n\n---\n\n${task.prompt}${tail}`
}

/** AI 답변에서 JSON 본문만 뽑아낸다. 코드 블록·앞뒤 설명·끝의 쉼표 실수를 너그럽게 받아 준다. */
function extractJson(text: string): string | null {
  let t = (text || '').replace(/^\uFEFF/, '').trim()
  if (!t) return null
  const fence = t.match(/```(?:json|JSON)?\s*([\s\S]*?)```/)
  if (fence) t = fence[1].trim()
  const start = (() => {
    const o = t.indexOf('{')
    const a = t.indexOf('[')
    if (o === -1) return a
    if (a === -1) return o
    return Math.min(o, a)
  })()
  if (start < 0) return null
  const open = t[start]
  const close = open === '{' ? '}' : ']'
  let depth = 0
  let inStr = false
  let esc = false
  let end = -1
  for (let i = start; i < t.length; i++) {
    const c = t[i]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') inStr = true
    else if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (end < 0) {
    // 답변이 잘렸거나 괄호가 하나 모자란 경우: 마지막 닫는 괄호까지 잘라 본다
    const last = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
    if (last <= start) return null
    end = last
  }
  return t.slice(start, end + 1)
}

/** JSON 파싱: 그대로 → 쉼표 정리 → 한 번 더. 실패하면 무슨 단계인지 알려 주는 AiError. */
function parseJson<T>(text: string, what: string): T {
  const raw = extractJson(text)
  if (!raw) {
    throw new AiError(`답변에서 ${what} 부분을 찾지 못했어요. AI가 보낸 답변 전체를 그대로 붙여넣었는지 확인해 주세요.`)
  }
  const tries = [raw, raw.replace(/,\s*([}\]])/g, '$1'), raw.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, '$1')]
  for (const t of tries) {
    try {
      return JSON.parse(t) as T
    } catch {
      /* 다음 시도 */
    }
  }
  throw new AiError(`답변의 ${what} 형식을 읽지 못했어요. 답변이 중간에 잘리지 않았는지 보고, 새 대화에서 프롬프트를 다시 복사해 받아 보세요.`)
}

/** AI가 마크다운 코드 블록으로 감싸 보낸 답변에서 본문만 꺼낸다. */
function cleanBody(text: string): string {
  let t = (text || '').replace(/^\uFEFF/, '').trim()
  const fence = t.match(/^```(?:markdown|md|text)?\s*\n([\s\S]*?)\n?```\s*$/i)
  if (fence) t = fence[1].trim()
  return t.trim()
}

/** 장 본문: 맨 앞의 장 제목(#)은 앱이 붙이므로 지운다. */
function cleanChapterBody(text: string): string {
  const t = cleanBody(text)
  return t.replace(/^#{1,3}\s.*\n+/, '').trim()
}

function emptyError(what: string): AiError {
  return new AiError(`답변이 비어 있어요. AI 웹에서 받은 답변을 붙여넣어 주세요. (${what})`)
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

function legalOutlineHint(p: BookProject, partCount: number): string {
  const legal = getField(p.fieldId).legal
  if (!legal) return ''
  const lines = legal.outlineTemplate.map((t, i) => {
    const head = t.kind === 'prologue' ? '프롤로그' : t.kind === 'epilogue' ? '에필로그' : `PART ${i}`
    return `- ${head}: ${t.title}${t.sections.length ? ` (절: ${t.sections.join(' / ')})` : ''}`
  })
  const guide =
    partCount <= 5
      ? '아래 법률 분야 목차 뼈대를 기본으로 삼으세요. 제목 표현은 주제에 맞게 다듬어도 되지만 구조와 순서는 유지합니다.'
      : `아래 법률 분야 뼈대의 순서를 기본으로 삼고, PART ${partCount}개에 맞게 각 주제를 '기본 → 실전 사례 → 심화 쟁점 → 체크리스트'로 나누어 늘리세요. 뼈대의 주제가 빠지지 않게 하고, 구조와 순서는 유지합니다.`
  return `\n${guide}\n${lines.join('\n')}\n`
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
  return m ? `\n작가가 이미 써 둔 원고(발췌) — 말투·사실은 이 글과 어긋나지 않게 하세요:\n${m}\n` : ''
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

const kindLabel = (c: Chapter) => (c.kind === 'prologue' ? '프롤로그' : c.kind === 'epilogue' ? '에필로그' : '본문')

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

/* ---------------- 1단계 ---------------- */
export function topicsTask(p: BookProject): AiTask<TopicIdea[]> {
  const prompt = `${projectBrief(p)}

위 독자를 위한 전자책 주제 ${p.topicCount}개를 만들어 주세요. 서로 다른 각도(진단, 반전, 실전, 감정, 시스템, 사례집, 서식·체크리스트)를 섞고, 제목이 서로 겹치지 않게 하며,
한국 아마존·교보·밀리의서재·크몽 전자책 시장에서 실제로 검색될 법한 제목으로 쓰세요.
${getField(p.fieldId).legal ? '법률 분야이므로 사례집·서식집·체크리스트·Q&A 각도를 고루 넣고, "무조건 이기는" 같은 결과를 장담하는 제목은 쓰지 마세요.\n' : ''}
JSON만 출력:
{"topics":[{"title":"...","subtitle":"...","target":"타깃 독자 한 줄","hook":"왜 팔리는지 한 줄","demand":"very-high|high|global","outline":["프롤로그 — ...","PART 1 — ...","PART 2 — ...","PART 3 — ...","PART 4 — ...","PART 5 — ..."]}]}
${p.topicCount}개를 정확히 채우세요.`
  return {
    label: `1단계 · 주제 후보 ${p.topicCount}개`,
    hint: '독자·각도·목차 뼈대가 담긴 후보 목록을 받습니다.',
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const data = parseJson<{ topics?: Omit<TopicIdea, 'id' | 'badges' | 'rank'>[] }>(text, '주제 후보 목록({"topics":[...]})')
      const list = (data.topics ?? []).filter((t) => t && typeof t.title === 'string' && t.title.trim())
      if (!list.length) throw emptyError('주제 후보')
      return list.slice(0, p.topicCount).map((t, i) => ({
        id: `topic-${i + 1}`,
        title: t.title,
        subtitle: t.subtitle ?? '',
        target: t.target ?? '',
        hook: t.hook ?? '',
        demand: (t.demand === 'very-high' || t.demand === 'high' || t.demand === 'global' ? t.demand : 'high') as TopicIdea['demand'],
        badges: [t.demand === 'very-high' ? '찾는 독자 많음' : t.demand === 'global' ? '해외 사례 풍부' : '꾸준한 수요'],
        outline: Array.isArray(t.outline) ? t.outline : [],
        rank: i + 1,
      }))
    },
  }
}

export async function aiTopics(p: BookProject, s: AiSettings): Promise<TopicIdea[]> {
  return runTask(topicsTask(p), s)
}

/* ---------------- 2단계 ---------------- */
export function researchTask(p: BookProject, topic: TopicIdea): AiTask<ResearchReport> {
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
  return {
    label: '2단계 · 자료 조사 리포트',
    hint: '통합 인사이트·독자의 고민·근거 카드·키워드를 받습니다.',
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const data = parseJson<Omit<ResearchReport, 'stats'>>(text, '자료 조사 리포트({"insight":...})')
      if (!data.insight && !data.summary) throw emptyError('자료 조사 리포트')
      // 수치는 AI에게 받지 않는다. 작가 자료에서 센 값만 쓰고 나머지는 'AI 추정' 배지.
      return {
        insight: data.insight ?? '',
        summary: data.summary ?? '',
        painPoints: Array.isArray(data.painPoints) ? data.painPoints : [],
        evidence: Array.isArray(data.evidence) ? data.evidence : [],
        differentiators: Array.isArray(data.differentiators) ? data.differentiators : [],
        keywords: Array.isArray(data.keywords) ? data.keywords : [],
        stats: buildStats(p, true),
        origin: 'ai',
      }
    },
  }
}

export async function aiResearch(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<ResearchReport> {
  return runTask(researchTask(p, topic), s)
}

/* ---------------- 3단계 ---------------- */
export function outlineTask(p: BookProject, topic: TopicIdea): AiTask<Chapter[]> {
  const scale = scaleDef(p.bookScale)
  const [smin, smax] = scale.sections
  const prompt = `${projectBrief(p)}
주제: ${topic.title}
자료 조사 인사이트: ${p.research.report?.insight ?? ''}
${materialBlock(p, 3000)}
이 책의 목차를 만들어 주세요. 규모: ${scale.label} — 프롤로그 1개 + PART ${scale.parts}개 + 에필로그 1개(총 ${scale.parts + 2}장, ${scale.pages} 분량).
${legalOutlineHint(p, scale.parts)}각 PART는 ${smin}~${smax}개의 절을 갖고, 배지는 "공감","내 경험","반전","실전","데이터" 중 1~2개를 고르세요.
장이 많으므로 summary는 1~2문장으로 짧게, 절 제목은 10~16자로 씁니다. PART끼리 같은 이야기를 반복하지 말고, 앞 PART에서 세운 것을 다음 PART가 이어받게 구성하세요.

JSON만 출력:
{"chapters":[{"kind":"prologue|part|epilogue","title":"...","badges":["공감"],"summary":"이 장의 핵심 내용 1~2문장","change":"→ 변화 포인트 한 문장","sections":["절 제목","절 제목","절 제목"]}]}
chapters 배열은 정확히 ${scale.parts + 2}개(프롤로그 1 + PART ${scale.parts} + 에필로그 1)를 채우세요.`
  return {
    label: `3단계 · 목차 (${scale.label} ${scale.parts + 2}장)`,
    hint: `프롤로그 + PART ${scale.parts}개 + 에필로그와 각 장의 절 구성을 받습니다.`,
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const data = parseJson<{ chapters: Omit<Chapter, 'id' | 'body' | 'words'>[] }>(text, '목차({"chapters":[...]})')
      const list = (data.chapters ?? []).filter((c) => c && typeof c.title === 'string')
      if (!list.length) throw emptyError('목차')
      const uid = () => 'ch-' + Math.random().toString(36).slice(2, 9)
      return list.map((c) => ({
        id: uid(),
        kind: c.kind === 'prologue' || c.kind === 'epilogue' ? c.kind : 'part',
        title: c.title,
        badges: Array.isArray(c.badges) ? c.badges : [],
        summary: c.summary ?? '',
        change: c.change ?? '',
        sections: (Array.isArray(c.sections) ? c.sections : []).map((t) => ({
          id: 'sec-' + Math.random().toString(36).slice(2, 8),
          title: typeof t === 'string' ? t : (t as { title: string }).title,
        })),
        body: '',
        words: 0,
      }))
    },
  }
}

export async function aiOutline(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<Chapter[]> {
  return runTask(outlineTask(p, topic), s)
}

/* ---------------- 4단계 ---------------- */
/** 4-2 장별 개요: 장마다 불릿 6~8개. 한 번 호출로 모든 장의 개요를 받는다(출력이 짧다). */
export function briefsTask(p: BookProject, chapters: Chapter[]): AiTask<Record<string, string[]>> {
  const lo = p.bookScale === 'practical' ? 6 : 8
  const hi = p.bookScale === 'practical' ? 8 : 10
  const list = chapters
    .map((c) => `- id:${c.id} | ${kindLabel(c)} | ${c.title} | 핵심: ${c.summary} | 절: ${c.sections.map((x) => x.title).join(' / ') || '(없음)'}`)
    .join('\n')
  const prompt = `${projectBrief(p)}
${materialBlock(p, 2500)}
아래 장들의 '장별 개요'를 만들어 주세요. 개요는 본문을 쓰기 전 설계도입니다.
- 장마다 불릿 ${lo}~${hi}개. 각 불릿은 이 장에서 실제로 다룰 내용 한 가지(주장·사례·방법·체크 포인트)를 한 문장으로.
- 절이 있으면 절 순서를 따라 불릿을 배치합니다.
- 장끼리 같은 사례·같은 조언이 겹치지 않게 나눕니다.

장 목록:
${list}

JSON만 출력: {"chapters":[{"id":"...","bullets":["...","..."]}]}`
  return {
    label: `4단계 · 장별 개요 (${chapters.length}장)`,
    hint: `장마다 불릿 ${lo}~${hi}개짜리 설계도를 받습니다.`,
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const data = parseJson<{ chapters: { id: string; bullets: string[] }[] }>(text, '장별 개요({"chapters":[...]})')
      const map: Record<string, string[]> = {}
      for (const c of data.chapters ?? []) {
        if (c && typeof c.id === 'string' && Array.isArray(c.bullets)) {
          map[c.id] = c.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, hi)
        }
      }
      if (!Object.keys(map).length) throw emptyError('장별 개요')
      return map
    },
  }
}

export async function aiBriefs(p: BookProject, chapters: Chapter[], s: AiSettings): Promise<Record<string, string[]>> {
  return runTask(briefsTask(p, chapters), s)
}

/**
 * 한 장 전체를 한 번에 받는 지시문 — 구독 웹 연동에서 붙여넣기 한 번으로 장 하나를 끝내기 위한 것.
 * (내 API 키 모드는 절마다 나눠 호출한다: aiWriteChapter)
 */
export function chapterTask(p: BookProject, chapter: Chapter): AiTask<string> {
  const sections = chapter.sections.length ? chapter.sections.map((x) => x.title) : [chapter.title]
  const single = !chapter.sections.length
  const target = chapterTargetChars(p.targetChars, chapter.kind)
  const perSection = Math.round(target / sections.length / 100) * 100
  const brief = chapter.brief?.length ? chapter.brief.map((b) => `- ${b}`).join('\n') : '(개요 없음 — 핵심 내용과 절 구성을 따르세요)'
  const digest = previousDigest(p, chapter)
  const prompt = `${projectBrief(p)}
${materialBlock(p, 2000)}${manuscriptBlock(p, 2000)}
책의 한 장을 처음부터 끝까지 한 번에 써 주세요.
장 제목: ${chapter.title} (${kindLabel(chapter)})
핵심 내용: ${chapter.summary}
변화 포인트: ${chapter.change}
장 전체 개요(확정본):
${brief}
절 구성: ${single ? '(절 구분 없음 — 장 전체를 자연스러운 소제목 없이)' : sections.join(' / ')}
${digest ? `\n앞 장에서 이미 다룬 내용(같은 사례·같은 조언을 반복하지 마세요):\n${digest}\n` : ''}
조건:
- 전체 분량: 약 ${target.toLocaleString('ko-KR')}자(공백 제외).${single ? '' : ` 절마다 약 ${perSection.toLocaleString('ko-KR')}자씩.`}
- 분량이 많으므로 절마다 소제목을 붙이고, 한 절이 끝나면 문단을 바꾸어 호흡을 조절합니다.
- 개요의 불릿을 빠짐없이 구체적으로 풉니다.
- 문체: ${TONE_TEXT(p)} (이 책에서 고른 문체가 저자 기본 어조보다 우선)
- 문단은 4~6문장. 구체적인 장면·숫자·행동을 씁니다.
${single ? '' : sections.map((t) => `- 절 「${t}」의 소제목을 "## ${t}" 형식으로 붙입니다(장 제목 #은 쓰지 않습니다).`).join('\n')}
- 마지막 부분은 "이번 주에 해볼 것" 목록 3개로 마무리합니다.
- 마크다운 본문만 출력합니다. 장 제목(#)은 쓰지 않습니다(앱이 붙입니다).`
  return {
    label: `4단계 · ${kindLabel(chapter)} 「${chapter.title}」`,
    hint: '장 하나의 본문 전체를 받습니다.',
    system: systemFor(p),
    prompt,
    json: false,
    parse: (text) => {
      const body = cleanChapterBody(text)
      if (!body) throw emptyError('장 본문')
      // 판례·조문 인용에 [근거 확인 필요]를 빠짐없이(AI가 빠뜨려도 로컬에서 붙인다)
      return markCitations(body)
    },
  }
}

export interface SectionProgress {
  index: number
  total: number
  title: string
}

/**
 * 4-3 본문: 절 단위로 나눠 호출하고 이어 붙인다(내 API 키 모드).
 * 장 목표 분량(4,000~10,000자)을 절 수로 나눠 절마다 요구하고, 한 조각이 3,500자를 넘으면 절을 다시 나누어 부른다.
 * 앞 조각 끝부분과 앞 장 요약을 넘겨 흐름을 잇고 반복을 줄인다.
 * 한 조각이라도 실패하면 장 전체를 실패로 돌린다(부분 원고를 섞지 않음).
 */
export async function aiWriteChapter(
  p: BookProject,
  chapter: Chapter,
  s: AiSettings,
  onSection?: (sp: SectionProgress) => void,
): Promise<AiResult> {
  const sections = chapter.sections.length ? chapter.sections.map((x) => x.title) : [chapter.title]
  const single = !chapter.sections.length
  const target = chapterTargetChars(p.targetChars, chapter.kind)
  // 절이 길어 한 번에 받기 어려우면(장별 8,000·10,000자) 절을 몇 조각으로 나눠 부른다
  const rawPer = target / sections.length
  const chunks = Math.max(1, Math.ceil(rawPer / MAX_CHARS_PER_CALL))
  const perChunk = Math.round(rawPer / chunks / 100) * 100
  const total = sections.length * chunks
  const brief = chapter.brief?.length ? chapter.brief.map((b) => `- ${b}`).join('\n') : '(개요 없음 — 핵심 내용과 절 구성을 따르세요)'
  const digest = previousDigest(p, chapter)
  const pieces: string[][] = sections.map(() => [])
  let truncated = false
  let prevTail = ''
  let step = 0

  for (let si = 0; si < sections.length; si++) {
    for (let ci = 0; ci < chunks; ci++) {
      const label = chunks > 1 ? `${sections[si]} (${ci + 1}/${chunks})` : sections[si]
      onSection?.({ index: step++, total, title: label })
      const where = single
        ? chunks > 1
          ? `장 전체를 ${chunks}개로 나눠 쓰는 중 ${ci + 1}번째 부분`
          : '장 전체'
        : `${si + 1}/${sections.length}번째 절 「${sections[si]}」${chunks > 1 ? ` 중 ${ci + 1}/${chunks}번째 부분` : ''}`
      const last = si === sections.length - 1 && ci === chunks - 1
      const prompt = `${projectBrief(p)}
${materialBlock(p, 1500)}${manuscriptBlock(p, 1200)}
책의 한 장을 절 단위로 쓰고 있습니다.
장 제목: ${chapter.title} (${kindLabel(chapter)})
핵심 내용: ${chapter.summary}
변화 포인트: ${chapter.change}
장 전체 개요(확정본):
${brief}
절 구성: ${sections.join(' / ')}
${digest ? `\n앞 장에서 이미 다룬 내용(같은 사례·같은 조언을 반복하지 마세요):\n${digest}\n` : ''}${prevTail ? `\n바로 앞 부분의 끝(자연스럽게 이어 쓰세요):\n…${prevTail}\n` : ''}
이번에 쓸 부분: ${where}

조건:
- 분량: 약 ${perChunk.toLocaleString('ko-KR')}자(공백 제외). 개요 중 이 부분에 해당하는 불릿을 빠짐없이 구체적으로 풉니다.
- 문체: ${TONE_TEXT(p)} (이 책에서 고른 문체가 저자 기본 어조보다 우선)
- 문단은 4~6문장. 구체적인 장면·숫자·행동을 씁니다.
${ci > 0 ? '- 앞 부분에서 이어진 곳부터 시작하고, 이미 쓴 내용을 되풀이하지 않습니다.\n' : ''}${last ? '- 이 장의 마지막 부분이므로 "이번 주에 해볼 것" 목록 3개로 마무리합니다.\n' : ''}- 마크다운 본문만 출력합니다. 장 제목(#)과 절 제목(##)은 쓰지 않습니다(앱이 붙입니다).`
      const r = await callAiFull(s, systemFor(p), prompt)
      if (r.truncated) truncated = true
      const text = r.text.trim().replace(/^#{1,3}\s.*\n+/, '')
      pieces[si].push(text)
      prevTail = text.slice(-900)
    }
  }

  const joined = single
    ? pieces[0].join('\n\n')
    : sections.map((t, i) => `## ${t}\n\n${pieces[i].join('\n\n')}`).join('\n\n')
  // 판례·조문 인용에 [근거 확인 필요]를 빠짐없이(AI가 빠뜨려도 로컬에서 붙인다)
  return { text: markCitations(joined), truncated }
}

/* ---------------- 5단계 ---------------- */
/**
 * 5단계 — 한 장씩 다듬는다. 원고 전체를 한 번에 보내면 입력이 잘리고 출력 한도에 걸리므로 장 단위로 호출한다.
 * JSON으로 감싸지 않고 마크다운 본문만 받는다(긴 본문을 JSON 문자열로 받으면 이스케이프가 깨지기 쉽다).
 */
export function polishTask(p: BookProject, chapter: Chapter): AiTask<string> {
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
  return {
    label: `5단계 · 「${chapter.title}」 다듬기`,
    hint: '장 하나를 같은 의미로 다듬은 본문을 받습니다.',
    system: systemFor(p),
    prompt,
    json: false,
    parse: (text) => {
      const body = cleanBody(text)
      if (!body) throw emptyError('다듬은 본문')
      return markCitations(body)
    },
  }
}

export async function aiPolishChapter(p: BookProject, chapter: Chapter, s: AiSettings): Promise<AiResult> {
  const r = await callAiFull(s, polishTask(p, chapter).system, polishTask(p, chapter).prompt)
  return { text: markCitations(cleanBody(r.text)), truncated: r.truncated }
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
export function styleTask(p: BookProject, chapter: Chapter): AiTask<StyleFix[]> {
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
  return {
    label: `5단계 · 「${chapter.title}」 문체 교정`,
    hint: '어긋난 문장과 고친 문장을 짝으로 받습니다.',
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const data = parseJson<{ fixes: StyleFix[] }>(text, '문체 교정 목록({"fixes":[...]})')
      return (data.fixes ?? [])
        .filter((f) => f && typeof f.original === 'string' && typeof f.revised === 'string' && f.original.trim() && f.original !== f.revised && chapter.body.includes(f.original))
        .slice(0, 12)
    },
  }
}

export async function aiStyleCheck(p: BookProject, chapter: Chapter, s: AiSettings): Promise<StyleFix[]> {
  const task = styleTask(p, chapter)
  return task.parse(await callAi(s, task.system, task.prompt, { json: true }))
}

/* ---------------- 상세페이지 / 추가상품 ---------------- */
export function detailTask(p: BookProject, topic: TopicIdea): AiTask<DetailPage> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 전자책의 판매 상세페이지 카피를 써 주세요. 과장하지 말고, 독자가 바로 공감할 언어로 쓰세요.

JSON만 출력:
{"headline":"...","subhead":"...","promises":["5개"],"story":["3문단"],"forWhom":["4개"],"faq":[{"q":"...","a":"..."}],"price":"...","cta":"..."}`
  return {
    label: '판매 페이지 · 상세페이지 카피',
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const d = parseJson<DetailPage>(text, '상세페이지({"headline":...})')
      if (!d.headline) throw emptyError('상세페이지 카피')
      return {
        headline: d.headline,
        subhead: d.subhead ?? '',
        promises: Array.isArray(d.promises) ? d.promises : [],
        story: Array.isArray(d.story) ? d.story : [],
        forWhom: Array.isArray(d.forWhom) ? d.forWhom : [],
        faq: Array.isArray(d.faq) ? d.faq : [],
        price: d.price ?? '',
        cta: d.cta ?? '',
      }
    },
  }
}

export async function aiDetail(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<DetailPage> {
  return runTask(detailTask(p, topic), s)
}

export function addonsTask(p: BookProject, topic: TopicIdea): AiTask<AddonBundle> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 책과 함께 팔 수 있는 추가 상품(워크시트·체크리스트·보너스 부록)을 기획해 주세요.

JSON만 출력:
{"intro":"...","products":[{"kind":"워크시트","title":"...","purpose":"...","items":["6개"]},{"kind":"체크리스트","title":"...","purpose":"...","items":["10개"]},{"kind":"보너스 부록","title":"...","purpose":"...","items":["5개"]}],"bundleTitle":"...","bundleCopy":"...","price":"..."}`
  return {
    label: '실습 자료 · 추가 상품 기획',
    system: systemFor(p),
    prompt,
    json: true,
    parse: (text) => {
      const d = parseJson<AddonBundle>(text, '추가 상품({"products":[...]})')
      if (!d || !Array.isArray(d.products) || !d.products.length) throw emptyError('추가 상품')
      return d
    },
  }
}

export async function aiAddons(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<AddonBundle> {
  return runTask(addonsTask(p, topic), s)
}

async function runTask<T>(task: AiTask<T>, s: AiSettings): Promise<T> {
  const text = await callAi(s, task.system, task.prompt, { json: task.json })
  return task.parse(text)
}

export async function aiTest(s: AiSettings): Promise<string> {
  const out = await callAi(s, 'You are a helpful assistant.', '한국어로 "연결되었습니다"라고만 답하세요.')
  return out.trim().slice(0, 40)
}
