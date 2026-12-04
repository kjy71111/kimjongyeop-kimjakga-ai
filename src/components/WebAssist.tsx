import { useEffect, useMemo, useState } from 'react'
import { Modal, Badge, Spin } from './ui'
import { webPromptText, type AiTask } from '../engine/ai'
import { WEB_TARGETS, copyText, openSite, webTarget } from '../lib/webAssist'
import { ensureSession, goGate } from '../lib/session'
import { useStore } from '../store'
import type { AiWebTarget } from '../types'

/**
 * 구독 웹 연동 패널 — API 키 없이 월 구독 중인 AI 웹으로 단계별 결과를 받는다.
 * ① 프롬프트 복사 + 웹 열기 → ② 웹에서 붙여넣고 답 받기 → ③ 답변을 붙여넣고 적용.
 */
export function WebAssist<T>({
  open,
  onClose,
  task,
  jobKey,
  onApply,
  onNext,
  nextLabel,
}: {
  open: boolean
  onClose: () => void
  task: AiTask<T> | null
  /** 작업이 바뀌면 입력칸을 비운다(장이 바뀌는 경우 등) */
  jobKey?: string
  onApply: (result: T) => string | void
  /** 적용한 뒤 이어서 할 다음 작업이 있으면 보여 준다 */
  onNext?: () => void
  nextLabel?: string
}) {
  const { ai, setAi, toast } = useStore()
  const [answer, setAnswer] = useState('')
  const [err, setErr] = useState('')
  const [applied, setApplied] = useState<string>('')
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const [blocked, setBlocked] = useState(false)
  const [busy, setBusy] = useState(false)

  const target = webTarget(ai.webTarget)
  const fullText = useMemo(() => (task ? webPromptText(task) : ''), [task])

  useEffect(() => {
    if (!open) return
    setAnswer('')
    setErr('')
    setApplied('')
    setCopied('idle')
    setBlocked(false)
  }, [open, jobKey])

  if (!task) return null

  /** 프롬프트를 복사하고 서비스 웹을 새 창으로 연다. 새 창은 사용자가 누른 그 자리에서 바로 열어야 막히지 않는다. */
  function copyAndOpen() {
    if (!fullText) return
    const win = openSite(target.url)
    setBlocked(!win)
    // 복사도 같은 클릭 안에서 시작해야 모바일 브라우저가 허용한다
    const p = copyText(fullText)
    p.then((ok) => {
      setCopied(ok ? 'ok' : 'fail')
      if (ok) toast(`${target.service}에 붙여넣을 프롬프트를 복사했어요.`)
    })
    // 전용 코드가 중지·만료되면 결과를 반영하지 않는다(자동 실행 모드와 같은 가드)
    ensureSession().then((ok) => {
      if (!ok) {
        try {
          win?.close()
        } catch {
          /* 이미 닫혔거나 다른 창 */
        }
        goGate()
      }
    })
  }

  async function apply() {
    if (!answer.trim()) {
      setErr('AI 웹에서 받은 답변을 아래 칸에 붙여넣어 주세요.')
      return
    }
    setBusy(true)
    setErr('')
    try {
      if (!(await ensureSession())) {
        goGate()
        return
      }
      const result = task!.parse(answer)
      const note = onApply(result)
      setApplied(note || '적용했어요.')
      setAnswer('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : '답변을 결과로 바꾸지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="구독 웹으로 받기"
      footer={
        <div className="flex items-center gap-2">
          <button type="button" className="btn-quiet flex-1 py-2.5 text-[13px]" onClick={onClose}>
            닫기
          </button>
          <button type="button" className="btn-primary flex-[1.4] py-2.5 text-[13px]" onClick={apply} disabled={busy || !answer.trim()}>
            {busy ? (
              <>
                <Spin className="h-4 w-4 border-white/40 border-t-white" /> 확인 중
              </>
            ) : (
              '결과 적용하기'
            )}
          </button>
        </div>
      }
    >
      <div className="rounded-xl bg-paper-warm px-4 py-3">
        <p className="text-[12.5px] font-bold text-ink">{task.label}</p>
        {task.hint && <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-mute">{task.hint}</p>}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-ink-line bg-paper-card p-1.5">
        {WEB_TARGETS.map((t) => {
          const active = ai.webTarget === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAi({ ...ai, webTarget: t.id as AiWebTarget })}
              className={`rounded-lg px-1 py-2 text-center transition ${active ? 'bg-paper-warm shadow-sm' : 'hover:bg-paper'}`}
            >
              <span className={`block text-[12px] font-bold ${active ? 'text-gold-deep' : 'text-ink-soft'}`}>{t.label}</span>
              <span className="mt-0.5 block text-[10px] leading-tight text-ink-mute">{t.note}</span>
            </button>
          )
        })}
      </div>

      <ol className="mt-4 space-y-1.5 text-[12.5px] leading-relaxed text-ink-soft">
        <li>
          <b className="text-gold-deep">①</b> 아래 버튼을 누르면 지금 단계의 프롬프트가 복사되고 {target.service}가 새 창으로 열려요.
        </li>
        <li>
          <b className="text-gold-deep">②</b> {target.service} 입력창에 붙여넣고(<b>Ctrl+V</b> / 폰은 길게 눌러 <b>붙여넣기</b>) 답변이 끝날 때까지 기다려요.
        </li>
        <li>
          <b className="text-gold-deep">③</b> 답변 전체를 복사해 아래 칸에 붙여넣고 <b>결과 적용하기</b>를 누르세요.
        </li>
      </ol>

      <button type="button" className="btn-primary mt-3 w-full py-3 text-[13.5px]" onClick={copyAndOpen}>
        📋 프롬프트 복사 + {target.label} 웹 열기
      </button>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="text-[11.5px] font-semibold text-ink-mute underline hover:text-ink"
          onClick={() => {
            const p = copyText(fullText)
            p.then((ok) => setCopied(ok ? 'ok' : 'fail'))
          }}
        >
          웹은 따로 열고 프롬프트만 복사
        </button>
        <button
          type="button"
          className="text-[11.5px] font-semibold text-ink-mute underline hover:text-ink"
          onClick={() => openSite(target.url)}
        >
          {target.label}만 열기
        </button>
      </div>

      {copied === 'ok' && (
        <p className="mt-2 rounded-lg bg-[#e7efe9] px-3 py-2 text-[11.5px] leading-relaxed text-leaf">
          프롬프트를 복사했어요. {target.service} 입력창에 붙여넣어 주세요.
        </p>
      )}
      {copied === 'fail' && (
        <p className="mt-2 rounded-lg border border-[#f0e2c4] bg-[#fbf3e2] px-3 py-2 text-[11.5px] leading-relaxed text-[#8a6520]">
          복사가 막혔어요. 아래 <b>프롬프트 미리보기</b>를 열어 내용을 길게 눌러(또는 전체 선택해) 직접 복사해 주세요.
        </p>
      )}
      {blocked && (
        <p className="mt-2 rounded-lg border border-[#f0e2c4] bg-[#fbf3e2] px-3 py-2 text-[11.5px] leading-relaxed text-[#8a6520]">
          브라우저가 새 창을 막았어요. 위의 <b>{target.label}만 열기</b>를 눌러 주세요.
        </p>
      )}

      <details className="mt-3 rounded-xl border border-ink-line bg-paper-card px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-semibold text-ink-soft">
          <span>프롬프트 미리보기</span>
          <span className="text-[11px] font-normal text-ink-mute">{fullText.length.toLocaleString('ko-KR')}자</span>
        </summary>
        <textarea
          readOnly
          className="field mt-2 min-h-[150px] resize-y font-mono text-[11px] leading-relaxed text-ink-mute"
          value={fullText}
          onFocus={(e) => e.currentTarget.select()}
        />
        <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">
          이 지시문에는 저자 프로필·법률 규칙·2단계 첨부 자료·앞 단계 문맥이 모두 들어 있어요. 그대로 복사하면 됩니다.
        </p>
      </details>

      <div className="mt-4">
        <label className="label" htmlFor="web-answer">
          {target.service}에서 받은 답변 붙여넣기
        </label>
        <textarea
          id="web-answer"
          className="field min-h-[170px] resize-y text-[12.5px] leading-relaxed"
          placeholder={
            task.json
              ? 'AI 답변 전체를 그대로 붙여넣어 주세요. JSON 코드 블록이어도 괜찮아요. 앞뒤에 설명이 붙어도 앱이 찾아 읽습니다.'
              : 'AI가 쓴 본문을 그대로 붙여넣어 주세요. 코드 블록·머리말은 앱이 정리합니다.'
          }
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value)
            if (err) setErr('')
          }}
        />
        <p className="mt-1 text-right text-[11px] text-ink-mute">{answer.length.toLocaleString('ko-KR')}자</p>
      </div>

      {err && (
        <div className="mt-2 rounded-xl border border-gold/30 bg-gold-soft/40 px-4 py-3">
          <p className="text-[12.5px] font-bold text-gold-deep">결과를 적용하지 못했어요</p>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">{err}</p>
          <ul className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-ink-mute">
            <li>· 답변이 끝까지 나왔는지 확인하고, 잘렸으면 같은 대화에서 “이어서 마저 써 주세요”라고 한 번 더 요청하세요.</li>
            <li>· 그래도 안 되면 위 <b>프롬프트 복사 + {target.label} 웹 열기</b>로 새 대화를 시작해 다시 받아 보세요.</li>
          </ul>
        </div>
      )}

      {applied && (
        <div className="mt-2 rounded-xl border border-leaf/30 bg-[#e7efe9] px-4 py-3">
          <p className="text-[12.5px] font-bold text-leaf">✓ {applied}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {onNext && (
              <button type="button" className="btn-primary py-2 text-[12.5px]" onClick={onNext}>
                {nextLabel || '다음 작업 이어서'}
              </button>
            )}
            <button type="button" className="btn-ghost py-2 text-[12.5px]" onClick={onClose}>
              닫기
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-ink-line bg-paper px-4 py-3 text-[11.5px] leading-relaxed text-ink-mute">
        <Badge tone="gray">보안</Badge> 이 모드에서는 원고가 저희 서버로 가지 않아요. 프롬프트와 답변은 브라우저와 구독 중인 AI 웹 사이에서만 오갑니다.
      </div>
    </Modal>
  )
}

