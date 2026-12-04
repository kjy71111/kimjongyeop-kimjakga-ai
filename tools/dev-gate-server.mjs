// 내 PC에서 전용 코드 잠금을 그대로 시험하는 작은 서버.
//   GATE=on, LOCAL_DB=1 로 띄우면 Vercel과 같은 규칙(미들웨어 + api)으로 돈다.
//
//   npm run build
//   LOCAL_DB=1 GATE=on SESSION_SECRET=... ADMIN_PASSWORD=... node tools/dev-gate-server.mjs
//
// 브라우저에서 http://localhost:8099 를 열면 첫 화면(/welcome.html)으로 간다.
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = new URL('../dist/', import.meta.url).pathname
const PORT = Number(process.env.PORT || 8099)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

/** Vercel 요청/응답을 흉내 내는 얇은 껍데기 */
function makeRes(res) {
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (obj) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(obj))
    return res
  }
  return res
}

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!chunks.length) return undefined
  const raw = Buffer.concat(chunks).toString('utf8')
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

async function serveStatic(res, pathname) {
  const clean = normalize(pathname).replace(/^(\.\.[/\\])+/, '')
  let file = join(ROOT, clean)
  if (clean === '/' || clean.endsWith('/')) file = join(ROOT, clean, 'index.html')
  try {
    const s = await stat(file)
    if (s.isDirectory()) file = join(file, 'index.html')
  } catch {
    return false
  }
  try {
    const buf = await readFile(file)
    res.statusCode = 200
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream')
    res.end(buf)
    return true
  } catch {
    return false
  }
}

const middleware = (await import(pathToFileURL(join(ROOT, '..', 'middleware.js')).href)).default

http
  .createServer(async (req, res) => {
    makeRes(res)
    const url = new URL(req.url, `http://localhost:${PORT}`)
    try {
      if (url.pathname.startsWith('/api/')) {
        const name = url.pathname.slice(5).replace(/[^a-z0-9_-]/gi, '')
        const mod = await import(pathToFileURL(join(ROOT, '..', 'api', name + '.js')).href)
        req.body = await readBody(req)
        await mod.default(req, res)
        return
      }
      const mw = await middleware(new Request(url.href, { headers: { cookie: req.headers.cookie || '' } }))
      if (mw) {
        res.statusCode = mw.status
        for (const [k, v] of mw.headers.entries()) res.setHeader(k, v)
        res.end(await mw.text())
        return
      }
      const ok = await serveStatic(res, decodeURIComponent(url.pathname))
      if (!ok) {
        res.statusCode = 404
        res.end('not found')
      }
    } catch (e) {
      console.error(e)
      res.statusCode = 500
      res.end('server error')
    }
  })
  .listen(PORT, () => console.log(`http://localhost:${PORT}  (GATE=${process.env.GATE || 'off'})`))
