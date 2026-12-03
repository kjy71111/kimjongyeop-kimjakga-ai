import type { AttachedFile, BookProject } from '../types'
import { countChars } from './text'

/** 파일에서 뽑은 글을 파일 이름과 함께 한 덩어리로. 프롬프트·기본 엔진이 같이 쓴다. */
export function filesText(files: AttachedFile[] | undefined, cap = 24_000): string {
  const list = (files ?? []).filter((f) => !f.error && f.text.trim())
  if (!list.length) return ''
  let out = ''
  for (const f of list) {
    const block = `[첨부 파일: ${f.name}]\n${f.text.trim()}`
    if (out.length + block.length + 2 > cap) {
      const rest = cap - out.length
      if (rest > 200) out += (out ? '\n\n' : '') + block.slice(0, rest) + '\n(이하 생략)'
      break
    }
    out += (out ? '\n\n' : '') + block
  }
  return out
}

/** 2단계: 직접 붙여넣은 글 + 첨부 파일 */
export function researchMaterial(p: BookProject, cap = 24_000): string {
  const typed = p.research.ownMaterial.trim()
  const fromFiles = filesText(p.research.attachments, cap)
  if (!typed) return fromFiles
  if (!fromFiles) return typed.slice(0, cap)
  return `${typed.slice(0, Math.max(1000, cap - fromFiles.length - 20))}\n\n${fromFiles}`.slice(0, cap)
}

/** 4단계: 이미 써 둔 원고(직접 붙여넣은 글 + 원고 파일) */
export function manuscriptMaterial(p: BookProject, cap = 40_000): string {
  const typed = p.ownManuscript.trim()
  const fromFiles = filesText(p.manuscriptFiles, cap)
  if (!typed) return fromFiles
  if (!fromFiles) return typed.slice(0, cap)
  return `${typed}\n\n${fromFiles}`.slice(0, cap)
}

export interface MaterialStats {
  count: number
  chars: number
  failed: number
  names: string[]
}

export function materialStats(files: AttachedFile[] | undefined): MaterialStats {
  const list = files ?? []
  const ok = list.filter((f) => !f.error && f.text.trim())
  return {
    count: ok.length,
    chars: ok.reduce((n, f) => n + countChars(f.text), 0),
    failed: list.filter((f) => !!f.error).length,
    names: ok.map((f) => f.name),
  }
}
