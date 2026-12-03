import type { AttachedFile } from '../types'
import { countChars } from './text'
import { isCfb, readCfbStreams, utf16le } from './cfb'

/*
 * 파일에서 글만 뽑는다 — 전부 브라우저 안에서.
 * 어떤 내용도 외부 서버로 보내지 않는다(파일은 이 기기 메모리에서만 읽는다).
 */

export const ATTACH_ACCEPT =
  '.txt,.text,.md,.markdown,.csv,.json,.log,.pdf,.hwp,.hwpx,.docx,.xlsx,.xls,text/plain,text/markdown,text/csv,application/json,application/pdf'

/** 파일 한 개에서 뽑아 둘 수 있는 최대 글자 수 */
export const MAX_FILE_CHARS = 30_000
/** 한 개 파일 최대 크기 */
export const MAX_FILE_BYTES = 25 * 1024 * 1024
/** 한 책에 붙일 수 있는 파일 수 */
export const MAX_FILES = 10

const TEXT_EXT = ['txt', 'text', 'md', 'markdown', 'csv', 'json', 'log']
const KIND: Record<string, string> = {
  txt: '텍스트',
  text: '텍스트',
  md: '텍스트',
  markdown: '텍스트',
  csv: 'CSV',
  json: 'JSON',
  log: '텍스트',
  pdf: 'PDF',
  hwp: '한글',
  hwpx: '한글',
  docx: '워드',
  xlsx: '엑셀',
  xls: '엑셀',
}

export function extOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim())
  return m ? m[1].toLowerCase() : ''
}

export function isSupported(name: string): boolean {
  return !!KIND[extOf(name)]
}

