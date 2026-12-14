import * as THREE from 'three'
import { W, H, cells, foil, outline, printTicket, sheet, preload } from './print.mjs'
import { paintIcon } from './art.mjs'

import { vw, vh, cardSpace } from './space.mjs'
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const now = () => performance.now()
function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  return t
}
function setup3D(canvas, gl, film) {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const { camera, group, pose, point } = cardSpace()
  scene.add(group)
  const shape = new THREE.Shape(outline().map(([x, y]) => new THREE.Vector2(x - W / 2, H / 2 - y)))
  const stock = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 14,
      bevelEnabled: true,
      bevelThickness: 2,
      bevelSize: 1,
      bevelSegments: 1,
    }),
    new THREE.MeshStandardMaterial({ color: 0xffcf77, roughness: 0.82 })
  )
  stock.position.z = -17
  group.add(stock)
  const surface = new THREE.PlaneGeometry(W, H)
  const paper = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.01 }))
  group.add(paper)
  const mask = texture(film)
  const silver = new THREE.Mesh(
    surface,
    new THREE.MeshBasicMaterial({ transparent: true, map: mask, alphaTest: 0.01 })
  )
  silver.position.z = 1
  group.add(silver)
  const sun = new THREE.DirectionalLight(0xfff6ed, 2.5)
  sun.position.set(-400, 600, 920)
  scene.add(sun, new THREE.AmbientLight(0xffedd3, 1.7))

  const face = sheet(140, 140)
  const fg = face.getContext('2d')
  fg.fillStyle = '#fabc25'
  fg.fillRect(0, 0, 140, 140)
  paintIcon(fg, 'coin', 70, 70, 140)
  paintIcon(fg, 'star', 70, 68, 65)
  const coinTex = texture(face)
  const rim = new THREE.MeshStandardMaterial({
    color: 0xf1950c,
    metalness: 0.32,
    roughness: 0.35,
    flatShading: true,
  })
  const gleam = new THREE.MeshStandardMaterial({ map: coinTex, metalness: 0.24, roughness: 0.29 })
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(52, 52, 14, 36), [rim, gleam, gleam])
  const edges = new THREE.EdgesGeometry(coin.geometry, 5)
  coin.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x8b450c })))
  group.add(coin)
  const scraps = []
  const chipGeo = new THREE.BoxGeometry(1, 1, 1)
  const mats = [0xffffff, 0xc5c6e5, 0x8f91b3, 0xffdf4a, 0x61fadd, 0xff7989].map(
    (color) => new THREE.MeshBasicMaterial({ color })
  )
  for (let i = 0; i < 64; i++) {
    const p = new THREE.Mesh(chipGeo, mats[i % 3])
    p.visible = false
    group.add(p)
    scraps.push(p)
  }
  let cursor = 0
  return {
    resize(w, h) {
      const scale = Math.min(2, devicePixelRatio, 1920 / w)
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    },
    print(c) {
      const material = paper.material
      if (material.map) material.map.dispose()
      material.map = texture(c)
      material.needsUpdate = true
    },
    dirty() {
      mask.needsUpdate = true
    },
    point,
    emit(x, y, win = false) {
      if (reduce()) return
      const p = scraps[cursor++ % scraps.length]
      p.visible = true
      p.position.set(x - W / 2, H / 2 - y, 10)
      const speed = win ? 2.8 : 1
      const size = (3 + Math.random() * 6) * speed
      p.scale.set(size, size * 0.6, 2)
      p.material = mats[(win ? 3 : 0) + (cursor % 3)]
      p.userData = {
        birth: now(),
        dx: (Math.random() - 0.5) * 10 * speed,
        dy: (1 + Math.random() * 6) * speed,
        dz: Math.random() * 4,
        life: win ? 1100 : 485,
      }
    },
    draw(t, dt, pointer, down, tilt, deal, live) {
      const a = reduce() ? 0 : deal
      pose(tilt, a)
      coin.visible = live && a < 0.2 && Boolean(pointer)
      if (coin.visible) {
        coin.position.set(pointer.x - W / 2 + 13, H / 2 - pointer.y + 25, down ? 38 : 55)
        coin.rotation.set(1.03, Math.sin(t * 0.003) * 0.21, -0.58)
      }
      for (const p of scraps)
        if (p.visible) {
          const b = p.userData
          if (t - b.birth > b.life) {
            p.visible = false
            continue
          }
          p.position.x += b.dx * dt
          p.position.y += b.dy * dt
          p.position.z = Math.max(3, p.position.z + b.dz * dt)
          b.dy -= 0.36 * dt
          b.dz -= 0.27 * dt
          p.rotation.z += 0.17 * dt
          p.rotation.x += 0.24 * dt
        }
      renderer.render(scene, camera)
    },
    dispose() {
      const trash = new Set()
      scene.traverse((o) => {
        if (o.geometry) trash.add(o.geometry)
        if (o.material)
          for (const m of [o.material].flat()) {
            trash.add(m)
            if (m.map) trash.add(m.map)
          }
      })
      trash.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}
// Accessible software path for browsers without WebGL2. It uses the same mask and game state.
function software(canvas, film) {
  const ctx = canvas.getContext('2d')
  const space = cardSpace()
  let ratio = 1
  const chips = []
  canvas.width = vw
  canvas.height = vh
  let paper
  return {
    resize(w) {
      ratio = w / vw
    },
    print(c) {
      paper = c
    },
    dirty() {},
    point: space.point,
    emit(x, y, win = false) {
      if (reduce()) return
      if (chips.length >= 60) chips.shift()
      const z = win ? 2.3 : 1
      chips.push({
        x: x + 70,
        y: y + 68,
        dx: (Math.random() - 0.5) * 10 * z,
        dy: -Math.random() * 7 * z,
        color: (win ? ['#fae559', '#8bffc5', '#ff9484'] : ['#fff', '#bcbeef', '#8c93b2'])[
          Math.floor(Math.random() * 3)
        ],
        size: 7 * z,
        until: now() + (win ? 1020 : 355),
      })
    },
    dispose() {
      canvas.style.transform = ''
    },
    draw(t, dt, pointer, down, tilt, deal, live) {
      space.pose(tilt, reduce() ? 0 : deal)
      canvas.style.transform = space.css(ratio)
      ctx.clearRect(0, 0, vw, vh)
      ctx.drawImage(paper, 70, 68)
      ctx.drawImage(film, 70, 68)
      for (let i = chips.length - 1; i >= 0; i--) {
        const b = chips[i]
        if (b.until < t) {
          chips.splice(i, 1)
          continue
        }
        b.x += b.dx * dt
        b.y += b.dy * dt
        b.dy += 0.37 * dt
        ctx.fillStyle = b.color
        ctx.fillRect(b.x, b.y, b.size, b.size * 0.55)
      }
      if (pointer && live) paintIcon(ctx, 'coin', pointer.x + 94, pointer.y + 45, 100)
    },
  }
}

export async function createStage(canvas, actions) {
  const film = foil(),
    clean = foil(),
    g = film.getContext('2d')
  let view
  try {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
    if (gl) view = setup3D(canvas, gl, film)
  } catch (error) {
    console.warn('WebGL unavailable', error)
  }
  canvas.dataset.renderer = view ? 'three' : 'canvas'
  view ??= software(canvas, film)
  await preload()
  view.resize(canvas.clientWidth || vw, canvas.clientHeight || vh)
  let ticket,
    mult,
    run,
    order,
    done,
    serial,
    stamp,
    frame = 0,
    last = now(),
    activeUntil = 0,
    start = -1000
  let held = false,
    prev = null,
    pointer = null,
    auto = null,
    dirty = false,
    waiting = false,
    ready = false
  let tilt = { x: 0, y: 0 },
    dest = { x: 0, y: 0 },
    n = 0,
    counts,
    marked
  const samples = 16 * 12
  const fmt = () => view.print(printTicket(ticket, mult, run, order, done, serial))
  function wake(ms = 550) {
    activeUntil = Math.max(activeUntil, now() + ms)
    if (!frame) frame = requestAnimationFrame(render)
  }
  function reset() {
    g.clearRect(0, 0, W, H)
    g.drawImage(clean, 0, 0)
    counts = new Uint16Array(9)
    marked = new Uint8Array(9 * samples)
    n = 0
    prev = null
    pointer = null
    held = false
    auto = null
    dirty = true
    waiting = false
    ready = false
  }
  function stroke(p, r) {
    if (!p || ready || done) return
    const a = prev || p
    const len = Math.hypot(p.x - a.x, p.y - a.y)
    const steps = Math.min(28, 1 + Math.ceil(len / 25))
    g.globalCompositeOperation = 'destination-out'
    g.beginPath()
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((p.x - a.x) * i) / steps,
        y = a.y + ((p.y - a.y) * i) / steps
      g.moveTo(x + r, y)
      g.arc(x, y, r, 0, Math.PI * 2)
      for (let k = 0; k < 9; k++) {
        const b = cells[k]
        if (
          counts[k] === samples ||
          Math.abs(x - b.x - b.w / 2) > r + b.w / 2 ||
          Math.abs(y - b.y - b.h / 2) > r + b.h / 2
        )
          continue
        for (let j = 0; j < samples; j++) {
          const pos = samples * k + j
          if (marked[pos]) continue
          const dx = b.x + (((j % 16) + 0.5) * b.w) / 16 - x
          const dy = b.y + ((Math.floor(j / 16) + 0.5) * b.h) / 12 - y
          if (dx * dx + dy * dy < r * r) {
            marked[pos] = 1
            counts[k]++
            n++
          }
        }
        if (counts[k] >= samples * 0.56) {
          g.clearRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2)
          n += samples - counts[k]
          counts[k] = samples
        }
      }
    }
    g.fill()
    g.globalCompositeOperation = 'source-over'
    prev = p
    dirty = true
    wake()
    if (len > 3 || steps === 1) {
      for (let i = 0; i < 3; i++) view.emit(p.x + Math.random() * 35, p.y)
      actions.rub()
    }
    if (n >= samples * 8.65 || counts.every((v) => v > samples * 0.35)) finish()
  }
  function finish() {
    if (ready || done) return
    ready = true
    auto = null
    pointer = null
    held = false
    g.clearRect(0, 0, W, H)
    dirty = true
    wake(800)
    if (order && !waiting) {
      waiting = true
      actions.finish(order.serial)
    }
  }
  function render(t) {
    frame = 0
    if (!ticket) return
    const dt = Math.min(3, (t - last) / 16.667)
    last = t
    const deal = Math.pow(1 - Math.min(1, Math.max(0, t - start) / 430), 3)
    if (auto && order && !done) {
      const progress = Math.min(1, (t - auto.start) / auto.duration)
      const segment = Math.min(2, Math.floor(progress * 3))
      let x = progress * 3 - segment
      if (segment === 1) x = 1 - x
      pointer = { x: 603 + x * 605, y: 201 + segment * 166 }
      stroke(pointer, 105)
      if (progress >= 1) finish()
    }
    if (dirty) {
      view.dirty()
      dirty = false
    }
    for (const key of ['x', 'y']) tilt[key] += (dest[key] - tilt[key]) * 0.23
    view.draw(t, dt, pointer, held, tilt, deal, !done && !ready)
    if ((activeUntil > t || auto) && !frame) frame = requestAnimationFrame(render)
  }
  function locate(e) {
    const rect = canvas.parentElement.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height
    if (!held && !reduce()) dest = { x: x - 0.5, y: y - 0.5 }
    const p = view.point(x, y)
    if (p && p.x >= 585 && p.x < 1222 && p.y > 98 && p.y < 627) return p
    return null
  }
  const handlers = {
    pointerdown(e) {
      if (done || ready || auto || held || e.button !== 0 || !actions.allowed()) return
      const p = locate(e)
      if (!p) return
      e.preventDefault()
      held = true
      canvas.setPointerCapture(e.pointerId)
      pointer = p
      prev = null
      if (!order) actions.buy()
      stroke(p, e.pointerType === 'touch' ? 77 : 65)
    },
    pointermove(e) {
      if (!ticket || auto || ready || done) return
      pointer = locate(e)
      canvas.style.cursor = pointer ? 'none' : 'default'
      if (held && pointer) stroke(pointer, e.pointerType === 'touch' ? 77 : 65)
      else prev = null
      wake(400)
    },
    pointerup(e) {
      held = false
      prev = null
      if (e.pointerType !== 'mouse') pointer = null
      wake()
    },
    pointercancel() {
      held = false
      prev = null
      pointer = null
      wake()
    },
    pointerleave() {
      dest = { x: 0, y: 0 }
      pointer = null
      prev = null
      wake()
    },
  }
  for (const [k, h] of Object.entries(handlers)) canvas.addEventListener(k, h)
  const resize = new ResizeObserver(() => {
    if (canvas.clientWidth) {
      view.resize(canvas.clientWidth, canvas.clientHeight)
      wake()
    }
  })
  resize.observe(canvas)
  return {
    update(info) {
      const changed = stamp !== info.stamp
      stamp = info.stamp
      ticket = info.ticket
      mult = info.mult
      run = info.run
      serial = info.serial
      const before = done
      order = info.order
      done = info.done
      if (changed) {
        reset()
        start = stamp <= 1 ? -1000 : now()
      }
      if (done) {
        g.clearRect(0, 0, W, H)
        dirty = true
        pointer = null
        auto = null
        canvas.style.cursor = 'default'
        if (!before && order.hit.length)
          for (let i = 0; i < 60; i++) view.emit(245 + Math.random() * 800, 420, true)
      }
      fmt()
      if (changed) {
        view.dirty()
        view.draw(now(), 0, pointer, false, tilt, stamp <= 1 ? 0 : 1, !done)
      }
      wake(1200)
      if (ready && order && !done && !waiting) {
        waiting = true
        actions.finish(order.serial)
      }
    },
    auto(ms) {
      if (!done && !ready) {
        auto = { start: now(), duration: reduce() ? 100 : ms }
        prev = null
        wake(1200)
      }
    },
    reset() {
      reset()
      wake()
    },
    dispose() {
      resize.disconnect()
      cancelAnimationFrame(frame)
      view.dispose()
      for (const [k, h] of Object.entries(handlers)) canvas.removeEventListener(k, h)
    },
  }
}
