import type {
  AddonBundle,
  BookProject,
  BookScale,
  Chapter,
  DetailPage,
  ResearchReport,
  TopicIdea,
} from '../types'
import { getField } from '../data/fields'
import { scaleDef } from '../data/scales'
import { countChars, formal, j, josa, pick, seeded, shorten, toNoun, toTone } from '../lib/text'
import { buildStats } from '../lib/researchStats'
import { manuscriptMaterial, materialStats } from '../lib/material'

export interface Ctx {
  field: string
  custom: boolean
  kw: string
  core: string
  reader: string
  pain: string
  cause: string
  obj: string
  obj2: string
  action: string
  action2: string
  action3: string
  metric: string
  myth: string
  win: string
  exp: string
  exp2: string
  topic: string
  relationLine: string
  n: number
}

function expPhrases(text: string): string[] {
  return (text || '')
    .split(/[\n.,!?·ㆍ/]/)
    .map((s) => s.replace(/^\s*(예|ex)\s*[:：]\s*/i, '').trim())
    .filter((s) => s.length >= 3 && s.length <= 42)
    .slice(0, 4)
}

function tidy(text: string): string {
  return (text || '')
    .replace(/["'“”‘’]$/g, '')
    .replace(/(이에요|예요|입니다|습니다|해요|어요|아요|돼요|되요|한다|했다|이다)[.!?\s]*$/u, '')
    .replace(/[.!?~]+$/g, '')
    .trim()
}

export function buildContext(p: BookProject): Ctx {
  const field = getField(p.fieldId)
  const raw = (p.niche || '').trim() || field.niches[0].title
  const card = field.niches.find((x) => x.title === raw)
  const core = p.fieldId === 'custom' && p.customFieldLabel.trim() ? p.customFieldLabel.trim() : (card ? (card.core ?? field.label) : toNoun(raw))
  const rnd = seeded(p.id + '|' + raw)
  const n = Math.floor(rnd() * 97)
  const lex = field.lex
  const exp = expPhrases(p.experience)
  const topic = p.topics.find((t) => t.id === p.selectedTopicId)?.title ?? p.topics[0]?.title ?? shorten(core, 22)

  return {
    field: field.label,
    custom: field.id === 'custom',
    kw: shorten(tidy(raw), 40),
    core,
    reader: pick(lex.readers, n),
    pain: formal(pick(lex.pains, n + 1)),
    cause: formal(pick(lex.causes, n + 2)),
    obj: pick(lex.objects, n),
    obj2: pick(lex.objects, n + 1),
    action: pick(lex.actions, n),
    action2: pick(lex.actions, n + 2),
    action3: pick(lex.actions, n + 4),
    metric: pick(lex.metrics, n),
    myth: formal(pick(lex.myths, n)),
    win: pick(lex.wins, n),
    exp: exp[0] ?? '',
    exp2: exp[1] ?? '',
    topic,
    relationLine:
      p.relation === 'done'
        ? '이미 한 번 끝까지 해 본 사람의 시선으로'
        : p.relation === 'doing'
          ? '지금 해내는 중인 사람의 기록으로'
          : '관심에서 시작하는 사람의 첫걸음으로',
    n,
  }
}

/* ------------------------------------------------------------------ */
/* 1단계 — 팔리는 주제                                                  */
/* ------------------------------------------------------------------ */

/** 줄임표(…)가 붙어도 조사가 맞도록, 줄이기 전 단어로 조사를 고른다. */
function withJosa(text: string, max: number, pair: string): string {
  const cut = shorten(text, max)
  const [a, b] = pair.split('/')
  return cut + josa(text, a, b)
}

/** 분야 각도(angles)가 다 쓰이면 이어서 쓰는 제목 틀. 24개까지 겹치지 않도록 넉넉히 둔다. */
const TOPIC_PATTERNS: ((c: Ctx) => { title: string; subtitle: string; hook: string })[] = [
  (c) => ({ title: `${shorten(c.core, 18)} — 30일 실전 노트`, subtitle: '매일 한 가지씩만 바꾸는 4주 설계', hook: '한 달이면 판단의 기준이 생긴다는 것' }),
  (c) => ({ title: `${withJosa(c.core, 16, '을/를')} 바꾸는 가장 작은 습관`, subtitle: '큰 결심 없이 하루 하나씩', hook: '작은 습관이 기준을 만든다는 것' }),
  (c) => ({ title: `${shorten(c.core, 18)}, 무엇부터 바꿔야 할까`, subtitle: '우선순위를 정하는 3단계', hook: '잘못된 순서가 노력을 두 배로 만든다' }),
  (c) => ({ title: `${shorten(c.core, 16)}에서 사람들이 멈추는 지점`, subtitle: '실패가 반복되는 자리를 찾는 법', hook: '멈추는 자리는 사람마다 다르지만 이유는 비슷하다' }),
  (c) => ({ title: `${shorten(c.core, 16)} 워크북`, subtitle: '쓰고 확인하며 끝까지 가는 실습형', hook: '읽고 덮는 책이 아니라 채우는 책' }),
  (c) => ({ title: `${shorten(c.core, 16)} 사례집 — 실제로 있었던 12가지 장면`, subtitle: '남의 실수에서 내 순서를 찾는다', hook: '사례는 조언보다 오래 기억된다' }),
  (c) => ({ title: `처음 만나는 ${shorten(c.core, 16)} 안내서`, subtitle: `${j(c.reader, '을/를')} 위해 쓴 첫 안내`, hook: '독자를 좁힐수록 더 많이 팔린다' }),
  (c) => ({ title: `${shorten(c.core, 16)}, 흔한 오해 7가지`, subtitle: `${c.myth.match(/“(.+?)”/)?.[1] ?? '알려진 말'}? 실제와 다른 점`, hook: '반전이 있는 제목은 클릭을 부른다' }),
  (c) => ({ title: `체크리스트로 끝내는 ${shorten(c.core, 16)}`, subtitle: '한 장씩 체크하며 따라가는 구성', hook: '바로 쓸 수 있는 도구를 원하는 독자' }),
  (c) => ({ title: `${shorten(c.core, 16)} Q&A 50`, subtitle: '가장 많이 묻는 질문에 짧고 정확하게', hook: '검색으로 들어오는 독자의 질문 그대로' }),
  (c) => ({ title: `숫자로 점검하는 ${shorten(c.core, 16)}`, subtitle: `${c.metric}부터 기록하기`, hook: '숫자가 있으면 결정이 쉬워진다' }),
  (c) => ({ title: `${shorten(c.core, 14)} 처음 90일`, subtitle: '첫 3개월 동안 할 일과 하지 말 일', hook: '시작 직후가 가장 많이 포기하는 시기' }),
  (c) => ({ title: `${shorten(c.core, 16)}, 직접 해 본 사람의 기록`, subtitle: '직접 겪은 순서를 그대로 공개합니다', hook: '경험담은 신뢰를 만든다' }),
  (c) => ({ title: `${shorten(c.core, 14)} 실수 노트`, subtitle: '돈과 시간을 날리는 10가지 실수', hook: '손해를 피하려는 마음이 구매를 만든다' }),
  (c) => ({ title: `${shorten(c.core, 14)} 서식·템플릿 모음`, subtitle: '복사해서 바로 쓰는 양식과 예시', hook: '양식은 오래 두고 쓰는 책이 된다' }),
  (c) => ({ title: `바쁜 사람을 위한 ${shorten(c.core, 14)} 10분 루틴`, subtitle: '하루 10분으로 유지하는 법', hook: '시간이 없다는 핑계를 지운다' }),
  (c) => ({ title: `${shorten(c.core, 14)} 전문가가 실제로 하는 것`, subtitle: '현장에서 쓰는 판단 기준 공개', hook: '전문가의 기준은 비싸게 팔린다' }),
  (c) => ({ title: `${shorten(c.core, 14)}, 이렇게 말하고 이렇게 쓰세요`, subtitle: '상황별 문장 예시 모음', hook: '바로 따라 쓸 수 있는 문장' }),
]

export function generateTopics(p: BookProject): TopicIdea[] {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  const rnd = seeded(p.id + '-topics-' + c.kw)
  const angles = field.lex.angles
  const demandOrder: TopicIdea['demand'][] = ['very-high', 'high', 'very-high', 'global', 'high', 'very-high', 'high', 'global', 'high', 'very-high']

  const list: TopicIdea[] = []
  const want = p.topicCount ?? 18
  const seen = new Set<string>()
  let pi = 0
  for (let i = 0; i < want; i++) {
    let title: string
    let subtitle: string
    let hook: string
    if (i < angles.length) {
      title = angles[i].head
      subtitle = angles[i].sub
      hook = angles[i].hook
    } else {
      // 이미 나온 제목과 겹치면 다음 틀로 넘어간다
      let pat = TOPIC_PATTERNS[pi++ % TOPIC_PATTERNS.length](c)
      for (let guard = 0; seen.has(pat.title) && guard < TOPIC_PATTERNS.length; guard++) pat = TOPIC_PATTERNS[pi++ % TOPIC_PATTERNS.length](c)
      title = pat.title
      subtitle = pat.subtitle
      hook = pat.hook
    }
    seen.add(title)

    let demand = demandOrder[(i + Math.floor(rnd() * 3)) % demandOrder.length]
    if (!p.mixGlobal && demand === 'global') demand = 'high'

    const badges: string[] = []
    badges.push(demand === 'very-high' ? '찾는 독자 많음' : demand === 'high' ? '꾸준한 수요' : '해외 사례 풍부')
    if (p.mixGlobal && demand !== 'global' && i % 3 === 1) badges.push('해외 사례 풍부')

    const legalOutline = field.legal?.outlineTemplate.map((t, k) =>
      t.kind === 'prologue' ? `프롤로그 — ${t.title}` : t.kind === 'epilogue' ? `에필로그 — ${t.title}` : `PART ${k} — ${t.title}`,
    )
    const outline = legalOutline ?? [
      `프롤로그 — ${c.relationLine.replace(/으로$/, '')}, 시작하며`,
      `PART 1 — 지금 반복되는 장면을 진단하기`,
      `PART 2 — ${j(pick(field.lex.objects, i), '을/를')} 판단하는 기준`,
      `PART 3 — 첫 2주에 할 일: ${pick(field.lex.actions, i)}`,
      `PART 4 — 흔들리는 날의 최소 장치`,
      `PART 5 — 90일 뒤, ${pick(field.lex.wins, i)}`,
    ]

    list.push({
      id: `topic-${i + 1}`,
      title: shorten(title, 46),
      subtitle,
      demand,
      badges,
      target: pick(field.lex.readers, i + c.n),
      hook,
      outline,
      rank: i + 1,
    })
  }
  return list
}

/* ------------------------------------------------------------------ */
/* 2단계 — 자료 조사                                                    */
/* ------------------------------------------------------------------ */

export function generateResearch(p: BookProject, topic: TopicIdea): ResearchReport {
  const c = buildContext(p)
  const d = p.research.depth

  const depthLine =
    d === 'light'
      ? '표면적인 고민을 빠르게 훑는 대신, 핵심만 세 가지로 정리했습니다.'
      : d === 'deep'
        ? '원인과 사례를 여러 층으로 나눠, 독자가 자기 상황을 대입할 수 있게 정리했습니다.'
        : '고민의 원인과 실제 시도 사이의 간격을 중심으로 정리했습니다.'

  const evidence: ResearchReport['evidence'] = []
  // 내 자료(붙여넣은 글·첨부 파일)가 있으면 가장 먼저 보여 준다 — 뒤에서 5개로 잘려도 남게
  if (p.research.ownMaterial.trim()) {
    evidence.push({
      label: '직접 붙여넣은 자료',
      kind: '내 자료',
      note: `${countChars(p.research.ownMaterial).toLocaleString('ko-KR')}자의 자료를 반영했습니다. 이 자료의 사례와 표현을 우선 사용합니다.`,
    })
  }
  {
    const files = materialStats(p.research.attachments)
    if (files.count > 0) {
      const names = files.names.slice(0, 3).join(', ')
      evidence.push({
        label: `첨부한 파일 ${files.count}개`,
        kind: '내 자료',
        note: `${names}${files.names.length > 3 ? ' 외' : ''}에서 뽑은 글 ${files.chars.toLocaleString('ko-KR')}자를 반영했습니다. 같은 사례·표현을 책에서 먼저 씁니다.`,
      })
    }
  }
  if (p.research.youtube) {
    evidence.push({
      label: '독자가 쓸 법한 표현(가설)',
      kind: '예시 · 직접 확인',
      note: `“${shorten(c.pain, 34)}” 같은 문장을 독자가 쓸 가능성이 큽니다. 인기 영상 댓글에서 실제로 쓰이는지 직접 확인한 뒤 제목과 첫 문단에 살리세요.`,
    })
    evidence.push({
      label: '자주 나올 만한 질문 유형(가설)',
      kind: '예시 · 직접 확인',
      note: '“무엇부터 해야 하나요”, “저는 상황이 달라서요” 유형을 먼저 가정했습니다. 댓글을 직접 모아 붙여넣으면 실제 질문으로 바꿀 수 있어요.',
    })
  }
  if (p.research.papers) {
    evidence.push({
      label: '연구에서 흔히 다루는 관점(일반론)',
      kind: '예시 · 근거 확인 필요',
      note: '원인을 개인의 의지보다 구조와 환경에서 찾는 관점을 PART 2의 기준 세우기에 반영했습니다. 인용하려면 실제 논문을 찾아 출처를 붙이세요.',
    })
    evidence.push({
      label: '행동 변화에서 자주 언급되는 조건(일반론)',
      kind: '예시 · 근거 확인 필요',
      note: '작게 시작하고, 기록하고, 확인 가능한 피드백을 붙이는 방식을 기본 틀로 썼습니다. 수치나 연구를 인용할 때는 원문을 확인하세요.',
    })
  }
  evidence.push({
    label: c.exp ? `직접 겪은 경험 — ${shorten(c.exp, 26)}` : '직접 확인한 사례',
    kind: '1차 자료',
    note: c.exp
      ? '이 책에서 가장 값이 나가는 부분입니다. 일반론이 아니라 실제로 겪은 순서를 사례로 씁니다.'
      : '독자와 같은 자리에서 겪은 일을 사례로 둡니다. 성공담보다 실패와 수정의 기록이 따라 하기 쉽습니다.',
  })
  const painPoints = [
    c.pain,
    `${j(c.core, '은/는')} 정보는 많은데, 내 상황에 맞는 순서가 없습니다.`,
    '어디서부터 시작해야 하는지 몰라 시작 자체를 미루게 됩니다.',
    `${j(c.metric, '을/를')} 어떻게 봐야 하는지 기준이 없습니다.`,
    '실패를 반복하면서도 원인을 정리해 본 적이 없습니다.',
  ]

  const differentiators = [
    c.exp
      ? `직접 겪은 경험(${shorten(c.exp, 24)})을 사례로 씁니다. 일반론으로 끝나지 않습니다.`
      : '독자의 상황을 먼저 확인하는 진단으로 시작합니다. 조언부터 쏟아내지 않습니다.',
    `${c.field} 안에서만 통하는 요령이 아니라 다른 영역에도 옮길 수 있는 순서를 제시합니다.`,
    '이론 대신 이번 주에 할 수 있는 행동으로 장을 닫습니다.',
    '잘된 사례만이 아니라 실패한 사례와 수정 과정을 함께 다룹니다.',
  ]

  const insight = `(예시) 이 주제에서 먼저 짚어 볼 가설은, 독자들이 “${c.core}”를 겪는 이유가 의지 부족이 아니라 ${c.cause} 다시 말해 독자들은 “방법”보다 “순서”를 찾고 있습니다. 그래서 이 책은 정보를 더하는 대신, ${j(c.metric, '을/를')} 확인하는 장치를 함께 둡니다. ${depthLine}`

  return {
    stats: buildStats(p, false),
    origin: 'demo',
    insight,
    summary: `‘${topic.title}’의 핵심은 ${j(c.core, '을/를')} 잘하는 방법이 아니라, 지금 무엇을 먼저 바꿀지 정하는 데 있습니다. ${c.pain}는 대개 ${c.cause}. 그래서 이 책은 진단 → 기준 → 실행 → 유지 → 확장의 다섯 단계로 구성합니다.`,
    painPoints,
    evidence: evidence.slice(0, d === 'light' ? 3 : d === 'deep' ? 6 : 5),
    differentiators,
    keywords: [c.core, c.obj, c.obj2, c.metric, shorten(c.action, 18), '워크북', '30일'],
  }
}

/* ------------------------------------------------------------------ */
/* 3단계 — 목차                                                         */
/* ------------------------------------------------------------------ */

const BADGE_SETS = [
  ['공감'],
  ['반전', '데이터'],
  ['실전'],
  ['내 경험'],
  ['실전', '반전'],
]

/** PART 하나의 뼈대. 규모에 따라 앞에서부터 골라 쓴다. */
interface PartBlueprint {
  title: (c: Ctx) => string
  summary: (c: Ctx) => string
  change: string
  sections: (c: Ctx) => string[]
}

/**
 * PART 20개의 뼈대 — 진단 → 기준 → 도구 → 실행 → 유지 → 사례 → 확장 순서.
 * 규모별로 SCALE_PART_PLAN에서 골라 쓰므로, 긴 책은 앞의 흐름을 그대로 이어 간다.
 */
const PART_BLUEPRINTS: Record<string, PartBlueprint> = {
  start: {
    title: () => '이 책이 다루는 것과 다루지 않는 것',
    summary: (c) => `${j(c.kw, '을/를')} 어디까지 다루고 어디서 멈출지 먼저 선을 긋습니다. 기대를 맞추면 끝까지 읽게 됩니다.`,
    change: '무엇을 얻고 무엇을 얻지 못하는지 알게 됩니다',
    sections: () => ['이 책의 범위', '읽는 순서와 방법'],
  },
  diag: {
    title: (c) => `왜 ${shorten(c.core, 18)}에서 같은 자리로 돌아오는가`,
    summary: (c) => `같은 문제가 되풀이되는 까닭은 능력이 아니라 ${c.cause}. 막히는 지점을 먼저 짚어 냅니다.`,
    change: '나를 탓하는 대신, 반복되는 구조를 보게 됩니다',
    sections: () => ['반복되는 장면', '원인은 의지가 아니다'],
  },
  cause: {
    title: () => '원인은 의지가 아니라 구조다',
    summary: (c) => `${c.myth}는 말이 왜 어긋나는지, 시간·기준·확인 장치의 세 가지로 풀어 봅니다.`,
    change: '탓할 곳이 아니라 고칠 곳을 찾습니다',
    sections: () => ['시간이 없어서가 아니다', '기준과 확인 장치'],
  },
  myth: {
    title: (c) => `${shorten(c.core, 14)}에 대해 흔히 믿는 말 바로잡기`,
    summary: (c) => `${j(c.kw, '에')} 대해 흔히 믿는 말을 하나씩 사실과 견줍니다. 틀린 믿음을 지우면 남는 행동이 보입니다.`,
    change: '잘못된 전제를 지우고 시작합니다',
    sections: () => ['흔한 오해와 사실', '오해가 만든 습관'],
  },
  prin: {
    title: (c) => `${j(c.obj, '을/를')} 다루는 나만의 기준`,
    summary: (c) => `남이 정해 준 정답은 내 상황에서 자주 어긋납니다. ${j(c.obj, '을/를')} 판단하는 기준을 내 것으로 세우는 장입니다.`,
    change: '남의 정답 대신 내 상황을 읽는 기준이 생깁니다',
    sections: () => ['기준을 세우는 세 가지 질문', '남의 기준을 내 것으로 바꾸는 법'],
  },
  questions: {
    title: () => '판단을 줄여 주는 세 가지 질문',
    summary: (c) => `무엇을 위해 하는지, 언제 멈출지, 무엇으로 확인할지. 세 질문에 답을 적어 두면 ${j(c.metric, '을/를')} 볼 때마다 새로 고민하지 않아도 됩니다.`,
    change: '고민의 시간이 줄고 실행의 시간이 늘어납니다',
    sections: () => ['무엇을 위해 하는가', '언제 멈출 것인가', '무엇으로 확인할 것인가'],
  },
  tool: {
    title: () => '바로 쓰는 판단 도구 — 한 장 점검표',
    summary: (c) => `${j(c.metric, '을/를')} 확인하는 표와 체크리스트를 그대로 쓸 수 있게 정리합니다.`,
    change: '머릿속 기준이 종이 위 도구가 됩니다',
    sections: () => ['한 장 점검표', '표를 채우는 순서'],
  },
  mistakes: {
    title: () => '자주 하는 실수 열 가지',
    summary: () => '시작 전에 고르는 순서를 잘못 짜서 생기는 실수를 모았습니다. 같은 자리에서 멈추지 않게 미리 봅니다.',
    change: '돈과 시간을 날리는 순서를 피합니다',
    sections: () => ['시작 단계의 실수', '유지 단계의 실수'],
  },
  meth: {
    title: () => '첫 2주, 하나만 해보기',
    summary: (c) => `첫 2주에 할 일은 ${j(c.action, '을/를')} 하는 것입니다. 크게 바꾸지 않고 확인 가능한 것부터 시작합니다.`,
    change: '생각이 아니라 손이 먼저 움직입니다',
    sections: () => ['이번 주에 할 세 가지', '기록하는 방법'],
  },
  routine: {
    title: () => '하루 20분 루틴 만들기',
    summary: (c) => `${j(c.action, '을/를')} 하루 20분, 일주일에 네 번. 무너지지 않는 빈도로 설계합니다.`,
    change: '의지가 아니라 시간표가 일하게 됩니다',
    sections: () => ['시간을 정하는 법', '루틴이 깨질 때'],
  },
  record: {
    title: () => '기록과 측정 — 숫자로 확인하기',
    summary: (c) => `한 줄 기록이 2주 뒤 내 상황의 지도가 됩니다. ${j(c.metric, '을/를')} 어떻게 남길지 정합니다.`,
    change: '감이 아니라 기록으로 판단합니다',
    sections: () => ['한 줄 기록법', '2주마다 돌아보기'],
  },
  env: {
    title: () => '시간·돈·관계라는 조건 점검',
    summary: () => '아무리 좋은 방법도 조건이 맞지 않으면 오래가지 않습니다. 지금 쓸 수 있는 시간과 돈, 도움을 받을 사람을 정리합니다.',
    change: '내 조건에서 실제로 돌아가는 계획이 됩니다',
    sections: () => ['쓸 수 있는 시간 계산', '도움을 요청할 사람'],
  },
  main: {
    title: () => '흔들리는 날을 지나는 최소 장치',
    summary: () => '흔들리는 날을 전제로 설계합니다. 컨디션이 나쁜 날에도 할 수 있는 최소 장치를 만듭니다.',
    change: '무너진 날이 한 달의 실패로 번지지 않습니다',
    sections: () => ['흔들림은 반드시 온다', '최소 장치 만들기'],
  },
  restart: {
    title: () => '무너진 뒤 다시 시작하는 법',
    summary: () => '중요한 것은 다시 시작하는 속도입니다. 하루 안에 돌아오는 규칙을 미리 정해 둡니다.',
    change: '끊긴 기록을 다시 잇는 습관이 생깁니다',
    sections: () => ['재시작 규칙', '주변 환경 손보기'],
  },
  cases: {
    title: () => '실제 사례 — 같은 자리에서 달라진 사람들',
    summary: (c) => `${j(c.reader, '의')} 사례를 가명으로 정리했습니다. 잘된 순서와 실패한 순서를 함께 봅니다.`,
    change: '내 상황과 견줄 기준이 생깁니다',
    sections: () => ['사례 1·2·3', '사례에서 배운 것'],
  },
  qna: {
    title: () => '막힐 때 펼치는 Q&A',
    summary: () => '가장 많이 나오는 질문에 짧게 답합니다. 시작이 미뤄질 때, 중간에 흥미를 잃을 때, 주변의 반대가 있을 때.',
    change: '막혀도 책 안에서 답을 찾습니다',
    sections: () => ['시작이 미뤄질 때', '중간에 흔들릴 때'],
  },
  templates: {
    title: () => '그대로 쓰는 서식과 체크리스트',
    summary: () => '점검표·기록지·요청 문장을 그대로 쓸 수 있게 정리했습니다. 빈칸만 채우면 됩니다.',
    change: '오늘 바로 쓸 도구가 손에 남습니다',
    sections: () => ['점검표와 기록지', '상황별 문장 예시'],
  },
  expert: {
    title: () => '전문가는 이렇게 판단한다',
    summary: (c) => `${c.field} 현장에서 실제로 쓰는 판단 기준을 정리합니다. 결과보다 순서를 봅니다.`,
    change: '전문가의 눈으로 내 상황을 봅니다',
    sections: () => ['현장의 판단 기준', '숫자로 보는 함정'],
  },
  expand: {
    title: () => '다른 영역으로 옮기기',
    summary: (c) => `${j(c.obj, '에서')} 만든 기준은 일과 관계에도 그대로 적용됩니다. 옮길 때 주의할 점을 짚습니다.`,
    change: '한 곳에서 얻은 원리가 다른 곳에서도 통합니다',
    sections: () => ['일과 관계에 적용하기', '속도를 늦추는 법'],
  },
  result90: {
    title: (c) => `90일 뒤, ${c.win}`,
    summary: (c) => `90일 뒤 남는 것을 확인합니다. ${c.win}은 대개 이 지점에서 나타납니다.`,
    change: '결과가 아니라 태도의 변화를 확인합니다',
    sections: () => ['달라진 것을 확인하는 법', '다음 단계로 옮기기'],
  },
}

/** 규모별 PART 구성 — 앞에서부터 이어지는 한 권의 흐름이 되도록 순서를 맞춘다. */
const SCALE_PART_PLAN: Record<BookScale, string[]> = {
  practical: ['diag', 'prin', 'meth', 'main', 'result90'],
  standard: ['start', 'diag', 'cause', 'prin', 'questions', 'meth', 'routine', 'record', 'main', 'restart', 'cases', 'templates', 'result90'],
  expert: [
    'start',
    'diag',
    'cause',
    'myth',
    'prin',
    'questions',
    'tool',
    'mistakes',
    'meth',
    'routine',
    'record',
    'env',
    'main',
    'restart',
    'cases',
    'qna',
    'templates',
    'expert',
    'expand',
    'result90',
  ],
}

export function generateOutline(p: BookProject, topic: TopicIdea): Chapter[] {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  const scale = scaleDef(p.bookScale)
  const uid = () => Math.random().toString(36).slice(2, 9)
  const sec = (title: string) => ({ id: 'sec-' + uid(), title })
  const plan = SCALE_PART_PLAN[scale.id] ?? SCALE_PART_PLAN.practical

  const chapters: Chapter[] = [
    {
      id: 'ch-' + uid(),
      kind: 'prologue',
      title: `지금 이 자리에서 시작하는 당신에게`,
      badges: ['공감'],
      summary: `${c.pain} — 이 책을 펼친 이유를 먼저 인정하고, 무엇을 순서로 풀지 예고합니다.`,
      change: '“나만 이런 게 아니구나”에서 “무엇부터 할지 알겠다”로',
      sections: [],
      body: '',
      words: 0,
    },
  ]
  plan.forEach((id, i) => {
    const b = PART_BLUEPRINTS[id] ?? PART_BLUEPRINTS.diag
    chapters.push({
      id: 'ch-' + uid(),
      kind: 'part',
      title: b.title(c),
      badges: BADGE_SETS[i % BADGE_SETS.length],
      summary: b.summary(c),
      change: b.change,
      sections: b.sections(c).map((t) => sec(t)),
      body: '',
      words: 0,
    })
  })
  chapters.push({
    id: 'ch-' + uid(),
    kind: 'epilogue',
    title: '이제, 조금 편안한 마음으로',
    badges: ['공감'],
    summary: '책을 덮은 뒤 오늘 할 한 가지만 남깁니다.',
    change: '읽은 책이 오늘의 행동 하나로 바뀝니다',
    sections: [],
    body: '',
    words: 0,
  })

  // ── 법률 분야: 분야 뼈대(사실관계·절차·기한)를 우선한다 ──
  const legal = field.legal
  if (legal) {
    const partsOnly = chapters.filter((x) => x.kind === 'part')
    const tplParts = legal.outlineTemplate.filter((t) => t.kind === 'part')
    if (partsOnly.length === tplParts.length) {
      // 실용 전자책(5 PART) — 뼈대 그대로
      partsOnly.forEach((ch, k) => {
        ch.title = tplParts[k].title
        ch.sections = tplParts[k].sections.map(sec)
        ch.summary = `${j(tplParts[k].title, '을/를')} 다룹니다. 핵심 소재: ${pick(legal.mustInclude, k)}. 사례 인물은 가명으로 씁니다.`
      })
    } else {
      // 단행본·전문서 — 뼈대 5개를 기본으로 두고, '실전 사례 → 심화 쟁점 → 체크리스트' 묶음을 뒤에 이어 붙인다
      const rounds: { suffix: string; sections: string[] | null }[] = [
        { suffix: '', sections: null },
        { suffix: '실전 사례', sections: ['사례 1·2·3(가명)', '사례에서 배운 것', '확인 체크리스트'] },
        { suffix: '심화 쟁점', sections: ['쟁점 정리', '판례·조문 확인', '실무 대응'] },
        { suffix: '체크리스트', sections: ['단계별 체크리스트', '기한 점검', '증거 목록 점검'] },
      ]
      let k = 0
      for (let r = 0; r < rounds.length && k < partsOnly.length; r++) {
        for (let t = 0; t < tplParts.length && k < partsOnly.length; t++) {
          const theme = tplParts[t]
          const round = rounds[r]
          const ch = partsOnly[k]
          ch.title = round.suffix ? `${theme.title} — ${round.suffix}` : theme.title
          ch.sections = (round.sections ?? theme.sections).map(sec)
          ch.summary = round.suffix
            ? `${j(theme.title, '을/를')} ${round.suffix}로 풀어 봅니다. 핵심 소재: ${pick(legal.mustInclude, k)}. 사례 인물은 가명으로 씁니다.`
            : `${j(theme.title, '을/를')} 다룹니다. 핵심 소재: ${pick(legal.mustInclude, k)}. 사례 인물은 가명으로 씁니다.`
          k++
        }
      }
    }
  }

  if (topic) {
    // 선택한 주제의 예상 목차 방향을 '기준' 장에 반영
    const planIdx = plan.indexOf('prin')
    const target = planIdx >= 0 ? chapters[planIdx + 1] : chapters[1]
    if (target) target.summary = `${topic.hook}. ${target.summary}`
  }

  return chapters
}

/* 4단계 — 원고                                                         */
/* ------------------------------------------------------------------ */

type Para = (c: Ctx, i: number) => string | null

const P_OPEN: Para[] = [
  (c) =>
    `${j(c.kw, '을/를')} 이야기할 때 사람들이 자주 하는 말이 있습니다. “머리로는 아는데 몸이 안 따라요.” 이 책은 그 간격을 좁히는 데 집중합니다. 마음먹는 법이 아니라, 다음 행동을 정하는 법을 다룹니다. 그 차이가 이 책의 출발점입니다.`,
  (c) =>
    `이 책에는 두 종류의 독자가 있습니다. 이미 한 번 해봤지만 결과가 아쉬웠던 분, 그리고 이제 막 시작하려는 분입니다. 두 분 모두에게 필요한 것은 같은 것입니다. 지금 내 자리를 정확히 보고, 한 걸음만 옮기는 일. 이 책은 그 한 걸음을 최대한 구체적으로 적어 두었습니다.`,
  (c) =>
    `원고를 쓰면서 몇 번이나 지웠습니다. 잘난 척하는 문장, 남에게 들려주기 좋은 문장은 다 지웠습니다. 남은 것은 제가 실제로 해보고 실패한 순서입니다. 그래서 이 책에는 “이렇게 하면 됩니다”보다 “이 순서로 하면 덜 헤맸습니다”라는 문장이 많습니다.`,
  (c) =>
    `하루에 한 장씩 읽어도 좋고, 주말에 몰아 읽어도 좋습니다. 다만 한 가지만 부탁드립니다. 읽으면서 “나중에 해봐야지”라고 적은 것은 대개 하지 않습니다. 지금 할 수 있는 것 하나를 그 자리에서 정해 주세요. 그것만으로 이 책의 절반은 끝납니다.`,

  (c) =>
    `이 책은 ${j(c.reader, '을/를')} 위해 썼습니다. 화려한 성공담이 아니라, ${j(c.kw, '이라는/라는')} 문제를 안고 하루를 보내는 분이 내일 아침 무엇을 할지 정할 수 있게 하는 데 목적이 있습니다.`,
  (c) =>
    `당신이 이 책을 집어 든 이유는 아마 하나일 겁니다. ${c.pain}. 여기저기서 조언은 들었지만, 정작 내 상황에 맞는 순서는 없었을 것입니다.`,
  (c) =>
    `책을 준비하면서 가장 많이 받은 질문은 “그래서 무엇부터 해야 하나요”였습니다. 이 책은 그 질문에 순서로 답합니다. 지금 겪는 장면을 진단하고, 흔들리지 않는 기준을 세우고, 작은 실행으로 옮긴 뒤, 무너지는 날을 지나 다음 단계로 넘어가는 순서입니다.`,
  (c) => (c.exp ? `저 역시 ${c.exp}의 시간을 지나왔습니다. 잘하고 싶어서 방법을 자주 바꿨고, 그때마다 끝까지 남는 것은 생각보다 적었습니다.` : null),
  (c) =>
    `이 책에는 특별한 비법이 없습니다. 대신 ${j(c.obj, '을/를')} 바라보는 순서와, ${j(c.metric, '을/를')} 확인하는 방법이 담겨 있습니다. 그것만으로도 대부분의 시행착오는 줄어듭니다.`,
  (c) =>
    `읽는 방법은 간단합니다. 한 장을 읽고, 그 장 끝의 ‘이번 주에 해볼 것’ 중 하나만 해보십시오. 다섯 개를 한꺼번에 하면 아무것도 남지 않습니다.`,
  (c) =>
    `${c.relationLine} 이 책을 썼습니다. 이미 해본 사람의 이야기는 요령이 되고, 지금 하는 중인 사람의 이야기는 위로가 됩니다. 이 책은 두 가지를 함께 담으려 했습니다.`,
  (c) =>
    `이 책을 읽는 동안 한 가지만 기억해 주십시오. ${j(c.core, '은/는')} 재능의 문제가 아니라 순서의 문제라는 것. 순서가 바뀌면 같은 노력이 다른 결과를 만듭니다.`,
]

const P_DIAG: Para[] = [
  (c) =>
    `이 장면을 조금 더 구체적으로 보겠습니다. 아침에 일어나 오늘은 다르게 해보겠다고 마음먹습니다. 점심때쯤 한 번 흐트러지고, 저녁에는 “내일은 진짜”라고 다짐합니다. 다음 날도 같은 일이 반복됩니다. 의지가 약해서가 아니라, 하루 안에 너무 많은 결정을 요구했기 때문입니다.`,
  (c) =>
    `사람들은 대개 문제를 성격으로 설명합니다. “나는 원래 꾸준하지 못해”, “나는 원래 말주변이 없어”. 하지만 같은 사람이 환경을 바꾸면 결과가 달라집니다. 시간을 정해 주고, 확인할 사람을 붙여 주고, 기록할 자리를 만들어 주면 태도가 먼저 바뀌지 않아도 행동이 바뀝니다.`,
  (c) =>
    `여기서 한 가지를 구분해야 합니다. 지금 겪는 어려움이 실력의 문제인지, 구조의 문제인지입니다. 실력이라면 배우면 되지만, 구조라면 배워도 같은 자리로 돌아옵니다. 여러 사례를 보면 후자가 훨씬 많습니다. 그래서 이 책은 배움보다 구조를 먼저 손댑니다.`,
  (c) =>
    `실패의 기록을 남겨 본 적이 있습니까? 대부분은 기억에 의존합니다. 기억은 결과만 남기고 과정을 지웁니다. 그래서 같은 실수를 반복해도 왜 그랬는지 알지 못합니다. 과정을 세 줄이라도 적어 두면, 다음에 같은 지점에서 다른 선택을 할 수 있습니다.`,

  (c) => `먼저 이 장면을 떠올려 봅니다. ${c.pain}. 이건 한두 번의 실수로 생긴 결과가 아닙니다. 같은 방식으로 여러 번 반복했을 때 나타나는 패턴입니다.`,
  (c) =>
    `${c.myth}. 정말 그럴까요? ${c.reader}의 사례를 보면 결론은 조금 다릅니다. 잘되는 사람과 그렇지 않은 사람의 차이는 의지가 아닙니다. ${c.cause}.`,
  (c) =>
    `문제를 정확히 부르면 해결이 빨라집니다. “${c.kw}”${josa(c.kw, '이라는', '라는')} 말에는 감정이 섞여 있습니다. 이걸 세 가지로 나눠 보면 무엇이 문제이고 무엇이 환경인지 보입니다.`,
  (c) => `여기서 흔히 하는 실수가 있습니다. ${c.obj}부터 바꾸려는 것입니다. 순서를 바꾸면 같은 노력이 두 배로 남습니다.`,
  (c) => `${j(c.metric, '을/를')} 재고 있습니까? 대부분은 감으로 판단합니다. 숫자로 남기면 다음 선택이 훨씬 가벼워집니다.`,
  (c) =>
    `시작이 어려운 이유는 게을러서가 아닙니다. 무엇을 해야 할지 알지만 순서가 정해지지 않았기 때문입니다. 순서가 없으면 매일 아침 처음부터 결정해야 합니다.`,
  (c) =>
    `반복되는 장면에는 공통점이 있습니다. 대개는 마음이 아니라 조건이 먼저 무너집니다. 시간이 없고, 기준이 없고, 확인할 방법이 없습니다.`,
  (c) =>
    `이 장에서 확인할 것은 하나입니다. 지금의 문제가 ${c.custom ? '지금 다루는 주제' : c.field} 안의 문제인지, 아니면 하루의 구조 문제인지 구분하는 것입니다. 이 구분이 다음 장의 기준을 만듭니다.`,
  (c) => `이 장면은 혼자만의 문제가 아닙니다. 비슷한 상황의 사람들이 같은 자리에서 멈춥니다. ${c.pain}. 그래서 이 책은 개인의 의지보다 반복되는 구조를 먼저 봅니다.`,
]

const P_PRIN: Para[] = [
  (c) =>
    `기준을 세운다는 말이 거창하게 들릴 수 있습니다. 실제로는 세 문장이면 됩니다. “나는 이것을 위해 한다.” “이 정도면 충분하다.” “이것으로 확인하겠다.” 이 세 문장을 적어 두면, 그다음부터는 매번 새로 고민하지 않아도 됩니다. 결정의 피로가 줄면 남는 힘이 실행으로 갑니다.`,
  (c) =>
    `좋은 기준은 대개 불편합니다. 무언가를 포기하게 만들기 때문입니다. 하지만 포기가 없으면 집중도 없습니다. ${c.reader}에게 필요한 것은 더 많이 하는 용기가 아니라, 하지 않을 것을 정하는 용기입니다. 이 장에서는 그 용기를 작게 연습합니다.`,
  (c) =>
    `기준을 남에게 설명해 보십시오. 설명이 되지 않으면 아직 기준이 아닙니다. 설명하는 과정에서 빠진 조건이 드러납니다. 종이에 적고, 소리 내어 읽고, 한 사람에게 말해 보는 것. 이 세 단계만 거쳐도 기준은 훨씬 단단해집니다.`,
  (c) =>
    `한 가지 주의할 점이 있습니다. 기준을 너무 촘촘하게 만들면 지키지 못합니다. 처음에는 세 개면 충분합니다. 지키면서 하나씩 조정하십시오. 기준은 완성해서 두는 것이 아니라, 쓰면서 고쳐 가는 것입니다.`,

  (c) => `원리는 단순합니다. ${j(c.obj, '은/는')} 줄이는 것이 아니라 고르는 일입니다. 고르는 기준이 생기면 매일의 판단이 사라지고, 판단이 사라지면 실천이 남습니다.`,
  (c) => `이유는 하나입니다. ${c.cause}. 이 문장이 이 책의 중심입니다. 원인을 정확히 짚으면 방법은 하나로 좁혀집니다. 반대로 원인을 비껴가면 방법만 늘어납니다.`,
  (c) => `기준을 세울 때는 세 가지만 정합니다. 무엇을 위해 하는지, 언제 멈출지, 무엇으로 확인할지. 이 셋이 없으면 어떤 방법도 오래가지 않습니다.`,
  (c) => `좋은 기준은 남이 알아볼 수 있어야 합니다. 머릿속에만 있는 기준은 다음 날 사라집니다. 종이에 적어 눈에 보이는 곳에 두십시오.`,
  (c) => `${c.reader}에게 필요한 건 더 많은 정보가 아닙니다. 지금 상황에서 버려도 되는 선택지를 알려주는 기준입니다.`,
  (c) =>
    `기준을 세우면 손해를 보는 것처럼 느껴질 때가 있습니다. 남들이 하는 것을 놓치는 것 같기 때문입니다. 하지만 기준이 있는 사람은 포기가 빠르고, 그래서 다시 시작합니다.`,
  (c) => `${j(c.obj, '과/와')} ${j(c.obj2, '을/를')} 같은 무게로 다루지 마십시오. 지금 문제를 푸는 데 직접 닿는 것부터 정리합니다. 나머지는 나중에 와도 늦지 않습니다.`,
  (c) => `이 장의 결론은 한 줄입니다. ${j(c.metric, '을/를')} 확인할 수 없으면 기준이 아닙니다. 확인할 수 있는 것만 기준으로 세웁니다.`,
  (c) => `기준은 한 번에 완성되지 않습니다. 2주마다 한 번씩, 남는 것과 버릴 것을 나누는 시간을 두십시오. 기준은 고쳐 쓰는 것이지 세워 두는 것이 아닙니다.`,
]

const P_METH: Para[] = [
  (c) =>
    `실행은 크게 잡지 않습니다. ${j(c.action, '을/를')} 하루 20분, 일주일에 네 번. 이 정도가 무너지지 않는 선입니다. 처음부터 두 시간을 잡으면 첫 주에 지치고, 지치면 다시 시작하기 어려워집니다. 작게 시작해서 멈추지 않는 쪽이 결국 빠릅니다.`,
  (c) =>
    `시작하는 날에는 준비만 해도 좋습니다. 시간을 달력에 넣고, 필요한 것을 책상 위에 두고, 무엇을 기록할지 정하는 것. 이 세 가지가 되어 있으면 다음 날의 시작이 훨씬 가벼워집니다. 준비를 실행의 일부로 봐 주세요.`,
  (c) =>
    `중간에 흐트러지면 그날은 접으십시오. 대신 다음 날 한 줄만 적습니다. “어제는 못 했다. 오늘은 10분만 한다.” 재시작이 빠른 사람이 오래 갑니다. 완벽한 기록보다 끊긴 기록을 다시 잇는 습관이 중요합니다.`,
  (c) =>
    `2주가 지나면 한 번 돌아보십시오. 무엇이 쉬웠고 무엇이 어려웠는지, 예상과 무엇이 달랐는지. 이 회고가 다음 2주의 계획을 바꿉니다. 회고 없이 반복하면 같은 방법을 계속 쓰게 됩니다.`,

  (c) => `첫 2주는 결과를 만들지 않습니다. 대신 ‘${c.action}’ 하나만 합니다. 이 행동의 목적은 성과가 아니라 판단의 근거를 만드는 것입니다.`,
  (c) => `할 일은 세 개로 제한합니다. ${c.action}. 그리고 ${c.action2}. ${c.action3}. 이 이상은 하지 않습니다.`,
  (c) => `기록은 한 줄이면 충분합니다. 오늘 한 행동과 그 결과만 적습니다. 2주가 지나면 이 한 줄들이 내 상황의 지도가 됩니다.`,
  (c) =>
    `순서를 정할 때는 가장 빨리 확인할 수 있는 것부터 시작합니다. 확인이 빠른 일은 실패해도 손실이 작습니다. 늦게 확인되는 일부터 시작하면 잘못됐을 때 되돌릴 시간이 없습니다.`,
  (c) => `누군가에게 보여줄 수 있는 형태로 만드십시오. 사진 한 장, 표 한 줄, 짧은 메모. 남에게 설명되는 순간 그것은 자산이 됩니다.`,
  (c) => `여기서 시간을 정하는 것이 중요합니다. 하루 20분, 주 4회. 이 정도면 충분합니다. 시간이 아니라 빈도가 습관을 만듭니다.`,
  (c) => `실패를 기록하는 칸을 따로 두십시오. 잘된 것만 적으면 다음에 무엇을 피해야 하는지 알 수 없습니다. 실패는 재료입니다.`,
  (c) => (c.exp ? `직접 해보니 ${shorten(c.exp, 30)} 같은 경험은 첫 주에 가장 큰 힘이 됩니다. 처음부터 잘하지 않아도 됩니다.` : null),
  (c) =>
    `2주가 끝나는 날, 세 가지를 확인합니다. ${j(c.metric, '이/가')} 움직였는지, 하루의 부담이 줄었는지, 다음 2주에 할 일이 정해졌는지. 셋 중 하나만 남아도 성공입니다.`,
]

const P_MAIN: Para[] = [
  (c) =>
    `유지에서 가장 중요한 것은 다시 시작하는 속도입니다. 잘하는 사람도 자주 무너집니다. 다만 무너진 뒤에 하루 안에 돌아옵니다. 이 차이가 1년을 만듭니다. 그래서 이 장에서는 잘하는 법이 아니라 돌아오는 법을 다룹니다.`,
  (c) =>
    `주변 환경도 함께 손봐야 합니다. 눈에 보이는 곳에 기준을 붙여 두고, 방해가 되는 것은 치우고, 같이 하는 사람을 한 명 정합니다. 의지에 기대는 구조는 오래가지 않습니다. 환경이 기억하게 만들면 훨씬 편해집니다.`,
  (c) =>
    `슬럼프가 오면 기준을 낮추십시오. 멈추는 것보다 낮추는 편이 낫습니다. 하루 20분이 어렵다면 5분으로 줄이십시오. 5분도 안 되는 날은 쉬는 날로 정합니다. 이렇게 하면 “끊겼다”는 느낌이 줄어듭니다.`,
  (c) =>
    `한 달에 한 번은 지난 기록을 펼쳐 보십시오. 잘된 날의 공통점이 보입니다. 대개는 시간과 장소가 정해져 있던 날입니다. 그 조건을 다음 달에 다시 만들어 주면 됩니다.`,

  (c) => `흔들리는 날은 반드시 옵니다. 문제는 흔들림이 아니라 흔들린 뒤에 무엇을 하느냐입니다. 기준이 있으면 하루의 실패가 한 달의 실패로 번지지 않습니다.`,
  (c) => `유지의 핵심은 최소 장치입니다. 컨디션이 나쁜 날에도 할 수 있는 가장 작은 행동을 미리 정해 둡니다. ${c.action}의 절반만 해도 그날은 이긴 날입니다.`,
  (c) => `주에 한 번은 점검합니다. ${j(c.metric, '을/를')} 보고, 잘된 것 하나와 바꿀 것 하나만 정합니다. 다섯 개를 고치려 하면 아무것도 남지 않습니다.`,
  (c) => `주변의 기준에 흔들릴 때가 있습니다. 그럴 때는 남의 결과가 아니라 자신의 기록을 봅니다. 기록은 비교를 줄이고 판단을 남깁니다.`,
  (c) => `쉬는 것도 계획에 넣으십시오. 일주일에 하루는 아무것도 하지 않는 날로 정합니다. 쉬는 날을 정하지 않으면 쉬는 순간에도 일이 남습니다.`,
  (c) => `무너진 날의 규칙을 미리 정해 둡니다. 다음 날 아무것도 하지 않고, 대신 한 줄만 적습니다. 재시작은 빠를수록 쉽습니다.`,
  (c) => `이 장에서 기억할 것은 이 문장입니다. ${j(c.core, '은/는')} 한 번에 이기는 경기가 아니라 오래 하는 경기라는 것. 그래서 속도보다 복귀가 중요합니다.`,
  (c) => `도움이 필요하면 먼저 말하십시오. ${j(c.core, '을/를')} 혼자 해내야 한다는 규칙은 어디에도 없습니다.`,
]

const P_EXPAND: Para[] = [
  (c) =>
    `달라졌는지는 결과보다 태도에서 먼저 보입니다. 예전에는 시작 전에 망설였는데 지금은 일단 해보는 쪽으로 기울어져 있습니다. 이 변화가 쌓이면 결과는 따라옵니다. 그래서 이 장에서는 결과표가 아니라 스스로를 보는 눈이 달라졌는지를 확인합니다.`,
  (c) =>
    `이제 이 방법을 다른 곳에 써 보십시오. ${j(c.obj, '에서')} 만든 기준은 일에도, 관계에도 그대로 적용됩니다. 한 곳에서 작동한 원리는 대개 다른 곳에서도 작동합니다. 다만 속도는 다릅니다. 급하게 옮기지 마십시오.`,
  (c) =>
    `누군가에게 알려 주는 것도 좋은 방법입니다. 설명하려고 하면 빈틈이 보입니다. 그 빈틈을 채우는 과정에서 내 것이 됩니다. 작게는 친구에게, 크게는 짧은 글로 남겨 보십시오.`,
  (c) =>
    `마지막으로 이 책을 덮은 뒤의 하루를 생각해 봅니다. 특별한 날이 아니라 평범한 하루에 무엇이 달라져 있을지. 아침에 고민하는 시간이 줄고, 저녁에 남는 것이 하나 생긴다면 이 책은 제 역할을 다한 것입니다.`,

  (c) => `90일이 지나면 남는 것이 달라집니다. ${c.win}. 이 변화는 극적이지 않지만 되돌아가기 어렵습니다.`,
  (c) => `이제 같은 방법을 다른 영역에 옮겨 봅니다. ${j(c.obj, '에서')} 시작한 기준은 일과 관계에도 그대로 적용됩니다.`,
  (c) => `다음 단계는 설명할 수 있는 사람이 되는 것입니다. 누군가에게 ${j(c.core, '을/를')} 어떻게 풀었는지 말해 보십시오. 설명이 되면 내 것이 됩니다.`,
  (c) => `마지막으로 한 가지만 부탁드립니다. 오늘 읽은 것 중 하나를 정해 오늘 안에 하십시오. 책은 읽는 순간이 아니라 행동하는 순간에 효력이 생깁니다.`,
  (c) => `이 책을 다 읽고 나서 다시 PART 1을 펼쳐 보십시오. 그때는 같은 문장이 다르게 읽힙니다. 그것이 달라졌다는 증거입니다.`,
  (c) => `기록을 남기십시오. 6개월 뒤의 자신에게 보내는 짧은 편지처럼. 지금의 판단을 남겨 두면 다음 선택이 훨씬 가벼워집니다.`,
  (c) => `더 하고 싶다면 순서를 지키십시오. 새 방법을 배우기 전에 지금의 기준이 작동하는지 먼저 확인합니다.`,
]

function poolFor(role: 'open' | 'diag' | 'prin' | 'meth' | 'main' | 'expand'): Para[] {
  switch (role) {
    case 'open':
      return P_OPEN
    case 'diag':
      return P_DIAG
    case 'prin':
      return P_PRIN
    case 'meth':
      return P_METH
    case 'main':
      return P_MAIN
    default:
      return P_EXPAND
  }
}

function sectionPool(title: string, role: 'open' | 'diag' | 'prin' | 'meth' | 'main' | 'expand'): Para[] {
  if (/기록|체크|정리하는 방법|방법/.test(title)) return P_METH
  if (/기준|질문/.test(title)) return P_PRIN
  if (/이번 주|할 세|실행|2주/.test(title)) return P_METH
  if (/장면|반복|원인|진단/.test(title)) return P_DIAG
  if (/흔들|최소|유지/.test(title)) return P_MAIN
  if (/달라|다음|확인|확장|옮기/.test(title)) return P_EXPAND
  return poolFor(role)
}

function takeUnique(pool: Para[], c: Ctx, start: number, count: number, used: Set<string>): string[] {
  const out: string[] = []
  let i = 0
  let guard = 0
  while (out.length < count && guard < pool.length * 4) {
    const fn = pick(pool, start + i)
    const text = fn(c, start + i)
    if (text && !used.has(text)) {
      used.add(text)
      out.push(text)
    }
    i++
    guard++
  }
  return out
}

export function writeChapter(p: BookProject, chapter: Chapter, index: number): string {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  // 장이 많아도 역할이 한쪽으로 몰리지 않게 다섯 역할을 돌려 쓴다(예시 문장의 결을 유지)
  const role = chapter.kind === 'prologue' ? 'open' : chapter.kind === 'epilogue' ? 'expand' : (['diag', 'prin', 'meth', 'main', 'expand'] as const)[Math.max(index - 1, 0) % 5]
  const used = new Set<string>()

  let md = ''
  if (chapter.kind === 'prologue') {
    const paras = takeUnique(poolFor('open'), c, c.n + index * 3, 6, used)
    md = paras.slice(0, 5).join('\n\n')
    // 이 책의 실제 PART 구성을 그대로 보여 준다(규모에 따라 5~20개)
    const partList = p.chapters.filter((x) => x.kind === 'part')
    const shown = partList.slice(0, 8).map((x, i) => `PART ${i + 1} — ${x.title}`)
    if (partList.length > shown.length) shown.push(`… 그 밖에 ${partList.length - shown.length}개 장`)
    md += '\n\n**이 책의 순서**\n\n' + (shown.length ? shown : ['PART 1 — 지금 반복되는 장면을 진단합니다.']).map((s) => `- ${s}`).join('\n')
    md += `\n\n${paras[5] ?? ''}`
  } else if (chapter.kind === 'epilogue') {
    const paras = takeUnique(poolFor('expand'), c, c.n + index * 3, 4, used)
    md = paras.join('\n\n')
    md += `\n\n이 책에서 가장 중요한 문장을 다시 적습니다. ${j(c.core, '은/는')} 재능이 아니라 순서의 문제입니다. 오늘 하나를 정했다면, 이 책의 역할은 끝났습니다.`
  } else {
    const intro = takeUnique(poolFor(role), c, c.n + index * 3, 2, used)
    const sections = chapter.sections.length ? chapter.sections : [{ id: 's', title: '본문' }]
    md = intro.join('\n\n')
    sections.forEach((sec, si) => {
      const paras = takeUnique(sectionPool(sec.title, role), c, c.n + index * 5 + si * 2, 3, used)
      md += `\n\n## ${sec.title}\n\n` + paras.join('\n\n')
    })
    const scene = pick(field.lex.scenes, c.n + index)
    md += `\n\n> **독자 사례** — ${scene}`
    md += `\n\n**이번 주에 해볼 것**\n\n` + [c.action, c.action2, c.action3].map((a) => `- ${a}`).join('\n')
    const closing = takeUnique(poolFor(role), c, c.n + index * 7 + 3, 1, used)[0]
    md += `\n\n${closing ?? ''}`
  }

  // 인터뷰 답변을 장마다 하나씩 반영
  const answer = p.interview.filter((x) => x.a.trim())[index - 1] ?? p.interview.filter((x) => x.a.trim())[0]
  if (answer && chapter.kind !== 'prologue' && index % 2 === 1) {
    md += `\n\n> **인터뷰에서 —** “${shorten(answer.a, 120)}”`
  }

  const toned = toTone(md, p.tone)
  const withOwn = withOwnManuscript(p, index, toned)
  return p.polish.summaryBox ? withOwn + summaryBox(p, chapter) : withOwn
}

function withOwnManuscript(p: BookProject, index: number, body: string): string {
  const own = splitOwnManuscript(manuscriptMaterial(p, 60_000))
  const piece = own[index - 1] ?? ''
  if (!piece) return body
  return `${body}\n\n## 내가 써 둔 원고\n\n${piece}`
}

/** 기본 엔진 장별 개요(불릿 6~8개). 절 제목과 분야 자료은행으로 만든다. */
export function generateBrief(p: BookProject, chapter: Chapter, index: number): string[] {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  const lx = field.lex
  const k = c.n + index * 3
  const out: string[] = []
  if (chapter.kind === 'prologue') {
    out.push(`왜 이 책을 썼는지: ${c.relationLine.replace(/으로$/, '')} 정리한 이유`, `독자가 지금 겪는 장면: ${shorten(pick(lx.scenes, k), 50)}`, `흔한 오해 하나 바로잡기: ${shorten(pick(lx.myths, k), 40)}`, '이 책을 읽는 순서와 활용법', `이 책을 다 읽은 뒤의 모습: ${pick(lx.wins, k)}`, '오늘 바로 할 첫 행동 한 가지')
  } else if (chapter.kind === 'epilogue') {
    out.push('책 전체 핵심 다시 보기(한 문단)', `90일 뒤 점검할 지표: ${pick(lx.metrics, k)}`, '흔들릴 때 돌아올 기준 3가지', `독자에게 남기는 당부: ${shorten(pick(lx.actions, k + 1), 40)}`, '다음에 읽을 거리·더 배울 곳', '저자의 마지막 한마디')
  } else {
    for (const sec of chapter.sections.slice(0, 4)) out.push(`${sec.title} — 핵심 주장과 근거`)
    out.push(`사례: ${shorten(pick(lx.scenes, k), 50)}`, `원인 짚기: ${shorten(pick(lx.causes, k), 44)}`, `방법: ${shorten(pick(lx.actions, k), 44)}`, `확인 지표: ${pick(lx.metrics, k + 1)}`, '이번 주에 해볼 것 3가지')
  }
  return out.slice(0, 8)
}

export function splitOwnManuscript(text: string): string[] {
  const t = (text || '').trim()
  if (!t) return []
  const blocks = t.split(/\n(?=(?:프롤로그|에필로그|\d{1,2}\s*장|PART\s*\d+))/i).filter((s) => s.trim())
  if (blocks.length > 1) return blocks.map((b) => b.trim())
  const paras = t.split(/\n{2,}/).filter((s) => s.trim())
  const chunk = Math.max(1, Math.ceil(paras.length / 6))
  const out: string[] = []
  for (let i = 0; i < paras.length; i += chunk) out.push(paras.slice(i, i + chunk).join('\n\n'))
  return out
}

function summaryBox(p: BookProject, chapter: Chapter): string {
  const c = buildContext(p)
  const lines = [chapter.sections[0]?.title ?? c.core, chapter.sections[1]?.title ?? c.obj, `확인 지표 — ${c.metric}`]
  return `\n\n> **이 장의 요약**\n>\n` + lines.map((l) => `> - ${l}`).join('\n')
}

export function writeAllChapters(p: BookProject): Chapter[] {
  return p.chapters.map((ch, i) => {
    const body = writeChapter(p, ch, i)
    return { ...ch, body, words: countChars(body) }
  })
}

export function polishChapters(p: BookProject): Chapter[] {
  return p.chapters.map((ch, i) => {
    const body = writeChapter(p, ch, i)
    return { ...ch, body, words: countChars(body) }
  })
}

/* ------------------------------------------------------------------ */
/* 목차 자연어 수정                                                     */
/* ------------------------------------------------------------------ */

export function applyOutlineCommand(chapters: Chapter[], raw: string): { chapters: Chapter[]; message: string } {
  const cmd = (raw || '').trim()
  if (!cmd) return { chapters, message: '수정할 내용을 적어 주세요.' }

  const partIndex = (label: string): number => {
    const n = parseInt(label.replace(/[^0-9]/g, ''), 10)
    if (Number.isNaN(n)) return -1
    const parts = chapters.filter((c) => c.kind === 'part')
    const target = parts[n - 1]
    return target ? chapters.findIndex((c) => c.id === target.id) : -1
  }

  // 옮기기: "06장을 02장 다음으로 옮겨 줘"
  const move = cmd.match(/(\d{1,2})\s*(?:장|PART|파트).*?(\d{1,2})\s*(?:장|PART|파트)\s*(?:다음|뒤)(?:으로|에)?/)
  if (move) {
    const from = partIndex(move[1])
    const to = partIndex(move[2])
    if (from >= 0 && to >= 0 && from !== to) {
      const next = [...chapters]
      const [item] = next.splice(from, 1)
      const insertAt = next.findIndex((c) => c.id === chapters[to].id) + 1
      next.splice(insertAt, 0, item)
      return { chapters: next, message: `${move[1]}장을 ${move[2]}장 다음으로 옮겼어요.` }
    }
  }

  // 삭제: "3장 삭제"
  const del = cmd.match(/(\d{1,2})\s*(?:장|PART|파트)\s*(?:을|를)?\s*(?:삭제|빼|지워)/)
  if (del) {
    const at = partIndex(del[1])
    if (at >= 0) {
      const next = chapters.filter((_, i) => i !== at)
      return { chapters: next, message: `${del[1]}장을 삭제했어요.` }
    }
  }

  // 제목 변경: "3장 제목을 ~로"
  const rename = cmd.match(/(\d{1,2})\s*(?:장|PART|파트)\s*제목(?:을|를)?\s*[“"']?(.+?)[”"']?\s*(?:으로|로)\s*(?:바꿔|변경|수정)/)
  if (rename) {
    const at = partIndex(rename[1])
    if (at >= 0) {
      const next = chapters.map((c, i) => (i === at ? { ...c, title: rename[2].trim() } : c))
      return { chapters: next, message: `${rename[1]}장 제목을 바꿨어요.` }
    }
  }

  // 추가: "3장 다음에 새 장 추가"
  const add = cmd.match(/(\d{1,2})\s*(?:장|PART|파트)\s*(?:다음|뒤)에\s*(?:새(?:로운)?\s*)?(?:장|챕터)?\s*(?:추가|넣어)/)
  if (add) {
    const at = partIndex(add[1])
    if (at >= 0) {
      const next = [...chapters]
      next.splice(at + 1, 0, {
        id: 'ch-' + Math.random().toString(36).slice(2, 9),
        kind: 'part',
        title: '새로운 장',
        badges: ['실전'],
        summary: '이 장에서 다룰 내용을 적어 주세요.',
        change: '이 장을 읽고 달라질 점을 적어 주세요.',
        sections: [
          { id: 'sec-' + Math.random().toString(36).slice(2, 9), title: '새 절' },
          { id: 'sec-' + Math.random().toString(36).slice(2, 9), title: '새 절 2' },
        ],
        body: '',
        words: 0,
      })
      return { chapters: next, message: `${add[1]}장 다음에 새 장을 넣었어요.` }
    }
  }

  return {
    chapters,
    message: '이렇게 적어 주시면 반영할 수 있어요 — “3장을 1장 다음으로 옮겨 줘”, “4장 삭제”, “2장 제목을 ○○으로 바꿔 줘”.',
  }
}

/* ------------------------------------------------------------------ */
/* 상세페이지                                                           */
/* ------------------------------------------------------------------ */

export function generateDetail(p: BookProject, topic: TopicIdea): DetailPage {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  const title = p.cover.title || topic.title

  return {
    headline: `${title}`,
    subhead: `${c.pain} — 이 책은 그 장면에서 무엇을 먼저 바꿀지 순서로 알려줍니다.`,
    promises: [
      `${j(c.core, '을/를')} 어디서부터 손대야 할지 정할 수 있습니다.`,
      '매일의 판단을 줄여 줄 세 가지 기준을 갖게 됩니다.',
      `${j(c.metric, '을/를')} 스스로 확인하는 방법을 배웁니다.`,
      '흔들리는 날에도 이어 갈 최소 장치를 만듭니다.',
      '90일 뒤 무엇이 달라졌는지 스스로 점검할 수 있습니다.',
    ],
    story: [
      `${c.pain}. 이 문장에서 멈추는 분들이 많습니다. 정보는 넘치는데 내 상황에 맞는 순서가 없기 때문입니다.`,
      `이 책은 ${field.label} 분야에서 흔히 통하는 요령을 나열하지 않습니다. 대신 진단 → 기준 → 실행 → 유지 → 확장의 다섯 단계로, 독자가 자기 자리에서 바로 시작할 수 있게 구성했습니다.`,
      c.exp
        ? `${shorten(c.exp, 30)}의 경험을 바탕으로, 잘된 순서만이 아니라 실패한 순서도 함께 담았습니다.`
        : '잘된 사례만이 아니라 실패한 순서도 함께 담았습니다. 따라 하기 쉬운 책을 목표로 했습니다.',
    ],
    forWhom: [c.reader, `${c.core} 문제로 여러 번 시작했다가 멈춘 분`, '조언은 많지만 순서를 모르겠는 분', '혼자 하기 어려워 기준이 필요한 분'],
    faq: [
      { q: '완전히 처음인데 따라갈 수 있을까요?', a: 'PART 1에서 진단부터 시작하고, PART 3의 첫 2주는 하루 20분으로 설계했습니다. 경험이 없어도 순서대로 하면 됩니다.' },
      { q: '시간이 거의 없는데 읽을 수 있을까요?', a: '장마다 핵심 요약이 있고, 각 장 끝에 이번 주에 할 것 세 가지가 정리되어 있습니다. 하루 10분이면 한 장을 읽을 수 있습니다.' },
      { q: '전자책만 있나요?', a: '전자책(PDF)으로 제공되며, 워크시트와 체크리스트를 함께 묶은 구성도 준비되어 있습니다.' },
      { q: '제 상황과 다르면 어떻게 하나요?', a: 'PART 2의 기준 세우기는 상황을 스스로 정리하는 방식이라, 같은 분야라면 어떤 상황에도 적용할 수 있습니다.' },
      { q: '환불이 되나요?', a: '디지털 상품 특성상 다운로드 후에는 환불이 제한됩니다. 구매 전 목차와 샘플을 확인해 주세요.' },
    ],
    price: '전자책 12,900원 · 워크시트 포함 19,900원',
    cta: '지금, 첫 장을 펼쳐 보세요.',
  }
}

/* ------------------------------------------------------------------ */
/* 추가 상품                                                            */
/* ------------------------------------------------------------------ */

export function generateAddons(p: BookProject, topic: TopicIdea): AddonBundle {
  const c = buildContext(p)
  const field = getField(p.fieldId)

  return {
    intro: `‘${topic.title}’을 읽고 끝내지 않도록, 바로 쓸 수 있는 실습 자료를 묶었습니다. ${j(c.core, '을/를')} 하루에 하나씩 확인하는 구조예요.`,
    products: [
      {
        kind: '워크시트',
        title: `${shorten(c.core, 16)} 30일 워크시트`,
        purpose: '매일 한 장씩 채우며 기준을 몸에 익히게 합니다.',
        items: [
          '1일차 — 지금 반복되는 장면 세 가지 적기',
          '2일차 — 내 상황을 한 문장으로 정의하기',
          `3일차 — ${j(c.metric, '을/를')} 측정할 방법 정하기`,
          '7일차 — 첫 주 점검표',
          '14일차 — 기준 수정하기',
          '30일차 — 90일 계획으로 넘기기',
        ],
      },
      {
        kind: '체크리스트',
        title: '시작 전 점검 체크리스트',
        purpose: '시작 전에 놓치기 쉬운 것들을 10개 항목으로 확인합니다.',
        items: [
          '목표를 한 문장으로 적었다',
          '이번 주에 할 행동을 세 개로 줄였다',
          '하루에 쓸 시간을 정했다',
          '기록할 방법을 정했다',
          `${j(c.metric, '을/를')} 확인할 지점을 정했다`,
          '멈출 조건을 정했다',
          '도움을 요청할 사람을 정했다',
          '흔들리는 날의 최소 행동을 정했다',
          '2주 뒤 점검 날짜를 달력에 넣었다',
          '시작한 이유를 한 줄로 남겼다',
        ],
      },
      {
        kind: '보너스 부록',
        title: '자주 묻는 질문과 사례 모음',
        purpose: '막힐 때 바로 펼쳐 보는 부록입니다.',
        items: [
          `사례 1 — ${pick(field.lex.scenes, c.n)}`,
          `사례 2 — ${pick(field.lex.scenes, c.n + 1)}`,
          '질문 — 시작이 자꾸 미뤄집니다',
          '질문 — 중간에 흥미를 잃습니다',
          '질문 — 주변의 반대가 있습니다',
        ],
      },
    ],
    bundleTitle: `${shorten(c.core, 16)} 실전 키트`,
    bundleCopy: '전자책 + 워크시트 + 체크리스트 + 부록을 한 번에. 읽고 끝내지 않도록 설계했습니다.',
    price: '29,900원 (개별 구매 34,700원)',
  }
}

/* ------------------------------------------------------------------ */
/* 인터뷰 질문                                                          */
/* ------------------------------------------------------------------ */

export function interviewQuestions(p: BookProject): string[] {
  const c = buildContext(p)
  const field = getField(p.fieldId)
  return [
    `${j(c.core, '을/를')} 처음 겪었던 순간이 언제였나요? 그때 가장 힘들었던 건 무엇이었나요?`,
    `스스로 “이건 좀 아니다” 싶었는데도 계속 하던 방식이 있었나요?`,
    `그 상황에서 실제로 바꿔 본 것이 있다면 무엇이었나요? 잘된 것도, 안 된 것도 좋아요.`,
    `주변에서 자주 듣는 말이나 질문이 있나요? (예: “그건 어떻게 했어요?”)`,
    `지금 돌아보면 가장 먼저 알았으면 했던 사실은 무엇인가요?`,
    `이 책을 읽을 사람에게 꼭 해 주고 싶은 말이 있나요?`,
    `이 주제와 관련해 스스로 자랑하고 싶은 순간이 있나요? 작아도 괜찮아요.`,
    `${field.label}에서 아직도 헷갈리는 부분이 남아 있다면 무엇인가요?`,
  ]
}

/* ------------------------------------------------------------------ */
/* 주제·제목 후보                                                       */
/* ------------------------------------------------------------------ */

export function suggestTitles(p: BookProject): string[] {
  const c = buildContext(p)
  const t = p.topics.find((x) => x.id === p.selectedTopicId)
  const base = t?.title ?? c.core
  return [
    base,
    `${c.win} — ${shorten(c.core, 14)} 실전 기록`,
    `${shorten(c.core, 14)}, 오늘부터`,
    `${c.reader}를 위한 ${shorten(c.core, 14)}`,
    `${j(c.core, '을/를')} 바꾸는 가장 작은 방법`,
  ]
}
