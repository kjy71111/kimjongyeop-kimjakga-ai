import type { AiWebTarget } from '../types'

/**
 * 구독 웹 연동 — 월 구독 중인 AI 서비스의 웹 화면을 그대로 쓴다.
 * 앱은 프롬프트를 만들어 복사해 주고, 사용자가 웹에서 받은 답변을 붙여넣으면 결과로 반영한다.
 */
export interface WebTarget {
  id: AiWebTarget
  label: string
  /** 화면에 보여 줄 서비스 이름 */
  service: string
  url: string
  host: string
  note: string
}

export const WEB_TARGETS: WebTarget[] = [
  { id: 'claude', label: 'Claude', service: 'Claude 웹', url: 'https://claude.ai/new', host: 'claude.ai', note: 'Claude Pro·Max 구독' },
  { id: 'chatgpt', label: 'ChatGPT', service: 'ChatGPT 웹', url: 'https://chatgpt.com', host: 'chatgpt.com', note: 'ChatGPT Plus·Pro 구독' },
  { id: 'gemini', label: 'Gemini', service: 'Gemini 웹', url: 'https://gemini.google.com', host: 'gemini.google.com', note: 'Google AI Pro·Ultra 구독' },
]

export function webTarget(id: AiWebTarget): WebTarget {
  return WEB_TARGETS.find((t) => t.id === id) ?? WEB_TARGETS[0]
}

/**
 * 글을 클립보드에 넣는다. 보안 컨텍스트(https)가 아니거나 권한이 막히면 예전 방식으로 한 번 더 시도한다.
 * 사용자가 누른 그 순간에(await 없이) 부르면 모바일 브라우저에서도 허용된다.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    /* 아래 예전 방식으로 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/** 새 창을 연다. 브라우저가 막으면 null. */
export function openSite(url: string): Window | null {
  try {
    return window.open(url, '_blank', 'noopener,noreferrer')
  } catch {
    return null
  }
}
