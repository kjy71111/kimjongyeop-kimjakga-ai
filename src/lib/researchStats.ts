import type { BookProject, ResearchStats, StatCell, StatSource } from '../types'
import { researchMaterial } from './material'

/*
 * 자료 조사 리포트의 '영상 · 댓글 · 논문' 세 칸.
 * 원칙: 실제로 센 숫자만 보여 준다. 숫자는 작가가 붙여넣은 자료에서만 나온다.
 * 이 앱은 유튜브·논문을 직접 검색하지 않으므로, 자료가 없으면 숫자 대신 배지를 단다.
 */

const YT_URL = /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?[^\s]*v=|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/gi
const PAPER_ID = /\b(?:doi\.org\/|doi:\s*)(10\.\d{4,9}\/[^\s"'<>]+)|\barxiv\.org\/(?:abs|pdf)\/([\w.\-/]+)|\bpubmed\.ncbi\.nlm\.nih\.gov\/(\d+)|\b(10\.\d{4,9}\/[^\s"'<>]+)/gi
// "홍길동 외 (2021)", "Smith et al. (2019)", "Kim, J. (2020)." 같은 인용 줄
const CITATION_LINE = /(et al\.?|외\s*\d*\s*명?)\s*[,(]?\s*(19|20)\d{2}|^[^\n]{2,80}\((19|20)\d{2}\)[.,]/im
// 댓글로 보이는 줄: 목록 기호·인용 기호로 시작하는 줄
const COMMENT_LINE = /^\s*(?:[-•*·▶>]|댓글\s*[:：]|["“'‘])\s*\S/

export interface MaterialCounts {
  videos: number
  comments: number
  papers: number
}

export function countMaterial(text: string): MaterialCounts {
  const t = text ?? ''
  const videos = new Set<string>()
  for (const m of t.matchAll(YT_URL)) videos.add(m[1])

  const papers = new Set<string>()
  for (const m of t.matchAll(PAPER_ID)) papers.add((m[1] || m[2] || m[3] || m[4] || '').toLowerCase().replace(/[.,;)]+$/, ''))
  const lines = t.split(/\r?\n/)
  for (const line of lines) {
    if (CITATION_LINE.test(line) && !/(doi|arxiv|pubmed)/i.test(line)) papers.add('cite:' + line.trim().slice(0, 60))
  }

  let comments = 0
  for (const line of lines) {
    if (COMMENT_LINE.test(line) && !YT_URL.test(line)) comments++
    YT_URL.lastIndex = 0
  }
  return { videos: videos.size, comments, papers: papers.size }
}

/** 리포트를 만들 때 세 칸을 정한다. aiMode면 자료가 없는 칸은 'AI 추정', 아니면 '자료 없음'. */
export function buildStats(p: BookProject, aiMode: boolean): ResearchStats {
  // 숫자는 작가가 붙여넣거나 첨부한 파일에서 뽑은 글에서만 센다
  const counts = countMaterial(researchMaterial(p, 80_000))
  const empty: StatSource = aiMode ? 'estimate' : 'none'
  const cell = (enabled: boolean, n: number): StatCell =>
    n > 0 ? { value: n, source: 'material' } : enabled ? { value: null, source: empty } : { value: null, source: 'off' }
  return {
    videos: cell(p.research.youtube, counts.videos),
    comments: cell(p.research.youtube, counts.comments),
    papers: cell(p.research.papers, counts.papers),
  }
}

/**
 * 예전 버전에 저장된 리포트는 stats가 숫자였다(기본 엔진 난수 또는 AI가 지어낸 수).
 * 출처를 알 수 없으므로 숫자를 버리고 '자료 없음'으로 본다.
 */
export function normalizeStats(raw: unknown, p: BookProject): ResearchStats {
  const r = raw as Partial<Record<keyof ResearchStats, unknown>> | null | undefined
  const ok = (c: unknown): c is StatCell => !!c && typeof c === 'object' && 'source' in (c as object)
  if (r && ok(r.videos) && ok(r.comments) && ok(r.papers)) return r as ResearchStats
  return buildStats(p, false)
}

export const STAT_BADGE: Record<StatSource, { text: string; tone: 'green' | 'gold' | 'gray' }> = {
  material: { text: '내 자료에서 셈', tone: 'green' },
  estimate: { text: 'AI 추정', tone: 'gold' },
  none: { text: '자료 없음', tone: 'gray' },
  off: { text: '사용 안 함', tone: 'gray' },
}

export const STAT_HINT: Record<StatSource, string> = {
  material: '붙여넣은 자료에서 센 개수',
  estimate: '실제 검색 아님 · 직접 확인 권장',
  none: '직접 조사 권장',
  off: '조사 방법에서 꺼 둠',
}
