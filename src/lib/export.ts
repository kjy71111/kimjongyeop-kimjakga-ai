import type { BookProject } from '../types'
import { groupOf } from '../data/fields'
import { LEARN_MORE_TITLE, learnMoreMarkdown, learnMoreSites } from '../data/links'
import { CHECKLIST_TITLE, LEGAL_NOTICE_TITLE, checklistMarkdown, legalNoticeMarkdown, markCitations, needsLegalNotice } from './legal'

export function safeName(title: string): string {
  const t = (title || '내책').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').trim()
  return t.slice(0, 60) || '내책'
}

export function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob(['\uFEFF' + content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function chapterLabel(p: BookProject, index: number): string {
  const c = p.chapters[index]
  if (!c) return ''
  if (c.kind === 'prologue') return '프롤로그'
  if (c.kind === 'epilogue') return '에필로그'
  const n = p.chapters.slice(0, index).filter((x) => x.kind === 'part').length + 1
  return `PART ${n}`
}

/** 완성 파일의 본문 앞·뒤에 고정으로 붙는 쪽(법률 고지, 사실 확인 체크리스트 등) */
export interface BookExtra {
  id: string
  label: string
  title: string
  body: string
}

/** 목차 앞에 들어가는 쪽 */
export function frontExtras(p: BookProject): BookExtra[] {
  if (!needsLegalNotice(p)) return []
  return [{ id: 'legal-notice', label: '알림', title: LEGAL_NOTICE_TITLE, body: legalNoticeMarkdown(p) }]
}

/** 마지막 장 뒤에 들어가는 쪽 */
export function backExtras(p: BookProject): BookExtra[] {
  const out: BookExtra[] = []
  if (needsLegalNotice(p)) out.push({ id: 'fact-check', label: '부록', title: CHECKLIST_TITLE, body: checklistMarkdown(p, (i) => chapterLabel(p, i)) })
  if (p.design.learnMore !== false) {
    const sites = learnMoreSites(groupOf(p.fieldId), p.fieldId)
    if (sites.length) out.push({ id: 'learn-more', label: '부록', title: LEARN_MORE_TITLE, body: learnMoreMarkdown(sites) })
  }
  return out
}

/** 완성 파일에 들어갈 본문: 판례·조문 인용에 [근거 확인 필요]를 빠짐없이 붙인다. */
export function exportBody(body: string): string {
  return markCitations(body || '')
}

export function buildMarkdown(p: BookProject): string {
  const lines: string[] = []
  lines.push(`# ${p.cover.title || p.title || '제목 없는 책'}`)
  if (p.cover.subtitle) lines.push(`> ${p.cover.subtitle}`)
  lines.push('')
  if (p.cover.author) lines.push(`지은이 · ${p.cover.author}`)
  lines.push('')
  for (const x of frontExtras(p)) {
    lines.push(`## ${x.title}`, '', x.body, '', '---', '')
  }
  const back = backExtras(p)
  lines.push('## 목차')
  p.chapters.forEach((c, i) => {
    lines.push(`- ${chapterLabel(p, i)}. ${c.title}`)
  })
  back.forEach((x) => lines.push(`- ${x.label}. ${x.title}`))
  lines.push('')
  p.chapters.forEach((c, i) => {
    lines.push('---')
    lines.push('')
    lines.push(`## ${chapterLabel(p, i)}. ${c.title}`)
    lines.push('')
    lines.push(exportBody(c.body).trim() || '_(아직 쓰지 않은 장입니다)_')
    lines.push('')
  })
  for (const x of back) {
    lines.push('---', '', `## ${x.label}. ${x.title}`, '', x.body, '')
  }
  return lines.join('\n')
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function mdToHtml(md: string): string {
  const out: string[] = []
  let list: string[] = []
  let quote: string[] = []
  const flushList = () => {
    if (list.length) {
      out.push('<ul>' + list.map((li) => `<li>${inline(li)}</li>`).join('') + '</ul>')
      list = []
    }
  }
  const flushQuote = () => {
    if (quote.length) {
      out.push('<blockquote>' + quote.map((q) => (q.trim() ? `<p>${inline(q)}</p>` : '')).join('') + '</blockquote>')
      quote = []
    }
  }
  function inline(t: string) {
    return escapeHtml(t)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
  }
  for (const raw of md.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('## ')) {
      flushList()
      flushQuote()
      out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`)
    } else if (line.startsWith('>')) {
      flushList()
      quote.push(line.replace(/^>\s?/, ''))
    } else if (line.startsWith('- ')) {
      flushQuote()
      list.push(line.slice(2))
    } else if (!line) {
      flushList()
      flushQuote()
    } else {
      flushList()
      flushQuote()
      out.push(`<p>${inline(line)}</p>`)
    }
  }
  flushList()
  flushQuote()
  return out.join('\n')
}

export function buildHtml(p: BookProject): string {
  const title = p.cover.title || p.title || '제목 없는 책'
  const accent = p.design.accent
  const fontFamily =
    p.design.font === 'serif'
      ? `'Noto Serif KR','Gowun Batang',serif`
      : p.design.font === 'batang'
        ? `'Gowun Batang','Noto Serif KR',serif`
        : `'Noto Sans KR',sans-serif`
  const section = (kicker: string, h: string, body: string, cls = 'chapter') => `<section class="${cls}">
  <p class="kicker">${escapeHtml(kicker)}</p>
  <h2>${escapeHtml(h)}</h2>
  ${mdToHtml(body)}
</section>`
  const front = frontExtras(p)
    .map((x) => section(x.label, x.title, x.body, 'chapter notice'))
    .join('\n')
  const back = backExtras(p)
  const pages = [
    ...p.chapters.map((c, i) => section(chapterLabel(p, i), c.title, exportBody(c.body) || '아직 쓰지 않은 장입니다.')),
    ...back.map((x) => section(x.label, x.title, x.body, 'chapter extra')),
  ].join('\n')

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&family=Gowun+Batang:wght@400;700&family=Noto+Sans+KR:wght@400;700&display=swap" rel="stylesheet">
<style>
  :root { --accent: ${accent}; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f6f3ec; color:#1b1b1f; font-family:${fontFamily}; line-height:${p.design.lineHeight}; }
  .book { max-width: 720px; margin: 0 auto; background:#fff; padding: 64px 56px; }
  .cover { min-height: 90vh; display:flex; flex-direction:column; justify-content:center; border-bottom:1px solid #e8e4dc; margin-bottom:48px; }
  .cover .tag { display:inline-block; background:var(--accent); color:#fff; padding:4px 10px; font-size:12px; letter-spacing:.08em; margin-bottom:18px; }
  .cover h1 { font-size: 40px; line-height:1.3; margin:0 0 16px; }
  .cover .sub { color:#666; font-size:16px; margin:0 0 24px; }
  .cover .author { color:#888; font-size:14px; }
  .toc { margin-bottom: 48px; }
  .toc h2 { font-size:18px; border-bottom:1px solid #e8e4dc; padding-bottom:10px; }
  .toc li { margin: 6px 0; color:#444; font-size:14px; }
  .chapter { margin-bottom: 56px; }
  .kicker { color: var(--accent); font-size: 12px; font-weight:700; letter-spacing:.12em; margin-bottom:6px; }
  .chapter h2 { font-size: 24px; margin: 0 0 20px; }
  .chapter h2 + p { margin-top: 0; }
  .chapter h2 { }
  .chapter p { font-size: 16px; margin: 0 0 1em; text-align: justify; }
  .chapter h2, .chapter h3 { font-weight:700; }
  .chapter h3 { font-size:18px; margin: 28px 0 12px; }
  .notice { border:1px solid #e8e4dc; border-radius:6px; padding:28px 28px 12px; background:#fbfaf7; }
  blockquote { margin: 0 0 1.2em; padding: 12px 16px; background:#fdf6f4; border-left:3px solid var(--accent); font-size:14.5px; color:#444; }
  blockquote p { margin: 0 0 4px; font-size:14.5px; }
  ul { margin: 0 0 1.2em; padding-left: 20px; }
  li { margin: 4px 0; font-size:15px; }
  @media print {
    body { background:#fff; }
    .book { max-width:none; padding: 0; }
    .chapter { page-break-after: always; }
    .chapter:last-child { page-break-after: auto; }
  }
</style>
</head>
<body>
<div class="book">
  <header class="cover">
    ${p.cover.tagline ? `<span class="tag">${escapeHtml(p.cover.tagline)}</span>` : ''}
    <h1>${escapeHtml(title)}</h1>
    ${p.cover.subtitle ? `<p class="sub">${escapeHtml(p.cover.subtitle)}</p>` : ''}
    <p class="author">지은이 · ${escapeHtml(p.cover.author || '')}</p>
  </header>
  ${front}
  <nav class="toc">
    <h2>목차</h2>
    <ul>
      ${p.chapters.map((c, i) => `<li>${escapeHtml(chapterLabel(p, i))}. ${escapeHtml(c.title)}</li>`).join('')}
      ${back.map((x) => `<li>${escapeHtml(x.label)}. ${escapeHtml(x.title)}</li>`).join('')}
    </ul>
  </nav>
  ${pages}
</div>
</body>
</html>`
}

export function buildTxt(p: BookProject): string {
  const lines: string[] = []
  lines.push(p.cover.title || p.title || '제목 없는 책')
  if (p.cover.subtitle) lines.push(p.cover.subtitle)
  lines.push(`지은이 · ${p.cover.author}`)
  lines.push('')
  const plain = (md: string) =>
    md
      .replace(/^>\s?/gm, '')
      .replace(/^##\s?/gm, '')
      .replace(/^-\s?/gm, '· ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim()
  for (const x of frontExtras(p)) {
    lines.push(`― ${x.title} ―`, '', plain(x.body), '')
  }
  const back = backExtras(p)
  lines.push('― 목차 ―')
  p.chapters.forEach((c, i) => lines.push(`${chapterLabel(p, i)}. ${c.title}`))
  back.forEach((x) => lines.push(`${x.label}. ${x.title}`))
  lines.push('')
  p.chapters.forEach((c, i) => {
    lines.push('')
    lines.push(`■ ${chapterLabel(p, i)}. ${c.title}`)
    lines.push('')
    lines.push(plain(exportBody(c.body)) || '아직 쓰지 않은 장입니다.')
  })
  for (const x of back) {
    lines.push('', `■ ${x.label}. ${x.title}`, '', plain(x.body))
  }
  return lines.join('\n')
}
