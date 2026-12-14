import { tickets, fmt } from './rules.mjs'
import { paintIcon } from './art.mjs'

export const W = 1280,
  H = 720
export const cells = Array.from({ length: 9 }, (_, i) => ({
  x: 608 + 202 * (i % 3),
  y: 125 + 166 * Math.floor(i / 3),
  w: 188,
  h: 152,
}))
export const px = '"Fusion Pixel 12px Proportional SC",sans-serif',
  num = '"Jersey 10",monospace'
export function sheet(w = W, h = H) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const images = {}
export async function preload() {
  await Promise.all(
    ['cat', 'friends']
      .map(async (name) => {
        const img = new Image()
        img.src = '/' + name + '.webp'
        await img.decode()
        images[name] = img
      })
      .concat([
        document.fonts.load('48px ' + px, '招财猫'),
        document.fonts.load('64px ' + num, '0123456789'),
      ])
  )
}
export function outline(inset = 0) {
  const a = inset,
    w = W - a,
    h = H - a
  const pts = [
    [a + 22, a],
    [514, a],
    [520, a + 12],
    [532, a + 22],
    [554, a + 22],
    [566, a + 12],
    [572, a],
    [w - 22, a],
    [w - 22, a + 8],
    [w - 8, a + 8],
    [w - 8, a + 22],
    [w, a + 22],
  ]
  for (let y = 52; y <= H - 52; y += 44)
    pts.push([w, y - 12], [w - 8, y - 12], [w - 8, y + 12], [w, y + 12])
  pts.push(
    [w, h - 22],
    [w - 8, h - 22],
    [w - 8, h - 8],
    [w - 22, h - 8],
    [w - 22, h],
    [572, h],
    [566, h - 12],
    [554, h - 22],
    [532, h - 22],
    [520, h - 12],
    [514, h],
    [a + 22, h],
    [a + 22, h - 8],
    [a + 8, h - 8],
    [a + 8, h - 22],
    [a, h - 22]
  )
  for (let y = H - 52; y >= 52; y -= 44)
    pts.push([a, y + 12], [a + 8, y + 12], [a + 8, y - 12], [a, y - 12])
  pts.push([a, a + 22], [a + 8, a + 22], [a + 8, a + 8], [a + 22, a + 8])
  return pts
}
function poly(g, pts, color) {
  g.beginPath()
  for (const p of pts) g.lineTo(...p)
  g.closePath()
  if (color) {
    g.fillStyle = color
    g.fill()
  }
}
function box(g, x, y, w, h, r, color) {
  g.fillStyle = color
  g.fillRect(x + r, y, w - 2 * r, h)
  g.fillRect(x, y + r, w, h - 2 * r)
  if (r > 6) g.fillRect(x + r / 2, y + r / 2, w - r, h - r)
}
function grad(g, y, h, cols) {
  const a = g.createLinearGradient(0, y, 0, y + h)
  cols.forEach((c, i) => a.addColorStop(i / (cols.length - 1), c))
  return a
}
function label(g, str, x, y, font, col, stroke, width = 6, maxWidth = 1200) {
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = width
    g.strokeText(str, x, y, maxWidth)
  }
  g.fillStyle = col
  g.fillText(str, x, y, maxWidth)
}
function glint(g, x, y, s, c = '#fff5b5') {
  const p = s / 10
  g.fillStyle = c
  g.fillRect(x - p, y - p * 5, 2 * p, 10 * p)
  g.fillRect(x - 5 * p, y - p, 10 * p, 2 * p)
  g.fillRect(x - p * 2, y - p * 2, 4 * p, 4 * p)
}
function title(g, t) {
  const n = t.name.length > 3 ? 104 : 132
  g.save()
  g.translate(279, 117)
  g.rotate(-0.065)
  const font = n + 'px ' + px
  for (const [offset, color, width] of [
    [12, '#531527', 27],
    [2, '#67142a', 24],
    [0, '#fff7ca', 13],
    [8, '#ef680a', 8],
    [0, '#ffcd25', 6],
  ])
    label(g, t.name, 0, offset, font, color, color, width, 440)
  label(g, t.name, 0, 0, font, grad(g, -60, 110, ['#fffdd1', '#ffe151', '#ffb316']), null, 0, 440)
  g.restore()
}
function poster(g, t, mult, run) {
  g.save()
  g.beginPath()
  g.rect(25, 25, 518, 670)
  g.clip()
  // Radial screen print behind the mascot.
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12
    const ray = (b) => [270 + 650 * Math.cos(b), 354 + 650 * Math.sin(b)]
    poly(g, [[270, 354], ray(a), ray(a + 0.121)], t.light + '66')
  }
  for (let side = 0; side < 2; side++) {
    g.save()
    if (side) {
      g.translate(547, 0)
      g.scale(-1, 1)
    }
    g.globalAlpha = 0.78
    for (const y of [203, 450]) {
      for (let j = 0; j < 4; j++) {
        g.beginPath()
        g.arc(22, y, 68 - j * 16, 0, Math.PI * 2)
        g.strokeStyle = '#ffdfa4'
        g.lineWidth = 7
        g.stroke()
      }
      box(g, 10, y + 36, 135, 15, 6, '#ffedbb')
      box(g, 10, y + 60, 97, 11, 4, '#ffedbb')
    }
    g.restore()
  }
  for (const [x, y, s] of [
    [83, 173, 27],
    [123, 306, 30],
    [475, 496, 28],
    [75, 380, 48],
    [510, 334, 35],
    [119, 531, 34],
    [451, 61, 32],
    [58, 78, 36],
  ])
    glint(g, x, y, s)
  const source = images[t.id ? 'friends' : 'cat']
  if (source) {
    const z = t.id - 1
    const size = source.width / (t.id ? 3 : 1)
    g.imageSmoothingEnabled = false
    g.drawImage(
      source,
      t.id ? (z % 3) * size : 0,
      t.id ? Math.floor(z / 3) * size : 0,
      size,
      size,
      71,
      165,
      421,
      421
    )
  }
  title(g, t)
  box(g, 50, 565, 458, 105, 18, '#67142a')
  box(g, 53, 560, 452, 102, 16, '#ffdd6a')
  box(g, 59, 566, 440, 90, 12, t.dark)
  label(g, run ? '本局目标' : '最高奖金', 278, 564, '32px ' + px, '#fffad8', t.dark, 13)
  const val = run ? '600 PTS' : fmt(t.price * 1000 * mult)
  const textSize = val.length > 6 ? 83 : 94
  g.font = textSize + 'px ' + num
  if (!run) paintIcon(g, 'coin', 238 - g.measureText(val).width / 2, 616, 60)
  label(g, val, run ? 278 : 315, 620, textSize + 'px ' + num, '#ffdd42', '#792222', 4, 352)
  g.restore()
}
export function printTicket(t, mult, run, order, done, serial) {
  const c = sheet(),
    g = c.getContext('2d')
  poly(g, outline(), '#54132a')
  poly(g, outline(5), '#ffbc48')
  poly(g, outline(10), '#fff0b3')
  poly(g, outline(17), t.dark)
  poly(g, outline(23), grad(g, 0, H, [t.base, t.base, t.dark]))
  poster(g, t, mult, run)
  g.fillStyle = '#ffdd9f'
  for (let y = 44; y < 687; y += 28) g.fillRect(540, y, 6, 16)
  // Play field and print registration.
  box(g, 569, 46, 665, 622, 17, t.dark)
  box(g, 574, 42, 655, 620, 16, '#ffc558')
  box(g, 578, 46, 647, 612, 14, '#fff2c8')
  const rule = t.rule === 'number' && order ? '幸运号 ' + order.target + ' · 对中即中奖' : t.hint
  label(g, rule, 902, 86, '36px ' + px, t.dark, t.dark, 1, 539)
  glint(g, 616, 84, 28, t.base)
  glint(g, 1186, 84, 28, t.base)
  box(g, 592, 110, 619, 514, 10, t.dark)
  box(g, 596, 114, 611, 506, 9, '#8b3434')
  for (const [i, b] of cells.entries()) {
    const { x, y, w, h } = b
    const hit = done && order?.hit.includes(i)
    box(g, x, y, w, h, 9, hit ? '#ff940a' : i === 4 && t.rule === 'center' ? '#dc840c' : '#d69663')
    box(g, x + 4, y + 4, w - 8, h - 8, 7, hit ? '#ffdf47' : '#fff4cf')
    if (hit) box(g, x + 10, y + 10, w - 20, h - 20, 6, '#fff7a7')
    if (order) {
      const value = order.cells[i]
      if (typeof value === 'number')
        label(
          g,
          fmt(value),
          x + w / 2,
          y + h / 2 + 5,
          (t.rule === 'cash' ? 57 : 88) + 'px ' + num,
          t.dark,
          null,
          0,
          159
        )
      else paintIcon(g, value, x + w / 2, y + h / 2, 105)
    }
  }
  const text = (order?.serial?.slice(0, 8) || serial).toUpperCase()
  label(g, t.code + ' ' + text.slice(0, 4) + ' ' + text.slice(4), 762, 642, '26px monospace', t.dark)
  for (let i = 0, x = 942; x < 1180; i++) {
    const w = [4, 2, 2, 6, 3, 2, 5, 2][(i + (text.charCodeAt(i % 8) || 0)) % 8]
    g.fillStyle = t.dark
    g.fillRect(x, 630, w, 22)
    x += w + 3
  }
  return c
}
export function foil() {
  const c = sheet(),
    g = c.getContext('2d')
  let seed = 41
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const { x, y, w, h } of cells) {
    box(g, x, y, w, h, 8, '#7c7d9e')
    box(g, x + 1, y + 1, w - 2, h - 7, 8, '#f4f1fe')
    box(g, x + 4, y + 6, w - 8, h - 15, 6, grad(g, y, h, ['#aeaecb', '#dadceb', '#bfc2db', '#a1a4c0']))
    g.save()
    g.beginPath()
    g.rect(x + 7, y + 7, w - 14, h - 17)
    g.clip()
    for (let i = -200; i < 200; i += 102) {
      for (const [j, d] of [
        [0, 30],
        [40, 8],
      ]) {
        const a = x + i + j
        poly(
          g,
          [
            [a, y + h],
            [a + h, y],
            [a + h + d, y],
            [a + d, y + h],
          ],
          '#ffffff44'
        )
      }
    }
    for (let k = 0; k < 750; k++) {
      g.fillStyle = rnd() > 0.5 ? '#ffffff40' : '#62648924'
      g.fillRect(x + rnd() * w, y + rnd() * h, 2, 2)
    }
    g.restore()
    label(g, '?', x + w / 2, y + 87, '110px ' + num, '#f5f5ff')
    label(g, '?', x + w / 2, y + 81, '110px ' + num, '#898cae')
    glint(g, x + 37, y + 42, 19, '#ffffffc4')
    glint(g, x + 151, y + 105, 27, '#ffffffc4')
  }
  return c
}
