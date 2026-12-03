import type { AddonBundle, AiSettings, BookProject, Chapter, DetailPage, ResearchReport, TopicIdea } from '../types'
import { getField } from '../data/fields'
import { buildContext } from './demo'
import { buildStats } from '../lib/researchStats'

export class AiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AiError'
  }
}

export function isAiReady(s: AiSettings): boolean {
  if (s.provider === 'gemini') return !!s.geminiKey.trim()
  if (s.provider === 'anthropic') return !!s.anthropicKey.trim()
  if (s.provider === 'openai') return !!s.openaiKey.trim()
  return false
}

async function callGemini(s: AiSettings, system: string, prompt: string, json: boolean): Promise<string> {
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
          maxOutputTokens: 8192,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    },
  )
  if (!res.ok) throw new AiError(await readError(res, 'Gemini'))
  const data = await res.json()
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  if (!text) throw new AiError('Gemini가 빈 응답을 보냈어요. 모델 이름과 키를 확인해 주세요.')
  return text
}

async function callAnthropic(s: AiSettings, system: string, prompt: string, maxTokens = 8000): Promise<string> {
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
  if (!res.ok) throw new AiError(await readError(res, 'Anthropic'))
  const data = await res.json()
  const text = (data?.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')
  if (!text) throw new AiError('Anthropic이 빈 응답을 보냈어요.')
  return text
}

async function callOpenAI(s: AiSettings, system: string, prompt: string, json: boolean): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${s.openaiKey.trim()}` },
    body: JSON.stringify({
      model: s.openaiModel || 'gpt-4o-mini',
      temperature: 0.95,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  })
  if (!res.ok) throw new AiError(await readError(res, 'OpenAI'))
  const data = await res.json()
  const text = data?.choices?.[0]?.message?.content ?? ''
  if (!text) throw new AiError('OpenAI가 빈 응답을 보냈어요.')
  return text
}

async function readError(res: Response, who: string): Promise<string> {
  let detail = ''
  try {
    const j = await res.json()
    detail = j?.error?.message ?? j?.message ?? JSON.stringify(j).slice(0, 200)
  } catch {
    detail = await res.text().catch(() => '')
  }
  if (res.status === 401 || res.status === 403) return `${who} 키가 거부되었어요. 키를 다시 확인해 주세요. (${res.status})`
  if (res.status === 400 && /api key not valid|invalid_api_key|incorrect api key/i.test(detail)) return `${who} 키가 올바르지 않아요. 키를 다시 확인해 주세요. (400)`
  if (res.status === 404) return `${who}에서 모델을 찾지 못했어요. 모델 이름을 확인해 주세요. (404)`
  if (res.status === 429) return `${who} 사용 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요. (429)`
  return `${who} 오류 ${res.status}: ${detail.slice(0, 160)}`
}

export async function callAi(settings: AiSettings, system: string, prompt: string, opts?: { json?: boolean; maxTokens?: number }): Promise<string> {
  const json = !!opts?.json
  switch (settings.provider) {
    case 'gemini':
      return callGemini(settings, system, prompt, json)
    case 'anthropic':
      return callAnthropic(settings, system, prompt, opts?.maxTokens ?? 8000)
    case 'openai':
      return callOpenAI(settings, system, prompt, json)
    default:
      throw new AiError('AI 키가 연결되어 있지 않아요. 설정에서 키를 넣거나 시범 모드를 사용해 주세요.')
  }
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
  return { ...data, stats: buildStats(p, true) }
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
export async function aiWriteChapter(p: BookProject, chapter: Chapter, s: AiSettings): Promise<string> {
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
  return callAi(s, SYSTEM, prompt).then((t) => t.trim())
}

export async function aiPolish(p: BookProject, s: AiSettings): Promise<Record<string, string>> {
  const payload = p.chapters.map((c) => ({ id: c.id, title: c.title, body: c.body }))
  const prompt = `${projectBrief(p)}

아래 원고를 ${p.tone === 'friendly' ? '친근한 대화체' : p.tone === 'workbook' ? '실전 워크북체' : '전문가 신뢰체'}로 다듬어 주세요.
- 의미와 사례는 유지하고 문장만 다듬습니다.
- ${p.polish.readability ? '문단을 짧게 나누고 긴 문장을 끊어 가독성을 높입니다.' : '문단 구조는 유지합니다.'}
- ${p.polish.summaryBox ? '각 장 끝에 "> **이 장의 요약**" 3줄을 붙입니다.' : '요약 박스는 넣지 않습니다.'}

JSON만 출력: {"chapters":[{"id":"...","body":"..."}]}

원고:
${JSON.stringify(payload).slice(0, 60000)}`
  const text = await callAi(s, SYSTEM, prompt, { json: true })
  const data = parseJson<{ chapters: { id: string; body: string }[] }>(text)
  const map: Record<string, string> = {}
  for (const c of data.chapters ?? []) map[c.id] = c.body
  return map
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
