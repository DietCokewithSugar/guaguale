import test from 'node:test'
import assert from 'node:assert/strict'
import { board, move, GameError } from '../arcade/engine.mjs'
import { initial, tickets, points, matches, chance, odds, price, rounds } from '../arcade/rules.mjs'
import { openStore, createApi } from '../server.mjs'

test('seven rules produce consistent winning and losing tickets and tier probabilities', () => {
  for (const [i, t] of tickets.entries()) {
    const s = initial()
    const row = odds(s, t)
    assert.equal(
      row.reduce((sum, v) => sum + v.weight, 0),
      chance(s, t) * 1000
    )
    if (i) {
      assert.ok(t.price > tickets[i - 1].price)
      assert.ok(t.jackpot > tickets[i - 1].jackpot)
      assert.ok(t.chance > tickets[i - 1].chance)
    }
    for (let n = 0; n < 120; n++)
      for (const win of [true, false]) {
        const payout = win ? t.price * 2 * row[n % 6].mult : 0
        const { cells, target } = board(t, win, payout, 2)
        const marked = matches(t.rule, cells, target)
        assert.equal(!!marked.length, win)
        assert.equal(cells.length, 9)
        if (t.rule === 'cash' && win) assert.equal(cells[marked[0]], payout)
        if (t.rule === 'seven') assert.ok(cells.every((v) => v > 0 && v < 10))
      }
  }
})
test('one debit and settlement, no duplicate claim or negative balance', () => {
  const s = initial()
  assert.throws(() => move(s, { action: 'buy', id: 0, mult: 2 }), GameError)
  move(s, { action: 'buy', id: 0, mult: 1 })
  assert.equal(s.coupons, 2)
  assert.throws(() => move(s, { action: 'buy', id: 0, mult: 1 }), GameError)
  const { serial, payout } = s.pending
  assert.throws(() => move(s, { action: 'claim', serial: 'other' }), GameError)
  move(s, { action: 'claim', serial, payout: 999999 })
  assert.equal(s.coins, 1000 + payout)
  assert.throws(() => move(s, { action: 'claim', serial }), GameError)
  s.coins = 0
  assert.throws(() => move(s, { action: 'buy', id: 6, mult: 1 }), GameError)
})
test('progression, prerequisites, 3x price and odds cap', () => {
  const s = initial(),
    t = tickets[0]
  assert.throws(() => move(s, { action: 'skill', key: 'robot' }))
  s.xp = 100
  assert.throws(() => move(s, { action: 'skill', key: 'speed' }))
  for (const key of ['robot', 'speed', 'multi', 'multi', 'luck', 'gold']) move(s, { action: 'skill', key })
  assert.equal(points(s), 14)
  assert.equal(chance(s, t), t.chance + 7)
  assert.equal(odds(s, t).at(-1).weight, 13)
  assert.deepEqual(price(s, t, 3), { coins: 0, coupons: 3 })
  s.coupons = 2
  move(s, { action: 'buy', id: 0, mult: 3 })
  assert.equal(s.coins, 970)
  assert.equal(s.pending.payout % 30, 0)
})
test('six rounds enforce one of three buffs and isolate score from lobby totals', () => {
  const s = initial()
  move(s, { action: 'start' })
  assert.equal(new Set(s.run.route).size, rounds)
  for (let j = 0; j < rounds; j++) {
    const r = s.run
    const buy = { action: 'buy', id: r.route[j], mult: 1 }
    assert.equal(new Set(r.options).size, 3)
    assert.throws(() => move(s, buy))
    move(s, { action: 'buff', key: r.options[0] })
    assert.throws(() => move(s, { action: 'buff', key: 'now' }))
    move(s, buy)
    move(s, { action: 'claim', serial: s.pending.serial })
  }
  assert.equal(s.run, null)
  assert.equal(s.xp, 6)
  assert.equal(s.plays + s.wins + s.total, 0)
  assert.equal(s.coins, s.lastRun.ok ? 1120 : 1000)
  assert.equal(s.coupons, s.lastRun.ok ? 5 : 3)
})
test('share, ad timer, replay and midnight reset', () => {
  const s = initial(),
    start = Date.UTC(2026, 10, 1, 12)
  move(s, { action: 'share' }, start)
  assert.throws(() => move(s, { action: 'share' }, start))
  for (let i = 0; i < 3; i++) {
    move(s, { action: 'adStart' }, start)
    assert.throws(() => move(s, { action: 'adEnd' }, start + 7999))
    move(s, { action: 'adEnd' }, start + 8000)
    assert.throws(() => move(s, { action: 'adEnd' }, start + 8001))
  }
  assert.throws(() => move(s, { action: 'adStart' }, start))
  assert.equal(s.coupons, 7)
  move(s, { action: 'share' }, start + 4 * 3600000)
  assert.equal(s.ads, 0)
  assert.equal(s.coupons, 8)
})
function client(api) {
  let p = {},
    cookie = '',
    guest = crypto.randomUUID()
  return async (action, params = {}, expected = 200) => {
    const raw = { action, guest, version: p.version, code: p.code, cloud: !!p.name, ...params }
    const response = await api(
      new Request('http://localhost/api/game', {
        method: 'POST',
        headers: { 'x-arcade': '1', 'content-type': 'application/json', cookie },
        body: JSON.stringify(raw),
      })
    )
    const result = await response.json()
    assert.equal(response.status, expected, result.error)
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
    if (result.state) p = result
    return result
  }
}
test('SQLite, cloud login on a second device, rankings, referrals and optimistic conflicts', async (t) => {
  const db = openStore(':memory:')
  t.after(() => db.close())
  const api = createApi(db)
  const one = client(api),
    two = client(api),
    friend = client(api)
  const account = { name: '像素玩家', password: crypto.randomUUID() }
  const a = await one('sync')
  const pending = await one('buy', { id: 0, mult: 1 })
  await one('buy', { id: 0, mult: 1, version: a.version }, 409)
  const serial = pending.state.pending.serial
  assert.equal((await one('sync')).state.pending.serial, serial)
  await one('claim', { serial })
  assert.equal((await one('board', { metric: 'plays' })).rows.length, 0)
  const saved = await one('register', account)
  assert.equal(saved.state.plays, 1)
  await two('sync')
  await two('login', { ...account, password: 'wrongpassword' }, 401)
  const same = await two('login', account)
  assert.deepEqual(same.state, saved.state)
  await two('share')
  await one('share', {}, 409)
  await one('sync')
  await friend('sync')
  await friend('register', { ...account, name: '第二位', ref: saved.code })
  const ticket = await friend('buy', { id: 1, mult: 1 })
  await friend('claim', { serial: ticket.state.pending.serial })
  const after = await one('invite', { available: 10000 })
  assert.equal(after.state.coupons, 5)
  await one('invite', {}, 400)
  for (const metric of ['total', 'wins', 'plays']) {
    const list = await one('board', { metric })
    assert.equal(list.rows.length, 2)
    assert.ok(list.rows[0][metric] >= list.rows[1][metric])
    assert.ok(list.myRank > 0)
    assert.deepEqual(Object.keys(list.rows[0]).sort(), ['name', 'plays', 'total', 'wins'])
  }
  assert.equal((await two('logout')).name, null)
  await two('connect', {}, 401)
})

