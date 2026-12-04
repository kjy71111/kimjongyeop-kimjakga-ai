import { useState } from 'react'
import { Modal, Spin, Badge } from './ui'
import { defaultAi } from '../store'
import { aiTest, isAiReady } from '../engine/ai'
import { WEB_TARGETS } from '../lib/webAssist'
import type { AiProvider, AiSettings, AiWebTarget, BookProject } from '../types'
import { STEP_NAMES } from './StepPanel'

const PROVIDERS: { id: AiProvider; label: string; hint: string; url: string }[] = [
  { id: 'demo', label: '기본 엔진', hint: 'API 키 없이 바로 사용', url: '' },
  { id: 'web', label: '구독 웹 연동', hint: 'Claude·ChatGPT·Gemini 구독', url: '' },
  { id: 'gemini', label: 'Gemini', hint: 'Google AI Studio 키', url: 'aistudio.google.com' },
  { id: 'anthropic', label: 'Claude', hint: 'console.anthropic.com 키', url: 'console.anthropic.com' },
  { id: 'openai', label: 'OpenAI', hint: 'platform.openai.com 키', url: 'platform.openai.com' },
]

const WEB_SERVICES: { id: AiWebTarget; label: string; note: string; url: string }[] = WEB_TARGETS.map((t) => ({
  id: t.id,
  label: t.label,
  note: t.note,
  url: t.url.replace(/^https:\/\//, '').replace(/\/$/, ''),
}))

export function AiModal({ open, onClose, ai, setAi }: { open: boolean; onClose: () => void; ai: AiSettings; setAi: (a: AiSettings) => void }) {
  const [draft, setDraft] = useState<AiSettings>(ai)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<string>('')

  const set = (d: Partial<AiSettings>) => setDraft((prev) => ({ ...prev, ...d }))

  async function test() {
    setTesting(true)
    setResult('')
    try {
      const msg = await aiTest(draft)
      setResult(`연결 성공 — “${msg}”`)
    } catch (e) {
      setResult(e instanceof Error ? e.message : '연결하지 못했어요.')
    } finally {
      setTesting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI 연결 설정"
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-quiet flex-1 py-2.5 text-[13px]"
            onClick={() => {
              setDraft(defaultAi())
              setAi(defaultAi())
              setResult('기본 엔진으로 돌아갔어요.')
            }}
          >
            기본 엔진으로
          </button>
          <button
            type="button"
            className="btn-primary flex-1 py-2.5 text-[13px]"
            onClick={() => {
              setAi(draft)
              onClose()
            }}
          >
            저장
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-ink-line bg-paper-card p-1.5 sm:grid-cols-5">
        {PROVIDERS.map((p) => {
          const active = draft.provider === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => set({ provider: p.id })}
              className={`rounded-lg px-1 py-2 text-[12px] font-semibold transition ${active ? 'bg-paper-warm text-ink shadow-sm' : 'text-ink-mute hover:bg-paper'}`}
            >
              {p.label}
            </button>
          )
        })}
      </div>

      {draft.provider === 'web' && (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl bg-paper-warm px-4 py-3 text-[12.5px] leading-relaxed text-ink-soft">
            이미 쓰고 있는 <b className="text-ink">월 구독(Claude·ChatGPT·Gemini)</b>의 웹 화면을 그대로 씁니다. API 키가 필요 없고, 따로 쓰는 만큼 요금이 나가지 않아요.
            <br />
            <span className="text-ink-mute">
              대신 단계마다 ① 프롬프트 복사 → ② AI 웹에서 답 받기 → ③ 답변 붙여넣기로 진행합니다. 앱이 지금 단계의 지시문(저자 프로필·법률 규칙·첨부 자료·앞 단계 문맥)을 모두 조립해 드려요.
            </span>
          </div>
          <div>
            <p className="label">쓰는 서비스</p>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-ink-line bg-paper-card p-1.5">
              {WEB_SERVICES.map((w) => {
                const active = draft.webTarget === w.id
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => set({ webTarget: w.id })}
                    className={`rounded-lg px-1 py-2 text-center transition ${active ? 'bg-gold-soft ring-1 ring-gold/30' : 'hover:bg-paper'}`}
                  >
                    <span className={`block text-[12.5px] font-bold ${active ? 'text-gold-deep' : 'text-ink-soft'}`}>{w.label}</span>
                    <span className="mt-0.5 block text-[10.5px] leading-tight text-ink-mute">{w.note}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-mute">
              로그인 주소: {WEB_SERVICES.find((w) => w.id === draft.webTarget)?.url}
            </p>
          </div>
          <p className="rounded-lg bg-paper px-3 py-2 text-[11.5px] leading-relaxed text-ink-mute">
            어느 서비스를 골라도 앱이 드리는 지시문과 결과 처리 방식은 같습니다. 품질이 가장 좋은 것으로 고르시면 돼요. (긴 원고는 Claude·Gemini 쪽이 안정적입니다)
          </p>
        </div>
      )}

      {draft.provider === 'demo' && (
        <div className="mt-4 rounded-xl bg-paper-warm px-4 py-4 text-[12.5px] leading-relaxed text-ink-soft">
          기본 엔진은 분야별로 정리된 문장 엔진으로 목차·원고·상세페이지를 만들어요. 키 없이 8단계를 끝까지 써 볼 수 있습니다.
          <br />
          <span className="text-ink-mute">실제 판매용 원고는 내 API 키를 연결하면 훨씬 자연스럽게 나옵니다.</span>
        </div>
      )}

      {draft.provider === 'gemini' && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="gkey">
              Gemini API 키
            </label>
            <input
              id="gkey"
              type="password"
              className="field"
              placeholder="AIza..."
              value={draft.geminiKey}
              onChange={(e) => set({ geminiKey: e.target.value })}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="gmodel">
              모델
            </label>
            <input id="gmodel" className="field" value={draft.geminiModel} onChange={(e) => set({ geminiModel: e.target.value })} />
            <p className="mt-1 text-[11.5px] text-ink-mute">예: gemini-2.5-flash (빠름) · gemini-2.5-pro (품질)</p>
          </div>
        </div>
      )}

      {draft.provider === 'anthropic' && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="akey">
              Anthropic API 키
            </label>
            <input
              id="akey"
              type="password"
              className="field"
              placeholder="sk-ant-..."
              value={draft.anthropicKey}
              onChange={(e) => set({ anthropicKey: e.target.value })}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="amodel">
              모델
            </label>
            <input id="amodel" className="field" value={draft.anthropicModel} onChange={(e) => set({ anthropicModel: e.target.value })} />
            <p className="mt-1 text-[11.5px] text-ink-mute">브라우저에서 직접 호출하므로 계정에 CORS 허용(브라우저 직접 호출)이 필요해요.</p>
          </div>
        </div>
      )}

      {draft.provider === 'openai' && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="okey">
              OpenAI API 키
            </label>
            <input
              id="okey"
              type="password"
              className="field"
              placeholder="sk-..."
              value={draft.openaiKey}
              onChange={(e) => set({ openaiKey: e.target.value })}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor="omodel">
              모델
            </label>
            <input id="omodel" className="field" value={draft.openaiModel} onChange={(e) => set({ openaiModel: e.target.value })} />
            <p className="mt-1 text-[11.5px] text-ink-mute">예: gpt-4o-mini · gpt-4.1</p>
          </div>
        </div>
      )}

      {draft.provider !== 'demo' && draft.provider !== 'web' && (
        <div className="mt-4 flex items-center gap-2">
          <button type="button" className="btn-ghost py-2 text-[12.5px]" onClick={test} disabled={testing || !isAiReady(draft)}>
            {testing ? <Spin className="h-3.5 w-3.5" /> : null}
            연결 테스트
          </button>
          {result && <p className="text-[11.5px] leading-snug text-ink-soft">{result}</p>}
        </div>
      )}

      {draft.provider !== 'demo' && draft.provider !== 'web' && (
        <div className="mt-5">
          <p className="mb-2 text-[12.5px] font-semibold text-ink-soft">키 보관 방법</p>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-ink-line bg-paper-card p-1.5">
            {[
              { id: 'local' as const, label: '이 브라우저에 저장', desc: '다음에 열어도 그대로' },
              { id: 'session' as const, label: '이번 세션만', desc: '탭을 닫으면 지워져요' },
            ].map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => set({ keyStorage: o.id })}
                className={`rounded-lg px-2 py-2 text-center transition ${draft.keyStorage === o.id ? 'bg-gold-soft ring-1 ring-gold/30' : 'hover:bg-paper'}`}
              >
                <span className={`block text-[12.5px] font-bold ${draft.keyStorage === o.id ? 'text-gold-deep' : 'text-ink-soft'}`}>{o.label}</span>
                <span className="mt-0.5 block text-[10.5px] text-ink-mute">{o.desc}</span>
              </button>
            ))}
          </div>
          {draft.keyStorage === 'local' ? (
            <p className="mt-2 rounded-lg border border-[#f0e2c4] bg-[#fbf3e2] px-3 py-2 text-[11.5px] leading-relaxed text-[#8a6520]">
              <b>주의:</b> 키는 암호화 없이 <b>평문</b>으로 이 브라우저(localStorage)에 저장돼요. 이 PC를 쓰는 다른 사람이나 브라우저 확장 프로그램이 읽을 수 있으니, 공용 PC에서는 ‘이번 세션만’을 고르세요.
            </p>
          ) : (
            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">키는 이 탭이 열려 있는 동안만 보관하고(sessionStorage), 탭이나 브라우저를 닫으면 지워져요. 다음에는 다시 넣어야 해요.</p>
          )}
        </div>
      )}

      <div className="mt-5 rounded-xl border border-ink-line bg-paper px-4 py-3 text-[11.5px] leading-relaxed text-ink-mute">
        <Badge tone="gray">보안</Badge>{' '}
        {draft.provider === 'web'
          ? '이 모드에서는 키도, 원고도 저희 서버로 보내지 않아요. 프롬프트와 답변은 브라우저와 구독 중인 AI 웹 사이에서만 오갑니다.'
          : '키는 저희 서버로 보내지 않아요. 원고 생성 요청은 브라우저에서 해당 AI 서비스(Google·Anthropic·OpenAI)로 바로 전송됩니다.'}
      </div>
    </Modal>
  )
}

