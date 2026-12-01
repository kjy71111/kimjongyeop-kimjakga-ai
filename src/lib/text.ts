export function hasBatchim(word: string): boolean {
  const t = (word || '').trim()
  if (!t) return false
  const code = t.charCodeAt(t.length - 1)
  if (code < 0xac00 || code > 0xd7a3) return false
  return (code - 0xac00) % 28 !== 0
}

/** 조사를 받침에 맞춰 고른다. josa('기준', '을', '를') → '을' */
export function josa(word: string, withBatchim: string, withoutBatchim: string): string {
  return hasBatchim(word) ? withBatchim : withoutBatchim
}

/** 단어 뒤에 조사를 붙여 준다. j('기준','을/를') → '기준을' */
export function j(word: string, pair: string): string {
  const [a, b] = pair.split('/')
  return word + josa(word, a, b)
}

export function shorten(text: string, max = 26): string {
  const t = (text || '').replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max * 0.55 ? cut.slice(0, lastSpace) : cut).trim() + '…'
}

/** 사용자가 쓴 고민 문장을 제목에 쓸 수 있는 명사형으로 다듬는다. */
export function toNoun(text: string): string {
  let t = (text || '').replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim()
  t = t.replace(/(습니다|입니다|해요|어요|아요|되요|돼요|이에요|예요|한다|했다|이에요|요)$/u, '')
  t = t.replace(/[.!?~]+$/g, '').trim()
  const first = t.split(/[.?!,·]/)[0].trim()
  if (first.length >= 6) t = first
  return shorten(t, 22)
}

/** 안정적인 의사 난수 (같은 seed면 같은 결과) */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pick<T>(arr: T[], index: number): T {
  return arr[((index % arr.length) + arr.length) % arr.length]
}

export function countChars(text: string): number {
  return (text || '').replace(/\s/g, '').length
}

function addJong(s: string): string {
  const code = s.charCodeAt(s.length - 1)
  return s.slice(0, -1) + String.fromCharCode(code + 17)
}

/** 구어체 문장(…했다 / …된다)을 문어체(…했습니다 / …됩니다)로 고친다. */
export function formal(text: string): string {
  let t = (text || '').trim()
  if (!t) return t
  const core = t.replace(/[.]+$/, '')
  let out = core
    .replace(/아니다$/, '아닙니다')
    .replace(/이다$/, '입니다')
    .replace(/된다$/, '됩니다')
    .replace(/진다$/, '집니다')
    .replace(/한다$/, '합니다')
    .replace(/는다$/, '습니다')
    .replace(/([가-힣])다$/, (m, ch: string) => {
      const code = ch.charCodeAt(0)
      if (code < 0xac00 || code > 0xd7a3) return m
      if ((code - 0xac00) % 28 !== 4) return m
      return String.fromCharCode(code - 4 + 17) + '니다'
    })
    .replace(/있다$/, '있습니다')
    .replace(/없다$/, '없습니다')
  if (/(니다|습니다)$/.test(out)) return out
  if (/다$/.test(out)) {
    const stem = out.slice(0, -1)
    const last = stem.slice(-1)
    const code = last.charCodeAt(0)
    if (code >= 0xac00 && code <= 0xd7a3) {
      const jong = (code - 0xac00) % 28
      out = jong === 0 ? addJong(stem) + '니다' : stem + '습니다'
    } else {
      out = stem + '습니다'
    }
  } else if (/요$/.test(out)) {
    out = out.replace(/요$/, '')
  }
  return out
}

const COP = '___COP___'

function copulaFix(text: string): string {
  return text.replace(/([가-힣])___COP___\./g, (_m, ch: string) => {
    const code = ch.charCodeAt(0)
    const jong = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0
    return ch + (jong === 0 ? '예요.' : '이에요.')
  })
}

