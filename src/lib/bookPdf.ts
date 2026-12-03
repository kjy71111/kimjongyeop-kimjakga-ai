/**
 * 8단계 '완성 파일' — 브라우저에서 실제 PDF 파일을 만든다.
 *
 * 휴대폰 브라우저·인앱 웹뷰에서는 window.print() 인쇄 대화상자가 열리지 않아
 * PDF 저장이 불가능했다. 여기서는 책 조판(표지·목차·본문)을 캔버스에 직접
 * 그려 쪽 단위로 나눈 뒤 jsPDF로 묶어 .pdf 파일을 만든다.
 *
 * 조판을 직접 계산하므로 (1) 쪽 넘김에서 줄이 잘리지 않고 (2) 한국어 글꼴이
 * 화면에 로드된 그 글꼴 그대로 그려지며 (3) 판형·여백이 정확히 맞는다.
 */
import type { BookProject } from '../types'
import { PAPER, marginMm } from '../components/PrintBook'
import { backExtras, chapterLabel, exportBody, frontExtras } from './export'

/* ------------------------------------------------------------------ */
/* 단위                                                                */
/* ------------------------------------------------------------------ */

/** 캔버스 해상도 배율. 1mm = 3.7795css px × RASTER ≈ 240dpi */
const RASTER = 2.5
const MM = (96 / 25.4) * RASTER
const mm = (v: number) => v * MM
/** 포인트 → 캔버스 px */
const pt = (v: number) => ((v * 25.4) / 72) * MM
/** em 단위 글자 간격 */
const em = (sizePt: number, ratio: number) => pt(sizePt) * ratio

/* ------------------------------------------------------------------ */
/* 색                                                                  */
/* ------------------------------------------------------------------ */

type RGB = [number, number, number]

