// 사용 신청 접수: 이름·이메일·연락처·사용 목적을 저장한다(관리자 화면에서 승인/보류/삭제).
// 승인은 관리자가 /admin.html 에서 하고, 승인하면 전용 코드가 자동 발급된다.
// 새 신청이 저장되면 관리자(APPLY_NOTIFY_TO)에게 메일로도 알린다. 메일 발송이 실패해도
// 신청 접수 자체는 그대로 성공한다.
import { update, allow, ipOf, nm, em, ph, txt, envMissing } from '../lib/core.js'

const mailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

const ADMIN_URL = 'https://kimjongyeop-kimjakga-ai.vercel.app/admin.html'
const notifyTo = () =>
  String(process.env.APPLY_NOTIFY_TO || 'kjy7111@gmail.com')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
const mailFrom = () => String(process.env.APPLY_MAIL_FROM || '김작가 AI <no-reply@kimsabustudy.com>')

/** 신청 시각을 한국 시간으로 적는다(예: 2026-12-04 11:05). */
function kst(ms) {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .formatToParts(new Date(ms))
        .map((x) => [x.type, x.value]),
    )
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
  } catch {
    return new Date(ms).toISOString()
  }
}

const esc = (s) =>
  String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/**
 * 새 사용 신청을 관리자 메일로 알린다. 어떤 이유로든 예외를 밖으로 내보내지 않는다
 * (메일 문제로 신청 접수가 막히면 안 된다).
 */
async function notifyNewApply(a) {
  const key = String(process.env.RESEND_API_KEY || '')
  if (!key) {
    console.warn('apply mail skipped: RESEND_API_KEY not set')
    return
  }
  const row = (k, v) => `<li style="margin:2px 0"><b>${k}</b>: ${esc(v || '-')}</li>`
  const text = [
    `새 사용 신청이 들어왔습니다.`,
    `이름: ${a.name || '-'}`,
    `이메일: ${a.email || '-'}`,
    `휴대폰: ${a.phone || '-'}`,
    `소속: ${a.job || '-'}`,
    `사용 목적: ${a.purpose || '-'}`,
    `신청 시각: ${kst(Number(a.created))} (한국 시간)`,
    ``,
    `관리자 화면: ${ADMIN_URL}`,
  ].join('\n')
  const html =
    `<div style="font-family:Pretendard,-apple-system,'Malgun Gothic',sans-serif;color:#1f2937;line-height:1.7">` +
    `<p style="margin:0 0 12px">새 사용 신청이 들어왔습니다.</p>` +
    `<ul style="margin:0 0 14px;padding-left:18px">` +
    row('이름', a.name) +
    row('이메일', a.email) +
    row('휴대폰', a.phone) +
    row('소속', a.job) +
    row('사용 목적', a.purpose) +
    row('신청 시각', `${kst(Number(a.created))} (한국 시간)`) +
    `</ul>` +
    `<p style="margin:0"><a href="${ADMIN_URL}" style="display:inline-block;background:#1f2937;color:#fff;padding:9px 20px;border-radius:999px;text-decoration:none">관리자 화면에서 확인</a></p>` +
    `</div>`

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: mailFrom(),
        to: notifyTo(),
        subject: `[김작가 AI] 사용 신청 — ${a.name || '이름 없음'}`,
        text,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) {
      const body = await r.text().catch(() => '')
      console.error('apply mail failed', r.status, body.slice(0, 300))
    }
  } catch (e) {
    console.error('apply mail failed', e && e.message ? e.message : e)
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') return res.status(405).json({ ok: false })
  try {
    const missing = envMissing().filter((k) => k !== 'ADMIN_PASSWORD')
    if (missing.length) return res.status(503).json({ ok: false, msg: '서버 설정이 아직 끝나지 않았습니다.' })

    const b = req.body || {}
    const ip = ipOf(req)
    const now = Date.now()
    const name = nm(b.name)
    const email = em(b.email).toLowerCase()
    const phone = ph(b.phone)
    const job = txt(b.job, 60)
    const purpose = txt(b.purpose, 800)

    const out = await update((db) => {
      if (!allow(db, ip, 8, 60 * 60e3)) return { status: 429, body: { ok: false, msg: '신청이 너무 많습니다. 한 시간 뒤에 다시 시도해 주세요.' } }
      if (name.length < 2) return { status: 400, body: { ok: false, msg: '이름을 두 글자 이상 적어 주세요.' } }
      if (!email && !phone) return { status: 400, body: { ok: false, msg: '연락받을 이메일이나 휴대폰 번호를 하나는 적어 주세요.' } }
      if (email && !mailOk(email)) return { status: 400, body: { ok: false, msg: '이메일 주소 형식을 확인해 주세요.' } }

      // 같은 사람이 짧은 사이에 여러 번 넣은 경우
      const dup = Object.values(db.apps).find(
        (a) =>
          a.status !== 'deleted' &&
          now - Number(a.created || 0) < 30 * 864e5 &&
          ((email && a.email === email) || (phone && a.phone === phone)),
      )
      if (dup) return { status: 200, body: { ok: true, dup: true, msg: '이미 신청이 접수되어 있습니다. 확인한 뒤 순서대로 연락드리겠습니다.', at: Number(dup.created) } }

      const id = 'ap-' + now.toString(36) + Math.random().toString(36).slice(2, 7)
      db.apps[id] = { id, name, email, phone, job, purpose, status: 'waiting', created: String(now), decided: '', code: '' }
      db.log.unshift({ t: now, kind: 'apply', id, name, ok: true, ip })
      return { status: 200, body: { ok: true, msg: '신청이 접수되었습니다. 확인한 뒤 전용 코드를 보내 드리겠습니다.' }, saved: db.apps[id] }
    })

    // 저장이 실제로 끝난 새 신청만 메일로 알린다(중복·오류 응답은 보내지 않는다).
    if (out.status === 200 && out.body && out.body.ok && !out.body.dup && out.saved) {
      await notifyNewApply(out.saved)
    }

    return res.status(out.status).json(out.body)
  } catch (e) {
    console.error('apply', e)
    return res.status(500).json({ ok: false, msg: '서버 오류가 났습니다. 잠시 뒤 다시 시도해 주세요.' })
  }
}