/** 문어체 → 친근한 대화체 */
function casual(text: string): string {
  let t = text
  t = t.replace(/아닙니다\./g, '아니에요.')
  t = t.replace(/보입니다\./g, '보여요.')
  t = t.replace(/([가-힣])입니다\./g, '$1' + COP + '.')
  t = t.replace(/합니다\./g, '해요.')
  t = t.replace(/됩니다\./g, '돼요.')
  t = t.replace(/있습니다\./g, '있어요.')
  t = t.replace(/없습니다\./g, '없어요.')
  t = t.replace(/않습니다\./g, '않아요.')
  t = t.replace(/갑니다\./g, '가요.')
  t = t.replace(/옵니다\./g, '와요.')
  t = t.replace(/봅니다\./g, '봐요.')
  t = t.replace(/줍니다\./g, '줘요.')
  t = t.replace(/하십시오\./g, '하세요.')
  t = t.replace(/십시오\./g, '세요.')
  // ㅂ·ㄹ 불규칙 동사는 표로 처리한다
  const IRREGULAR: [string, string][] = [
    ['만듭니다', '만들어요'],
    ['다룹니다', '다뤄요'],
    ['바뀝니다', '바뀌어요'],
    ['세웁니다', '세워요'],
    ['손댑니다', '손대요'],
    ['좁힙니다', '좁혀요'],
    ['지킵니다', '지켜요'],
    ['붙입니다', '붙여요'],
    ['고칩니다', '고쳐요'],
    ['채웁니다', '채워요'],
    ['넘깁니다', '넘겨요'],
    ['나눕니다', '나눠요'],
    ['돕습니다', '도와요'],
    ['줄입니다', '줄여요'],
    ['늘립니다', '늘려요'],
    ['끝냅니다', '끝내요'],
    ['가깝습니다', '가까워요'],
    ['줄어듭니다', '줄어들어요'],
    ['늘어듭니다', '늘어들어요'],
    ['달라집니다', '달라져요'],
    ['모입니다', '모여요'],
    ['드러납니다', '드러나요'],
    ['끝납니다', '끝나요'],
    ['지나갑니다', '지나가요'],
    ['늘어납니다', '늘어나요'],
    ['줄어납니다', '줄어나요'],
    ['나타납니다', '나타나요'],
    ['다가옵니다', '다가와요'],
    ['쌓입니다', '쌓여요'],
  ]
  for (const [a, b] of IRREGULAR) t = t.split(a).join(b)
  t = t.replace(/집니다\./g, '져요.')
  t = t.replace(/다릅니다\./g, '달라요.')
  // 그 밖의 ㅂ 불규칙 (미룹니다 → 미뤄요)
  t = t.replace(/([가-힣])니다\./g, (m, ch: string) => {
    if (ch === '습') return m
    const code = ch.charCodeAt(0)
    if (code < 0xac00 || code > 0xd7a3) return m
    if ((code - 0xac00) % 28 !== 17) return m
    const vowel = Math.floor(((code - 0xac00) % 588) / 28)
    const combine: Record<number, number> = { 0: 1, 4: 4, 8: 9, 13: 14, 18: 4, 20: 6, 1: 1, 5: 5, 6: 6, 12: 12, 17: 17, 16: 14 }
    const merged = combine[vowel] ?? 4
    const base = code - 17 - vowel * 28
    return String.fromCharCode(base + merged * 28) + '요.'
  })
  t = t.replace(/([가-힣])습니다\./g, (_m, ch: string) => {
    const code = ch.charCodeAt(0)
    const vowel = Math.floor(((code - 0xac00) % 588) / 28)
    const withAh = vowel === 0 || vowel === 8
    return ch + (withAh ? '아요.' : '어요.')
  })
  return copulaFix(t)
}

/** 시범 모드의 문체 변환 */
export function toTone(text: string, tone: 'friendly' | 'expert' | 'workbook'): string {
  if (!text) return text
  if (tone === 'friendly') return casual(text)
  if (tone === 'workbook') {
    return text.replace(/하십시오\./g, '해 보세요.').replace(/보십시오\./g, '보세요.')
  }
  return text
}
