import type { BookProject } from '../types'

export const STEP_NAMES = [
  '주제 정하기',
  '근거 모으기',
  '목차 설계',
  '초고 집필',
  '퇴고·문체',
  '표지',
  '본문 조판',
  '출간 파일',
]

export function subLabel(project: BookProject): Record<number, string> {
  const s = project.subStep
  return {
    1:
      s <= 1
        ? '분야 · 1/6'
        : s === 2
          ? '독자의 문제 · 2/6'
          : s === 3
            ? '나의 자리 · 3/6'
            : s === 4
              ? '저자 이력 · 4/6'
              : s === 5
                ? '후보 받기 · 5/6'
                : '하나 고르기 · 6/6',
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
                  ? 'border-navy bg-navy text-paper'
                  : done[n]
                    ? 'border-gold-line bg-gold-tint text-gold-deep'
                    : 'border-ink-line bg-paper-card text-ink-mute'
              }`}
            >
              <span className={active ? 'text-gold-line' : ''}>{done[n] && !active ? '✓' : n}</span>
              {name}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <aside className="hidden w-[236px] shrink-0 xl:block">
      <div className="sticky top-6 overflow-hidden rounded-xl border border-ink-line bg-paper-card shadow-card">
        <div className="border-b-2 border-gold-line bg-navy px-4 py-3">
          <p className="text-[10.5px] font-semibold tracking-[0.16em] text-gold-line">PROGRESS</p>
          <p className="mt-0.5 font-serif text-[15px] font-bold text-paper">진행 단계</p>
        </div>
        <div className="p-3">
        <ol className="space-y-0.5">
          {STEP_NAMES.map((name, i) => {
            const n = i + 1
            const active = project.step === n
            return (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onJump(n, project.step === n ? project.subStep : 1)}
                  className={`flex w-full items-start gap-2.5 rounded-md border-l-2 px-2 py-2 text-left transition ${
                    active ? 'border-gold bg-gold-tint' : 'border-transparent hover:bg-paper'
                  }`}
                >
                  <span
                    className={`mt-[1px] grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                      done[n] && !active
                        ? 'bg-leaf text-paper'
                        : active
                          ? 'bg-navy text-gold-line'
                          : 'border border-ink-line bg-paper-card text-ink-mute'
                    }`}
                  >
                    {done[n] && !active ? '✓' : n}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13px] leading-tight ${active ? 'font-bold text-navy' : 'text-ink-soft'}`}>
                      {name}
                    </span>
                    {active && <span className="mt-0.5 block text-[11px] text-ink-mute">{subs[n]}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-2 rounded-md border border-dashed border-gold-line/60 bg-paper px-3 py-2.5">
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
      </div>
    </aside>
  )
}
