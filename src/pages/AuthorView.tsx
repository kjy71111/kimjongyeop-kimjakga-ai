import { useState } from 'react'
import { Badge } from '../components/ui'
import { useStore } from '../store'
import { effectiveAuthor, newAuthor, overriddenKeys, toList, TONE_LABEL } from '../lib/authors'
import type { AuthorOverride, AuthorProfile } from '../types'

const FIELDS: { key: keyof AuthorOverride; label: string; hint: string; multi?: boolean; list?: boolean }[] = [
  { key: 'name', label: '저자 이름', hint: '표지·판권면에 쓰는 이름' },
  { key: 'readers', label: '독자층', hint: '예: 처음 소송을 겪는 30~50대 직장인' },
  { key: 'career', label: '경력', hint: '예: 변호사 15년, 민사·가사 사건 다수', multi: true },
  { key: 'expertise', label: '전문 분야', hint: '예: 민사소송, 가사, 법률문서 작성, AI 활용' },
  { key: 'bookPurpose', label: '책의 목적', hint: '예: 혼자서도 내용증명을 쓸 수 있게 돕는 것', multi: true },
  { key: 'toneNote', label: '어조 메모', hint: '예: 단정하되 차갑지 않게, 비유는 생활 장면으로' },
  { key: 'signatureSentences', label: '대표 문장 (3개 이상, 한 줄에 하나)', hint: '내가 실제로 쓴 문장. AI가 문장 길이·어미·리듬을 맞춥니다', multi: true, list: true },
  { key: 'favoritePhrases', label: '즐겨 쓰는 표현 (한 줄에 하나)', hint: '예: 정리하면, 한 번 더 확인해 보면', multi: true, list: true },
  { key: 'avoidPhrases', label: '피해야 할 표현 (한 줄에 하나)', hint: '예: 혁신적인, ~하는 것이 중요합니다, 결론적으로', multi: true, list: true },
]

/** 목록 칸은 편집 중에는 문자열로 들고 있다가 저장할 때 목록으로 바꾼다. */
type Draft = Record<string, string>

function toDraft(a: Partial<AuthorProfile> | AuthorOverride): Draft {
  const d: Draft = {}
  for (const f of FIELDS) {
    const v = (a as Record<string, unknown>)[f.key]
    d[f.key] = Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : ''
  }
  d.tone = (a as AuthorProfile).tone ?? ''
  return d
}

function fromDraft(d: Draft): AuthorOverride {
  const out: Record<string, unknown> = {}
  for (const f of FIELDS) out[f.key] = f.list ? toList(d[f.key] ?? '') : (d[f.key] ?? '')
  if (d.tone) out.tone = d.tone
  return out as AuthorOverride
}

