import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Emblem } from './components/Motif'
import { ensureSession, fetchSession, goGate, logout, type Session } from './lib/session'

interface Ctx {
  session: Session
  end: () => Promise<void>
}

const SessionCtx = createContext<Ctx | null>(null)

/** 작성 화면 전체를 전용 코드 세션 안에서만 연다. 확인이 끝나기 전에는 아무것도 그리지 않는다. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: 'checking' | 'ok' | 'locked'; session: Session | null }>({
    status: 'checking',
    session: null,
  })

  useEffect(() => {
    let alive = true
    fetchSession().then((s) => {
      if (!alive) return
      if (s) setState({ status: 'ok', session: s })
      else {
        setState({ status: 'locked', session: null })
        goGate()
      }
    })
    // 탭으로 돌아왔을 때 기간이 끝나지 않았는지 다시 본다
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      ensureSession().then((ok) => {
        if (!alive || ok) return
        setState({ status: 'locked', session: null })
        goGate()
      })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const end = useCallback(async () => {
    await logout()
  }, [])

  if (state.status === 'checking') return <Splash text="전용 코드를 확인하는 중입니다…" />
  if (state.status === 'locked' || !state.session) return <Splash text="전용 코드 확인이 필요합니다. 코드 입력 화면으로 이동합니다…" />
  return <SessionCtx.Provider value={{ session: state.session, end }}>{children}</SessionCtx.Provider>
}

export function useSession(): Ctx {
  const ctx = useContext(SessionCtx)
  if (!ctx) throw new Error('SessionProvider missing')
  return ctx
}

function Splash({ text }: { text: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-paper px-6">
      <div className="text-center">
        <div className="mx-auto w-fit">
          <Emblem size={48} />
        </div>
        <p className="mt-4 font-serif text-[16px] font-bold text-navy">김작가 AI 전자책 생성기</p>
        <p className="mt-1.5 text-[12.5px] text-ink-mute">{text}</p>
      </div>
    </div>
  )
}