function parseHex(hex: string): RGB {
  const s = (hex || '').trim().replace('#', '')
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6)
  const n = Number.parseInt(full, 16)
  if (full.length !== 6 || Number.isNaN(n)) return [200, 16, 46]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`

/** 흰색에 color를 ratio만큼 섞는다. */
function tint(hex: string, ratio: number): string {
  const c = parseHex(hex)
  return css([c[0] * ratio + 255 * (1 - ratio), c[1] * ratio + 255 * (1 - ratio), c[2] * ratio + 255 * (1 - ratio)])
}

const INK = '#1b1b1f'
const INK_SOFT = '#3a3a40'
const INK_MUTE = '#8a8a92'

/* ------------------------------------------------------------------ */
/* 글꼴                                                                */
/* ------------------------------------------------------------------ */

function familyOf(f: BookProject['design']['font']): string {
  if (f === 'sans') return 'Noto Sans KR'
  if (f === 'batang') return 'Gowun Batang'
  return 'Noto Serif KR'
}

let familyName = 'Noto Serif KR'

/** PDF에 실제로 쓰일 글자를 모은다(한글 웹폰트는 글자 구간별로 내려받기 때문). */
function collectGlyphs(p: BookProject): string {
  const parts: string[] = [
    p.cover.title,
    p.cover.subtitle,
    p.cover.tagline,
    p.cover.author,
    p.title,
    '목차 제목 없음 아직 쓰지 않은 장입니다 프롤로그 에필로그 PART 0123456789',
    '•—–·“”‘’…※→（）()[]{}<>&%$#@!?.,:;\'"',
  ]
  p.chapters.forEach((c, i) => {
    parts.push(c.title || '', chapterLabel(p, i), exportBody(c.body))
  })
  for (const x of [...frontExtras(p), ...backExtras(p)]) parts.push(x.label, x.title, x.body)
  return parts.filter(Boolean).join(' ')
}

async function ensureFonts(family: string, text: string) {
  if (typeof document === 'undefined' || !document.fonts) return
  const sample = text.slice(0, 200000)
  const jobs: Promise<unknown>[] = []
  for (const fam of [family, 'Noto Sans KR']) {
    for (const weight of [400, 700]) {
      try {
        jobs.push(document.fonts.load(`${weight} 24px "${fam}"`, sample))
      } catch {
        /* 로드 실패는 기본 글꼴로 대체된다 */
      }
    }
  }
  await Promise.race([
    Promise.all(jobs.map((p) => p.catch(() => null))).then(() => document.fonts.ready),
    new Promise((resolve) => setTimeout(resolve, 15000)),
  ])
}

/* ------------------------------------------------------------------ */
/* 글자 폭 측정                                                        */
/* ------------------------------------------------------------------ */

interface FontSpec {
  size: number
  bold: boolean
  ls?: number
}

let measureCtx: CanvasRenderingContext2D | null = null
const widthCache = new Map<string, number>()

function fontCss(f: FontSpec): string {
  return `${f.bold ? 700 : 400} ${f.size}px "${familyName}", sans-serif`
}

function widthOf(f: FontSpec, text: string): number {
  const key = `${f.size.toFixed(2)}|${f.bold ? 1 : 0}|${(f.ls ?? 0).toFixed(2)}|${text}`
  const hit = widthCache.get(key)
  if (hit !== undefined) return hit
  if (!measureCtx) {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 4
    measureCtx = c.getContext('2d')
  }
  const ctx = measureCtx
  if (!ctx) return text.length * f.size
  ctx.font = fontCss(f)
  let w = ctx.measureText(text).width
  if (f.ls) w += f.ls * Math.max(0, [...text].length - 1)
  const width = w
  widthCache.set(key, width)
  return width
}

/* ------------------------------------------------------------------ */
/* 인라인(굵게) · 줄바꿈                                               */
/* ------------------------------------------------------------------ */

interface Run {
  text: string
  bold: boolean
}

interface Piece {
  text: string
  bold: boolean
  w: number
  space: boolean
}

interface Line {
  pieces: Piece[]
  width: number
}

/** `**굵게**` 표기를 런 목록으로 나눈다. */
function inlineRuns(text: string): Run[] {
  const out: Run[] = []
  const re = /\*\*([^*]+)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false })
    out.push({ text: m[1], bold: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false })
  return out.filter((r) => r.text.length > 0)
}

/** 한 줄에 들어가는 만큼 글자를 자른다(한 줄보다 긴 단어 처리용). */
function cutByWidth(f: FontSpec, text: string, maxWidth: number): string {
  const chars = [...text]
  let acc = ''
  for (const ch of chars) {
    const next = acc + ch
    if (widthOf(f, next) > maxWidth && acc) return acc
    acc = next
  }
  return acc
}

/**
 * 런 목록을 폭에 맞춰 줄로 나눈다.
 * avail(lineIndex)는 그 줄에서 쓸 수 있는 폭(px)을 돌려준다.
 */
function wrap(runs: Run[], size: number, avail: (lineIndex: number) => number, ls = 0): Line[] {
  const lines: Line[] = []
  let pieces: Piece[] = []
  let width = 0
  let pendingSpace: Piece | null = null

  const limit = () => Math.max(1, avail(lines.length))

  const breakLine = () => {
    while (pieces.length && pieces[pieces.length - 1].space) width -= pieces.pop()!.w
    if (pieces.length) lines.push({ pieces, width })
    pieces = []
    width = 0
    pendingSpace = null
  }

  for (const run of runs) {
    const f: FontSpec = { size, bold: run.bold, ls }
    const tokens = run.text.match(/\s+|[^\s]+/g) ?? []
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        if (!pieces.length) continue
        pendingSpace = { text: ' ', bold: run.bold, w: widthOf(f, ' '), space: true }
        continue
      }
      let rest = token
      let guard = 0
      while (rest && guard++ < 5000) {
        const spaceW = pendingSpace && pieces.length ? pendingSpace.w : 0
        const room = limit() - width
        const wordW = widthOf(f, rest)
        if (spaceW + wordW <= room) {
          if (pendingSpace && pieces.length) {
            pieces.push(pendingSpace)
            width += pendingSpace.w
          }
          pendingSpace = null
          pieces.push({ text: rest, bold: run.bold, w: wordW, space: false })
          width += wordW
          rest = ''
          continue
        }
        if (pieces.length) {
          breakLine()
          continue
        }
        // 빈 줄인데 단어가 한 줄보다 길다 → 글자 단위로 자른다
        const cut = cutByWidth(f, rest, limit())
        if (!cut) {
          pieces.push({ text: rest, bold: run.bold, w: wordW, space: false })
          width += wordW
          rest = ''
          breakLine()
          continue
        }
        const cutW = widthOf(f, cut)
        pieces.push({ text: cut, bold: run.bold, w: cutW, space: false })
        width += cutW
        rest = rest.slice(cut.length)
        breakLine()
      }
    }
  }
  breakLine()
  return lines
}

/* ------------------------------------------------------------------ */
/* 조판 블록                                                           */
/* ------------------------------------------------------------------ */

type BlockKind = 'kicker' | 'title' | 'tocTitle' | 'h2' | 'h3' | 'p' | 'li' | 'quote' | 'toc'

interface Box {
  bg: string
  bar: string
  padX: number
  padTop: number
  padBottom: number
}

interface Block {
  kind: BlockKind
  lines: Line[]
  lineH: number
  size: number
  color: string
  align: 'left' | 'justify'
  indent: number
  marginTop: number
  marginBottom: number
  padTop: number
  padBottom: number
  bullet?: string
  box?: Box
  /** 쪽을 넘겨 자를 수 없는 블록(제목·인용 상자) */
  atomic: boolean
  /** 이 블록 앞에서 무조건 쪽을 바꾼다(장 시작) */
  pageBreakBefore?: boolean
  /** 이 블록은 다음 블록과 붙어 있어야 한다(제목 고아줄 방지) */
  keepNext?: boolean
  /** 목차 항목이 가리키는 쪽 번호 */
  tocPage?: number
  /** 장 번호(장 시작 쪽 계산용) */
  chapterIndex?: number
}

interface Style {
  accent: string
  lineHeight: number
}

function baseBlock(kind: BlockKind, lines: Line[], size: number, lineH: number, color: string): Block {
  return {
    kind,
    lines,
    size,
    lineH,
    color,
    align: 'left',
    indent: 0,
    marginTop: 0,
    marginBottom: 0,
    padTop: 0,
    padBottom: 0,
    atomic: true,
  }
}

function textBlock(kind: BlockKind, text: string, size: number, lineH: number, color: string, indentFirst = 0, indentRest = indentFirst, ls = 0): Block {
  const b = baseBlock(kind, [], size, lineH, color)
  b.lines = wrap(inlineRuns(text), size, (i) => textAvail - (i === 0 ? indentFirst : indentRest), ls)
  b.indent = indentFirst
  return b
}

/** 본문 폭(px). 페이지 계산 때 채워진다. */
let textAvail = 400

/* ------------------------------------------------------------------ */
/* 마크다운 → 블록                                                     */
/* ------------------------------------------------------------------ */

function sizeOf(kind: 'p' | 'li' | 'h2' | 'h3' | 'quote'): number {
  if (kind === 'h2') return 12
  if (kind === 'h3') return 10.2
  if (kind === 'li') return 9.6
  if (kind === 'quote') return 9.3
  return 10
}

function markdownBlocks(md: string, style: Style): Block[] {
  const { accent, lineHeight } = style
  const lh = Math.min(2.15, Math.max(1.45, lineHeight || 1.8))
  const blocks: Block[] = []
  const raw = (md || '').replace(/\r\n?/g, '\n').split('\n')

  let para: string[] = []
  let quote: string[] = []

  const pBlock = (text: string) => {
    const size = sizeOf('p')
    const b = textBlock('p', text, pt(size), pt(size) * lh, INK_SOFT)
    b.align = 'justify'
    b.marginTop = mm(2.6)
    b.marginBottom = mm(2.6)
    b.atomic = false
    blocks.push(b)
  }

  const quoteBlocks = (lines: string[]) => {
    // 빈 줄('>')로 문단을 나눈다.
    const groups: { text: string; bullet: boolean }[][] = [[]]
    for (const l of lines) {
      const t = l.replace(/^>\s?/, '')
      if (!t.trim()) {
        if (groups[groups.length - 1].length) groups.push([])
        continue
      }
      if (t.startsWith('- ')) {
        groups[groups.length - 1].push({ text: t.slice(2).trim(), bullet: true })
      } else {
        const rich = t.startsWith('**') && t.trimEnd().endsWith('**')
        groups[groups.length - 1].push({ text: t.trim(), bullet: false })
        if (rich) {
          /* 굵은 인용 머리말은 그대로 한 문단으로 */
        }
      }
    }
    const items = groups.filter((g) => g.length)
    const boxPad: Box = { bg: tint(accent, 0.055), bar: accent, padX: mm(4.2), padTop: mm(2.6), padBottom: mm(2.8) }
    items.forEach((group, gi) => {
      group.forEach((item, ii) => {
        const size = sizeOf('quote')
        const indent = item.bullet ? mm(4.4) : mm(0.6)
        const b = baseBlock('quote', [], pt(size), pt(size) * 1.76, INK_SOFT)
        b.lines = wrap(inlineRuns(item.text), pt(size), () => textAvail - boxPad.padX * 2 - indent)
        b.indent = indent
        b.align = item.bullet ? 'left' : 'justify'
        b.box = boxPad
        b.padTop = gi === 0 && ii === 0 ? boxPad.padTop : 0
        b.padBottom = gi === items.length - 1 && ii === group.length - 1 ? boxPad.padBottom : mm(1.6)
        b.marginTop = gi === 0 && ii === 0 ? mm(2.6) : 0
        b.marginBottom = gi === items.length - 1 && ii === group.length - 1 ? mm(2.8) : 0
        b.bullet = item.bullet ? '•' : undefined
        b.atomic = false
        blocks.push(b)
      })
    })
  }

  const flushPara = () => {
    if (!para.length) return
    pBlock(para.join(' '))
    para = []
  }
  const flushQuote = () => {
    if (!quote.length) return
    quoteBlocks(quote)
    quote = []
  }

  for (const line of raw) {
    const t = line.trim()
    if (!t) {
      flushPara()
      flushQuote()
      continue
    }
    if (t.startsWith('>')) {
      flushPara()
      quote.push(t)
      continue
    }
    flushQuote()
    if (t.startsWith('## ')) {
      flushPara()
      const size = sizeOf('h2')
      const b = textBlock('h2', t.slice(3).trim(), pt(size), pt(size) * 1.42, INK)
      b.marginTop = mm(5.4)
      b.marginBottom = mm(2.4)
      b.keepNext = true
      blocks.push(b)
      continue
    }
    if (t.startsWith('# ')) {
      flushPara()
      const size = 13
      const b = textBlock('h2', t.slice(2).trim(), pt(size), pt(size) * 1.42, INK)
      b.marginTop = mm(5.4)
      b.marginBottom = mm(2.4)
      b.keepNext = true
      blocks.push(b)
      continue
    }
    if (t.startsWith('- ') || t.startsWith('* ')) {
      flushPara()
      const size = sizeOf('li')
      const b = textBlock('li', t.slice(2).trim(), pt(size), pt(size) * Math.min(1.85, lh), INK_SOFT, mm(4.6))
      b.bullet = '•'
      b.marginTop = mm(1.0)
      b.marginBottom = mm(1.0)
      b.atomic = false
      blocks.push(b)
      continue
    }
    if (t.startsWith('**') && t.endsWith('**') && t.length > 4) {
      flushPara()
      const size = sizeOf('h3')
      const b = textBlock('h3', t.slice(2, -2).trim(), pt(size), pt(size) * 1.5, INK)
      b.marginTop = mm(4.2)
      b.marginBottom = mm(1.6)
      b.keepNext = true
      blocks.push(b)
      continue
    }
    para.push(t)
  }
  flushPara()
  flushQuote()
  return blocks
}

/* ------------------------------------------------------------------ */
/* 쪽 나누기                                                           */
/* ------------------------------------------------------------------ */

interface Item {
  b: Block
  from: number
  to: number
  mt: number
  top: boolean
  bottom: boolean
}

function itemHeight(it: Item): number {
  const box = it.b.box
  return (it.top && box ? it.b.padTop : 0) + (it.to - it.from) * it.b.lineH + (it.bottom && box ? it.b.padBottom : 0)
}

/** 제목 뒤에 최소 두 줄은 붙어 있도록 확보하는 여유(px) */
const KEEP_NEXT = mm(12)

function paginate(blocks: Block[], contentH: number): Item[][] {
  const pages: Item[][] = []
  let page: Item[] = []
  let y = 0
  let gap = 0

  const flush = () => {
    if (page.length) pages.push(page)
    page = []
    y = 0
    gap = 0
  }

  for (const b of blocks) {
    if (b.pageBreakBefore && page.length) flush()
    if (!b.lines.length) continue

    let from = 0
    let guard = 0
    while (from < b.lines.length && guard++ < 1000) {
      const rest = b.lines.length - from
      const top = from === 0
      const mt = page.length ? Math.max(gap, top ? b.marginTop : 0) : 0
      const padTop = top ? b.padTop : 0
      const padBottom = b.box ? b.padBottom : 0
      const fullH = padTop + rest * b.lineH + padBottom
      const keep = b.keepNext ? KEEP_NEXT : 0

      if (y + mt + fullH + keep <= contentH + 0.5) {
        page.push({ b, from, to: b.lines.length, mt, top, bottom: true })
        y += mt + fullH
        gap = b.marginBottom
        from = b.lines.length
        break
      }

      // 남은 자리에 들어가는 줄 수
      const avail = contentH - y - mt - padTop
      let k = b.atomic ? 0 : Math.floor((avail + 0.5) / b.lineH)
      if (k >= rest) k = 0
      if (k >= 1) {
        // 마지막 한 줄만 다음 쪽으로 넘어가는 모양은 피한다
        if (rest - k === 1 && rest >= 4) k = rest - 2
        if (k >= 1) {
          page.push({ b, from, to: from + k, mt, top, bottom: false })
          flush()
          from += k
          continue
        }
      }

      if (page.length) {
        flush()
        continue
      }

      // 빈 쪽인데도 한 쪽에 다 안 들어가는 블록 → 한 쪽 분량씩 강제로 나눈다
      const forceK = Math.max(1, Math.min(rest, Math.floor((contentH - padTop - padBottom) / b.lineH)))
      const to = from + forceK
      page.push({ b, from, to, mt: 0, top, bottom: to >= b.lines.length })
      y += padTop + forceK * b.lineH + (to >= b.lines.length ? padBottom : 0)
      from = to
      if (from < b.lines.length) flush()
    }
  }
  flush()
  return pages
}

/* ------------------------------------------------------------------ */
/* 그리기                                                              */
/* ------------------------------------------------------------------ */

interface Geo {
  W: number
  H: number
  M: number
  CW: number
  CH: number
}

function baselineOffset(size: number, lineH: number): number {
  return lineH / 2 + size * 0.34
}

function drawTextLine(ctx: CanvasRenderingContext2D, line: Line, x: number, baseline: number, size: number, justify: number) {
  let cx = x
  for (const piece of line.pieces) {
    if (piece.space) {
      cx += piece.w + justify
      continue
    }
    ctx.font = fontCss({ size, bold: piece.bold })
    ctx.fillText(piece.text, cx, baseline)
    cx += piece.w
  }
}

function drawItems(ctx: CanvasRenderingContext2D, items: Item[], geo: Geo, accent: string) {
  let y = geo.M
  for (const it of items) {
    const b = it.b
    y += it.mt
    const box = b.box
    const h = itemHeight(it)
    if (box) {
      ctx.fillStyle = box.bg
      ctx.fillRect(geo.M, y, geo.CW, h)
      ctx.fillStyle = box.bar
      ctx.fillRect(geo.M, y, mm(0.9), h)
    }
    const padX = box ? box.padX : 0
    const x0 = geo.M + padX + b.indent
    const top = y + (it.top && box ? b.padTop : 0)
    const count = it.to - it.from

    for (let i = 0; i < count; i++) {
      const line = b.lines[it.from + i]
      const li = it.from + i
      const lineTop = top + i * b.lineH
      const baseline = lineTop + baselineOffset(b.size, b.lineH)
      const isLastLine = li === b.lines.length - 1
      let extra = 0
      if (b.align === 'justify' && !isLastLine && line.pieces.length > 1) {
        const spaces = line.pieces.filter((p) => p.space).length
        const avail = textAvail - padX * 2 - b.indent
        if (spaces > 0 && avail > line.width) {
          extra = (avail - line.width) / spaces
          // 어절 사이가 지나치게 벌어지면(긴 URL 등) 정렬하지 않고 왼쪽 정렬로 둔다
          if (extra > b.size * 0.55) extra = 0
        }
      }
      ctx.fillStyle = b.color
      if (b.bullet && i === 0) {
        ctx.beginPath()
        ctx.arc(geo.M + padX + mm(1.3), baseline - b.size * 0.3, mm(0.62), 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        ctx.fillStyle = b.color
      }
      drawTextLine(ctx, line, x0, baseline, b.size, extra)
    }

    // 목차: 점선 + 쪽번호
    if (b.kind === 'toc' && b.tocPage != null) {
      const line = b.lines[0]
      const numText = String(b.tocPage)
      ctx.font = fontCss({ size: b.size, bold: false })
      const numW = widthOf({ size: b.size, bold: false }, numText)
      const right = geo.M + geo.CW
      const startX = Math.min(x0 + line.width + mm(2.4), right - numW - mm(2.4))
      const baseline = top + baselineOffset(b.size, b.lineH)
      if (right - numW - mm(2.4) - startX > mm(1)) {
        ctx.strokeStyle = '#cfcfd6'
        ctx.lineWidth = Math.max(1, mm(0.12))
        ctx.setLineDash([mm(0.35), mm(1.1)])
        ctx.beginPath()
        ctx.moveTo(startX, baseline - b.size * 0.22)
        ctx.lineTo(right - numW - mm(2.4), baseline - b.size * 0.22)
        ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.fillStyle = INK_MUTE
      ctx.fillText(numText, right - numW, baseline)
    }

    y += h
  }
}

/* ------------------------------------------------------------------ */
/* 표지·목차·장 머리                                                   */
/* ------------------------------------------------------------------ */

/** 표지(속표지) 한 쪽을 그린다. */
function drawTitlePage(ctx: CanvasRenderingContext2D, p: BookProject, geo: Geo, accent: string) {
  const tagSize = pt(8.6)
  const tagLs = em(8.6, 0.14)
  const titleSize = pt(24)
  const titleLh = titleSize * 1.34
  const subSize = pt(11.5)
  const subLh = subSize * 1.62
  const authorSize = pt(10.5)
  const ruleH = mm(0.3)

  const title = p.cover.title || p.title || '제목 없는 책'
  const titleLines = wrap(inlineRuns(title), titleSize, () => geo.CW)
  const subLines = p.cover.subtitle ? wrap(inlineRuns(p.cover.subtitle), subSize, () => geo.CW) : []
  const tagText = (p.cover.tagline || '').trim()
  const pillH = tagText ? tagSize * 2.15 : 0
  const pillW = tagText ? widthOf({ size: tagSize, bold: true, ls: tagLs }, tagText) + mm(6) : 0

  let stack = 0
  if (tagText) stack += pillH + mm(11)
  stack += titleLines.length * titleLh
  if (subLines.length) stack += mm(7) + subLines.length * subLh
  stack += mm(9) + ruleH
  if (p.cover.author) stack += mm(7) + authorSize * 1.6

  let y = geo.M + Math.max(mm(6), (geo.CH - stack) / 2)

  if (tagText) {
    ctx.fillStyle = accent
    ctx.fillRect(geo.M, y, pillW, pillH)
    ctx.fillStyle = '#ffffff'
    ctx.font = fontCss({ size: tagSize, bold: true })
    let cx = geo.M + mm(3)
    const baseline = y + pillH / 2 + tagSize * 0.34
    for (const ch of [...tagText]) {
      ctx.fillText(ch, cx, baseline)
      cx += widthOf({ size: tagSize, bold: true }, ch) + tagLs
    }
    y += pillH + mm(11)
  }

  ctx.fillStyle = INK
  titleLines.forEach((line, i) => {
    drawTextLine(ctx, line, geo.M, y + i * titleLh + baselineOffset(titleSize, titleLh), titleSize, 0)
  })
  y += titleLines.length * titleLh

  if (subLines.length) {
    y += mm(7)
    ctx.fillStyle = '#55555c'
    subLines.forEach((line, i) => {
      drawTextLine(ctx, line, geo.M, y + i * subLh + baselineOffset(subSize, subLh), subSize, 0)
    })
    y += subLines.length * subLh
  }

  y += mm(9)
  ctx.fillStyle = accent
  ctx.fillRect(geo.M, y, mm(18), ruleH)
  y += ruleH

  if (p.cover.author) {
    y += mm(7)
    const lines = wrap(inlineRuns(p.cover.author), authorSize, () => geo.CW)
    ctx.fillStyle = '#6a6a72'
    lines.forEach((line, i) => {
      drawTextLine(ctx, line, geo.M, y + i * authorSize * 1.6 + baselineOffset(authorSize, authorSize * 1.6), authorSize, 0)
    })
  }
}

function chapterTitleBlocks(label: string, heading: string, accent: string): Block[] {
  const out: Block[] = []
  const kicker = baseBlock('kicker', [], pt(8.4), pt(8.4) * 1.6, accent)
  kicker.lines = wrap(inlineRuns(label), pt(8.4), () => textAvail, em(8.4, 0.16))
  kicker.marginBottom = mm(2.6)
  kicker.keepNext = true
  kicker.pageBreakBefore = true
  out.push(kicker)

  const title = baseBlock('title', [], pt(15.5), pt(15.5) * 1.4, INK)
  title.lines = wrap(inlineRuns(heading || '제목 없음'), pt(15.5), () => textAvail)
  title.marginBottom = mm(5.6)
  title.keepNext = true
  out.push(title)
  return out
}

/* ------------------------------------------------------------------ */
/* PDF 만들기                                                          */
/* ------------------------------------------------------------------ */

export interface PdfProgress {
  done: number
  total: number
}

export interface BookPdfResult {
  blob: Blob
  pages: number
}

function makeCanvas(geo: Geo): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(geo.W)
  canvas.height = Math.round(geo.H)
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('canvas 2d context를 만들 수 없습니다.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textBaseline = 'alphabetic'
  return { canvas, ctx }
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export async function buildBookPdf(p: BookProject, onProgress?: (prog: PdfProgress) => void): Promise<BookPdfResult> {
  const design = p.design
  const size = PAPER[design.size] ?? PAPER.b5
  const margin = marginMm(design.margin)
  const accent = design.accent || '#C8102E'
  const style: Style = { accent, lineHeight: design.lineHeight }

  familyName = familyOf(design.font)
  widthCache.clear()
  const glyphs = collectGlyphs(p)
  const [{ jsPDF }] = await Promise.all([import('jspdf'), ensureFonts(familyName, glyphs)])

  const geo: Geo = {
    W: mm(size.w),
    H: mm(size.h),
    M: mm(margin),
    CW: 0,
    CH: 0,
  }
  geo.CW = geo.W - geo.M * 2
  geo.CH = geo.H - geo.M * 2
  textAvail = geo.CW

  /* 본문 장 블록 */
  const chapterBlocks: Block[] = []
  const chapterStartBlock: number[] = []
  p.chapters.forEach((ch, i) => {
    chapterStartBlock.push(chapterBlocks.length)
    chapterTitleBlocks(chapterLabel(p, i), ch.title, accent).forEach((b) => chapterBlocks.push(b))
    const body = markdownBlocks(exportBody(ch.body), style)
    if (!body.length) {
      const empty = baseBlock('p', [], pt(10), pt(10) * 1.8, INK_MUTE)
      empty.lines = wrap(inlineRuns('(아직 쓰지 않은 장입니다)'), pt(10), () => textAvail)
      body.push(empty)
    }
    body.forEach((b) => chapterBlocks.push(b))
    // 각 블록에 장 번호를 붙여 두면 시작 쪽을 찾기 쉽다
    for (let k = chapterStartBlock[i]; k < chapterBlocks.length; k++) chapterBlocks[k].chapterIndex = i
  })

  // 마지막 장 뒤의 부록(사실 확인 체크리스트 등): 목차에도 이어서 싣는다
  const back = backExtras(p)
  back.forEach((x, k) => {
    const start = chapterBlocks.length
    chapterTitleBlocks(x.label, x.title, accent).forEach((b) => chapterBlocks.push(b))
    markdownBlocks(x.body, style).forEach((b) => chapterBlocks.push(b))
    for (let m = start; m < chapterBlocks.length; m++) chapterBlocks[m].chapterIndex = p.chapters.length + k
  })

  // 목차 앞의 고지(법률 고지 등)
  const frontBlocks: Block[] = []
  frontExtras(p).forEach((x) => {
    chapterTitleBlocks(x.label, x.title, accent).forEach((b) => frontBlocks.push(b))
    markdownBlocks(x.body, style).forEach((b) => frontBlocks.push(b))
  })
  const frontPages = frontBlocks.length ? paginate(frontBlocks, geo.CH) : []

  const chapterPages = paginate(chapterBlocks, geo.CH)

  // 장별 시작 쪽(장 본문만 기준, 1부터)
  const chapterStartPage = new Map<number, number>()
  chapterPages.forEach((items, pageIndex) => {
    for (const it of items) {
      if (it.b.chapterIndex != null && !chapterStartPage.has(it.b.chapterIndex)) {
        chapterStartPage.set(it.b.chapterIndex, pageIndex + 1)
      }
    }
  })

  /* 목차 */
  const tocHeading = (): Block => {
    const h = baseBlock('tocTitle', [], pt(15), pt(15) * 1.4, INK)
    h.lines = wrap(inlineRuns('목차'), pt(15), () => textAvail)
    h.marginBottom = mm(7)
    h.keepNext = true
    return h
  }

  const tocBlocks = (offset: number, withNumbers: boolean): Block[] => {
    const out: Block[] = [tocHeading()]
    p.chapters.forEach((ch, i) => {
      const label = chapterLabel(p, i)
      const runs: Run[] = [{ text: label, bold: true }, { text: '   ' + (ch.title || '제목 없음'), bold: false }]
      const b = baseBlock('toc', [], pt(10), pt(10) * 1.85, INK_SOFT)
      b.lines = wrap(runs, pt(10), () => textAvail)
      b.align = 'left'
      b.marginBottom = mm(1.2)
      b.atomic = false
      if (withNumbers) {
        const start = chapterStartPage.get(i)
        if (start) b.tocPage = start + offset
      }
      out.push(b)
    })
    back.forEach((x, k) => {
      const b = baseBlock('toc', [], pt(10), pt(10) * 1.85, INK_SOFT)
      b.lines = wrap([{ text: x.label, bold: true }, { text: '   ' + x.title, bold: false }], pt(10), () => textAvail)
      b.align = 'left'
      b.marginBottom = mm(1.2)
      b.atomic = false
      if (withNumbers) {
        const start = chapterStartPage.get(p.chapters.length + k)
        if (start) b.tocPage = start + offset
      }
      out.push(b)
    })
    return out
  }

  const titlePageCount = (design.titlePage ? 1 : 0) + frontPages.length
  const tocProbe = paginate(tocBlocks(0, false), geo.CH)
  const offset = titlePageCount + tocProbe.length
  const tocPages = paginate(tocBlocks(offset, true), geo.CH)

  /* 쪽 목록 만들기 */
  type PageJob = (ctx: CanvasRenderingContext2D, pageNo: number) => void
  const jobs: PageJob[] = []

  if (design.titlePage) {
    jobs.push((ctx) => drawTitlePage(ctx, p, geo, accent))
  }

  frontPages.forEach((items) => {
    jobs.push((ctx) => drawItems(ctx, items, geo, accent))
  })

  tocPages.forEach((items) => {
    jobs.push((ctx) => drawItems(ctx, items, geo, accent))
  })

  chapterPages.forEach((items) => {
    jobs.push((ctx) => drawItems(ctx, items, geo, accent))
  })

  const totalPages = jobs.length
  const doc = new jsPDF({ unit: 'mm', format: [size.w, size.h], orientation: 'portrait', compress: true })
  doc.setProperties({
    title: p.cover.title || p.title || '제목 없는 책',
    author: p.cover.author || '',
    subject: p.cover.subtitle || '',
    creator: '김작가 AI',
  })

  const { canvas, ctx } = makeCanvas(geo)
  onProgress?.({ done: 0, total: totalPages })

  for (let i = 0; i < jobs.length; i++) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, geo.W, geo.H)
    jobs[i](ctx, i + 1)

    // 쪽 번호(표지 제외)
    if (!(design.titlePage && i === 0)) {
      const label = String(i + 1)
      ctx.font = fontCss({ size: pt(8.5), bold: false })
      ctx.fillStyle = INK_MUTE
      const w = widthOf({ size: pt(8.5), bold: false }, label)
      ctx.fillText(label, geo.W / 2 - w / 2, geo.H - geo.M * 0.42)
    }

    const data = canvas.toDataURL('image/jpeg', 0.9)
    if (i > 0) doc.addPage([size.w, size.h], 'portrait')
    doc.addImage(data, 'JPEG', 0, 0, size.w, size.h, undefined, 'FAST')
    onProgress?.({ done: i + 1, total: totalPages })
    await tick()
  }

  // 캔버스 메모리 정리
  canvas.width = 0
  canvas.height = 0

  const blob = doc.output('blob')
  return { blob, pages: totalPages }
}

/* ------------------------------------------------------------------ */
/* 저장                                                                */
/* ------------------------------------------------------------------ */

function isMobileLike(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod|Mobile|KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV/i.test(ua)) return true
  return (navigator.maxTouchPoints ?? 0) > 1 && /Macintosh/i.test(ua)
}

/**
 * 만든 PDF를 저장한다.
 * - 휴대폰: 공유 시트(‘파일에 저장’)를 먼저 시도하고, 안 되면 내려받기
 * - PC: 브라우저 내려받기
 */
export async function savePdfFile(blob: Blob, filename: string): Promise<'share' | 'download' | 'open'> {
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean
    share?: (data: { files?: File[]; title?: string }) => Promise<void>
  }
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: 'application/pdf' }) : null

  if (isMobileLike() && file && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename })
      return 'share'
    } catch {
      // 공유를 닫았거나 막힌 경우 → 아래 내려받기로 이어간다
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  if ('download' in a) {
    a.href = url
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return 'download'
  }
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 120_000)
  return 'open'
}
