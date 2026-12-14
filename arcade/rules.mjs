// Public rules and presentation data. Only the server can issue or settle a ticket.
export const tickets = [
  [
    'JP',
    '日本',
    '东京',
    '招财猫',
    'LUCKY CAT',
    10,
    35,
    10,
    'line',
    '横、竖、斜连成 3 个相同图案',
    '#f9423d',
    '#a50e26',
    '#ff9460',
  ],
  [
    'CN',
    '中国',
    '成都',
    '金福满堂',
    'GOLDEN PANDA',
    20,
    38,
    13,
    'gold',
    '刮出一个金元宝即中奖',
    '#079681',
    '#003f50',
    '#67e2a1',
  ],
  [
    'GB',
    '英国',
    '伦敦',
    '皇家宝藏',
    'ROYAL TREASURE',
    30,
    41,
    16,
    'cash',
    '刮出 3 个相同金额即中奖',
    '#7845ce',
    '#361a84',
    '#cd88ff',
  ],
  [
    'US',
    '美国',
    '纽约',
    '幸运之星',
    'LUCKY STAR',
    50,
    44,
    20,
    'number',
    '任意号码与金色幸运号相同',
    '#2461dc',
    '#132968',
    '#50c9ff',
  ],
  [
    'FR',
    '法国',
    '巴黎',
    '甜心派对',
    'BONBON CLUB',
    80,
    47,
    23,
    'heart',
    '刮出 2 颗爱心即中奖',
    '#e93789',
    '#841652',
    '#ff97c5',
  ],
  [
    'AU',
    '澳大利亚',
    '悉尼',
    '丛林寻宝',
    'WILD WALK',
    100,
    50,
    26,
    'center',
    '外围任意图案与中心相同',
    '#148549',
    '#0b423a',
    '#9bde56',
  ],
  [
    'EG',
    '埃及',
    '开罗',
    '金字塔',
    'SUN TEMPLE',
    200,
    54,
    30,
    'seven',
    '任意一行数字之和为 21',
    '#e06d12',
    '#76341f',
    '#ffbd31',
  ],
].map(([code, country, city, name, en, price, chance, jackpot, rule, hint, base, dark, light], id) => ({
  id,
  code,
  country,
  city,
  name,
  en,
  price,
  chance,
  jackpot,
  rule,
  hint,
  base,
  dark,
  light,
}))
export const perks = {
  luck: { name: '幸运草', icon: 'clover', desc: '每级使中奖率增加 2 个百分点', max: 5 },
  gold: {
    name: '聚宝盆',
    icon: 'coin',
    desc: '每级使头奖概率提高 25%，减少普通奖的占比',
    max: 4,
    needs: 'luck',
  },
  multi: { name: '倍数增幅', icon: 'bolt', desc: '解锁 2 倍、3 倍票，花费与奖金同步翻倍', max: 2 },
  robot: { name: '自动刮奖', icon: 'bot', desc: '自动购买并刮开指定张数的票', max: 1 },
  speed: { name: '高速马达', icon: 'speed', desc: '缩短机器人每张票的刮奖时间', max: 2, needs: 'robot' },
  refund: {
    name: '零钱罐',
    icon: 'gift',
    desc: '未中奖时返还票面金额的 10% / 20%',
    max: 2,
    needs: 'multi',
  },
}
export const buffs = {
  lucky: ['幸运草', '本局中奖率 +8 个百分点', 'clover'],
  echo: ['双重回响', '每次中奖额外 +35 分', 'bolt'],
  chain: ['连击之星', '连续中奖时每次额外 +100 分', 'star'],
  guard: ['安全垫', '未中奖也能得到 45 分', 'heart'],
  spark: ['火力全开', '本局每次得分提高 20%', 'speed'],
  last: ['终局冲刺', '最后两轮每轮额外 +55 分', 'cup'],
  now: ['及时雨', '立即获得 80 分', 'gift'],
  swing: ['逆风翻盘', '上一轮未中奖时，中奖率 +20 个百分点', 'bot'],
}
export const rounds = 6,
  goal = 600
export function initial() {
  return {
    coins: 1000,
    coupons: 3,
    xp: 0,
    skills: { luck: 0, gold: 0, multi: 0, robot: 0, speed: 0, refund: 0 },
    wins: 0,
    total: 0,
    plays: 0,
    streak: 0,
    best: 0,
    pending: null,
    run: null,
    high: 0,
    lastRun: null,
    day: '',
    shared: false,
    ads: 0,
    adStart: 0,
    invited: 0,
    history: [],
  }
}
export const fmt = (n) => Number(n).toLocaleString('en-US')
export const level = (s) => 1 + Math.floor(s.xp / 5)
export const points = (s) => level(s) - 1 - Object.values(s.skills).reduce((a, b) => a + b, 0)
export const passive = (s) => Math.min(5, Math.floor(s.xp / 10))
export const chance = (s, t) => {
  const run = s.run
  const extra = run ? run.mods.lucky * 8 + (run.previous === false ? run.mods.swing * 20 : 0) : 0
  return Math.min(90, t.chance + passive(s) + 2 * s.skills.luck + extra)
}
// Per 100,000 draws. Payout distribution within the winning portion is public too.
export function odds(s, t) {
  const top = Math.round(t.jackpot * (1 + s.skills.gold * 0.25))
  const rest = chance(s, t) * 1000 - top
  const counts = [
    Math.floor(rest * 0.35),
    Math.floor(rest * 0.12),
    Math.floor(rest * 0.025),
    Math.floor(rest * 0.005),
  ]
  return [rest - counts.reduce((a, b) => a + b, 0), ...counts, top].map((weight, i) => ({
    weight,
    mult: [1, 2, 5, 12, 50, 1000][i],
  }))
}
export const price = (s, t, m) => {
  const value = t.price * m
  return s.run
    ? { coins: 0, coupons: 0 }
    : s.coupons >= value / 10
      ? { coins: 0, coupons: value / 10 }
      : { coins: value, coupons: 0 }
}
export const symbols = ['cherry', 'star', 'diamond', 'bell', 'clover', 'coin', 'heart', 'gold']
export const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]
export function matches(rule, cells, target) {
  const indices = cells.map((_, i) => i)
  switch (rule) {
    case 'line':
      return lines.find((l) => l.every((i) => cells[i] === cells[l[0]])) || []
    case 'gold':
      return indices.filter((i) => cells[i] === 'gold')
    case 'heart': {
      const hearts = indices.filter((i) => cells[i] === 'heart')
      return hearts.length >= 2 ? hearts : []
    }
    case 'cash':
      return indices.filter((i) => cells.filter((v) => v === cells[i]).length >= 3)
    case 'number':
      return indices.filter((i) => cells[i] === target)
    case 'center': {
      const same = indices.filter((i) => cells[i] === cells[4])
      return same.length > 1 ? same : []
    }
    case 'seven':
      return lines.slice(0, 3).find((l) => l.reduce((a, i) => a + cells[i], 0) === 21) || []
    default:
      return []
  }
}
