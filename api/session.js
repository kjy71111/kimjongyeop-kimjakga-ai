// 전용 코드 인증: 코드 확인 → 서명 세션 쿠키 발급/확인/해지.
//  · POST {action:'redeem', code}  : 코드를 확인하고 kg_s 쿠키를 심는다.
//  · GET                            : 지금 세션이 아직 쓸 수 있는지 확인한다(앱이 부팅·단계 이동 때 부른다).
//  · POST {action:'logout'}         : 쿠키를 지운다.
import {
  sign,
  verify,
  cookie,
  getCookie,
  loadDB,
  update,
  normCode,
  codeProblem,
  allow,
  ipOf,
  S_COOKIE,
  OWNER_CODE,
  SESSION_DAYS,
  DAY,
  envMissing,
} from '../lib/core.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    const missing = envMissing()
    if (missing.length) return res.status(503).json({ ok: false, msg: '서버 설정이 아직 끝나지 않았습니다. (누락: ' + missing.join(', ') + ')' })

    if (req.method === 'GET') {
      let p = null
      try {
        p = await verify(getCookie(req.headers.cookie, S_COOKIE))
      } catch {
        p = null
      }
      if (!p || p.k !== 's') return res.status(401).json({ ok: false, msg: '전용 코드 인증이 필요합니다.' })
      // 변호사님 전용 세션은 코드 저장소를 보지 않고 바로 통과시킨다.
      if (p.c === OWNER_CODE) return res.json({ ok: true, code: OWNER_CODE, name: '김종엽 변호사', until: p.exp, expires: 0 })
      const db = await loadDB()
      const c = db.codes[p.c]
      const bad = codeProblem(c)
      if (bad) return res.status(403).json({ ok: false, msg: bad })
      return res.json({ ok: true, code: p.c, name: (c && c.name) || '', until: p.exp, expires: Number((c && c.expires) || 0) })
    }

    if (req.method !== 'POST') return res.status(405).json({ ok: false })
    const b = req.body || {}

    if (b.action === 'logout') {
      res.setHeader('Set-Cookie', cookie(S_COOKIE, '', 0))
      return res.json({ ok: true })
    }
    if (b.action !== 'redeem') return res.status(400).json({ ok: false, msg: '알 수 없는 요청입니다.' })

    const ip = ipOf(req)
    const now = Date.now()
    const out = await update((db) => {
      if (!allow(db, ip, 20, 10 * 60e3)) return { status: 429, body: { ok: false, msg: '시도가 너무 많습니다. 10분 뒤에 다시 해 주세요.' } }
      const code = normCode(b.code)
      if (!code) return { status: 400, body: { ok: false, msg: '전용 코드를 입력해 주세요.' } }
      const c = db.codes[code]
      const bad = codeProblem(c, now)
      db.log.unshift({ t: now, kind: 'code', code, ok: !bad, ip })
      if (bad) return { status: 403, body: { ok: false, msg: bad } }
      c.uses = String(Number(c.uses || 0) + 1)
      c.last = String(now)
      const codeExpires = Number(c.expires || 0)
      const until = Math.min(codeExpires || Infinity, now + SESSION_DAYS * DAY)
      return { status: 200, body: { ok: true, code, name: c.name || '', expires: codeExpires }, until }
    })

    if (!out.body.ok) return res.status(out.status).json(out.body)
    res.setHeader('Set-Cookie', cookie(S_COOKIE, await sign({ k: 's', c: out.body.code, exp: out.until }), Math.floor((out.until - now) / 1000)))
    return res.json({ ...out.body, until: out.until, days: Math.ceil((out.until - now) / DAY) })
  } catch (e) {
    console.error('session', e)
    return res.status(500).json({ ok: false, msg: '서버 오류가 났습니다. 잠시 뒤 다시 시도해 주세요.' })
  }
}
