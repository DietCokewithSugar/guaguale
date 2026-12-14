import {
  tickets,
  chance,
  odds,
  price,
  points,
  perks,
  symbols,
  lines,
  matches,
  buffs,
  rounds,
  goal,
} from './rules.mjs'

import { placement } from './rewards.mjs'

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok, message, status) {
  if (!ok) throw new GameError(message, status)
}
export function rand(n) {
  // Rejection sampling avoids bias on non-power-of-two ranges.
  const limit = 4294967296 - (4294967296 % n)
  const word = new Uint32Array(1)
  do {
    crypto.getRandomValues(word)
  } while (word[0] >= limit)
  return word[0] % n
}
const pick = (a) => a[rand(a.length)]
function sample(a, n) {
  const pool = [...a]
  return Array.from({ length: n }, () => pool.splice(rand(pool.length), 1)[0])
}
const nine = (fn) => Array.from({ length: 9 }, () => fn())
const positions = [0, 1, 2, 3, 4, 5, 6, 7, 8]

export function board(t, win, payout, mult) {
  let cells, target, hit
  const faces = symbols.slice(0, 6)
  // Generate the displayed pattern independently of the payout roll.
  do {
    cells = nine(() => pick(faces))
    if (t.rule === 'line' && win) {
      const icon = pick(faces)
      for (const i of pick(lines)) cells[i] = icon
    }
    if (t.rule === 'gold' && win) cells[rand(9)] = 'gold'
    if (t.rule === 'cash') {
      const amounts = [1, 2, 5, 12, 50, 1000].map((x) => x * t.price * mult).filter((x) => x !== payout)
      cells = sample([...amounts, ...amounts], 9)
      if (win) for (const i of sample(positions, 3)) cells[i] = payout
    }
    if (t.rule === 'number') {
      target = 10 + rand(90)
      cells = sample(
        Array.from({ length: 90 }, (_, i) => 10 + i).filter((n) => n !== target),
        9
      )
      if (win) cells[rand(9)] = target
    }
    if (t.rule === 'heart') for (const i of sample(positions, win ? 2 : rand(2))) cells[i] = 'heart'
    if (t.rule === 'center') {
      cells[4] = pick(['heart', 'gold'])
      if (win) cells[pick([0, 1, 2, 3, 5, 6, 7, 8])] = cells[4]
    }
    if (t.rule === 'seven') {
      cells = nine(() => rand(9) + 1)
      if (win) {
        const u = 5 + rand(5),
          v = 12 - u + rand(u - 2)
        cells.splice(rand(3) * 3, 3, ...sample([u, v, 21 - u - v], 3))
      }
    }
    hit = matches(t.rule, cells, target)
  } while (Boolean(hit.length) !== win)
  return { cells, hit, target }
}

const options = () => sample(Object.keys(buffs), 3)
export function today(s, now) {
  const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
  if (s.day !== day) Object.assign(s, { day, shared: false, ads: 0, adStart: 0 })
}
function completeRunTicket(s, a) {
  const r = s.run,
    b = r.mods,
    win = a.payout > 0
  const base = win ? 100 + b.echo * 35 + (r.previous ? 100 * b.chain : 0) : b.guard * 45
  a.score = Math.round((base + (r.step >= rounds - 2 ? b.last * 55 : 0)) * (1 + b.spark * 0.2))
  r.score += a.score
  r.previous = win
  r.step++
  if (r.step === rounds) {
    const ok = r.score >= goal
    const bonus = ok ? 120 : 0
    s.coins += bonus
    s.coupons += ok ? 2 : 0
    s.high = Math.max(s.high, r.score)
    s.lastRun = { score: r.score, ok, bonus }
    a.final = s.lastRun
    s.run = null
  } else r.options = options()
}