/** 여러 장을 차례로 웹에서 받아 넣는 목록(4단계 초고·5단계 다듬기 등). */
export interface WebJob<T = unknown> {
  id: string
  /** '프롤로그' 같은 짧은 이름 */
  label: string
  /** 장 제목 등 */
  title: string
  task: AiTask<T>
  /** 결과를 반영하고, 성공 문구를 돌려준다 */
  onApply: (r: T) => string | void
  /** 이미 반영된 상태 표시(예: '4,120자') */
  done?: string
}

export function WebJobList<T>({
  jobs,
  intro,
  doneNote,
  footer,
}: {
  jobs: WebJob<T>[]
  intro?: string
  doneNote?: string
  footer?: React.ReactNode
}) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const idx = jobs.findIndex((j) => j.id === activeId)
  const active = idx >= 0 ? jobs[idx] : null
  const next = idx >= 0 ? jobs.slice(idx + 1).find((j) => !j.done) ?? null : null
  const doneCount = jobs.filter((j) => j.done).length

  return (
    <div>
      {intro && <p className="mb-2 text-[12px] leading-relaxed text-ink-mute">{intro}</p>}
      <div className="mb-2 flex items-center justify-between text-[11.5px] text-ink-mute">
        <span>
          {doneCount}/{jobs.length}개 반영됨
        </span>
        {doneNote && <span>{doneNote}</span>}
      </div>
      <ul className="overflow-hidden rounded-2xl border border-ink-line bg-paper-card">
        {jobs.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-line px-4 py-3 last:border-0">
            <div className="flex min-w-0 items-center gap-2">
              {j.done ? (
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-leaf text-[10px] text-white">✓</span>
              ) : (
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-ink-line text-[9px] text-ink-mute">•</span>
              )}
              <span className="truncate text-[12.5px] text-ink-soft">
                <b className="text-ink">{j.label}</b>
                <span className="ml-1.5 text-ink-mute">{j.title}</span>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {j.done && <span className="text-[11px] text-ink-mute">{j.done}</span>}
              <button
                type="button"
                className="rounded-lg bg-paper-warm px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-[#ece7de]"
                onClick={() => setActiveId(j.id)}
              >
                {j.done ? '다시 받기' : '프롬프트 · 붙여넣기'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {footer && <div className="mt-3">{footer}</div>}

      <WebAssist
        open={!!active}
        onClose={() => setActiveId(null)}
        task={active?.task ?? null}
        jobKey={active?.id}
        onApply={(r) => (active ? active.onApply(r) : undefined)}
        onNext={
          next
            ? () => {
                setActiveId(next.id)
              }
            : undefined
        }
        nextLabel={next ? `다음 — ${next.label}` : undefined}
      />
    </div>
  )
}
