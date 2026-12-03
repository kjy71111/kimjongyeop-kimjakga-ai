import type { BookProject } from '../types'
import { STEP_NAMES, doneMap } from './StepPanel'
import { BookScales, Corners, GoldRule } from './Motif'

const STEP_DESC = [
  '분야·독자·저자 이력으로 책이 될 후보를 받아요',
  '영상·댓글·논문과 내 상담 메모를 근거로 모아요',
  '저자 인터뷰를 거쳐 PART와 장을 설계해요',
  '장별 개요를 확정한 뒤 본문을 써요',
  '문체를 정하고 반복 표현·법률 인용을 점검해요',
  '제목·부제·띠지 문구와 표지 스타일을 골라요',
  '판형·글꼴·여백·강조색을 정해요',
  'PDF·MD·HTML로 내려받아요',
]

const EXAMPLES = ['준비서면, 처음 쓰는 사람을 위한 순서', '형사 첫 상담에서 놓치면 안 되는 7가지', 'AI로 사건 정리하는 법']

/** 첫 화면 상단: 큰 세리프 제목 + 골드 밑줄 + 8단계 카드 그리드 */
export function Hero({ project, onJump }: { project: BookProject; onJump?: (step: number) => void }) {
  const done = doneMap(project)
  return (
    <section className="mb-10">
      <div className="relative overflow-hidden rounded-2xl bg-navy px-6 py-8 text-paper sm:px-9 sm:py-10">
        <Corners inset={12} />
        <div className="relative grid items-center gap-6 sm:grid-cols-[1fr_200px]">
          <div>
            <p className="text-[12px] font-semibold tracking-[0.18em] text-gold-line">김종엽 변호사의 집필실</p>
            <h1 className="mt-3 font-serif text-[28px] font-bold leading-[1.3] tracking-tight sm:text-[36px]">
              내 실무와 강의를,
              <br />
              <span className="border-b-2 border-gold-line pb-1">한 권의 책으로</span>
            </h1>
            <p className="mt-5 max-w-[460px] text-[14px] leading-[1.8] text-paper/80">
              주제 기획부터 근거 정리, 목차 설계, 초고, 퇴고, 표지와 조판까지. 여덟 단계를 차례로 밟으면 판매할 수 있는 전자책 파일이 나옵니다.
            </p>
          </div>
          <BookScales className="mx-auto hidden w-[200px] sm:block" />
        </div>
        <div className="relative mt-6 border-t border-gold-line/30 pt-4">
          <p className="text-[11.5px] font-semibold text-gold-line">이런 책을 만들 수 있어요</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((t) => (
              <li key={t} className="rounded-md border border-gold-line/40 px-2.5 py-1 font-serif text-[12.5px] text-paper/90">
                「{t}」
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <h2 className="font-serif text-[17px] font-bold text-navy">여덟 단계 작업 지도</h2>
        <GoldRule className="h-2.5 w-20" />
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {STEP_NAMES.map((name, i) => {
          const n = i + 1
          const active = project.step === n
          const inner = (
            <>
              <span className="flex items-center justify-between">
                <span className={`font-serif text-[20px] font-bold leading-none ${active ? 'text-gold' : 'text-gold-line'}`}>{String(n).padStart(2, '0')}</span>
                {done[n] && !active && <span className="text-[10.5px] font-semibold text-leaf">완료</span>}
                {active && <span className="text-[10.5px] font-semibold text-gold">지금</span>}
              </span>
              <span className="mt-2 block text-[13.5px] font-bold text-navy">{name}</span>
              <span className="mt-1 block text-[11.5px] leading-relaxed text-ink-mute">{STEP_DESC[i]}</span>
            </>
          )
          const cls = `block h-full rounded-xl border px-3.5 py-3 text-left ${active ? 'border-gold bg-gold-tint' : 'border-ink-line bg-paper-card'}`
          return (
            <li key={name}>
              {onJump ? (
                <button type="button" onClick={() => onJump(n)} className={`${cls} w-full transition hover:border-gold-line`}>
                  {inner}
                </button>
              ) : (
                <div className={cls}>{inner}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