export function move(s, cmd, now = Date.now()) {
  today(s, now)
  const free = !s.pending
  switch (cmd.action) {
    case 'buy': {
      check(free, '请先刮完手上的票')
      const r = s.run
      const t = tickets[cmd.id],
        m = cmd.mult
      check(Number.isInteger(cmd.id) && t, '没有这张票')
      check(!r || (!r.options.length && r.route[r.step] === cmd.id && m === 1), '请先选择本轮强化')
      check(Number.isInteger(m) && m > 0 && m <= s.skills.multi + 1, '尚未解锁这个倍数')
      const cost = price(s, t, m)
      check(s.coins >= cost.coins, '金币不足，去领张免费券吧', 402)
      s.coins -= cost.coins
      s.coupons -= cost.coupons
      let roll = rand(100000)
      const tiers = odds(s, t)
      const tier = tiers.find((x) => (roll -= x.weight) < 0)
      const payout = tier ? t.price * m * tier.mult : 0
      s.pending = {
        serial: crypto.randomUUID(),
        id: t.id,
        mult: m,
        cost,
        payout,
        run: !!r,
        rate: chance(s, t),
        ...board(t, !!tier, payout, m),
      }
      break
    }
    case 'claim': {
      const a = s.pending
      check(a && a.serial === cmd.serial, '这张票已结算，请刷新存档', 409)
      const win = a.payout > 0
      if (s.run) completeRunTicket(s, a)
      else {
        a.refund = win ? 0 : Math.floor((tickets[a.id].price * a.mult * s.skills.refund) / 10)
        s.coins += a.payout + a.refund
        s.plays++
        s.total += a.payout
        s.wins += Number(win)
        s.streak = win ? s.streak + 1 : 0
        s.best = Math.max(s.best, a.payout)
      }
      s.xp++
      s.history.unshift({
        id: a.id,
        at: now,
        won: win,
        amount: a.run ? a.score : a.payout,
        run: a.run,
        mult: a.mult,
      })
      s.history.length = Math.min(s.history.length, 20)
      s.pending = null
      return a
    }
    case 'skill': {
      check(free, '请先刮完手上的票')
      const k = cmd.key
      check(typeof k === 'string' && Object.hasOwn(perks, k), '该技能不存在')
      const p = perks[k]
      check(!p.needs || s.skills[p.needs] > 0, '请先解锁前置技能')
      check(points(s) > 0 && s.skills[k] < p.max, '技能点不足或已满级')
      s.skills[k]++
      break
    }
    case 'start': {
      check(free && !s.run, '请先完成当前游戏')
      s.run = {
        step: 0,
        score: 0,
        options: options(),
        previous: null,
        route: sample(
          tickets.map((t) => t.id),
          rounds
        ),
        mods: Object.fromEntries(Object.keys(buffs).map((k) => [k, 0])),
      }
      break
    }
    case 'buff': {
      const r = s.run
      check(free && r && r.options.includes(cmd.key), '这张强化已失效')
      r.mods[cmd.key]++
      if (cmd.key === 'now') r.score += 80
      r.options = []
      break
    }
    case 'quit':
      check(free && s.run, '请先完成刮奖')
      s.run = null
      break
    case 'share':
      check(!s.shared, '今天已领取分享奖励')
      s.shared = true
      s.coupons++
      break
    case 'adStart':
      check(s.ads < placement.dailyLimit, '今日已看完 3 次演示')
      s.adStart = now
      break
    case 'adEnd':
      check(
        s.ads < placement.dailyLimit &&
          s.adStart &&
          now - s.adStart >= placement.seconds * 1000 &&
          now - s.adStart < 600000,
        '演示尚未播完或已过期'
      )
      s.ads++
      s.coupons++
      s.adStart = 0
      break
    case 'invite':
      check(cmd.available > s.invited, '暂无新邀请奖励')
      s.coupons += 2 * (cmd.available - s.invited)
      s.invited = cmd.available
      break
    default:
      throw new GameError('无效操作')
  }
  return null
}
