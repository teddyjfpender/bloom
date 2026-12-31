import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'

// Strafing behind the tower flips a long forecast on each turn. Keep
// the normal forecast active, without the director's last-foe recall.
test('a flanker rounds the lighthouse when the keeper repeatedly reverses behind it', () => {
  const r = yard(1, { seed: 1, x: 28, z: -2.2 })
  r.world.open = 511
  r.world.round = 39
  // One last runner in the quiet yard uses its full pursuit speed.
  r.world.left = 0
  r.run(55)
  const hand = r.foe(27, 8.3, { role: 1, yaw: Math.PI })
  let direction = 1, turns = 0, warned = false, closest = Infinity
  for (let tick = 0; tick < 8 * 60 && !warned; tick++) {
    if ((direction > 0 && r.me.x >= 30.9) || (direction < 0 && r.me.x <= 26.1)) {
      direction *= -1
      turns++
    }
    const events = r.tick([], [direction, 0])
    assert.ok(Math.hypot(hand.x - 27, hand.z - 3) >= 4, 'crossed the tower')
    closest = Math.min(closest, Math.hypot(hand.x - r.me.x, hand.z - r.me.z))
    warned = events.some(e => e.tag === 33 && e.who === 0)
  }
  assert.ok(turns > 0)
  assert.ok(warned, 'never closed the distance, nearest ' + closest.toFixed(2) + ' m')
})

// The direct and forecast fields can disagree on both sides of the tower.
// Without a direct pursuer, the pair used to run over 100 m between
// them without either getting close enough to start a swing.
test('two surviving flankers close from opposite sides of the tower', () => {
  const r = yard(1, { seed: 2, x: 33.3, z: 3 })
  r.world.open = 511
  r.world.round = 49
  r.world.left = 0
  r.run(55)
  const north = r.foe(26.6, -1.5, { role: 1 })
  const south = r.foe(27.3, 7.6, { role: 1, yaw: Math.PI })
  let direction = -1, warned = false
  for (let tick = 0; tick < 8 * 60 && !warned; tick++) {
    if ((direction > 0 && r.me.z <= 1.5) || (direction < 0 && r.me.z >= 4.5)) direction *= -1
    const events = r.tick([], [0, direction])
    for (const f of [north, south]) assert.ok(Math.hypot(f.x - 27, f.z - 3) >= 4, 'crossed the tower')
    warned = events.some(e => e.tag === 33)
  }
  assert.ok(warned, 'both chased the forecast and neither took the open route')
})
