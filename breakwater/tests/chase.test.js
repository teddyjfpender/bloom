import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'

test('a runner backed into either wall of a tight corner steps out and rejoins the chase', () => {
  // These are real compression endpoints in two Boathouse corners
  // and the northeast Court. Neither cardinal neighbour alone fits.
  for (const [x,z] of [[-29.66, 1.34], [-14.34, 14.66], [34.54, -3.54]]) {
    const r = yard(0, { x: 4, z: 12 })
    r.world.open = 511
    r.world.left = 0
    r.run(40)
    const f = r.foe(x, z, { seed: 451 })
    for (let i = 1; i <= 720; i++) {
      const px = f.x, pz = f.z
      assert.ok(!r.tick().some(e => e.tag === 40), 'a corner requires a real step, not re-entry')
      assert.equal(f.seed, 451)
      assert.ok(Math.hypot(f.x-px,f.z-pz) < .16)
      if (i === 45) assert.ok(Math.hypot(f.x-x, f.z-z) > 2, 'still pinned at ' + [x,z])
      if (Math.hypot(f.x-r.me.x,f.z-r.me.z) < 3) break
    }
    assert.ok(Math.hypot(f.x-r.me.x,f.z-r.me.z) < 3, 'failed to find the keeper from ' + [x,z])
  }
})
