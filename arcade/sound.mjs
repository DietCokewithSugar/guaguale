let ctx,
  enabled = true,
  lastRub = 0
export function toggle(v) {
  enabled = v
}
export function initSound() {
  if (!enabled) return
  try {
    ctx ||= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  } catch {}
}
export function sound(type = 'click') {
  if (!enabled || !ctx) return
  const t = ctx.currentTime
  if (type === 'rub') {
    if (t - lastRub < 0.055) return
    lastRub = t
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.075), ctx.sampleRate)
    const data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() - 0.5) * 0.06 * (1 - i / data.length)
    const noise = ctx.createBufferSource()
    noise.buffer = b
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 2400
    noise.connect(filter).connect(ctx.destination)
    noise.start()
    return
  }
  const notes = {
    win: [523, 659, 784, 1046, 1568],
    lose: [392, 294],
    buff: [520, 784, 1046],
    click: [660],
    flip: [330, 440],
  }
  notes[type].forEach((freq, i) => {
    const start = t + i * 0.082,
      osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.025, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.17)
  })
}
