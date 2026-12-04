// 관리자 API 한 곳. action 으로 나눈다.
//  login / logout
//  overview                          : 대기 신청 수·코드 수 요약
//  apps                              : 사용 신청 목록
//  approve {id, days}                : 승인 + 전용 코드 자동 발급(days 0 = 무제한)
//  hold {id} / removeApp {id}        : 보류 / 삭제
//  codes                             : 전용 코드 목록
//  create {count, prefix, memo, name, phone, email, days} : 직접 발급
//  update {code|codes, active, expires, memo, name, phone} : 비활성화·기간·메모
//  remove {code}                     : 코드 삭제
//  logs                              : 코드 입력·신청 기록
import { sign, verify, cookie, getCookie, loadDB, saveDB, normCode, randCode, nm, em, ph, txt, A_COOKIE, DAY } from '../lib/core.js'
import { timingSafeEqual } from 'node:crypto'

async function isAdmin(req) {
  const p = await verify(getCookie(req.headers.cookie, A_COOKIE))
  return !!(p && p.k === 'a')
}

const expiresFromDays = (days) => {
  const d = Number(days || 0)
  return d > 0 ? String(Date.now() + d * DAY) : '0'
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') return res.status(405).end()
  const b = req.body || {}
  try {
    if (b.action === 'login') {
      const real = String(process.env.ADMIN_PASSWORD || '')
      const pw = String(b.password || '')
      if (real.length < 12) return res.status(503).json({ ok: false, msg: 'ADMIN_PASSWORD(12자 이상)가 설정되지 않았습니다.' })
      const ok = pw.length === real.length && timingSafeEqual(Buffer.from(pw), Buffer.from(real))
      await new Promise((r) => setTimeout(r, 500))
      if (!ok) return res.status(401).json({ ok: false, msg: '비밀번호가 맞지 않습니다.' })
      const tok = await sign({ k: 'a', c: 'admin', exp: Date.now() + 8 * 3600e3 })
      res.setHeader('Set-Cookie', cookie(A_COOKIE, tok, 8 * 3600))
      return res.json({ ok: true })
    }
    if (b.action === 'logout') {
      res.setHeader('Set-Cookie', cookie(A_COOKIE, '', 0))
      return res.json({ ok: true })
    }
    if (!(await isAdmin(req))) return res.status(401).json({ ok: false, msg: '로그인이 필요합니다.' })

    const db = await loadDB()
    const now = Date.now()
    const codeRow = (code, extra = {}) => ({
      active: '1',
      name: nm(extra.name),
      phone: ph(extra.phone),
      email: em(extra.email),
      memo: txt(extra.memo, 200),
      cohort: txt(extra.cohort, 40),
      expires: extra.expires !== undefined ? String(extra.expires) : expiresFromDays(extra.days || 60),
      max: String(extra.max || 0),
      uses: '0',
      created: String(now),
      ...extra.ref,
    })

    if (b.action === 'overview') {
      const apps = Object.values(db.apps)
      const codes = Object.values(db.codes)
      return res.json({
        ok: true,
        waiting: apps.filter((a) => a.status === 'waiting').length,
        approved: apps.filter((a) => a.status === 'approved').length,
        held: apps.filter((a) => a.status === 'held').length,
        codesActive: codes.filter((c) => c.active === '1' && (!Number(c.expires || 0) || Number(c.expires) > now)).length,
        codesTotal: codes.length,
      })
    }

    if (b.action === 'apps') {
      const rows = Object.values(db.apps)
      const rank = { waiting: 0, held: 1, approved: 2, deleted: 3 }
      rows.sort((x, y) => (rank[x.status] ?? 9) - (rank[y.status] ?? 9) || Number(y.created || 0) - Number(x.created || 0))
      return res.json({ ok: true, rows })
    }

    if (b.action === 'approve') {
      const a = db.apps[String(b.id || '')]
      if (!a) return res.status(404).json({ ok: false, msg: '신청을 찾지 못했습니다.' })
      const days = b.days === 0 || b.days === '0' ? 0 : Number(b.days || 60)
      let code = normCode(a.code)
      if (!code || !db.codes[code]) {
        code = randCode(6)
        while (db.codes[code]) code = randCode(6)
        db.codes[code] = codeRow(code, {
          name: a.name,
          phone: a.phone,
          email: a.email,
          memo: [a.job, a.purpose].filter(Boolean).join(' · ').slice(0, 200),
          days,
          ref: { fromApp: a.id },
        })
      } else {
        db.codes[code].active = '1'
        db.codes[code].expires = expiresFromDays(days)
      }
      a.status = 'approved'
      a.code = code
      a.days = String(days)
      a.decided = String(now)
      db.log.unshift({ t: now, kind: 'approve', id: a.id, code, ok: true })
      await saveDB(db)
      return res.json({ ok: true, code, email: a.email, name: a.name, phone: a.phone, expires: db.codes[code].expires })
    }

    if (b.action === 'hold') {
      const a = db.apps[String(b.id || '')]
      if (!a) return res.status(404).json({ ok: false, msg: '신청을 찾지 못했습니다.' })
      a.status = 'held'
      a.decided = String(now)
      await saveDB(db)
      return res.json({ ok: true })
    }

    if (b.action === 'removeApp') {
      const id = String(b.id || '')
      if (db.apps[id]) {
        // 승인하며 발급한 코드는 남겨 두고 신청 기록만 지운다(이미 받은 사람이 막히지 않게).
        db.apps[id].status = 'deleted'
        db.apps[id].decided = String(now)
      }
      await saveDB(db)
      return res.json({ ok: true })
    }

    if (b.action === 'codes') {
      const rows = Object.entries(db.codes).map(([code, v]) => ({ code, ...v }))
      rows.sort((x, y) => Number(y.created || 0) - Number(x.created || 0))
      return res.json({ ok: true, rows })
    }

    if (b.action === 'create') {
      const count = Math.min(Math.max(Number(b.count || 1), 1), 300)
      const prefix = normCode(b.prefix || '').slice(0, 12)
      const made = []
      for (let i = 0; i < count; i++) {
        let code = count === 1 && b.code ? normCode(b.code) : (prefix ? prefix + '-' : '') + randCode(6)
        if (!code || db.codes[code]) continue
        db.codes[code] = codeRow(code, {
          name: b.name,
          phone: b.phone,
          email: b.email,
          memo: b.memo,
          cohort: b.cohort,
          expires: b.expires || expiresFromDays(b.days || 60),
          max: b.max,
        })
        made.push(code)
      }
      await saveDB(db)
      return res.json({ ok: true, made })
    }

    if (b.action === 'update') {
      const codes = (Array.isArray(b.codes) ? b.codes : [b.code]).map(normCode).filter(Boolean)
      let n = 0
      for (const c of codes) {
        const row = db.codes[c]
        if (!row) continue
        for (const k of ['active', 'max', 'cohort', 'expires']) if (b[k] !== undefined) row[k] = String(b[k])
        if (b.memo !== undefined) row.memo = txt(b.memo, 200)
        if (b.name !== undefined) row.name = nm(b.name)
        if (b.phone !== undefined) row.phone = ph(b.phone)
        if (b.days !== undefined) row.expires = expiresFromDays(b.days)
        n += 1
      }
      await saveDB(db)
      return res.json({ ok: true, n })
    }

    if (b.action === 'remove') {
      const code = normCode(b.code)
      for (const a of Object.values(db.apps)) if (a.code === code && a.status === 'approved') a.status = 'deleted'
      delete db.codes[code]
      db.log.unshift({ t: now, kind: 'remove', code, ok: true })
      await saveDB(db)
      return res.json({ ok: true })
    }

    if (b.action === 'logs') return res.json({ ok: true, rows: (db.log || []).slice(0, 400) })
    if (b.action === 'check') return res.json({ ok: true })

    return res.status(400).json({ ok: false, msg: '알 수 없는 요청입니다.' })
  } catch (e) {
    console.error('admin', e)
    return res.status(500).json({ ok: false, msg: '서버 설정을 확인해 주세요.' })
  }
}
