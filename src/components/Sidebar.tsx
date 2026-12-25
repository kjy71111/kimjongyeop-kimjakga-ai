import type { BookProject } from '../types'
import { groupOf } from '../data/fields'
import { SELF_SITE, recommendedSites } from '../data/links'
import { SiteCards } from './SiteCards'
import { Emblem } from './Motif'
import { useSession } from '../session'

export type Page = 'write' | 'detail' | 'addons' | 'author' | 'about'

const icons: Record<string, string> = {
  write: '✎',
  detail: '❖',
  addons: '◆',
  author: '✒',
  about: '✦',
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
  const { session, end } = useSession()

  const navItem = (key: Page, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => onPage(key)}
      aria-current={page === key ? 'page' : undefined}
      className={`relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[14px] transition ${
        page === key ? 'bg-white/[0.07] font-semibold text-paper' : 'text-paper/70 hover:bg-white/[0.04] hover:text-paper'
      }`}
    >
      {page === key && <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-gold-line" aria-hidden />}
      <span className="w-4 text-center text-[12px] text-gold-line">{icons[key]}</span>
      {label}
    </button>
  )

  const section = (t: string) => <p className="px-3 pb-1.5 pt-5 text-[10.5px] font-semibold tracking-[0.16em] text-gold-line/80">{t}</p>

  return (
    <div className="flex h-full flex-col bg-navy text-paper">
      <div className="px-5 pb-4 pt-6">
        <div className="flex items-center gap-2.5">
          <Emblem size={34} />
          <span>
            <span className="block font-serif text-[17px] font-bold leading-tight tracking-tight">김작가 AI</span>
            <span className="block text-[10.5px] tracking-[0.12em] text-gold-line">전자책 집필실</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-md border border-gold-line px-3 py-2.5 text-[13px] font-semibold text-gold-line transition hover:bg-gold-line hover:text-navy"
        >
          + 새 원고 펼치기
        </button>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto border-t border-white/10 px-3 pb-4">
        {section('집필')}
        <nav className="space-y-0.5">
          {navItem('write', '집필실')}
          {navItem('detail', '판매 페이지')}
          {navItem('addons', '실습 자료')}
        </nav>
        {section('저자')}
        <nav className="space-y-0.5">
          {navItem('author', '내 저자 프로필')}
          {navItem('about', '만든 이')}
        </nav>
        {section('도움말')}
        <a
          href="/guide.html"
          target="_blank"
          rel="noopener"
          className="relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[14px] text-paper/70 transition hover:bg-white/[0.04] hover:text-paper"
        >
          <span className="w-4 text-center text-[12px] text-gold-line">?</span>
          사용설명서
        </a>

        <div className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <p className="mb-3 font-serif text-[13px] font-bold text-paper">원고 현황</p>
          <dl className="space-y-1.5 text-[12.5px]">
            <div className="flex items-center justify-between">
              <dt className="text-paper/60">보관한 원고</dt>
              <dd className="font-semibold text-paper">{projectCount}권</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-paper/60">채운 장</dt>
              <dd className="font-semibold text-paper">
                {project.chapters.filter((c) => c.body.trim()).length}/{project.chapters.length || 0}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-paper/60">글자 수</dt>
              <dd className="font-semibold text-paper">{totalChars.toLocaleString('ko-KR')}자</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={onLibrary}
            className="mt-3 w-full rounded-md border border-white/15 px-3 py-2 text-[12px] font-semibold text-paper/85 transition hover:border-gold-line hover:text-gold-line"
          >
            원고 서가 열기
          </button>
        </div>

        <button
          type="button"
          onClick={onAi}
          className="mt-3 w-full rounded-lg border border-gold-line/60 px-4 py-3.5 text-left transition hover:border-gold-line hover:bg-white/[0.04]"
        >
          <span className="mb-1 block text-[10.5px] font-semibold tracking-[0.12em] text-gold-line">AI 연결</span>
          <span className="block text-[13.5px] font-semibold leading-snug text-paper">{aiLabel}</span>
          <span className="mt-1.5 block text-[11.5px] text-paper/60">기본 엔진 또는 내 API 키</span>
        </button>

        <div className="mt-6">
          <p className="px-1 pb-2 text-[10.5px] font-semibold tracking-[0.16em] text-gold-line/80">함께 보면 좋은 사이트</p>
          <SiteCards small sites={recommendedSites(groupOf(project.fieldId), project.fieldId).filter((s) => s.id !== SELF_SITE).slice(0, 2)} />
          <button type="button" onClick={() => onPage('about')} className="mt-2 px-1 text-[11.5px] font-semibold text-paper/70 underline decoration-gold-line/60 underline-offset-2 hover:text-gold-line">
            모든 사이트 보기
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 px-5 py-3.5">
        <p className="text-[11px] leading-relaxed text-paper/55">
          원고는 이 브라우저에만 저장됩니다.
          <br />
          제작 · 김종엽 변호사
        </p>
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[10.5px] text-paper/55">
          <span>
            {session.code === '__OWNER__' ? (
              <b className="tracking-[0.06em] text-gold-line">변호사님 전용</b>
            ) : (
              <>
                전용 코드 <b className="tracking-[0.06em] text-gold-line">{session.code}</b>
              </>
            )}
            <span className="ml-1">{session.expires > 0 ? `${new Date(session.expires).toLocaleDateString('ko-KR')}까지` : '기간 무제한'}</span>
          </span>
          <button type="button" onClick={() => void end()} className="shrink-0 underline decoration-paper/30 underline-offset-2 hover:text-gold-line">
            로그아웃
          </button>
        </div>
      </div>
    </div>
  )
}
