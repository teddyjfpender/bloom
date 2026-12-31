// A mission drop is part of the live fight. Walk to the marker, release
// combat controls, and wait for its prompt before opening any cards.
function rewardWalk(play, around, solid, girth, aim) {
  const s = play.state, drop = s.reward
  if (!drop || s.offer || s.over) return
  if (drop.near && play.collect()) return
  const distance = Math.hypot(drop.x - s.x, drop.z - s.z)
  if (distance < 1.2) return { aim, x: 0, y: 0 }
  const [x, z] = around(solid, s.x, s.z, drop.x, drop.z, girth)
  const turn = Math.atan2(s.x - x, s.z - z) - aim
  return { aim, x: -Math.sin(turn), y: Math.cos(turn), sprint: distance > 8 }
}

// Browser smoke tests use the synthetic controller's left stick and the
// game's actual interaction binding. Earlier versions went straight to cards.
async function collectDrop(page, kind, interact) {
  await page.waitForFunction(() => {
    const s = stage.play.state
    return !!(s.reward || s.offer)
  })
  const earned = await page.evaluate(async expected => {
    const s = stage.play.state
    if (s.offer && !s.rewards) return false
    const drop = s.reward
    if (s.offer || drop?.kind !== expected) throw Error('Expected a ' + expected + ' drop before opening cards')
    const { createWays } = await import('/design/arena.js')
    const map = s.field ? (await import('/design/fronts.js')).fronts[s.field.id] : (await import('/afterglow/maps.js')).maps.necropolis
    const around = createWays(map), pad = navigator.getGamepads()[0]
    const until = performance.now() + 16000
    try {
      while (s.reward?.id === drop.id && !s.reward.near && !s.offer) {
        if (performance.now() > until) throw Error('Could not reach ' + expected + ' drop at ' + [drop.x, drop.z] + ' from ' + [s.x, s.z])
        const [x, z] = around(s.field ? map : s.arena, s.x, s.z, drop.x, drop.z, s.field ? 2.12 : 1.92)
        const heading = Math.PI - stage.view.azimuth * Math.PI / 180
        const turn = Math.atan2(s.x - x, s.z - z) - heading
        const walk = Math.hypot(drop.x - s.x, drop.z - s.z) > 1.2
        pad.axes[0] = walk ? -Math.sin(turn) : 0
        pad.axes[1] = walk ? -Math.cos(turn) : 0
        await new Promise(requestAnimationFrame)
      }
    } finally {
      pad.axes[0] = pad.axes[1] = 0
    }
    if (s.offer || !s.reward?.near || !s.reward.ready) throw Error('Drop vanished or opened before interaction')
    return true
  }, kind)
  if (!earned) return
  await interact()
  await page.waitForFunction(() => !!stage.play.state.offer, null, { timeout: 3500 })
}
module.exports = { rewardWalk, collectDrop }
