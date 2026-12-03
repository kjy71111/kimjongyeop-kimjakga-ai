import type { AddonBundle, AiSettings, BookProject, Chapter, DetailPage, ResearchReport, TopicIdea } from '../types'
import { getField } from '../data/fields'
import { buildContext } from './demo'
import { buildStats } from '../lib/researchStats'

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
  const json = !!opts?.json
  switch (settings.provider) {
    case 'gemini':
      return withRetry(() => callGemini(settings, system, prompt, json))
    case 'anthropic':
      return withRetry(() => callAnthropic(settings, system, prompt, opts?.maxTokens ?? ANTHROPIC_MAX_OUTPUT))
    case 'openai':
      return withRetry(() => callOpenAI(settings, system, prompt, json))
    default:
      throw new AiError('AI 키가 연결되어 있지 않아요. 설정에서 키를 넣거나 시범 모드를 사용해 주세요.')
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
- 요청한 JSON 형식을 정확히 지킵니다.`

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

위 독자를 위한 전자책 주제 10개를 만들어 주세요. 서로 다른 각도(진단, 반전, 실전, 감정, 시스템)를 섞고,
한국 아마존·교보·밀리의서재·크몽 전자책 시장에서 실제로 검색될 법한 제목으로 쓰세요.

JSON만 출력:
{"topics":[{"title":"...","subtitle":"...","target":"타깃 독자 한 줄","hook":"왜 팔리는지 한 줄","demand":"very-high|high|global","outline":["프롤로그 — ...","PART 1 — ...","PART 2 — ...","PART 3 — ...","PART 4 — ...","PART 5 — ..."]}]}
10개를 정확히 채우세요.`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
  const data = parseJson<{ topics: Omit<TopicIdea, 'id' | 'badges' | 'rank'>[] }>(text)
  return (data.topics ?? []).slice(0, 10).map((t, i) => ({
    id: `topic-${i + 1}`,
    title: t.title,
    subtitle: t.subtitle ?? '',
    target: t.target ?? '',
    hook: t.hook ?? '',
    demand: (t.demand === 'very-high' || t.demand === 'high' || t.demand === 'global' ? t.demand : 'high') as TopicIdea['demand'],
    badges: [t.demand === 'very-high' ? '수요 매우 높음' : t.demand === 'global' ? '해외에서 인기' : '수요 높음'],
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
${p.research.ownMaterial.trim() ? `작가가 준 자료:\n${p.research.ownMaterial.slice(0, 3000)}` : ''}

JSON만 출력:
{"insight":"통합 인사이트 3~4문장","summary":"요약 2~3문장","painPoints":["5개"],"evidence":[{"label":"...","kind":"독자 언어|연구 자료|1차 자료","note":"2문장"}],"differentiators":["4개"],"keywords":["7개"]}`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
  const data = parseJson<Omit<ResearchReport, 'stats'>>(text)
  // 수치는 AI에게 받지 않는다. 작가 자료에서 센 값만 쓰고 나머지는 'AI 추정' 배지.
  return { ...data, stats: buildStats(p, true), origin: 'ai' }
}

/* ---------------- 3단계 ---------------- */
export async function aiOutline(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<Chapter[]> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}
자료 조사 인사이트: ${p.research.report?.insight ?? ''}

이 책의 목차를 만들어 주세요. 프롤로그 1개 + PART 5개 + 에필로그 1개.
각 PART는 2~3개의 절을 갖고, 배지는 "공감","내 경험","반전","실전","데이터" 중 1~2개를 고르세요.

JSON만 출력:
{"chapters":[{"kind":"prologue|part|epilogue","title":"...","badges":["공감"],"summary":"이 장의 핵심 내용 1~2문장","change":"→ 변화 포인트 한 문장","sections":["절 제목","절 제목"]}]}`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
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
export async function aiWriteChapter(p: BookProject, chapter: Chapter, s: AiSettings): Promise<AiResult> {
  const length = p.research.depth === 'light' ? '1,200자 이상' : p.research.depth === 'deep' ? '3,000자 이상' : '2,000자 이상'
  const prompt = `${projectBrief(p)}

책의 한 장을 써 주세요.
장 제목: ${chapter.title} (${chapter.kind === 'prologue' ? '프롤로그' : chapter.kind === 'epilogue' ? '에필로그' : '본문'})
핵심 내용: ${chapter.summary}
변화 포인트: ${chapter.change}
절 구성: ${chapter.sections.map((x) => x.title).join(' / ') || '(없음)'}

조건:
- 분량 ${length}
- 문체: ${p.tone === 'friendly' ? '친근한 대화체(~해요)' : p.tone === 'workbook' ? '실전 워크북체(짧은 문장, 체크리스트)' : '전문가 신뢰체(~합니다)'}
- 문단은 4~6문장. 절이 있으면 "## 절 제목"으로 구분.
- 구체적인 사례 1개와 "이번 주에 해볼 것" 목록 3개를 포함.
- 마크다운으로만 출력하고, 제목(#)은 쓰지 마세요.`
  const r = await callAiFull(s, SYSTEM, prompt)
  return { text: r.text.trim(), truncated: r.truncated }
}

/**
 * 5단계 — 한 장씩 다듬는다. 원고 전체를 한 번에 보내면 입력이 잘리고 출력 한도에 걸리므로 장 단위로 호출한다.
 * JSON으로 감싸지 않고 마크다운 본문만 받는다(긴 본문을 JSON 문자열로 받으면 이스케이프가 깨지기 쉽다).
 */
export async function aiPolishChapter(p: BookProject, chapter: Chapter, s: AiSettings): Promise<AiResult> {
  const tone = p.tone === 'friendly' ? '친근한 대화체(~해요)' : p.tone === 'workbook' ? '실전 워크북체(짧은 문장, 체크리스트)' : '전문가 신뢰체(~합니다)'
  const prompt = `${projectBrief(p)}

아래는 책의 한 장입니다. ${tone}로 다듬어 주세요.
장 제목: ${chapter.title}

조건:
- 의미·사례·숫자는 유지하고 문장만 다듬습니다. 내용을 새로 지어내지 않습니다.
- 분량은 원문과 비슷하게 유지합니다(크게 줄이지 않습니다).
- ${p.polish.readability ? '문단을 짧게 나누고 긴 문장을 끊어 가독성을 높입니다.' : '문단 구조는 유지합니다.'}
- ${p.polish.summaryBox ? '장 끝에 "> **이 장의 요약**" 아래로 3줄 요약을 붙입니다.' : '요약 박스는 넣지 않습니다.'}
- "## 절 제목" 같은 마크다운 구조는 그대로 둡니다. 장 제목(#)은 쓰지 않습니다.
- 다듬은 본문(마크다운)만 출력하고, 설명이나 머리말을 붙이지 않습니다.

원문:
${chapter.body}`
  const r = await callAiFull(s, SYSTEM, prompt)
  return { text: r.text.trim(), truncated: r.truncated }
}

/* ---------------- 상세페이지 / 추가상품 ---------------- */
export async function aiDetail(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<DetailPage> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 전자책의 판매 상세페이지 카피를 써 주세요. 과장하지 말고, 독자가 바로 공감할 언어로 쓰세요.

JSON만 출력:
{"headline":"...","subhead":"...","promises":["5개"],"story":["3문단"],"forWhom":["4개"],"faq":[{"q":"...","a":"..."}],"price":"...","cta":"..."}`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
  return parseJson<DetailPage>(text)
}

export async function aiAddons(p: BookProject, topic: TopicIdea, s: AiSettings): Promise<AddonBundle> {
  const prompt = `${projectBrief(p)}
주제: ${topic.title}

이 책과 함께 팔 수 있는 추가 상품(워크시트·체크리스트·보너스 부록)을 기획해 주세요.

JSON만 출력:
{"intro":"...","products":[{"kind":"워크시트","title":"...","purpose":"...","items":["6개"]},{"kind":"체크리스트","title":"...","purpose":"...","items":["10개"]},{"kind":"보너스 부록","title":"...","purpose":"...","items":["5개"]}],"bundleTitle":"...","bundleCopy":"...","price":"..."}`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
  return parseJson<AddonBundle>(text)
}

export async function aiTest(s: AiSettings): Promise<string> {
  const out = await callAi(s, 'You are a helpful assistant.', '한국어로 "연결되었습니다"라고만 답하세요.')
  return out.trim().slice(0, 40)
}
