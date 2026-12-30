import assert from 'node:assert/strict'
import test from 'node:test'
import { hand, lineTo, sightOn } from '../aim.js'
import { trace } from '../arsenal.js'

// A camera behind the right shoulder of a suit at the middle, facing -Z.
const eye = (x, y, z, tx, ty, tz, to = 40) => { const v = [tx - x, ty - y, tz - z], l = Math.hypot(...v); return { x, y, z, dx: v[0] / l, dy: v[1] / l, dz: v[2] / l, from: 6, to } }, foe = (x, z) => ({ x, z, body: .42, tall: 1.2 })
// How far off the gun's own line a point stands.
const off = (yaw, p) => p.x * Math.cos(yaw) - p.z * Math.sin(yaw) - hand

test('the gun faces so that its own line runs through the point', () => {
  for (const [x, z] of [[0, -3], [2, -8], [-5, -12], [4, 6], [-1, -1.5]]) assert.ok(Math.abs(off(lineTo({ x: 0, z: 0 }, { x, z }), { x, z })) < 1e-9)
})
test('whoever is under the crosshair is hit, near or far', () => {
  for (const d of [2.5, 4, 8, 14, 20]) for (const side of [-3, 0, 3]) {
    const f = foe(side, -d), look = eye(1.8, 2.6, 6, side, 1, -d), at = sightOn(look, [f, foe(side + 2.2, -d)]); assert.equal(at.foe, f)
    const hit = trace({ reach: 30, damage: 1 }, { x: 0, z: 0, yaw: lineTo({ x: 0, z: 0 }, f) }, [f]); assert.equal(hit[0]?.foe, f)
  }
})
test('a crosshair on bare floor stays there and pulls to nobody', () => {
  const look = eye(1.8, 2.6, 6, 0, 0, -8), l = Math.hypot(1.8, 2.6, 14), at = sightOn({ ...look, to: l }, [foe(2.2, -8), foe(-1.8, -6)])
  assert.equal(at.foe, null); assert.ok(Math.hypot(at.x, at.y, at.z + 8) < 1e-6)
})
test('nobody between the camera and the suit is picked, and of two in line the nearer is', () => {
  const look = eye(0, 1.4, 6, 0, 1.2, -10), near = foe(0, -4), far = foe(0, -9); assert.equal(sightOn(look, [far, near, foe(0, 2)]).foe, near)
})
