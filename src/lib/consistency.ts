import type { Chapter } from '../types'

/*
 * 5단계 '문체 일관성 교정'의 로컬 검사(AI 호출 없음).
 * - 피해야 할 표현이 어느 장에 몇 번 나오는지
 * - 서로 다른 장에서 거의 같은 문장이 반복되는지(글자 2-gram 자카드 유사도)
 */

export interface AvoidHit {
  chapterId: string
  phrase: string
  count: number
  snippet: string
}

export interface RepeatPair {
  a: { chapterId: string; sentence: string }
  b: { chapterId: string; sentence: string }
  score: number
}

export function findAvoidHits(chapters: Chapter[], avoid: string[]): AvoidHit[] {
  const out: AvoidHit[] = []
  for (const c of chapters) {
    for (const phrase of avoid) {
      const ph = phrase.trim()
      if (!ph) continue
      let count = 0
      let first = -1
      let idx = c.body.indexOf(ph)
      while (idx >= 0) {
        if (first < 0) first = idx
        count++
        idx = c.body.indexOf(ph, idx + ph.length)
      }
      if (count) {
        const snippet = c.body.slice(Math.max(0, first - 24), first + ph.length + 24).replace(/\s+/g, ' ')
        out.push({ chapterId: c.id, phrase: ph, count, snippet })
      }
    }
  }
  return out
}

/** 마크다운 본문 → 비교할 문장 목록(제목·목록 기호 제거, 짧은 문장 제외) */
export function sentencesOf(body: string): string[] {
  return body
    .replace(/^#{1,6}\s.*$/gm, '')
    .replace(/^\s*(?:[-*•>]|\d+\.)\s+/gm, '')
    .replace(/\*\*/g, '')
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\s/g, '').length >= 20)
}

const norm = (s: string) => s.replace(/[\s.,!?'"“”‘’()·…\-—:;]/g, '')

function bigrams(s: string): Set<string> {
  const t = norm(s)
  const set = new Set<string>()
  for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2))
  return set
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  const union = a.size + b.size - inter
  return union ? inter / union : 0
}

/** 다른 장 사이에서 유사도 threshold 이상인 문장 쌍. 많으면 점수 높은 순으로 limit개. */
export function findRepeats(chapters: Chapter[], threshold = 0.6, limit = 30): RepeatPair[] {
  const items: { chapterId: string; sentence: string; grams: Set<string> }[] = []
  for (const c of chapters) for (const s of sentencesOf(c.body)) items.push({ chapterId: c.id, sentence: s, grams: bigrams(s) })
  const out: RepeatPair[] = []
  for (let i = 0; i < items.length; i++) {
    for (let k = i + 1; k < items.length; k++) {
      const a = items[i]
      const b = items[k]
      if (a.chapterId === b.chapterId) continue
      // 길이가 크게 다르면 비슷할 수 없다(계산 줄이기)
      const la = a.grams.size
      const lb = b.grams.size
      if (Math.min(la, lb) / Math.max(la, lb) < threshold) continue
      const score = jaccard(a.grams, b.grams)
      if (score >= threshold) out.push({ a: { chapterId: a.chapterId, sentence: a.sentence }, b: { chapterId: b.chapterId, sentence: b.sentence }, score })
    }
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit)
}
