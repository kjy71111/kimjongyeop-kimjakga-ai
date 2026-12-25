// 전용 코드 잠금. 서명된 세션 쿠키(kg_s)가 없거나 코드가 중지·만료되면 작성 화면을 내주지 않는다.
// 첫 화면(welcome.html)·코드 입력(gate.html)·관리자(admin.html)·API는 이 문을 지나지 않는다.
// GATE=on 일 때만 잠근다(내 PC에서 npm run dev 로 볼 때는 열려 있다).
import { createHash, timingSafeEqual } from 'node:crypto'
import { verify, sign, cookie, getCookie, loadDB, S_COOKIE, OWNER_CODE, DAY, codeProblem } from './lib/core.js'

// 변호사님(소유자) 전용 바로입장 키의 SHA-256 해시. 원본 키는 저장소(공개)에 두지 않는다.
// 원본은 무작위 24바이트 base64url이며, 링크(?key=...)로 한 번 들어오면 1년 세션 쿠키를 심는다.
// 시험할 때만 환경변수 OWNER_KEY_HASH 로 바꿔 끼운다.
const OWNER_KEY_HASH = process.env.OWNER_KEY_HASH || 'c915ea12a284ecc0dd94b04a1a616d36589d3b1d53ebf6ab670946fcffe73003'
const OWNER_DAYS = 365

/** 요청의 key 값의 SHA-256이 저장된 해시와 같은지 상수 시간으로 비교한다. */
function ownerKeyOk(v) {
  if (!v || !OWNER_KEY_HASH) return false
  const want = Buffer.from(OWNER_KEY_HASH, 'hex')
  if (want.length !== 32) return false
  const got = createHash('sha256').update(String(v)).digest()
  return timingSafeEqual(got, want)
}

export const config = {
  matcher: ['/((?!api/|welcome\\.html|gate\\.html|admin\\.html|guide\\.html|downloads/|guide/|favicon\\.svg|favicon\\.ico|robots\\.txt|site-stats\\.js).*)'],
  runtime: 'nodejs',
}

let cache = { t: 0, codes: null }
// 코드 상태를 다시 읽는 간격. 길수록 Blob 호출이 줄고, 짧을수록 중지가 빨리 반영된다.
// (앱은 열 때마다 /api/session 으로 다시 확인하므로 여기 캐시는 느슨해도 된다.)
const CACHE_MS = Number(process.env.GATE_CACHE_MS ?? 300000)

const PUBLIC = ['/api/', '/welcome.html', '/gate.html', '/admin.html', '/guide.html', '/downloads/', '/guide/', '/favicon.svg', '/favicon.ico', '/robots.txt', '/site-stats.js']

async function activeCodes(force = false) {
  if (!force && cache.codes && Date.now() - cache.t < CACHE_MS) return cache.codes
  const db = await loadDB()
  cache = { t: Date.now(), codes: db.codes }
  return db.codes
}

export default async function middleware(request) {
  if (process.env.GATE !== 'on') return

  const url = new URL(request.url)
  // 첫 화면·코드 입력·관리자·API는 늘 열어 둔다(matcher와 겹겹으로 한 번 더 확인).
  if (PUBLIC.some((p) => url.pathname === p || url.pathname.startsWith(p))) return

  // 변호사님 전용 바로입장: ?key=<소유자 키>가 맞으면 1년 세션 쿠키를 심고,
  // key를 뗀 깔끔한 주소로 바로 보낸다(주소창·기록에 키가 남지 않게).
  const key = url.searchParams.get('key')
  if (key && ownerKeyOk(key)) {
    const tok = await sign({ k: 's', c: OWNER_CODE, exp: Date.now() + OWNER_DAYS * DAY })
    const to = new URL(url)
    to.searchParams.delete('key')
    return new Response(null, {
      status: 302,
      headers: {
        Location: to.toString(),
        'Set-Cookie': cookie(S_COOKIE, tok, OWNER_DAYS * 86400),
        'Cache-Control': 'no-store',
      },
    })
  }

  const p = await verify(getCookie(request.headers.get('cookie'), S_COOKIE))
  if (p && p.k === 's') {
    if (p.c === OWNER_CODE) return // 변호사님 전용 세션은 코드 저장소를 보지 않고 통과
    try {
      let c = (await activeCodes())[p.c]
      // 방금 발급된 코드는 캐시에 없을 수 있다. 그때는 한 번 더 읽어 본다.
      if (!c) c = (await activeCodes(true))[p.c]
      if (!codeProblem(c)) return // 통과
    } catch {
      return // 저장소를 잠시 못 읽으면 이미 서명된 세션은 통과시킨다(작성 중 막히지 않게)
    }
  }

  if (url.pathname === '/' || url.pathname === '/index.html') return Response.redirect(new URL('/welcome.html', url), 302)
  const to = new URL('/gate.html', url)
  to.searchParams.set('next', url.pathname)
  return Response.redirect(to, 302)
}
