import { useMemo } from 'react'
import { Badge } from './ui'
import { useStore } from '../store'
import { chapterLabel } from '../lib/export'
import { collectCitations, findRealNameHints, markCitations, needsLegalNotice } from '../lib/legal'
import { getField } from '../data/fields'
import { site } from '../data/links'
import { countChars } from '../lib/text'

/**
 * 법률 인용 점검: 찾아낸 판례·조문 목록, [근거 확인 필요] 표시가 빠진 곳, 실명으로 보이는 표현 경고,
 * 서면 마스킹 안내. 법률 분야 책이거나 본문에 인용이 있을 때만 보인다.
 */
export function LegalCheck({ compact = false }: { compact?: boolean }) {
  const { project: p, patch, toast } = useStore()
  const legal = !!getField(p.fieldId).legal
  const show = needsLegalNotice(p)
  const cites = useMemo(() => collectCitations(p), [p])
  const names = useMemo(() => findRealNameHints(p), [p])
  const unmarked = useMemo(() => p.chapters.filter((c) => c.body && markCitations(c.body) !== c.body).length, [p.chapters])

  if (!show) return null
  const masking = site('masking')

  function markAll() {
    patch((prev) => ({
      chapters: prev.chapters.map((c) => {
        const body = markCitations(c.body)
        return body === c.body ? c : { ...c, body, words: countChars(body) }
      }),
    }))
    toast('빠진 [근거 확인 필요] 표시를 모두 붙였어요.')
  }

  return (
    <section className="mt-6 rounded-2xl border border-ink-line bg-paper-card p-5" data-testid="legal-check">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2 text-[16px]">법률 인용 점검</h2>
        <Badge tone={unmarked ? 'red' : 'green'}>{unmarked ? `표시 빠진 장 ${unmarked}개` : '모든 인용에 표시됨'}</Badge>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute">
        본문의 판례번호·조문을 찾아 <b className="text-ink-soft">[근거 확인 필요]</b>를 붙이고, 완성 파일 앞에는 ‘AI 초안·법률 자문 아님·인용 직접 확인’ 고지를, 끝에는 사실 확인 체크리스트를 넣어요.
      </p>
      {unmarked > 0 && (
        <button type="button" className="btn-primary mt-3" onClick={markAll}>
          빠진 표시 모두 붙이기
        </button>
      )}

      <div className="mt-4">
        <p className="text-[12.5px] font-bold text-ink-soft">찾은 인용 {cites.length}건</p>
        {cites.length === 0 ? (
          <p className="mt-1 text-[12px] text-ink-mute">아직 판례번호나 조문 인용이 없어요.</p>
        ) : (
          <ul className={`mt-1.5 space-y-1 text-[12px] leading-relaxed text-ink-mute ${compact ? 'max-h-40 overflow-y-auto pr-1' : ''}`}>
            {cites.map((c, i) => (
              <li key={i}>
                · <b className="text-ink-soft">{chapterLabel(p, c.chapterIndex)}</b> <Badge tone={c.kind === 'case' ? 'navy' : 'gold'}>{c.kind === 'case' ? '판례' : '조문'}</Badge> {c.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4">
        <p className="text-[12.5px] font-bold text-ink-soft">실명으로 보이는 표현 {names.length}개</p>
        {names.length === 0 ? (
          <p className="mt-1 text-[12px] text-ink-mute">찾지 못했어요. 그래도 사례 인물이 모두 가명인지 한 번 더 확인해 주세요.</p>
        ) : (
          <>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-[#8a6520]">
              {names.map((n, i) => (
                <li key={i}>
                  · <b>{chapterLabel(p, n.chapterIndex)}</b> “{n.name}” — …{n.snippet}…
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11.5px] text-ink-mute">자동으로 지우지 않아요. 실제 인물이면 A씨·B씨 같은 가명으로 바꿔 주세요(틀린 경고일 수도 있어요).</p>
          </>
        )}
      </div>

      {legal && (
        <a
          href={masking.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex items-start gap-3 rounded-xl border border-ink-line bg-paper px-4 py-3 transition hover:bg-paper-warm"
        >
          <span className="text-[22px] leading-none">{masking.emoji}</span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold text-ink">실제 서면을 사례로 쓰려면 먼저 마스킹하세요</span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-mute">
              {masking.name}에서 실명·주민번호·사건번호를 가린 뒤 원고에 옮기면 안전해요. (새 탭에서 열려요)
            </span>
          </span>
        </a>
      )}
    </section>
  )
}
