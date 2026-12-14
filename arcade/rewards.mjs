// Integration boundary for a future provider. This demo never calls an ad network.
// Supply a real React player and a server-verified proof together, and change the labels.
export const placement = Object.freeze({
  title: '广告演示 · 8 秒',
  heading: '演示短片',
  seconds: 8,
  dailyLimit: 3,
})
export const demoProvider = {
  async verify({ started, now }) {
    return Boolean(started && now - started >= placement.seconds * 1000 && now - started < 600000)
  },
}