export function kindLabelOf(ext: string): string {
  return KIND[ext] ?? ext.toUpperCase()
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`
  return `${(n / 1024 / 1024).toFixed(1)}MB`
}

function tidy(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export interface ExtractOutcome {
  text: string
  warn?: string
  error?: string
}

export async function makeAttachment(file: File, id?: string): Promise<AttachedFile> {
  const ext = extOf(file.name)
  const base: AttachedFile = {
    id: id ?? 'af-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: file.name,
    ext,
    kindLabel: kindLabelOf(ext),
    size: file.size,
    chars: 0,
    text: '',
    addedAt: Date.now(),
  }
  if (!KIND[ext]) {
    return { ...base, error: '지원하지 않는 파일 형식이에요. 텍스트·PDF·한글(hwp·hwpx)·워드(docx)·엑셀(xlsx·xls) 파일을 붙여 주세요.' }
  }
  if (file.size === 0) return { ...base, error: '빈 파일이에요.' }
  if (file.size > MAX_FILE_BYTES) {
    return { ...base, error: `파일이 너무 커요(${formatBytes(file.size)}). 25MB 이하 파일만 붙일 수 있어요.` }
  }

  try {
    const raw = await extractRaw(file, ext)
    const text = tidy(raw.text ?? '')
    if (!text) {
      return { ...base, error: raw.warn || '글자를 찾지 못했어요. 사진으로 찍은(스캔) 파일이거나 빈 문서일 수 있어요.' }
    }
    const long = text.length > MAX_FILE_CHARS
    const kept = long ? text.slice(0, MAX_FILE_CHARS) : text
    const warns = [raw.warn, long ? `내용이 길어 앞 ${MAX_FILE_CHARS.toLocaleString('ko-KR')}자만 담았어요(전체 약 ${text.length.toLocaleString('ko-KR')}자).` : ''].filter(Boolean)
    return { ...base, text: kept, chars: countChars(kept), warn: warns.length ? warns.join(' ') : undefined }
  } catch (e) {
    return { ...base, error: friendlyError(e, ext) }
  }
}

function friendlyError(e: unknown, ext: string): string {
  const msg = e instanceof Error ? e.message : String(e ?? '')
  if (/password|암호/i.test(msg)) {
    return ext === 'pdf'
      ? '암호가 걸린 PDF예요. 암호를 푼 파일이나 글자만 복사해 붙여 주세요.'
      : '암호가 걸린 파일이에요. 암호를 푼 뒤 다시 저장해 붙여 주세요.'
  }
  if (/InvalidPDF|Invalid PDF/i.test(msg)) return 'PDF 파일을 읽지 못했어요. 파일이 손상되었는지 확인해 주세요.'
  return msg && msg.length < 140 ? msg : '파일을 읽지 못했어요. 다른 형식으로 저장해 다시 붙여 주세요.'
}

async function extractRaw(file: File, ext: string): Promise<ExtractOutcome> {
  if (TEXT_EXT.includes(ext)) {
    const buf = await file.arrayBuffer()
    const { text, encoding } = decodeText(buf)
    return { text, warn: encoding === 'UTF-8' ? undefined : `${encoding} 인코딩으로 읽었어요.` }
  }
  if (ext === 'pdf') return extractPdf(file)
  if (ext === 'hwpx') return extractHwpx(file)
  if (ext === 'hwp') return extractHwp(file)
  if (ext === 'docx') return extractDocx(file)
  if (ext === 'xlsx' || ext === 'xls') return extractSheet(file)
  return { text: '', error: '지원하지 않는 형식이에요.' }
}

/* ---------------- 텍스트 (UTF-8 · EUC-KR/CP949 자동 판별) ---------------- */

export function decodeText(buf: ArrayBuffer): { text: string; encoding: string } {
  const b = new Uint8Array(buf)
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(b.subarray(3)), encoding: 'UTF-8' }
  }
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'UTF-16' }
  }
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'UTF-16' }
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'UTF-8' }
  } catch {
    // 한국어 Windows 메모장의 기본 저장 방식(ANSI = CP949)
    try {
      return { text: new TextDecoder('euc-kr').decode(b), encoding: 'EUC-KR(CP949)' }
    } catch {
      return { text: new TextDecoder('utf-8').decode(b), encoding: 'UTF-8' }
    }
  }
}

/* ---------------- PDF ---------------- */

const PDF_MAX_PAGES = 300

async function extractPdf(file: File): Promise<ExtractOutcome> {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const data = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data, useSystemFonts: false })
  const doc = await task.promise
  const pageCount = doc.numPages
  const pages = Math.min(pageCount, PDF_MAX_PAGES)
  const chunks: string[] = []
  let total = 0
  try {
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const line: string[] = []
      for (const item of content.items) {
        const it = item as { str?: string; hasEOL?: boolean }
        if (typeof it.str === 'string') line.push(it.str)
        if (it.hasEOL) line.push('\n')
      }
      const pageText = line
        .join(' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/ {2,}/g, ' ')
        .trim()
      if (pageText) chunks.push(pageText)
      total += pageText.length
      page.cleanup()
      if (total > MAX_FILE_CHARS * 1.2) break
    }
  } finally {
    await task.destroy().catch(() => undefined)
  }
  const text = chunks.join('\n\n')
  if (text.replace(/\s/g, '').length < 20) {
    return {
      text: '',
      warn: '이 PDF에는 글자가 들어 있지 않아요(스캔한 이미지 PDF로 보입니다). 글자를 복사해 붙여넣거나, OCR로 글자를 넣은 PDF를 붙여 주세요.',
    }
  }
  const note = pageCount > PDF_MAX_PAGES ? `PDF가 ${pageCount}쪽이라 앞 ${PDF_MAX_PAGES}쪽만 읽었어요.` : undefined
  return { text, warn: note }
}

/* ---------------- 한글(.hwpx) ---------------- */

async function extractHwpx(file: File): Promise<ExtractOutcome> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const names = Object.keys(zip.files)
    .filter((n) => /^Contents\/section\d+\.xml$/i.test(n))
    .sort((a, b) => {
      const na = Number(/(\d+)/.exec(a)?.[1] ?? 0)
      const nb = Number(/(\d+)/.exec(b)?.[1] ?? 0)
      return na - nb
    })
  if (!names.length) return { text: '', warn: '한글 파일 안에서 본문(Contents/section*.xml)을 찾지 못했어요.' }
  const parts: string[] = []
  for (const n of names) {
    const xml = await zip.file(n)?.async('string')
    if (xml) parts.push(hwpXmlText(xml))
  }
  return { text: parts.join('\n\n') }
}

/** HWPX 문단 XML에서 글자만. 표는 안쪽 문단으로 따로 들어오므로 겹치지 않게 건너뛴다. */
function hwpXmlText(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) return xml.replace(/<[^>]+>/g, ' ')
  const all = Array.from(doc.getElementsByTagName('*'))
  const pars = all.filter((el) => el.localName === 'p')
  const walk = (node: Element): string => {
    let s = ''
    for (const child of Array.from(node.children)) {
      const ln = child.localName
      if (ln === 't') s += child.textContent ?? ''
      else if (ln === 'lineBreak') s += '\n'
      else if (ln === 'tab') s += '\t'
      else if (ln === 'tbl') continue
      else s += walk(child)
    }
    return s
  }
  if (pars.length) return pars.map(walk).filter((s) => s.trim()).join('\n')
  return all
    .filter((el) => el.localName === 't')
    .map((el) => el.textContent ?? '')
    .join('\n')
}

/* ---------------- 한글(.hwp, 5.0 OLE) ---------------- */

const HWP_TAG_PARA_TEXT = 67

async function extractHwp(file: File): Promise<ExtractOutcome> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!isCfb(bytes)) {
    return {
      text: '',
      warn: '한글 5.0(.hwp) 형식이 아니에요. 한글에서 열어 “다른 이름으로 저장 → 한글 문서(*.hwpx)”로 저장한 파일을 붙여 주세요.',
    }
  }
  const streams = readCfbStreams(bytes)
  const notes: string[] = []

  // 본문: BodyText/Section0·1… (보통 압축되어 있다)
  const sections = [...streams.keys()]
    .filter((k) => /^bodytext\/section\d+$/.test(k))
    .sort((a, b) => Number(/(\d+)$/.exec(a)?.[1] ?? 0) - Number(/(\d+)$/.exec(b)?.[1] ?? 0))
  const bodies: string[] = []
  for (const key of sections) {
    const raw = streams.get(key)!
    let data = raw
    try {
      data = await inflate(raw)
    } catch {
      /* 압축되지 않은 문서 */
    }
    const t = hwpRecordsText(data)
    if (t.trim()) bodies.push(t)
  }
  if (bodies.length) {
    return {
      text: bodies.join('\n\n'),
      warn: sections.length > 1 ? `본문 ${sections.length}개 구역을 모두 읽었어요.` : undefined,
    }
  }

  // 본문을 못 읽으면 미리보기 글(PrvText)이라도
  const prv = streams.get('prvtext')
  if (prv?.length) {
    const t = utf16le(prv)
    if (t.trim()) {
      notes.push('본문 스트림을 읽지 못해 한글이 저장해 둔 미리보기 글만 담았어요. 한글에서 “다른 이름으로 저장 → 한글 문서(*.hwpx)”로 저장하면 본문 전체를 담을 수 있어요.')
      return { text: t, warn: notes.join(' ') }
    }
  }
  return {
    text: '',
    warn: '한글 파일 안에서 본문을 찾지 못했어요. 암호가 걸려 있거나 오래된 한글(3.0 이하) 문서일 수 있어요. 한글에서 열어 .hwpx로 저장해 붙여 주세요.',
  }
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const copy = data.slice()
  const blob = new Blob([copy.buffer as ArrayBuffer])
  for (const fmt of ['deflate', 'deflate-raw'] as const) {
    try {
      const stream = blob.stream().pipeThrough(new DecompressionStream(fmt))
      const buf = await new Response(stream).arrayBuffer()
      if (buf.byteLength) return new Uint8Array(buf)
    } catch {
      /* 다음 방식 시도 */
    }
  }
  throw new Error('압축을 풀지 못했어요.')
}

/** 한글 5.0 레코드에서 문단 글자(HWPTAG_PARA_TEXT)만 뽑는다. */
function hwpRecordsText(raw: Uint8Array): string {
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  let p = 0
  const out: string[] = []
  while (p + 4 <= raw.length) {
    const head = dv.getUint32(p, true)
    p += 4
    const tag = head & 0x3ff
    let size = (head >>> 20) & 0xfff
    if (size === 0xfff) {
      if (p + 4 > raw.length) break
      size = dv.getUint32(p, true)
      p += 4
    }
    if (p + size > raw.length) break
    if (tag === HWP_TAG_PARA_TEXT) {
      let i = p
      const end = p + size
      let line = ''
      while (i + 2 <= end) {
        const c = dv.getUint16(i, true)
        i += 2
        if (c === 10 || c === 13) line += '\n'
        else if (c === 9) line += '\t'
        else if (c < 32) i += 14 // 글자 모양·각주 같은 제어 문자는 8개(16바이트)를 차지한다
        else line += String.fromCharCode(c)
      }
      out.push(line)
    }
    p += size
  }
  return out.join('\n')
}

/* ---------------- 워드(.docx) ---------------- */

async function extractDocx(file: File): Promise<ExtractOutcome> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const target = zip.file('word/document.xml')
  if (!target) return { text: '', warn: '워드 본문(word/document.xml)을 찾지 못했어요.' }
  const xml = await target.async('string')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const all = Array.from(doc.getElementsByTagName('*'))
  const pars = all.filter((el) => el.localName === 'p')
  const walk = (node: Element): string => {
    let s = ''
    for (const child of Array.from(node.children)) {
      const ln = child.localName
      if (ln === 't') s += child.textContent ?? ''
      else if (ln === 'br' || ln === 'cr') s += '\n'
      else if (ln === 'tab') s += '\t'
      else s += walk(child)
    }
    return s
  }
  const text = pars.length
    ? pars.map(walk).filter((s) => s.trim()).join('\n')
    : all
        .filter((el) => el.localName === 't')
        .map((el) => el.textContent ?? '')
        .join('\n')
  if (!text.trim()) return { text: '', warn: '워드 문서에 글자가 없어요(그림만 있는 문서일 수 있어요).' }
  return { text }
}

/* ---------------- 엑셀(.xlsx · .xls) ---------------- */

async function extractSheet(file: File): Promise<ExtractOutcome> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  const parts: string[] = []
  for (const name of wb.SheetNames.slice(0, 20)) {
    const ws = wb.Sheets[name]
    if (!ws) continue
    const csv = XLSX.utils.sheet_to_csv(ws, { blankrows: false, forceQuotes: false })
    if (!csv.trim()) continue
    parts.push(`## ${name}\n${csv.trim()}`)
    if (parts.join('\n\n').length > MAX_FILE_CHARS * 1.2) break
  }
  if (!parts.length) return { text: '', warn: '엑셀 파일에 값이 있는 시트가 없어요.' }
  const note = wb.SheetNames.length > 20 ? `시트가 ${wb.SheetNames.length}개라 앞 20개만 읽었어요.` : undefined
  return { text: parts.join('\n\n'), warn: note }
}
