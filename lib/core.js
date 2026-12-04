// 공용: 서명 쿠키(HMAC-SHA256)와 전용 코드·사용 신청 저장소.
//
// - 쿠키에는 코드/관리자 표시와 만료 시각만 들어가고, 서명이 없거나 만료되면 무효다.
// - 저장소는 Vercel Blob의 JSON 한 개(codes·apps·log·rl). 바뀔 때마다 새 파일(db-<시각>.json)로
//   쓰고 읽을 때 가장 최근 파일을 고른다(CDN 캐시 문제 회피). 경로에 BLOB_PATH_SECRET을 넣어
//   주소를 추측할 수 없게 한다.
// - LOCAL_DB=1 이면 Blob 대신 로컬 파일을 쓴다(내 PC에서 8단계·관리자 화면을 시험할 때).
import { put, list, del } from '@vercel/blob'
import { readFile, writeFile } from 'node:fs/promises'

const enc = new TextEncoder()

function b64u(buf) {
  const b = typeof buf === 'string' ? enc.encode(buf) : new Uint8Array(buf)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function unb64u(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  return atob(s)
}

export function envMissing() {
  const need = ['SESSION_SECRET', 'BLOB_PATH_SECRET', 'ADMIN_PASSWORD']
  if (process.env.LOCAL_DB === '1') return need.filter((k) => k !== 'BLOB_PATH_SECRET' && !process.env[k])
  return need.filter((k) => !process.env[k])
}

async function hmac(data) {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET(32자 이상)이 설정되지 않았습니다')
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)))
}
function safeEq(a, b) {
  const x = String(a)
  const y = String(b)
  if (x.length !== y.length) return false
  let r = 0
  for (let i = 0; i < x.length; i++) r |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return r === 0
}

/** payload: {k:'s'|'a', c:코드, exp:만료(ms)} */
export async function sign(payload) {
  const body = b64u(JSON.stringify(payload))
  return body + '.' + (await hmac(body))
}
export async function verify(token) {
  if (!token || !token.includes('.')) return null
  const [body, sig] = String(token).split('.')
  if (!body || !sig) return null
  if (!safeEq(sig, await hmac(body))) return null
  try {
    const p = JSON.parse(unb64u(body))
    return p && p.exp > Date.now() ? p : null
  } catch {
    return null
  }
}
export function getCookie(header, name) {
  const m = (header || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'))
  return m ? decodeURIComponent(m[1]) : null
}
export function cookie(name, value, maxAgeSec) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`
}

// ---------- 저장소 ----------
const localPath = () => process.env.LOCAL_DB_PATH || '/tmp/kimjakga-gate-db.json'
const localMode = () => process.env.LOCAL_DB === '1'
function prefix() {
  const s = process.env.BLOB_PATH_SECRET
  if (!s || s.length < 16) throw new Error('BLOB_PATH_SECRET 이 설정되지 않았습니다')
  return `kimjakga-${s}/db-`
}
const EMPTY = () => ({ codes: {}, apps: {}, log: [], rl: {} })

export async function loadDB() {
  if (localMode()) {
    try {
      return Object.assign(EMPTY(), JSON.parse(await readFile(localPath(), 'utf8')))
    } catch {
      return EMPTY()
    }
  }
  const { blobs } = await list({ prefix: prefix(), limit: 1000 })
  if (!blobs.length) return EMPTY()
  blobs.sort((a, b) => b.pathname.localeCompare(a.pathname))
  const r = await fetch(blobs[0].url, { cache: 'no-store' })
  if (!r.ok) throw new Error('저장소 읽기 실패')
  return Object.assign(EMPTY(), await r.json())
}

export async function saveDB(db) {
  db.log = (db.log || []).slice(0, 3000)
  if (localMode()) {
    await writeFile(localPath(), JSON.stringify(db))
    return
  }
  const name = prefix() + String(Date.now()).padStart(15, '0') + '.json'
  await put(name, JSON.stringify(db), { access: 'public', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 })
  try {
    const { blobs } = await list({ prefix: prefix(), limit: 1000 })
    blobs.sort((a, b) => b.pathname.localeCompare(a.pathname))
    const old = blobs.slice(5).map((b) => b.url)
    if (old.length) await del(old)
  } catch {
    /* 정리 실패는 무시 */
  }
}

// ---------- 값 다루기 ----------
export const S_COOKIE = 'kg_s'
export const A_COOKIE = 'kg_a'
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40)
/** 헷갈리는 글자(0·O·1·I)를 뺀 코드 문자 */
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randCode(n = 6) {
  const c = new Uint8Array(n)
  crypto.getRandomValues(c)
  return Array.from(c, (x) => ALPH[x % ALPH.length]).join('')
}
export const DAY = 864e5
/** 세션 유지 기간(코드 만료일이 더 이르면 그날까지, 없으면 30일) */
export const SESSION_DAYS = 30

/** 코드가 지금 쓸 수 있는 상태인지. 쓸 수 있으면 null, 아니면 안내 문구를 돌려준다. */
export function codeProblem(c, now = Date.now()) {
  if (!c) return '등록되지 않은 코드입니다. 코드를 다시 확인해 주세요.'
  if (c.active !== '1') return '사용이 중지된 코드입니다. 발급해 주신 분께 문의해 주세요.'
  const exp = Number(c.expires || 0)
  if (exp && exp < now) return '사용 기간이 끝난 코드입니다. 발급해 주신 분께 연장을 요청해 주세요.'
  const max = Number(c.max || 0)
  if (max && Number(c.uses || 0) >= max) return '사용 횟수를 넘은 코드입니다.'
  return null
}

export const nm = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 30)
export const ph = (v) => String(v || '').replace(/[^\d-]/g, '').slice(0, 14)
export const em = (v) => String(v || '').trim().slice(0, 120)
export const txt = (v, n = 500) => String(v || '').trim().slice(0, n)

/** IP별 요청 수 제한. 허용되면 true. */
export function allow(db, ip, max, windowMs) {
  const now = Date.now()
  const r = db.rl[ip] && now - db.rl[ip].t < windowMs ? db.rl[ip] : { n: 0, t: now }
  r.n += 1
  db.rl[ip] = r
  for (const k of Object.keys(db.rl)) if (now - db.rl[k].t > windowMs) delete db.rl[k]
  return r.n <= max
}
export const ipOf = (req) => ((req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown').replace(/\.\d+$/, '.*')
