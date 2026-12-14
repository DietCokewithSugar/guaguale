import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, timingSafeEqual, createHash, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, createReadStream, statSync } from 'node:fs'
import { resolve, extname, join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { check } from './arcade/engine.mjs'
import { nickname, validateRequest, game, errorReply } from './arcade/service.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const hash = (s) => createHash('sha256').update(s).digest('hex')
const derive = promisify(scrypt)
export function openStore(file) {
  const conn = new DatabaseSync(file)
  conn.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
  if (!conn.prepare('PRAGMA user_version').get().user_version) {
    conn.exec(
      'BEGIN;' +
        readFileSync(join(root, 'schema.sql'), 'utf8') +
        'CREATE TABLE credentials(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest BLOB NOT NULL);' +
        'CREATE TABLE sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);PRAGMA user_version=1;COMMIT;'
    )
  }
  return {
    one: (s, ...args) => conn.prepare(s).get(...args),
    all: (s, ...args) => conn.prepare(s).all(...args),
    change: (s, ...args) => conn.prepare(s).run(...args).changes,
    close: () => conn.close(),
  }
}

export function createApi(db) {
  const attempts = new Map()
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : ''
  return async function api(request, address = 'local') {
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    const cookie = (value, age) =>
      headers.set(
        'Set-Cookie',
        'arcade=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + secure
      )
    try {
      validateRequest(request)
      const token = /(?:^|;\s*)arcade=([0-9a-f]{64})/.exec(request.headers.get('cookie') || '')?.[1]
      const sid = token && hash(token)
      let id =
        sid && db.one('SELECT account FROM sessions WHERE token=? AND expires>?', sid, Date.now())?.account
      const b = await request.json().catch(() => null)
      check(b && typeof b.action === 'string', '请求格式错误')
      let result
      if (b.action === 'logout') {
        if (sid) db.change('DELETE FROM sessions WHERE token=?', sid)
        id = null
        b.cloud = false
        cookie('', 0)
      }
      if (['login', 'register'].includes(b.action)) {
        const now = Date.now()
        for (const [ip, bucket] of attempts) if (bucket.end < now) attempts.delete(ip)
        const bucket = attempts.get(address) || { n: 0, end: now + 60000 }
        attempts.set(address, bucket)
        check(++bucket.n <= 15, '尝试过于频繁，请稍后登录', 429)
        const login = nickname(b.name).toLowerCase()
        check(
          typeof b.password === 'string' && b.password.length >= 8 && b.password.length <= 128,
          '密码需要 8 至 128 个字符'
        )
        const existing = db.one('SELECT * FROM credentials WHERE login=?', login)
        const salt = existing?.salt || randomBytes(16).toString('hex')
        const digest = await derive(b.password, salt, 64, { N: 32768, r: 8, p: 2, maxmem: 67108864 })
        delete b.password
        if (b.action === 'register') {
          id = randomUUID()
          check(
            db.change('INSERT OR IGNORE INTO credentials VALUES(?,?,?,?)', id, login, salt, digest) === 1,
            '昵称已被使用'
          )
          try {
            result = await game(db, b, { mode: 'password', id })
          } catch (error) {
            db.change('DELETE FROM credentials WHERE id=?', id)
            throw error
          }
        } else {
          check(existing && timingSafeEqual(digest, existing.digest), '昵称或密码有误', 401)
          id = existing.id
          b.action = 'connect'
          result = await game(db, b, { mode: 'password', id })
        }
        const fresh = randomBytes(32).toString('hex')
        db.change('DELETE FROM sessions WHERE expires<=? OR token=?', now, sid || '')
        db.change('INSERT INTO sessions VALUES(?,?,?)', hash(fresh), id, now + 30 * 86400000)
        cookie(fresh, 30 * 86400)
      } else result = await game(db, b, { mode: 'password', id })
      return Response.json(result, { headers })
    } catch (e) {
      const reply = errorReply(e)
      return Response.json(reply, { status: reply.status, headers })
    }
  }
}
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}
export async function start() {
  const folder = resolve(process.env.DATA_DIR || join(root, 'data'))
  mkdirSync(folder, { recursive: true })
  const api = createApi(openStore(join(folder, 'arcade.sqlite')))
  const dev = process.argv.includes('--dev')
  const vite = dev
    ? await (await import('vite')).createServer({ root, server: { middlewareMode: true, fs: {deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.sqlite*', '**/*.db*', '**/data/**']} }, appType: 'spa' })
    : null
  const dist = join(root, 'dist')
  if (!dev) statSync(join(dist, 'index.html'))
  const port = Number(process.env.PORT || 3000)
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    try {
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/api/game') {
        if (req.method !== 'POST') {
          res.writeHead(405).end()
          return
        }
        const bytes = []
        let length = 0
        for await (const chunk of req) {
          bytes.push(chunk)
          length += chunk.length
          if (length > 4096) {
            res.writeHead(413).end()
            return
          }
        }
        const result = await api(
          new Request('http://localhost/api/game', { method: 'POST', headers: req.headers, body: Buffer.concat(bytes) }),
          req.socket.remoteAddress
        )
        res.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text())
        return
      }
      if (vite) return vite.middlewares(req, res)
      const file = resolve(dist, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)))
      if (
        !file.startsWith(dist + sep) ||
        !types[extname(file)] ||
        !statSync(file, { throwIfNoEntry: false })?.isFile()
      ) {
        res.writeHead(404).end()
        return
      }
      res.writeHead(200, { 'Content-Type': types[extname(file)] })
      createReadStream(file).pipe(res)
    } catch {
      res.writeHead(400).end()
    }
  })
  server.listen(port, process.env.HOST || (dev ? '127.0.0.1' : '0.0.0.0'), () =>
    console.log('环球刮刮乐 http://localhost:' + port)
  )
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await start()
