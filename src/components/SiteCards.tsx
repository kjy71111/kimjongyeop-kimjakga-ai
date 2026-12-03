import { SELF_SITE, type Site } from '../data/links'

/** 연계 사이트 카드. 다른 사이트는 새 탭(noopener noreferrer), 이 앱 자신은 '지금 보고 있는 앱'으로 표시만 한다. */
export function SiteCard({ site, small = false }: { site: Site; small?: boolean }) {
  const self = site.id === SELF_SITE
  const inner = (
    <>
      <span className={`${small ? 'text-[18px]' : 'text-[24px]'} leading-none`}>{site.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className={`block font-bold text-ink ${small ? 'text-[12.5px]' : 'text-[14px]'}`}>
          {site.name}
          {self && <span className="ml-1.5 rounded bg-leaf/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-leaf">지금 보고 있는 앱</span>}
        </span>
        <span className={`mt-0.5 block leading-relaxed text-ink-mute ${small ? 'text-[11px]' : 'text-[12.5px]'}`}>{site.desc}</span>
      </span>
      {!self && <span className="shrink-0 text-[12px] text-ink-mute" aria-hidden>↗</span>}
    </>
  )
  const cls = `flex items-start gap-3 rounded-xl border border-ink-line bg-white ${small ? 'px-3 py-2.5' : 'px-4 py-3.5'}`
  if (self) return <div className={cls}>{inner}</div>
  return (
    <a href={site.url} target="_blank" rel="noopener noreferrer" className={`${cls} transition hover:border-ink-mute/40 hover:bg-paper`} aria-label={`${site.name} (새 탭에서 열림)`}>
      {inner}
    </a>
  )
}

export function SiteCards({ sites, small = false, className = '' }: { sites: Site[]; small?: boolean; className?: string }) {
  return (
    <div className={`grid gap-2 ${small ? '' : 'sm:grid-cols-2'} ${className}`}>
      {sites.map((s) => (
        <SiteCard key={s.id} site={s} small={small} />
      ))}
    </div>
  )
}