export function AuthorView() {
  const { project: p, patch, authors, saveAuthor, deleteAuthor, toast } = useStore()
  const [editId, setEditId] = useState<string | null>(p.authorId ?? authors[0]?.id ?? null)
  const editing = authors.find((a) => a.id === editId) ?? null
  const [draft, setDraft] = useState<Draft>(() => toDraft(editing ?? newAuthor()))
  const [overDraft, setOverDraft] = useState<Draft>(() => toDraft(p.authorOverride))

  /** 다른 프로필을 고르면 편집 칸을 그 프로필 값으로 바꾼다. (책이 바뀌면 App이 key로 화면을 새로 그린다) */
  function selectAuthor(a: AuthorProfile | null) {
    setEditId(a?.id ?? null)
    setDraft(toDraft(a ?? newAuthor()))
  }

  const sentences = toList(draft.signatureSentences ?? '')
  const eff = effectiveAuthor(p, authors)
  const overKeys = overriddenKeys(p.authorOverride)

  function save() {
    const base = editing ?? newAuthor()
    const merged = { ...base, ...fromDraft(draft), tone: (draft.tone || 'expert') as AuthorProfile['tone'] } as AuthorProfile
    saveAuthor(merged)
    setEditId(merged.id)
    if (!p.authorId) patch({ authorId: merged.id })
    toast(sentences.length < 3 ? '저장했어요. 대표 문장을 3개 이상 넣으면 말투가 더 닮아요.' : '저자 프로필을 저장했어요.')
  }

  function create() {
    const a = newAuthor('')
    saveAuthor(a)
    selectAuthor(a)
  }

  function saveOverride() {
    patch({ authorOverride: fromDraft(overDraft) })
    toast('이 책에만 적용할 설정을 저장했어요.')
  }

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <h1 className="h1">내 저자 프로필</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
        한 번 적어 두면 모든 책에서 재사용해요. Claude·Gemini·ChatGPT 어느 것을 써도 이 프로필이 항상 함께 전달돼, ‘내가 쓴 책’처럼 읽히게 합니다.
      </p>

      {/* 프로필 고르기 */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {authors.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => selectAuthor(a)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${editId === a.id ? 'border-navy bg-navy text-paper' : 'border-ink-line bg-paper-card text-ink-soft'}`}
          >
            {a.name || '이름 없는 프로필'}
            {p.authorId === a.id && ' · 이 책'}
          </button>
        ))}
        <button type="button" onClick={create} className="rounded-full border border-dashed border-ink-line px-3 py-1.5 text-[12.5px] font-semibold text-ink-mute hover:text-gold">
          + 새 프로필
        </button>
      </div>

      {/* 공용 프로필 편집 */}
      <section className="mt-4 rounded-2xl border border-ink-line bg-paper-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2 text-[16px]">공용 프로필 {editing ? '' : '(새로 만들기)'}</h2>
          <Badge tone={sentences.length >= 3 ? 'green' : 'gold'}>대표 문장 {sentences.length}/3</Badge>
        </div>

        <label className="mt-4 block text-[12.5px] font-semibold text-ink-soft">기본 어조</label>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
          {(Object.keys(TONE_LABEL) as AuthorProfile['tone'][]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDraft({ ...draft, tone: t })}
              className={`rounded-xl border px-3 py-2 text-left text-[12.5px] ${(draft.tone || 'expert') === t ? 'border-gold bg-gold-tint/50 font-semibold text-ink' : 'border-ink-line text-ink-soft'}`}
            >
              {TONE_LABEL[t]}
            </button>
          ))}
        </div>

        {FIELDS.map((f) => (
          <div key={f.key} className="mt-4">
            <label className="block text-[12.5px] font-semibold text-ink-soft" htmlFor={'au-' + f.key}>
              {f.label}
            </label>
            {f.multi ? (
              <textarea id={'au-' + f.key} className="field mt-1.5 min-h-[84px] resize-y leading-relaxed" placeholder={f.hint} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
            ) : (
              <input id={'au-' + f.key} className="field mt-1.5" placeholder={f.hint} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
            )}
          </div>
        ))}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" onClick={save}>
            프로필 저장
          </button>
          {editing && p.authorId !== editing.id && (
            <button type="button" className="btn-ghost" onClick={() => patch({ authorId: editing.id })}>
              이 책에 이 프로필 쓰기
            </button>
          )}
          {editing && (
            <button
              type="button"
              className="ml-auto text-[12px] text-ink-mute underline hover:text-gold"
              onClick={() => {
                if (!window.confirm(`‘${editing.name || '이름 없는 프로필'}’ 프로필을 지울까요? 이 프로필을 쓰던 책은 프로필 없이 남습니다.`)) return
                deleteAuthor(editing.id)
                if (p.authorId === editing.id) patch({ authorId: null })
                selectAuthor(null)
              }}
            >
              프로필 삭제
            </button>
          )}
        </div>
      </section>

      {/* 책별 예외 */}
      <section className="mt-5 rounded-2xl border border-ink-line bg-paper-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2 text-[16px]">이 책에만 다르게 (책별 예외 설정)</h2>
          {overKeys.length > 0 ? <Badge tone="navy">{overKeys.length}개 칸 덮어씀</Badge> : <Badge tone="gray">모두 공용 값</Badge>}
        </div>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-mute">
          지금 책 <b className="text-ink-soft">{p.title || '제목 없는 책'}</b>에만 적용돼요. 비워 둔 칸은 공용 프로필 값을 따릅니다.
        </p>
        {!p.authorId ? (
          <p className="mt-3 rounded-xl bg-paper-warm px-4 py-3 text-[12.5px] text-ink-mute">먼저 위에서 이 책에 쓸 공용 프로필을 정해 주세요.</p>
        ) : (
          <details className="mt-3">
            <summary className="cursor-pointer text-[12.5px] font-semibold text-gold">예외 칸 열기</summary>
            <label className="mt-3 block text-[12.5px] font-semibold text-ink-soft">어조</label>
            <select className="field mt-1.5" value={overDraft.tone ?? ''} onChange={(e) => setOverDraft({ ...overDraft, tone: e.target.value })}>
              <option value="">공용 값 따름</option>
              {(Object.keys(TONE_LABEL) as AuthorProfile['tone'][]).map((t) => (
                <option key={t} value={t}>
                  {TONE_LABEL[t]}
                </option>
              ))}
            </select>
            {FIELDS.map((f) => {
              const baseVal = eff ? (eff as unknown as Record<string, unknown>)[f.key] : ''
              const ph = Array.isArray(baseVal) ? baseVal.join(' / ') : String(baseVal ?? '')
              return (
                <div key={f.key} className="mt-3">
                  <label className="block text-[12px] font-semibold text-ink-soft">{f.label}</label>
                  {f.multi ? (
                    <textarea className="field mt-1 min-h-[64px] resize-y" placeholder={ph ? `공용: ${ph}` : '공용 값 따름'} value={overDraft[f.key] ?? ''} onChange={(e) => setOverDraft({ ...overDraft, [f.key]: e.target.value })} />
                  ) : (
                    <input className="field mt-1" placeholder={ph ? `공용: ${ph}` : '공용 값 따름'} value={overDraft[f.key] ?? ''} onChange={(e) => setOverDraft({ ...overDraft, [f.key]: e.target.value })} />
                  )}
                </div>
              )
            })}
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn-primary" onClick={saveOverride}>
                이 책 예외 저장
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setOverDraft(toDraft({}))
                  patch({ authorOverride: {} })
                }}
              >
                예외 모두 지우기
              </button>
            </div>
          </details>
        )}
      </section>

      {eff && (
        <p className="mt-4 text-[12px] leading-relaxed text-ink-mute">
          지금 이 책에 적용되는 저자: <b className="text-ink-soft">{eff.name || '이름 없음'}</b> · {TONE_LABEL[eff.tone]} · 대표 문장 {eff.signatureSentences.length}개
        </p>
      )}
    </div>
  )
}

