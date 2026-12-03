import type { BookProject } from '../types'
import { groupOf } from '../data/fields'
import { SELF_SITE, recommendedSites } from '../data/links'
import { SiteCards } from './SiteCards'

export type Page = 'write' | 'detail' | 'addons' | 'author' | 'about'

const icons: Record<string, string> = {
  write: '✎',
  detail: '📄',
  addons: '🎁',
  author: '✍',
  about: '★',
}

export function Sidebar({
  page,
  onPage,
  onAi,
  onLibrary,
  aiLabel,
  projectCount,
  project,
  onNew,
}: {
  page: Page
  onPage: (p: Page) => void
  onAi: () => void
  onLibrary: () => void
  aiLabel: string
  projectCount: number
  project: BookProject
  onNew: () => void
}) {
  const totalChars = project.chapters.reduce((sum, c) => sum + c.words, 0)

  const navItem = (key: Page, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => onPage(key)}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition ${
        page === key ? 'bg-paper-warm font-semibold text-ink' : 'text-ink-soft hover:bg-paper'
      }`}
    >
      <span className="w-4 text-center text-[13px] text-ink-mute">{icons[key]}</span>
      {label}
    </button>
  )

  return (
    <div className="flex h-full flex-col bg-paper">
      <div className="flex items-center gap-2 px-5 pb-2 pt-5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-crimson font-serif text-[15px] font-bold text-white shadow-sm">김</span>
        <span className="font-serif text-[17px] font-bold tracking-tight text-ink">김작가 AI</span>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-1 pt-4 text-[11px] font-semibold tracking-wide text-ink-mute">전자책 만들기</p>
        <nav className="space-y-0.5">
          {navItem('write', '새 책 만들기')}
          {navItem('detail', '상세페이지')}
          {navItem('addons', '추가 상품')}
        </nav>
        <p className="px-3 pb-1 pt-4 text-[11px] font-semibold tracking-wide text-ink-mute">나</p>
        <nav className="space-y-0.5">
          {navItem('author', '내 저자 프로필')}
          {navItem('about', '만든 이')}
        </nav>

        <button
          type="button"
          onClick={onNew}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-line px-3 py-2 text-[12.5px] font-semibold text-ink-mute hover:border-crimson/40 hover:text-crimson"
        >
          + 새 책 시작하기
        </button>

        <div className="mt-6 rounded-2xl border border-ink-line bg-white/70 p-4">
          <p className="mb-3 text-[12px] font-semibold text-ink-soft">내 작업 현황</p>
          <dl className="space-y-1.5 text-[12.5px]">
            <div className="flex items-center justify-between">
              <dt className="text-ink-mute">저장된 책</dt>
              <dd className="font-semibold text-ink">{projectCount}권</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-mute">완성된 장</dt>
              <dd className="font-semibold text-ink">
                {project.chapters.filter((c) => c.body.trim()).length}/{project.chapters.length || 0}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-mute">쓴 글자</dt>
              <dd className="font-semibold text-ink">{totalChars.toLocaleString('ko-KR')}자</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={onLibrary}
            className="mt-3 w-full rounded-lg bg-paper-warm px-3 py-2 text-[12px] font-semibold text-ink-soft hover:bg-[#ece7de]"
          >
            내 책 목록 열기
          </button>
        </div>

        <button
          type="button"
          onClick={onAi}
          className="mt-4 w-full rounded-2xl bg-navy px-4 py-4 text-left text-white transition hover:bg-[#16233a]"
        >
          <span className="mb-1 block text-[11px] font-semibold text-white/60">AI 연결 설정</span>
          <span className="block text-[13.5px] font-semibold leading-snug">{aiLabel}</span>
          <span className="mt-2 block text-[11.5px] text-white/70">시범 모드 · 내 API 키</span>
        </button>

        <div className="mt-5">
          <p className="px-1 pb-2 text-[11px] font-semibold tracking-wide text-ink-mute">함께 보면 좋은 사이트</p>
          <SiteCards small sites={recommendedSites(groupOf(project.fieldId), project.fieldId).filter((s) => s.id !== SELF_SITE).slice(0, 2)} />
          <button type="button" onClick={() => onPage('about')} className="mt-2 px-1 text-[11.5px] font-semibold text-ink-mute underline hover:text-ink">
            모든 사이트 보기
          </button>
        </div>
      </div>

      <div className="border-t border-ink-line px-3 py-3">
        <p className="px-3 text-[11px] leading-relaxed text-ink-mute">
          만든 원고는 이 브라우저에만 저장됩니다.
          <br />
          제작: 김종엽 변호사
        </p>
      </div>
    </div>
  )
}
