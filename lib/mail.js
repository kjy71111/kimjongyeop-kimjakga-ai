// 메일 발송(Resend). 실패해도 예외를 밖으로 내보내지 않고 결과만 돌려준다.
//  RESEND_API_KEY  : 없으면 보내지 않는다(결과 'off').
//  APPLY_MAIL_FROM : 보내는 사람(기본 김작가 AI <no-reply@kimsabustudy.com>)
//  APPLY_REPLY_TO  : 받은 사람이 '답장'을 누를 때 갈 주소(선택). 없으면 넣지 않는다.

export const GATE_URL = 'https://kimjongyeop-kimjakga-ai.vercel.app/gate.html'

export const mailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''))

export const esc = (s) =>
  String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const mailFrom = () => String(process.env.APPLY_MAIL_FROM || '김작가 AI <no-reply@kimsabustudy.com>')
const replyTo = () =>
  String(process.env.APPLY_REPLY_TO || '')
    .split(',')
    .map((s) => s.trim())
    .filter(mailOk)

/** 만료 시각(ms 문자열, '0'은 무제한)을 한국 날짜로 적는다. */
export function untilText(expires) {
  const n = Number(expires || 0)
  if (!n) return '무제한'
  try {
    return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(n)) + '까지'
  } catch {
    return new Date(n).toISOString().slice(0, 10) + '까지'
  }
}

/** @returns {Promise<'sent'|'off'|'failed'>} */
export async function sendMail({ to, subject, text, html }) {
  const key = String(process.env.RESEND_API_KEY || '')
  if (!key) return 'off'
  const rt = replyTo()
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: mailFrom(), to: Array.isArray(to) ? to : [to], subject, text, html, ...(rt.length ? { reply_to: rt } : {}) }),
      signal: AbortSignal.timeout(8000),
    })
    if (r.ok) return 'sent'
    const body = await r.text().catch(() => '')
    console.error('mail failed', r.status, body.slice(0, 300))
    return 'failed'
  } catch (e) {
    console.error('mail failed', e && e.message ? e.message : e)
    return 'failed'
  }
}

/** 승인된 신청자에게 전용 코드를 알린다. */
export async function sendApprovalMail({ name, email, code, expires }) {
  if (!mailOk(email)) return 'no-email'
  const who = name ? `${name} 님` : '신청자님'
  const until = untilText(expires)
  const text = [
    `안녕하세요, ${who}.`,
    ``,
    `김작가 AI 전자책 생성기 사용을 승인했습니다.`,
    ``,
    `전용 코드: ${code}`,
    `사용 기간: ${until}`,
    ``,
    `아래 주소에서 코드를 넣으면 작성 화면이 열립니다.`,
    GATE_URL,
    ``,
    `감사합니다.`,
    `김종엽 변호사`,
  ].join('\n')
  const html =
    `<div style="font-family:Pretendard,-apple-system,'Malgun Gothic',sans-serif;color:#1f2937;line-height:1.7">` +
    `<p style="margin:0 0 12px">안녕하세요, ${esc(who)}.</p>` +
    `<p style="margin:0 0 14px">김작가 AI 전자책 생성기 사용을 승인했습니다.</p>` +
    `<div style="margin:0 0 14px;padding:14px 18px;border:1px solid #C9A96E;border-radius:10px;background:#FBF7EE">` +
    `<div style="font-size:13px;color:#6b7280">전용 코드</div>` +
    `<div style="font-size:24px;font-weight:700;letter-spacing:.12em;color:#0E1830">${esc(code)}</div>` +
    `<div style="font-size:13px;color:#6b7280;margin-top:4px">사용 기간: ${esc(until)}</div>` +
    `</div>` +
    `<p style="margin:0 0 14px"><a href="${GATE_URL}" style="display:inline-block;background:#0E1830;color:#fff;padding:9px 20px;border-radius:999px;text-decoration:none">코드 넣고 시작하기</a></p>` +
    `<p style="margin:0;font-size:13px;color:#6b7280">버튼이 안 열리면 이 주소를 붙여 넣으세요: ${GATE_URL}</p>` +
    `<p style="margin:16px 0 0">감사합니다.<br />김종엽 변호사</p>` +
    `</div>`
  return sendMail({ to: email, subject: '[김작가 AI] 전용 코드 안내', text, html })
}
