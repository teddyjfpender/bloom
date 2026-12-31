import test from 'node:test'
import assert from 'node:assert/strict'
import { probeClearance } from '../arms/hands.js'
import { edges } from '../data/map.js'

function check(x, z, yaw, barrel, support = barrel, { y = 0, eye = 1.62, dip = 0, aim = 0, pitch = 0, open = 0, shut = 0, boards = 0 } = {}) {
  const parts = new Float32Array(256)
  probeClearance(parts, { x, y, z, eye, dip, aim }, { open, shut, boards }, yaw, pitch)
  for (const [i, expected] of [barrel, support].entries()) {
    const actual = parts[100 + i]
    assert.ok(Math.abs(actual - expected) < .00001, `probe ${i} at ${x},${z} expected ${expected}, got ${actual}`)
  }
}

test('both probes see each steel leaf from both rooms and the passage, including a temporary closure', () => {
  const doors = edges.filter(e => e.door)
  assert.equal(doors.length, 36)
  for (const { door, box, nx, nz, base } of doors) {
    const x = (box[0] + box[2]) / 2 + .72 * nx, z = (box[1] + box[3]) / 2 + .72 * nz
    const yaw = Math.atan2(nx, nz), bit = 1 << (door - 1)
    check(x, z, yaw, .72, .72, { y: base })
    check(x, z, yaw, 1.55, 1.55, { y: base, open: bit })
    check(x, z, yaw, .72, .72, { y: base, open: bit, shut: bit })
  }
})

test('the barrel and support line can clear opposite sides of a jamb independently', () => {
  check(1.68, 1, 0, 1, 1.55, { open: 2 })
  check(1.68, 1, 0, 1.55, 1.55, { open: 2, aim: 1 })
  check(-1.74, 1, 0, 1.55, 1, { open: 2 })
  check(-3, 0, 0, .001) // zero is reserved for a solver with no probe
  check(-3, .32, Math.PI, 1.55)
})

test('advancing on the stores never drops a sample at a grid boundary', () => {
  for (const hz of [30, 60, 120]) for (const speed of [2, 4, 6.5, 8.5]) {
    for (let x = 2.75; x < 4.2; x += speed / hz) check(x, 12, -Math.PI / 2, Math.min(1.55, 4.5 - x))
  }
})

test('a low obstruction respects the eye height and barrel pitch, even when the hand hits first', () => {
  check(0, 5.5, Math.PI, 1.55)
  check(0, 5.5, Math.PI, 1, 1, { eye: 1.17 })
  check(0, 5.5, Math.PI, 1.55, 1, { dip: .29 })
  check(0, 5.5, Math.PI, .33 / Math.sin(.3), 1 / Math.cos(.3), { pitch: -.3 })
  check(0, 5.5, Math.PI, 1.55, 1.55, { eye: 1.17, pitch: .5 })
})

test('the tower intercepts the two paths at its circular face and leaves the corners clear', () => {
  check(22, 3, -Math.PI / 2, 5 - Math.sqrt(16 - .13 ** 2), 5 - Math.sqrt(16 - .04 ** 2), { y: 1.2 })
  check(22, -.6, -Math.PI / 2, 1.55, 1.55, { y: 1.2 })
})

test('shutter boards fill each opening from below and the lintel remains solid', () => {
  check(-9, 14.8, Math.PI / 2, 1.55, 1.55, { boards: 2 })
  check(-9, 14.8, Math.PI / 2, 1, 1, { boards: 3 })
  check(-9, 14.8, Math.PI / 2, 1 / Math.cos(.75), 1 / Math.cos(.75), { pitch: .75 })
  check(-29, 8, Math.PI / 2, 1.55, 1.55, { y: -1.2, boards: 5 })
  check(-29, 8, Math.PI / 2, 1, 1, { y: -1.2, boards: 5 << 3 })
})