export function LibraryModal({
  open,
  onClose,
  projects,
  currentId,
  onOpen,
  onDelete,
  onNew,
}: {
  open: boolean
  onClose: () => void
  projects: BookProject[]
  currentId: string
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onNew: () => void
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="내 책 목록"
      footer={
        <button
          type="button"
          className="btn-primary w-full py-2.5 text-[13px]"
          onClick={() => {
            onNew()
            onClose()
          }}
        >
          새 책 만들기
        </button>
      }
    >
      {projects.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-ink-mute">아직 저장된 책이 없어요. 첫 책을 만들어 보세요.</p>
      ) : (
        <ul className="space-y-2">
          {projects.map((p) => {
            const chars = p.chapters.reduce((s, c) => s + c.words, 0)
            const isCurrent = p.id === currentId
            return (
              <li key={p.id} className={`rounded-xl border px-4 py-3 ${isCurrent ? 'border-gold/40 bg-gold-tint/40' : 'border-ink-line bg-paper-card'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-ink">{p.title || p.cover.title || '제목 없는 책'}</p>
                    <p className="mt-0.5 text-[11.5px] text-ink-mute">
                      {STEP_NAMES[(p.step || 1) - 1]} 단계 · {p.chapters.length}장 · {chars.toLocaleString('ko-KR')}자 · {new Date(p.updatedAt).toLocaleDateString('ko-KR')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      className="rounded-lg bg-paper-warm px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft"
                      onClick={() => {
                        onOpen(p.id)
                        onClose()
                      }}
                    >
                      열기
                    </button>
                    {confirmId === p.id ? (
                      <button
                        type="button"
                        className="rounded-lg bg-gold px-2.5 py-1 text-[11.5px] font-semibold text-white"
                        onClick={() => {
                          onDelete(p.id)
                          setConfirmId(null)
                        }}
                      >
                        삭제 확인
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rounded-lg px-2 py-1 text-[11.5px] text-ink-mute hover:text-gold"
                        onClick={() => setConfirmId(p.id)}
                      >
                        삭제
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
