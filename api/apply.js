// 사용 신청 접수: 이름·이메일·연락처·사용 목적을 저장한다(관리자 화면에서 승인/보류/삭제).
// 승인은 관리자가 /admin.html 에서 하고, 승인하면 전용 코드가 자동 발급된다.
import { loadDB, saveDB, allow, ipOf, nm, em, ph, txt, envMissing } from '../lib/core.js'

const mailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') return res.status(405).json({ ok: false })
  try {
    const missing = envMissing().filter((k) => k !== 'ADMIN_PASSWORD')
    if (missing.length) return res.status(503).json({ ok: false, msg: '서버 설정이 아직 끝나지 않았습니다.' })

    const b = req.body || {}
    const ip = ipOf(req)
    const db = await loadDB()
    const now = Date.now()

    if (!allow(db, ip, 8, 60 * 60e3)) {
      await saveDB(db)
      return res.status(429).json({ ok: false, msg: '신청이 너무 많습니다. 한 시간 뒤에 다시 시도해 주세요.' })
    }

    const name = nm(b.name)
    const email = em(b.email).toLowerCase()
    const phone = ph(b.phone)
    const purpose = txt(b.purpose, 800)
    const job = txt(b.job, 60)

    if (name.length < 2) {
      await saveDB(db)
      return res.status(400).json({ ok: false, msg: '이름을 두 글자 이상 적어 주세요.' })
    }
    if (!email && !phone) {
      await saveDB(db)
      return res.status(400).json({ ok: false, msg: '연락받을 이메일이나 휴대폰 번호를 하나는 적어 주세요.' })
    }
    if (email && !mailOk(email)) {
      await saveDB(db)
      return res.status(400).json({ ok: false, msg: '이메일 주소 형식을 확인해 주세요.' })
    }

    // 같은 사람이 짧은 사이에 여러 번 넣은 경우
    const dup = Object.values(db.apps).find(
      (a) => a.status !== 'deleted' && now - Number(a.created || 0) < 30 * 864e5 && ((email && a.email === email) || (phone && a.phone === phone)),
    )
    if (dup) {
      await saveDB(db)
      return res.json({ ok: true, dup: true, msg: '이미 신청이 접수되어 있습니다. 확인한 뒤 순서대로 연락드리겠습니다.', at: Number(dup.created) })
    }

    const id = 'ap-' + now.toString(36) + Math.random().toString(36).slice(2, 7)
    db.apps[id] = { id, name, email, phone, job, purpose, status: 'waiting', created: String(now), decided: '', code: '' }
    db.log.unshift({ t: now, kind: 'apply', id, name, ok: true, ip })
    await saveDB(db)
    return res.json({ ok: true, msg: '신청이 접수되었습니다. 확인한 뒤 전용 코드를 보내 드리겠습니다.' })
  } catch (e) {
    console.error('apply', e)
    return res.status(500).json({ ok: false, msg: '서버 오류가 났습니다. 잠시 뒤 다시 시도해 주세요.' })
  }
}
