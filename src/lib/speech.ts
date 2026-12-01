import { useCallback, useEffect, useRef, useState } from 'react'

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
}

export function getRecognition(): SpeechRecognitionLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Ctor) return null
  const r = new Ctor()
  r.lang = 'ko-KR'
  r.continuous = true
  r.interimResults = true
  return r
}

export function useSpeech(onText: (text: string) => void) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    setSupported(!!getRecognition())
    return () => {
      try {
        ref.current?.stop()
      } catch {
        /* noop */
      }
    }
  }, [])

  const start = useCallback(() => {
    const r = getRecognition()
    if (!r) {
      setError('이 브라우저에서는 음성 인식을 지원하지 않아요. 글로 적어 주세요.')
      return
    }
    setError(null)
    ref.current = r
    r.onresult = (e) => {
      let text = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const alt = e.results[i][0]
        if (alt) text += alt.transcript
      }
      if (text) onText(text)
    }
    r.onerror = (e) => {
      setError(e?.error === 'not-allowed' ? '마이크 권한이 필요해요. 브라우저에서 허용해 주세요.' : '음성 인식이 잠시 멈췄어요.')
      setListening(false)
    }
    r.onend = () => setListening(false)
    try {
      r.start()
      setListening(true)
    } catch {
      setError('음성 인식을 시작하지 못했어요.')
    }
  }, [onText])

  const stop = useCallback(() => {
    try {
      ref.current?.stop()
    } catch {
      /* noop */
    }
    setListening(false)
  }, [])

  return { supported, listening, error, start, stop }
}
