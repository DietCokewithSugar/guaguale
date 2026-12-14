import { initial } from './rules.mjs'
import { check, move, today, GameError } from './engine.mjs'

import { demoProvider } from './rewards.mjs'

const publicCode = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12)
const load = (db, uid) => db.one('SELECT * FROM players WHERE uid=?', uid)
const invites = async (db, code) =>
  (await db.one('SELECT COUNT(*) AS n FROM players WHERE inviter=? AND name IS NOT NULL AND plays>0', code))
    .n

export async function guestId(token) {
  check(typeof token === 'string' && /^[0-9a-f-]{36}$/.test(token), '游客凭证无效')
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return 'guest:' + Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}
export function nickname(name) {
  check(
    typeof name === 'string' && /^[\p{L}\p{N}_-]{2,14}$/u.test(name.trim()),
    '昵称限 2 至 14 个汉字、字母、数字或 _ -'
  )
  return name.trim()
}

export async function game(db, body, auth, rewardProvider = demoProvider) {
  const { action, guest } = body
  const gid = await guestId(guest)
  const logged = body.cloud && !!auth.id
  const account = auth.id ? 'account:' + auth.id : null
  let uid = logged ? account : gid
  if (action === 'board') {
    const keys = ['total', 'wins', 'plays']
    check(keys.includes(body.metric), '无效榜单')
    const key = body.metric
    const rows = await db.all(
      'SELECT name,total,wins,plays FROM players WHERE name IS NOT NULL AND plays>0 ORDER BY ' +
        key +
        ' DESC,name ASC LIMIT 50'
    )
    const me = logged
      ? await db.one('SELECT name,total,wins,plays FROM players WHERE uid=?', account)
      : null
    const rank = me?.plays
      ? (
          await db.one(
            'SELECT COUNT(*)+1 AS n FROM players WHERE name IS NOT NULL AND ' + key + '>?',
            me[key]
          )
        ).n
      : null
    return { rows, myRank: rank }
  }
  if (action === 'connect') {
    check(account, '请先登录', 401)
    const exists = await load(db, account)
    if (!exists) return { create: true }
    uid = account
  }
  if (action === 'register') {
    check(account, '请先登录', 401)
    const name = nickname(body.name)
    check(!(await load(db, account)), '账号已创建，请直接登录')
    const referral =
      typeof body.ref === 'string' && /^[0-9a-f]{12}$/.test(body.ref)
        ? await db.one('SELECT uid FROM players WHERE code=? AND name IS NOT NULL', body.ref)
        : null
    const changes = await db.change(
      'UPDATE OR IGNORE players SET uid=?,name=?,inviter=?,version=version+1 WHERE uid=? AND name IS NULL',
      account,
      name,
      referral && referral.uid !== account ? body.ref : null,
      gid
    )
    check(changes === 1, '昵称已被使用或游客存档已转移')
    uid = account
  }
  let row = await load(db, uid)
  if (!row && uid === gid && (action === 'sync' || action === 'logout')) {
    await db.change(
      'INSERT OR IGNORE INTO players(uid,code,state) VALUES(?,?,?)',
      gid,
      publicCode(),
      JSON.stringify(initial())
    )
    row = await load(db, gid)
  }
  check(row, uid === gid ? '游客存档已变化，请重新载入' : '请先创建角色', 409)
  const state = JSON.parse(row.state)
  today(state, Date.now())
  const available = row.name ? await invites(db, row.code) : 0
  let result = null
  if (!['connect', 'sync', 'logout', 'register'].includes(action)) {
    check(!body.cloud || logged, '登录已过期，请重新登录', 401)
    check(body.version === row.version && body.code === row.code, '存档已变化，已为你重新同步', 409)
    const now = Date.now()
    if (action === 'adEnd') {
      // A production adapter must validate the provider proof against this player
      // and impression, independently of any browser claim or video events.
      const verified = await rewardProvider.verify({ uid, started: state.adStart, now, proof: body.proof })
      check(verified, '观看未完成或凭证已失效')
    }
    result = move(state, { ...body, available }, now)
    // Optimistic locking ensures one debit, one settlement even across tabs.
    const updated = await db.change(
      'UPDATE players SET version=version+1,state=?,total=?,wins=?,plays=? WHERE uid=? AND version=?',
      JSON.stringify(state),
      state.total,
      state.wins,
      state.plays,
      uid,
      row.version
    )
    check(updated === 1, '存档已变化，已为你重新同步', 409)
    row.version++
  }
  return {
    state,
    version: row.version,
    code: row.code,
    name: row.name,
    available,
    result,
    auth: auth.mode,
    authenticated: !!auth.id,
  }
}

export function validateRequest(request) {
  check(
    request.method === 'POST' &&
      request.headers.get('content-type')?.startsWith('application/json') &&
      request.headers.get('x-arcade') === '1' &&
      request.headers.get('sec-fetch-site') !== 'cross-site',
    '需要同源请求',
    403
  )
}
export function errorReply(err) {
  if (err instanceof GameError) return { error: err.message, status: err.status }
  console.error('Arcade request failed', err)
  return { error: '存档服务暂时不可用，请重试', status: 500 }
}