test('Three.js ticket is solid and raycasting recovers foil coordinates after rotation', async () => {
  const THREE = await import('three')
  const { cardSpace } = await import('../arcade/space.mjs')
  const { outline, cells, W, H } = await import('../arcade/print.mjs')
  const body = new THREE.ExtrudeGeometry(
    new THREE.Shape(outline().map(([x, y]) => new THREE.Vector2(x - W / 2, H / 2 - y))),
    { depth: 14, bevelEnabled: true, bevelThickness: 2, bevelSize: 1, bevelSegments: 1 }
  )
  body.computeBoundingBox()
  assert.equal(body.boundingBox.max.z - body.boundingBox.min.z, 18)
  assert.ok(body.attributes.position.array.every(Number.isFinite))
  const space = cardSpace()
  for (const pose of [
    { x: 0, y: 0 },
    { x: 0.43, y: 0.5 },
    { x: -0.5, y: -0.35 },
  ]) {
    space.pose(pose, 0)
    assert.doesNotMatch(space.css(0.62), /NaN|Infinity/)
    for (const cell of cells) {
      const x = cell.x + cell.w / 2,
        y = cell.y + cell.h / 2
      const v = new THREE.Vector3(x - W / 2, H / 2 - y, 1)
        .applyMatrix4(space.group.matrixWorld)
        .project(space.camera)
      const hit = space.point(0.5 + v.x / 2, 0.5 - v.y / 2)
      assert.ok(Math.abs(x - hit.x) < 0.00001 && Math.abs(y - hit.y) < 0.00001)
    }
  }
})

test('replacement reward provider can reject unverified completion even after 8 seconds', async (t) => {
  const { game } = await import('../arcade/service.mjs')
  const db = openStore(':memory:')
  t.after(() => db.close())
  const guest = crypto.randomUUID()
  const auth = { mode: 'password', id: null }
  const initialPlayer = await game(db, { guest, action: 'sync' }, auth)
  const data = { guest, version: 0, code: initialPlayer.code }
  const started = await game(db, { ...data, action: 'adStart' }, auth)
  started.state.adStart -= 9000
  db.change('UPDATE players SET state=?', JSON.stringify(started.state))
  const end = { ...data, action: 'adEnd', version: 1 }
  const adapter = { verify: async ({proof}) => proof === 'verified' }
  await assert.rejects(game(db, end, auth, adapter), GameError)
  const success = await game(db, { ...end, proof: 'verified' }, auth, adapter)
  assert.equal(success.state.ads, 1)
  assert.equal(success.state.coupons, 4)
  await assert.rejects(game(db, { ...end, proof: 'verified' }, auth, adapter), GameError)
})
