import { SITES } from '../data/links'
import { SiteCards } from '../components/SiteCards'

/** 사이드바 '만든 이' — 제작자 소개와 연계 사이트 8곳 */
export function AboutView() {
  return (
    <div className="mx-auto w-full max-w-[720px]">
      <p className="text-[12px] font-semibold text-ink-mute">만든 이</p>
      <h1 className="h1 mt-1">김종엽 변호사가 만든 도구들</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        김작가 AI는 변호사 김종엽이 만든 전자책 생성기입니다. 법률·AI·투자 공부를 돕는 다른 사이트도 함께 운영하고 있어요. 카드를 누르면 새 탭에서 열려요.
      </p>
      <SiteCards sites={SITES} className="mt-6" />
      <p className="mt-6 text-[11.5px] leading-relaxed text-ink-mute">
        완성 파일 끝의 ‘참고 자료·더 배우기’에는 책 분야에 맞는 사이트 몇 곳만 들어가요. 7단계 ‘본문 디자인’에서 끌 수 있어요.
      </p>
    </div>
  )
}
