// 전용 코드 잠금. 서명된 세션 쿠키(kg_s)가 없거나 코드가 중지·만료되면 작성 화면을 내주지 않는다.
// 첫 화면(welcome.html)·코드 입력(gate.html)·관리자(admin.html)·API는 이 문을 지나지 않는다.
// GATE=on 일 때만 잠근다(내 PC에서 npm run dev 로 볼 때는 열려 있다).
import { verify, getCookie, loadDB, S_COOKIE, codeProblem } from './lib/core.js'

export const config = {
  matcher: ['/((?!api/|welcome\\.html|gate\\.html|admin\\.html|favicon\\.svg|favicon\\.ico|robots\\.txt).*)'],
  runtime: 'nodejs',
}

let cache = { t: 0, codes: null }
const CACHE_MS = Number(process.env.GATE_CACHE_MS ?? 15000)

const PUBLIC = ['/api/', '/welcome.html', '/gate.html', '/admin.html', '/favicon.svg', '/favicon.ico', '/robots.txt']

async function activeCodes() {
  if (cache.codes && Date.now() - cache.t < CACHE_MS) return cache.codes
  const db = await loadDB()
  cache = { t: Date.now(), codes: db.codes }
  return db.codes
}

export default async function middleware(request) {
  if (process.env.GATE !== 'on') return

  const url = new URL(request.url)
  // 첫 화면·코드 입력·관리자·API는 늘 열어 둔다(matcher와 겹겹으로 한 번 더 확인).
  if (PUBLIC.some((p) => url.pathname === p || url.pathname.startsWith(p))) return
  const p = await verify(getCookie(request.headers.get('cookie'), S_COOKIE))
  if (p && p.k === 's') {
    try {
      const c = (await activeCodes())[p.c]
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
