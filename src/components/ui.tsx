import { useEffect, type ReactNode } from 'react'

export function SubStepBar({ total, current }: { total: number; current: number }) {
  return (
    <div className="mb-6 flex gap-1.5" aria-hidden>
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-[3px] flex-1 rounded-full transition-colors ${i < current ? 'bg-ink' : 'bg-ink-line'}`}
        />
      ))}
    </div>
  )
}

export function ProgressBar({ value, total, className = '' }: { value: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-ink-line ${className}`}>
      <div className="h-full rounded-full bg-crimson transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  title,
  desc,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  title: string
  desc?: string
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-left transition ${
        checked ? 'border-crimson/30 bg-crimson-tint' : 'border-ink-line bg-white hover:bg-paper'
      }`}
      aria-pressed={checked}
    >
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold text-ink">{title}</span>
        {desc && <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-mute">{desc}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-leaf' : 'bg-[#d9d5cd]'}`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

export function Badge({
  children,
  tone = 'gray',
}: {
  children: ReactNode
  tone?: 'gray' | 'red' | 'green' | 'navy' | 'gold'
}) {
  const map = {
    gray: 'bg-paper-warm text-ink-mute border-ink-line',
    red: 'bg-crimson-soft text-crimson-deep border-crimson/20',
    green: 'bg-[#eaf5ef] text-leaf border-[#cfe7db]',
    navy: 'bg-[#eef1f7] text-navy border-[#d8dfec]',
    gold: 'bg-[#fbf3e2] text-[#8a6520] border-[#f0e2c4]',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${map[tone]}`}>
      {children}
    </span>
  )
}

export function Spin({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-crimson/25 border-t-crimson ${className}`}
      aria-hidden
    />
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-ink-line px-5 py-4">
          <h2 className="h2 text-[17px]">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-mute hover:bg-paper" aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="border-t border-ink-line bg-paper/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

function inline(text: string, key: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={`${key}-${i}`} className="font-semibold text-ink">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={`${key}-${i}`}>{p}</span>
    ),
  )
}

/** 원고 마크다운(##, >, -, **)을 읽기 좋은 본문으로 그린다. */
export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const lines = (text || '').split('\n')
  const blocks: ReactNode[] = []
  let para: string[] = []
  let list: string[] = []
  let quote: string[] = []

  const flushPara = () => {
    if (!para.length) return
    const content = para.join(' ')
    blocks.push(
      <p key={`p-${blocks.length}`} className="mb-4 text-[15.5px] leading-[1.95] text-ink-soft">
        {inline(content, `p-${blocks.length}`)}
      </p>,
    )
    para = []
  }
  const flushList = () => {
    if (!list.length) return
    blocks.push(
      <ul key={`l-${blocks.length}`} className="mb-5 space-y-1.5 pl-1">
        {list.map((li, i) => (
          <li key={i} className="flex gap-2 text-[14.5px] leading-[1.8] text-ink-soft">
            <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-crimson/70" />
            <span>{inline(li, `li-${i}`)}</span>
          </li>
        ))}
      </ul>,
    )
    list = []
  }
  const flushQuote = () => {
    if (!quote.length) return
    blocks.push(
      <blockquote
        key={`q-${blocks.length}`}
        className="mb-5 rounded-r-xl border-l-[3px] border-crimson/60 bg-crimson-tint/70 px-4 py-3"
      >
        {quote.map((q, i) => {
          if (!q.trim()) return null
          if (q.startsWith('- ')) {
            return (
              <div key={i} className="flex gap-2 text-[14px] leading-[1.8] text-ink-soft">
                <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-crimson/70" />
                <span>{inline(q.slice(2), `q-${i}`)}</span>
              </div>
            )
          }
          return (
            <p key={i} className="mb-1 text-[14px] leading-[1.85] text-ink-soft last:mb-0">
              {inline(q, `q-${i}`)}
            </p>
          )
        })}
      </blockquote>,
    )
    quote = []
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    if (line.startsWith('## ')) {
      flushPara()
      flushList()
      flushQuote()
      blocks.push(
        <h3 key={`h-${blocks.length}`} className="mb-3 mt-7 font-serif text-[18px] font-bold text-ink">
          {line.slice(3)}
        </h3>,
      )
    } else if (line.startsWith('>')) {
      flushPara()
      flushList()
      quote.push(line.replace(/^>\s?/, ''))
    } else if (line.startsWith('- ')) {
      flushPara()
      flushQuote()
      list.push(line.slice(2))
    } else if (line.trim() === '') {
      flushPara()
      flushList()
      flushQuote()
    } else if (line.startsWith('**') && line.endsWith('**')) {
      flushPara()
      flushList()
      flushQuote()
      blocks.push(
        <h4 key={`b-${blocks.length}`} className="mb-2 mt-6 text-[14px] font-bold tracking-tight text-ink">
          {line.slice(2, -2)}
        </h4>,
      )
    } else {
      flushQuote()
      flushList()
      para.push(line)
    }
  }
  flushPara()
  flushList()
  flushQuote()

  return <div className={className}>{blocks}</div>
}
