'use client'
import React, { useState, useEffect, useRef } from 'react'
import {
  initial,
  tickets,
  level,
  points,
  price,
  chance,
  fmt,
  perks,
  passive,
  odds,
  rounds,
  goal,
  buffs,
} from './rules.mjs'
import { iconURL } from './art.mjs'
import { sound, initSound, toggle } from './sound.mjs'

import { placement } from './rewards.mjs'

function newGuestKey() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('')
}
const urls = {}
const names = ['票券商店', '能力树', '环球挑战', '排行榜', '免费领票']
const navigation = ['shop', 'tree', 'swords', 'cup', 'gift']
const labels = ['累计奖金', '中奖次数', '刮奖次数']
const metrics = ['total', 'wins', 'plays']

function Icon({ name, size = 28 }) {
  return (
    <img
      aria-hidden="true"
      alt=""
      className={'icon ' + name}
      draggable={false}
      width={size}
      height={size}
      src={(urls[name] ??= iconURL(name))}
    />
  )
}
function Mascot({ id }) {
  const z = id - 1
  return (
    <span
      className="mascot"
      style={
        id
          ? {
              backgroundImage: 'url(/friends.webp)',
              backgroundSize: '300% 200%',
              backgroundPosition: (z % 3) * 50 + '% ' + Math.floor(z / 3) * 100 + '%',
            }
          : { backgroundImage: 'url(/cat.webp)' }
      }
    />
  )
}
function Flag({ code }) {
  return <span aria-hidden="true" className={'flag ' + code} />
}
function Money({ n, coupon = false }) {
  return (
    <span className="money">
      <Icon name={coupon ? 'ticket' : 'coin'} size={22} />
      {fmt(n)}
    </span>
  )
}
function Speaker({ on }) {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 8H6V6H8V4H10V2H13V22H10V20H8V18H6V16H2Z" />
      {on ? (
        <path d="M15 8H17V10H19V14H17V16H15V14H16V10H15ZM17 4H19V6H21V8H23V16H21V18H19V20H17V18H19V16H21V8H19V6H17Z" />
      ) : (
        <path d="M15 8H17V10H19V8H21V10H19V14H21V16H19V14H17V16H15V14H17V10H15Z" />
      )}
    </svg>
  )
}
function Modal({ title, icon, close, children, wide }) {
  const dialog = useRef()
  useEffect(() => {
    const d = dialog.current
    d.showModal()
    const fn = (e) => {
      e.preventDefault()
      close()
    }
    d.addEventListener('cancel', fn)
    return () => {
      d.removeEventListener('cancel', fn)
      d.close()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      className={wide ? 'wide' : ''}
    >
      <article className="panel">
        <div className="panelTitle">
          <Icon name={icon} size={32} />
          <h2>{title}</h2>
          <button className="close" aria-label="关闭" onClick={close}>
            ×
          </button>
        </div>
        <div className="scroll">{children}</div>
      </article>
    </dialog>
  )
}
function RewardVideo({ finish }) {
  const [elapsed, set] = useState(0)
  useEffect(() => {
    let t = performance.now(),
      time = 0
    const id = setInterval(() => {
      const current = performance.now()
      if (!document.hidden) time += Math.min(current - t, 250)
      t = current
      set(Math.min(placement.seconds, time / 1000))
      if (time >= placement.seconds * 1000) {
        clearInterval(id)
        finish()
      }
    }, 100)
    return () => clearInterval(id)
  }, [])
  const i = Math.min(3, Math.floor(elapsed / 2))
  return (
    <div className="ad" style={{ '--scene': tickets[[0, 1, 4, 6][i]].base }}>
      <span>激励广告演示 · 非商业内容</span>
      <Mascot key={i} id={[0, 1, 4, 6][i]} />
      <h2>{['东京 · 招财猫', '成都 · 金福满堂', '巴黎 · 甜心派对', '下一站，开罗！'][i]}</h2>
      <p>环球刮刮乐　{Math.ceil(placement.seconds - elapsed)} 秒</p>
      <progress max={placement.seconds} value={elapsed} />
    </div>
  )
}
function Rank({ api, player, login }) {
  const [key, choose] = useState(0),
    [data, set] = useState(null),
    [v, refresh] = useState(0)
  useEffect(() => {
    let alive = true
    set(null)
    api('board', { metric: metrics[key] })
      .then((x) => {
        if (alive) set(x)
      })
      .catch(() => {
        if (alive) set({ error: true })
      })
    return () => {
      alive = false
    }
  }, [key, v])
  const rows = data?.rows || []
  return (
    <>
      <div className="tabs">
        {labels.map((l, i) => (
          <button key={i} aria-pressed={key === i} onClick={() => choose(i)}>
            {l}
          </button>
        ))}
      </div>
      {!data ? (
        <p>正在读取榜单…</p>
      ) : data.error ? (
        <button className="primary" onClick={() => refresh(v + 1)}>
          重新加载
        </button>
      ) : (
        <>
          <p className="sub">
            全服大厅 · 前 50 名　
            {player.name ? '我的排名 ' + (data.myRank || '暂未上榜') : '游客成绩暂不上榜'}
          </p>
          {rows.length ? (
            <table>
              <thead>
                <tr>
                  <th>排名</th>
                  <th>玩家</th>
                  <th>{labels[key]}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr className={player.name === p.name ? 'mine' : ''} key={p.name}>
                    <td>{1 + rows.findIndex((r) => r[metrics[key]] === p[metrics[key]])}</td>
                    <td>{p.name}</td>
                    <td>{fmt(p[metrics[key]])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">
              <Icon name="cup" size={62} />
              <h3>等待第一位上榜玩家</h3>
              <p>注册角色后，在大厅刮开一张票即可上榜。</p>
            </div>
          )}
          {!player.name && (
            <button className="primary full" onClick={login}>
              登录 / 注册
            </button>
          )}
        </>
      )}
    </>
  )
}
function Login({ p, submit, busy, create, err }) {
  const hosted = p.auth === 'host'
  const [register, change] = useState(!!create)
  const [name, setName] = useState(''),
    [password, setPassword] = useState('')
  if (hosted && !register)
    return (
      <>
        <p>登录后可跨设备同步余额、技能和刮奖记录，参加全服排行。首次创建角色会保留当前游客进度。</p>
        {p.authenticated ? (
          <button className="primary full" disabled={busy} onClick={() => submit('connect')}>
            使用当前账号登录
          </button>
        ) : (
          <a className="primary full" href="/signin-with-chatgpt?return_to=%2F%3Fconnect%3D1" target="_top">
            使用 ChatGPT 登录
          </a>
        )}
        {err && <p role="alert">{err}</p>}
      </>
    )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(register ? 'register' : 'login', { name, password })
      }}
    >
      {!hosted && (
        <div className="tabs">
          {['登录', '注册'].map((s, i) => (
            <button
              type="button"
              key={s}
              aria-pressed={Boolean(i) === register}
              onClick={() => change(!!i)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <p>
        {register
          ? '为角色取个公开昵称，保留当前游客进度并加入排行榜。'
          : '登录后继续上次的云端进度。新建账号可继承当前游客进度。'}
      </p>
      <label>
        玩家昵称
        <input
          required
          minLength={2}
          maxLength={14}
          autoComplete="username"
          placeholder="2–14 个字符"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {!hosted && (
        <label>
          密码
          <input
            required
            type="password"
            minLength={8}
            maxLength={128}
            autoComplete={register ? 'new-password' : 'current-password'}
            placeholder="至少 8 个字符"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}
      {err && <p role="alert">{err}</p>}
      <button className="primary full" disabled={busy}>
        {register ? '创建角色' : '登录'}
      </button>
    </form>
  )
}

export default class Arcade extends React.Component {
  state = {
    p: { state: initial(), code: '00000000' },
    index: 0,
    mult: 1,
    modal: null,
    muted: false,
    ready: false,
    busy: false,
    result: null,
    stamp: 0,
    robot: 0,
    create: false,
    notice: '',
    error: '',
    failed: false,
    stageReady: false,
    shareUrl: '',
  }
  canvas = React.createRef()
  busy = false
  mounted = false
  componentDidMount() {
    this.mounted = true
    const mount = (this.mount = Symbol())
    this.guest = localStorage.getItem('gg-guest') || newGuestKey()
    localStorage.setItem('gg-guest', this.guest)
    const muted = localStorage.getItem('gg-mute') === '1'
    toggle(!muted)
    this.setState({ muted })
    const params = new URLSearchParams(location.search)
    if (params.get('ref')) localStorage.setItem('gg-invite', params.get('ref'))
    this.sync(params.get('connect') === '1')
    import('./scene.mjs')
      .then(async ({ createStage }) => {
        if (!this.mounted || mount !== this.mount) return
        const stage = await createStage(this.canvas.current, {
          buy: () => this.buy(false),
          finish: this.settle,
          rub: () => sound('rub'),
          allowed: () => this.available() && !this.state.result,
        })
        if (!this.mounted || mount !== this.mount) return stage.dispose()
        this.stage = stage
        this.setState({ stageReady: true })
      })
      .catch((e) => {
        console.error(e)
        this.setState({ failed: true, error: '票面载入失败，请刷新页面' })
      })
    document.addEventListener('keydown', this.keys)
    document.addEventListener('visibilitychange', this.pause)
  }
  componentWillUnmount() {
    this.mounted = false
    this.stage?.dispose()
    clearTimeout(this.timer)
    clearTimeout(this.msgTimer)
    document.removeEventListener('keydown', this.keys)
    document.removeEventListener('visibilitychange', this.pause)
  }
  componentDidUpdate(_, before) {
    if (!this.stage) return
    const { index, mult, p, stamp, result, stageReady, ready } = this.state
    const s = p.state
    if (!stageReady || !ready) return
    if (
      before.stamp !== stamp ||
      before.index !== index ||
      before.mult !== mult ||
      before.result !== result ||
      before.p.state.pending !== s.pending ||
      !before.stageReady ||
      !before.ready
    ) {
      this.stage.update({
        stamp,
        ticket: tickets[index],
        mult,
        run: s.run || result?.run,
        order: result || s.pending,
        done: !!result,
        serial: p.code.slice(-4) + (s.xp + 1).toString().padStart(4, '0'),
      })
    }
  }
  keys = (e) => {
    if (e.repeat || this.state.modal || e.target.closest('button,input,a,select')) return
    if (e.key === 'ArrowLeft') this.cycle(-1)
    if (e.key === 'ArrowRight') this.cycle(1)
    if (e.code === 'Space') {
      e.preventDefault()
      initSound()
      this.quick()
    }
  }
  pause = () => {
    if (document.hidden && this.state.robot) this.stop()
  }
  toast = (msg) => {
    clearTimeout(this.msgTimer)
    this.setState({ notice: msg })
    this.msgTimer = setTimeout(() => this.setState({ notice: '' }), 2600)
  }
  stop = () => {
    clearTimeout(this.timer)
    this.setState({ robot: 0 })
  }
  open = (modal, extra = {}) => {
    if (this.busy || this.animating || !this.state.ready) return
    this.stop()
    this.setState({ modal, error: '', notice: '', shareUrl: '', create: false, confirm: false, ...extra })
  }
  close = () => this.setState({ modal: null, error: '', notice: '', create: false })
  api = async (action, params = {}) => {
    const p = this.state.p
    const body = { action, version: p.version, code: p.code, guest: this.guest, cloud: !!p.name, ...params }
    const r = await fetch('/api/game', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Arcade': '1' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(13000),
    })
    const res = await r.json()
    if (!r.ok) throw Object.assign(new Error(res.error || '操作失败'), { status: r.status })
    return res
  }
  hydrate = (p, cb) => {
    const s = p.state,
      r = s.run
    localStorage.setItem('gg-cloud', p.name ? '1' : '0')
    this.animating = false
    clearTimeout(this.timer)
    this.setState(
      (a) => ({
        p,
        index: s.pending?.id ?? r?.route[r.step] ?? a.index,
        mult: s.pending?.mult || 1,
        ready: true,
        failed: false,
        error: '',
        robot: 0,
        stamp: a.stamp + 1,
        result: null,
        modal: r?.options.length ? 'swords' : null,
      }),
      cb
    )
  }
  sync = async (connect) => {
    try {
      const p = await this.api('sync', { cloud: localStorage.getItem('gg-cloud') === '1' })
      if (this.mounted)
        this.hydrate(p, () => {
          if (connect && !p.name) {
            history.replaceState(null, '', location.pathname)
            this.login('connect')
          }
        })
    } catch {
      this.setState({ failed: true, error: '暂时无法读取存档，请重试' })
    }
  }
  send = async (action, params, after) => {
    if (this.busy) return
    this.busy = true
    this.setState({ busy: true, error: '' })
    try {
      const p = await this.api(action, params)
      this.busy = false
      if (!this.mounted) return
      this.setState({ busy: false }, () => after(p))
    } catch (e) {
      this.busy = false
      this.animating = false
      this.stop()
      const msg = e.status ? e.message : '连接中断，正在重新读取存档'
      this.setState({ busy: false, error: msg })
      if (action === 'buy' || action === 'claim') this.stage?.reset()
      if (e.status === 409 || !e.status || action === 'claim' || (e.status === 401 && this.state.p.name))
        await this.sync()
      else if (e.status === 402) this.open('gift')
      this.toast(msg)
    }
  }
  available = () => {
    const a = this.state
    return (
      a.ready && a.stageReady && !a.modal && !this.busy && !this.animating && !a.p.state.run?.options.length
    )
  }
  login = (action, details = {}) =>
    this.send(action, { ...details, ref: localStorage.getItem('gg-invite') }, (p) => {
      if (p.create) {
        this.open('login', { create: true })
        return
      }
      if (action === 'register') localStorage.removeItem('gg-invite')
      this.hydrate(p)
      this.toast(p.name ? '欢迎，' + p.name : '已切换至游客模式')
    })
  select = (id) => {
    const { p, stamp } = this.state
    if (!p.state.run && !p.state.pending && !this.busy && !this.animating) {
      sound('flip')
      this.stop()
      this.setState({ index: id, result: null, stamp: stamp + 1, modal: null, notice: '' })
    } else this.toast('请先完成当前刮奖或挑战')
  }
  cycle = (d) => {
    if (!this.available() || this.state.robot) return
    this.select((this.state.index + tickets.length + d) % tickets.length)
  }
  buy = (auto) => {
    if (!this.available()) return
    const { p, index, mult, robot } = this.state
    if (p.state.pending) {
      if (auto) {
        this.animating = true
        this.stage.auto(740)
      }
      return
    }
    this.animating = auto
    this.send('buy', { id: index, mult }, (next) => {
      this.setState({ p: next }, () => {
        if (auto) this.stage.auto(robot ? Math.max(300, 780 - 210 * p.state.skills.speed) : 760)
      })
    })
  }
  settle = (serial) => {
    this.animating = true
    const previous = this.state.p
    this.send('claim', { serial }, (p) => {
      const result = p.result
      this.animating = false
      sound(result.hit.length || result.final?.ok ? 'win' : 'lose')
      if (level(p.state) > level(previous.state)) this.toast('升级！获得 1 个技能点')
      this.setState({ p, result }, () => {
        if (this.state.robot > 1) {
          const cost = price(p.state, tickets[this.state.index], this.state.mult)
          if (p.state.coins < cost.coins) {
            this.stop()
            this.toast('金币不足，机器人已停止')
            return
          }
          this.timer = setTimeout(
            () => {
              if (document.hidden || !this.state.robot) return this.stop()
              this.setState(
                (a) => ({ robot: a.robot - 1 }),
                () => this.next(true)
              )
            },
            1100 - 270 * p.state.skills.speed
          )
        } else if (this.state.robot) this.stop()
      })
    })
  }
  next = (auto) => {
    this.setState(
      (a) => ({ result: null, stamp: a.stamp + 1 }),
      () => {
        if (auto) this.buy(true)
      }
    )
  }
  quick = () => {
    if (!this.state.ready || this.busy || this.animating || this.state.robot) return
    const { result, p } = this.state
    if (p.state.run?.options.length || result?.run) return this.open('swords')
    if (!this.available()) return
    if (result) this.next(false)
    else this.buy(true)
  }
  startBot = (n) => {
    if (!this.stage) return
    this.setState({ modal: null, robot: n }, () => (this.state.result ? this.next(true) : this.buy(true)))
  }
  modify = (action, params = {}, msg) =>
    this.send(action, params, (p) => {
      if (action === 'sync') this.hydrate(p, () => this.open('gift'))
      else this.setState({ p })
      if (msg) {
        this.toast(msg)
        sound('buff')
      }
    })
  challenge = (action, params = {}) =>
    this.send(action, params, (p) => {
      this.hydrate(p)
      sound('buff')
    })
  share = async () => {
    const url = location.origin + '/?ref=' + this.state.p.code
    try {
      if (navigator.share)
        await navigator.share({ title: '环球刮刮乐', text: '来试试我的像素刮刮乐！', url })
      else {
        await navigator.clipboard.writeText(url)
        this.toast('邀请链接已复制')
      }
      if (!this.state.p.state.shared) this.modify('share', {}, '分享完成，获得 1 张免费券')
    } catch (e) {
      if (e.name !== 'AbortError') this.setState({ shareUrl: url })
    }
  }
  render() {
    const a = this.state,
      { p, index, mult, ready, stageReady, result, modal, busy, robot } = a,
      s = p.state
    const t = tickets[index],
      run = s.run
    const cost = price(s, t, mult)
    const inRun = run || result?.run
    const switchable = !s.pending && !run && !robot
    const available = ready && stageReady && !busy
    const rewards = !s.shared || s.ads < placement.dailyLimit || p.available > s.invited
    return (
      <main
        className="arcade"
        onPointerDownCapture={initSound}
        onClickCapture={(e) => {
          if (e.target.closest('button')) sound()
        }}
      >
        <div className={'city theme' + index} />
        <div className="shade" />
        <div aria-hidden="true" className="twinkles">
          {Array.from({ length: 14 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 29 + 5) % 98) + '%',
                top: 6 + ((i * 11) % 46) + '%',
                animationDelay: -i * 0.43 + 's',
              }}
            />
          ))}
        </div>
        <header className="hud">
          <div className="brand">
            <span className="logo">
              <Icon name="ticket" size={56} />
              <Icon name="ticket" size={56} />
            </span>
            <h1>
              环球<span>刮刮乐</span>
            </h1>
          </div>
          <div className="wallet">
            <button className="counter" title="金币余额与记录" onClick={() => this.open('stats')}>
              <Icon name="coin" size={30} />
              {fmt(s.coins)}
            </button>
            <button className="counter" title="免费券" onClick={() => this.open('gift')}>
              <Icon name="ticket" size={30} />
              {s.coupons}
              <b>+</b>
            </button>
          </div>
          <button
            className="sound"
            aria-label={a.muted ? '开启音效' : '关闭音效'}
            onClick={() => {
              toggle(a.muted)
              localStorage.setItem('gg-mute', a.muted ? '0' : '1')
              this.setState({ muted: !a.muted })
            }}
          >
            <Speaker on={!a.muted} />
          </button>
          <button className="login" onClick={() => this.open(p.name ? 'stats' : 'login')}>
            <Icon name="user" size={28} />
            <span>{p.name || '登录'}</span>
          </button>
        </header>
        <section className="play" aria-label="刮奖台">
          <div className="stack">
            <div className="details">
              <button className="location" onClick={() => this.open(inRun ? 'swords' : 'shop')}>
                <Flag code={t.code} />
                {t.country} · {t.city}
              </button>
              <i />
              {inRun ? (
                <span className="step">
                  第 {result?.final ? rounds : run.step + (run.options.length && result ? 0 : 1)}/{rounds}{' '}
                  站　{run?.score ?? result.final.score} 分
                </span>
              ) : (
                <span className="price">
                  票价 <Money n={t.price * mult} />
                </span>
              )}
              <i />
              <button className="rate" onClick={() => this.open('help')}>
                中奖率 <strong>{(s.pending || result)?.rate ?? chance(s, t)}%</strong>
                <b>?</b>
              </button>
            </div>
            <div className="table">
              <canvas
                ref={this.canvas}
                className={stageReady && ready ? 'visible' : ''}
                aria-label={t.name + '刮刮乐。拖动刮开银色涂层，也可以按空格键一键刮开。'}
              />
              {(!stageReady || !ready) && (
                <div className="loading">
                  {a.failed ? (
                    <button className="primary" onClick={() => location.reload()}>
                      {a.error} · 重试
                    </button>
                  ) : (
                    <>
                      <Icon name="ticket" size={48} />
                      正在出票…
                    </>
                  )}
                </div>
              )}
              {switchable &&
                available &&
                [-1, 1].map((d) => (
                  <button
                    key={d}
                    aria-label={d < 0 ? '上一张彩票' : '下一张彩票'}
                    className={'cycle ' + (d < 0 ? 'left' : 'right')}
                    onClick={() => this.cycle(d)}
                  >
                    <svg viewBox="0 0 14 22">
                      <path d="M0 9H3V6H6V3H9V0H14V5H11V8H8V14H11V17H14V22H9V19H6V16H3V13H0Z" />
                    </svg>
                  </button>
                ))}
            </div>
            <div className="feedback" aria-live="polite">
              {result ? (
                <div className={'outcome ' + (result.hit.length || result.final?.ok ? 'hit' : '')}>
                  {result.run ? (
                    <>
                      {result.hit.length ? '中奖' : '未中奖'}　+{result.score} 分
                      {result.final && (result.final.ok ? ' · 挑战成功！' : ' · 挑战结束')}
                    </>
                  ) : result.payout ? (
                    <>
                      <Icon name="star" size={25} />{' '}
                      {result.payout >= t.price * mult * 1000 ? '头奖！' : '恭喜中奖'}　+
                      {fmt(result.payout)} 金币 <Icon name="star" size={25} />
                    </>
                  ) : (
                    <>这张没中{result.refund ? ' · 返还 ' + result.refund + ' 金币' : '，再接再厉！'}</>
                  )}
                </div>
              ) : robot ? (
                <span className="badge">机器人运行中 · 剩余 {robot} 张</span>
              ) : run ? (
                <span className="badge">
                  目标 {goal} 分 · {run.options.length ? '请选择强化' : '本轮免费刮奖'}
                </span>
              ) : (
                <div className="dots">
                  {tickets.map((j) => (
                    <button
                      key={j.id}
                      aria-label={'切换到' + j.name}
                      aria-current={j.id === index}
                      onClick={() => this.select(j.id)}
                      disabled={!switchable}
                    >
                      <i />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="actions">
              {s.skills.multi > 0 && !inRun && !robot && (
                <button
                  className="mult"
                  disabled={!!s.pending}
                  onClick={() =>
                    this.setState({
                      mult: (mult % (1 + s.skills.multi)) + 1,
                      result: null,
                      stamp: a.stamp + 1,
                    })
                  }
                >
                  ×{mult}
                </button>
              )}
              {!robot && (
                <button className="primary scratch" disabled={!available} onClick={this.quick}>
                  <Icon name="bolt" size={30} />
                  {run?.options.length
                    ? '选择强化'
                    : result?.final
                      ? '查看战绩'
                      : result
                        ? '再来一张'
                        : s.pending
                          ? '全部刮开'
                          : '一键刮开'}
                </button>
              )}
              <button
                className={'secondary ' + (robot ? 'running' : '')}
                onClick={() => (robot ? this.stop() : this.open(inRun ? 'swords' : 'robot'))}
              >
                <Icon name={inRun ? 'swords' : 'bot'} size={30} />
                {robot ? '停止自动刮奖' : inRun ? '挑战详情' : '自动刮奖'}
                {!inRun && !s.skills.robot && <Icon name="lock" size={16} />}
              </button>
            </div>
            <div className="hint">
              {robot ? (
                '切换标签页会停止连刮'
              ) : inRun ? (
                '挑战票不消耗金币'
              ) : result ? (
                '下一张可手动刮开'
              ) : s.pending ? (
                '这张票已购买，继续刮开涂层'
              ) : (
                <>
                  <svg width="17" height="19" viewBox="0 0 16 18" aria-hidden="true">
                    <path
                      d="M1 1V15L5 11L8 17L11 15L8 10H14Z"
                      fill="white"
                      stroke="#151333"
                      strokeWidth="1.4"
                    />
                  </svg>
                  按住拖动刮开 · 每张消耗 <Money n={cost.coupons || cost.coins} coupon={!!cost.coupons} />
                  {cost.coupons ? '张免费券' : '金币'}
                </>
              )}
            </div>
          </div>
        </section>
        <nav aria-label="游戏功能">
          {navigation.map((k, i) => (
            <button key={k} onClick={() => this.open(k)}>
              <div className="navPic">
                <Icon name={k} size={41} />
                {((k === 'gift' && rewards) ||
                  (k === 'tree' && points(s) > 0) ||
                  (k === 'swords' && run)) && <b />}
              </div>
              {names[i]}
            </button>
          ))}
        </nav>
        {modal && this.panel(t)}
        {!modal && a.notice && (
          <div role="status" className="toast">
            {a.notice}
          </div>
        )}
      </main>
    )
  }
  panel(t) {
    const a = this.state,
      { p, busy, modal, mult } = a,
      s = p.state,
      r = s.run
    const i = navigation.indexOf(modal)
    const [icon, title] =
      i >= 0
        ? [modal, names[i]]
        : {
            stats: ['user', p.name || '游客档案'],
            login: ['user', a.create ? '创建角色' : '登录 / 注册'],
            help: ['ticket', '玩法与奖池'],
            robot: ['bot', '自动刮奖'],
            ad: ['gift', placement.heading],
          }[modal]
    const levelBar = (
      <div className="level">
        <div>
          Lv. {level(s)}　<small>已刮 {s.xp} 张</small>
        </div>
        <progress max="5" value={s.xp % 5} />
        <span>技能点 {points(s)}</span>
      </div>
    )
    const pending = s.pending && <p className="warn">有一张票尚未结算，请先返回刮奖台刮完。</p>
    return (
      <Modal
        key={modal}
        title={title}
        icon={icon}
        close={this.close}
        wide={['tree', 'shop', 'swords'].includes(modal)}
      >
        {modal === 'shop' && (
          <>
            <div className="line">
              <Money n={s.coins} />
              <Money n={s.coupons} coupon />
              <small>选好票后，开始刮时扣费</small>
            </div>
            {pending}
            {r && <p className="warn">挑战进行中，完成挑战后可换票。</p>}
            <div className="store">
              {tickets.map((j) => (
                <button
                  className={'listing ' + (t === j ? 'selected' : '')}
                  key={j.code}
                  style={{ '--tint': j.dark }}
                  disabled={!!s.pending || !!r}
                  onClick={() => this.select(j.id)}
                >
                  <Mascot id={j.id} />
                  <span>
                    <small>
                      <Flag code={j.code} />
                      {j.country}
                    </small>
                    <h3>{j.name}</h3>
                    <span className="line">
                      <Money n={j.price} />
                      <small>{chance(s, j)}%</small>
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="sub">标价和中奖率按单倍票展示。每张免费券抵 10 金币，足额时自动优先使用。</p>
          </>
        )}
        {modal === 'help' && (
          <>
            <div className="ticketIntro">
              <Mascot id={t.id} />
              <section>
                <h3>
                  {t.country} · {t.name}
                </h3>
                <p>{t.hint}。中奖后按下表随机获得一档奖金。</p>
              </section>
            </div>
            <p>
              按住银色区域来回拖动，或按空格键自动刮开。
              {r ? '挑战只累计积分。' : '开始刮时购票，奖金自动存入余额。'}
            </p>
            <div className="line">
              <span>
                当前中奖率 <em>{chance(s, t)}%</em>
              </span>
              <span>
                {mult} 倍票 · <Money n={t.price * mult} />
              </span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>奖级</th>
                  <th>票面奖金</th>
                  <th>单张概率</th>
                </tr>
              </thead>
              <tbody>
                {odds(s, t)
                  .reverse()
                  .map((x, i) => (
                    <tr key={i}>
                      <td>{i === 0 ? '头奖' : i + 1 + ' 等'}</td>
                      <td>{fmt(t.price * mult * x.mult)}</td>
                      <td>{x.weight / 1000}%</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="sub">
              按下一张同类票计算。每张独立开奖，倍数只影响票价与奖金。游戏币无现金价值，不可充值、提现或兑换。
            </p>
          </>
        )}
        {modal === 'stats' && (
          <>
            {levelBar}
            <div className="summary">
              {[s.total, s.wins, s.plays, s.best].map((n, i) => (
                <div key={i}>
                  <small>{[...labels, '单张最高'][i]}</small>
                  <b>{fmt(n)}</b>
                </div>
              ))}
            </div>
            {p.name ? (
              <div className="line">
                <span>云端已同步</span>
                <button className="minor" onClick={() => this.login('logout')}>
                  切换到游客
                </button>
              </div>
            ) : (
              <button className="primary full" onClick={() => this.open('login')}>
                登录 / 注册
              </button>
            )}
            <h3>最近刮奖</h3>
            {!s.history.length ? (
              <p>还没有记录，刮开第一张票试试。</p>
            ) : (
              s.history.map((h, j) => (
                <div className="line record" key={j}>
                  <Flag code={tickets[h.id].code} />
                  {tickets[h.id].name} ×{h.mult}
                  <small>{h.run ? '挑战' : '大厅'}</small>
                  <b>{h.run ? '+' + h.amount + ' 分' : h.won ? '+' + fmt(h.amount) : '未中奖'}</b>
                </div>
              ))
            )}
            <p className="sub">排行榜统计大厅成绩。游客进度与当前浏览器绑定。游戏币不能兑换现金或实物。</p>
          </>
        )}
        {modal === 'login' && (
          <Login p={p} submit={this.login} busy={busy} create={a.create} err={a.error} />
        )}
        {modal === 'tree' && (
          <>
            {levelBar}
            <p>
              每 5 张获得 1 个技能点。每 10 张自然增加 1 个百分点的中奖率，最多 +5。当前自然加成{' '}
              <em>+{passive(s)}%</em>。
            </p>
            {pending}
            <div className="branches">
              {[
                ['luck', 'gold'],
                ['multi', 'refund'],
                ['robot', 'speed'],
              ].map((branch) => (
                <div className="branch" key={branch[0]}>
                  {branch.map((k) => {
                    const lv = s.skills[k],
                      skill = perks[k],
                      locked = skill.needs && !s.skills[skill.needs]
                    return (
                      <button
                        key={k}
                        className={'skill ' + (lv ? 'learned' : '')}
                        disabled={busy || !!s.pending || !!locked || lv === skill.max || points(s) < 1}
                        onClick={() => this.modify('skill', { key: k }, skill.name + ' 升级成功')}
                      >
                        <Icon name={skill.icon} size={36} />
                        <h3>{skill.name}</h3>
                        <span className="sub">{skill.desc}</span>
                        <b>
                          {locked
                            ? '需 ' + perks[skill.needs].name
                            : lv === skill.max
                              ? '已满级'
                              : lv + ' / ' + skill.max + '　' + (points(s) ? '学习 −1' : '需 1 点')}
                        </b>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </>
        )}
        {modal === 'robot' && (
          <>
            <div className="empty">
              <Icon name="bot" size={64} />
              <h3>{s.skills.robot ? '选择连刮张数' : '机器人还在休息'}</h3>
            </div>
            {s.skills.robot ? (
              <>
                <p>
                  按当前票种及倍数自动买票并刮开，先用足额免费券。余额不足、切换标签页或打开菜单时停止。
                </p>
                <div className="line">
                  <span>
                    {t.name} ×{mult}
                  </span>
                  <Money n={t.price * mult} />
                  <small>每张</small>
                </div>
                <div className="tabs">
                  {[5, 10, 20].map((n) => (
                    <button key={n} onClick={() => this.startBot(n)}>
                      {n} 张
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p>
                  在能力树花 1 点解锁自动购票和刮奖。
                  {points(s) > 0
                    ? '你已有可用技能点。'
                    : '再刮 ' + (5 - (s.xp % 5)) + ' 张获得下一个技能点。'}
                </p>
                <button className="primary full" onClick={() => this.open('tree')}>
                  打开能力树
                </button>
              </>
            )}
          </>
        )}
        {modal === 'swords' && (
          <>
            {!r ? (
              <>
                {s.lastRun ? (
                  <div className="empty">
                    <Icon name={s.lastRun.ok ? 'cup' : 'star'} size={54} />
                    <h2>
                      {s.lastRun.ok ? '挑战成功' : '挑战结束'} · {s.lastRun.score} 分
                    </h2>
                    <p>
                      {s.lastRun.ok
                        ? '已入账 120 金币和 2 张免费券'
                        : '未达到目标，下次试试不同的强化组合。'}
                    </p>
                  </div>
                ) : (
                  <div className="empty">
                    <Icon name="swords" size={60} />
                    <h2>六站环球赛</h2>
                  </div>
                )}
                <p>
                  随机造访 6 个城市，每站免费刮一张票。每轮三选一，强化可叠加，结束时清空。中奖基础 100
                  分，达到 600 分可得 120 金币和 2 张免费券。
                </p>
                <p className="sub">
                  挑战增加成长进度，票面奖金不入账，也不计入大厅排名。最高纪录 {s.high} 分。
                </p>
                {pending}
                <button
                  className="primary full"
                  disabled={!!s.pending || busy}
                  onClick={() => this.challenge('start')}
                >
                  开始挑战
                </button>
                {a.result?.final && (
                  <button className="minor full" onClick={() => this.select(t.id)}>
                    回到大厅
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="line">
                  <b>
                    第 {r.step + 1} / {rounds} 站 · {tickets[r.route[r.step]].city}
                  </b>
                  <em>
                    {r.score} / {goal} 分
                  </em>
                </div>
                <progress value={r.score} max={goal} />
                {r.options.length ? (
                  <>
                    <h3>选择本轮强化</h3>
                    <div className="picks">
                      {r.options.map((k) => (
                        <button
                          key={k}
                          className="skill"
                          disabled={busy}
                          onClick={() => this.challenge('buff', { key: k })}
                        >
                          <Icon name={buffs[k][2]} size={46} />
                          <h3>{buffs[k][0]}</h3>
                          <span>{buffs[k][1]}</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <button className="primary full" onClick={this.close}>
                    继续刮奖
                  </button>
                )}
                <p>
                  {Object.entries(r.mods)
                    .filter(([k, n]) => n)
                    .map(([k, n]) => buffs[k][0] + ' ×' + n)
                    .join('　') || '强化仅本局有效，可重复叠加。'}
                </p>
                {!s.pending && (
                  <button className="minor" onClick={() => this.open('swords', { confirm: true })}>
                    放弃挑战
                  </button>
                )}
                {a.confirm && (
                  <div className="line">
                    <span>本局积分将清空</span>
                    <button className="minor" onClick={() => this.challenge('quit')}>
                      确认退出
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
        {modal === 'cup' && <Rank api={this.api} player={p} login={() => this.open('login')} />}
        {modal === 'gift' && (
          <>
            <div className="line">
              <h3>我的免费券</h3>
              <Money n={s.coupons} coupon />
            </div>
            <p>每张券抵 10 金币，够付整张时自动使用。每日奖励按北京时间零点刷新。</p>
            <div className="reward">
              <Icon name="ticket" size={36} />
              <div>
                <h3>分享领票</h3>
                <small>{s.shared ? '今日已领取' : '分享或复制链接得 1 张'}</small>
              </div>
              <button className="minor" onClick={this.share}>
                {s.shared ? '再分享' : '分享'}
              </button>
            </div>
            {a.shareUrl && (
              <div>
                <p>复制下方的邀请链接</p>
                <input
                  readOnly
                  aria-label="邀请链接"
                  onFocus={(e) => e.target.select()}
                  onCopy={() => {
                    if (!s.shared) this.modify('share', {}, '复制成功，获得 1 张免费券')
                  }}
                  value={a.shareUrl}
                />
              </div>
            )}
            <div className="reward">
              <Icon name="star" size={36} />
              <div>
                <h3>{placement.title}</h3>
                <small>
                  看完得 1 张 · 今日 {s.ads}/{placement.dailyLimit}
                </small>
              </div>
              <button
                className="minor"
                disabled={busy || s.ads >= placement.dailyLimit}
                onClick={() => this.send('adStart', {}, (p) => this.open('ad', { p }))}
              >
                观看
              </button>
            </div>
            <div className="reward">
              <Icon name="user" size={36} />
              <div>
                <h3>邀请好友</h3>
                <small>好友注册并刮票后得 2 张</small>
              </div>
              {!p.name ? (
                <button className="minor" onClick={() => this.open('login')}>
                  登录
                </button>
              ) : (
                <button
                  className="minor"
                  onClick={() =>
                    p.available > s.invited
                      ? this.modify('invite', {}, '邀请奖励已到账')
                      : this.modify('sync', {}, '已更新邀请记录')
                  }
                >
                  {p.available > s.invited ? '领取' : '刷新'}
                </button>
              )}
            </div>
            {p.name && (
              <p className="sub">
                从上方分享你的邀请链接。已完成 {p.available} 人，已领取 {s.invited * 2} 张券。
              </p>
            )}
            <button className="primary full" onClick={() => this.open('swords')}>
              免费参加环球挑战
            </button>
          </>
        )}
        {modal === 'ad' && (
          <RewardVideo
            finish={(proof) =>
              this.send('adEnd', { proof }, (p) => {
                this.open('gift', { p })
                this.toast('观看完成，获得 1 张免费券')
              })
            }
          />
        )}
        {a.notice && (
          <div role="status" className="insideToast">
            {a.notice}
          </div>
        )}
      </Modal>
    )
  }
}
