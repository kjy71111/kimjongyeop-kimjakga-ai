/** 전용 코드 세션 — 서버(/api/session)가 확인해 준 값만 쓴다. */
export interface Session {
  code: string
  name: string
  /** 로그인(쿠키) 만료 — 보통 코드 기간보다 짧다 */
  until: number
  /** 전용 코드 자체의 만료(0이면 무제한) */
  expires: number
}

/** 내 PC에서 npm run dev 로 볼 때는 잠금을 건너뛴다(서버 함수가 없다). */
export const DEV_NO_GATE = import.meta.env.DEV

let lastCheck = 0
let lastOk = false
let inflight: Promise<Session | null> | null = null

/** 지금 세션을 서버에 물어본다. 없으면 null(만료·중지 포함). */
export async function fetchSession(): Promise<Session | null> {
  if (DEV_NO_GATE) return { code: 'DEV', name: '', until: 0, expires: 0 }
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const r = await fetch('/api/session', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      if (!r.ok) return null
      const j = await r.json()
      return j && j.ok ? ({ code: j.code, name: j.name || '', until: j.until || 0, expires: j.expires || 0 } as Session) : null
    } catch {
      return null
    } finally {
      setTimeout(() => {
        inflight = null
      }, 60_000)
    }
  })()
  try {
    const s = await inflight
    lastCheck = Date.now()
    lastOk = !!s
    return s
  } catch {
    return null
  }
}

/** AI 호출·내려받기 직전에 부른다. 60초에 한 번만 실제로 묻고 그 사이에는 마지막 결과를 쓴다. */
export async function ensureSession(): Promise<boolean> {
  if (DEV_NO_GATE) return true
  if (Date.now() - lastCheck < 60_000 && lastOk) return true
  return !!(await fetchSession())
}

/** 코드가 중지·만료되면 작성 화면을 닫고 코드 입력으로 보낸다. */
export function goGate(): void {
  if (DEV_NO_GATE) return
  location.replace('/gate.html')
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    })
  } catch {
    /* 실패해도 화면은 넘긴다 */
  }
  lastOk = false
  goGate()
}
