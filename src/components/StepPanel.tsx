import type { BookProject } from '../types'

export const STEP_NAMES = [
  '팔리는 주제',
  '자료 조사',
  '목차 짜기',
  '원고 쓰기',
  '원고 다듬기',
  '표지',
  '본문 디자인',
  '완성 파일',
]

export function subLabel(project: BookProject): Record<number, string> {
  const s = project.subStep
  return {
    1:
      s <= 1
        ? '분야 · 1/6'
        : s === 2
          ? '세부 분야 · 2/6'
          : s === 3
            ? '나와의 관계 · 3/6'
            : s === 4
              ? '조금 더 · 4/6'
              : s === 5
                ? '주제 찾기 · 5/6'
                : '주제 고르기 · 6/6',
    2: s <= 1 ? '조사 방법 · 1/2' : '보고서 · 2/2',
    3: s <= 1 ? '나를 먼저 인터뷰 · 1/4' : s === 2 ? '인터뷰 질문 · 2/4' : s === 3 ? '짜는 중 · 3/4' : project.outlineConfirmed ? '확정한 목차 · 4/4' : '목차 · 4/4',
    4: s <= 1 ? '쓰기 전 준비 · 1/7' : s === 7 ? '장별 개요 · 2/7' : s === 2 ? '쓰는 중 · 3/7' : s === 3 ? '말투 확인 · 4/7' : s === 4 ? '원고 확인 · 5/7' : s === 5 ? '장별 편집 · 6/7' : '마무리 · 7/7',
    5: '문체·다듬기',
    6: '표지 디자인',
    7: '판형·조판',
    8: '내려받기',
  }
}

export function doneMap(p: BookProject): Record<number, boolean> {
  return {
    1: !!p.selectedTopicId,
    2: !!p.research.report,
    3: p.outlineConfirmed,
    4: p.chapters.length > 0 && p.chapters.some((c) => c.body.trim().length > 0),
    5: !!p.polish.appliedAt,
    6: p.step > 6,
    7: p.step > 7,
    8: p.step >= 8,
  }
}

export function StepPanel({
  project,
  onJump,
  compact = false,
}: {
  project: BookProject
  onJump: (step: number, sub: number) => void
  compact?: boolean
}) {
  const done = doneMap(project)
  const subs = subLabel(project)

  if (compact) {
    return (
      <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {STEP_NAMES.map((name, i) => {
          const n = i + 1
          const active = project.step === n
          return (
            <button
              key={name}
              type="button"
              onClick={() => onJump(n, 1)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                active
                  ? 'border-crimson bg-crimson text-white'
                  : done[n]
                    ? 'border-[#cfe7db] bg-[#eaf5ef] text-leaf'
                    : 'border-ink-line bg-white text-ink-mute'
              }`}
            >
              <span className={active ? 'text-white/80' : ''}>{done[n] && !active ? '✓' : n}</span>
              {name}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <aside className="hidden w-[236px] shrink-0 xl:block">
      <div className="sticky top-6 rounded-2xl border border-ink-line bg-white p-3 shadow-card">
        <p className="px-2 pb-2 pt-1 text-[12px] font-semibold text-ink-soft">진행 단계</p>
        <ol className="space-y-0.5">
          {STEP_NAMES.map((name, i) => {
            const n = i + 1
            const active = project.step === n
            return (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onJump(n, project.step === n ? project.subStep : 1)}
                  className={`flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition ${
                    active ? 'bg-paper-warm' : 'hover:bg-paper'
                  }`}
                >
                  <span
                    className={`mt-[1px] grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                      done[n] && !active
                        ? 'bg-leaf text-white'
                        : active
                          ? 'bg-ink text-white'
                          : 'bg-paper-warm text-ink-mute'
                    }`}
                  >
                    {done[n] && !active ? '✓' : n}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13px] leading-tight ${active ? 'font-bold text-ink' : 'text-ink-soft'}`}>
                      {name}
                    </span>
                    {active && <span className="mt-0.5 block text-[11px] text-ink-mute">{subs[n]}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-2 rounded-xl bg-paper px-3 py-2.5">
          <p className="text-[11px] leading-relaxed text-ink-mute">
            {project.title ? (
              <>
                <span className="font-semibold text-ink-soft">{project.title}</span>
                <br />
              </>
            ) : null}
            {project.step >= 8 ? 'PDF·MD·HTML로 내려받아 판매할 수 있어요.' : '8단계까지 마치면 PDF로 내려받을 수 있어요.'}
          </p>
        </div>
      </div>
    </aside>
  )
}
