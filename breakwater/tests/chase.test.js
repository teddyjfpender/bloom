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

test('walking behind the Court oil tank leaves the marked entrances connected', () => {
  // The keeper fits between tank and parapet at z=9.32–9.68. Both
  // half-metre row centres sit outside that interval.
  for (const [x,z,turn,wave] of [[20,9.68,1,44],[15.5,9.34,-1,2]]) {
    const r = yard(0, { x, z, yaw: turn*Math.PI/2, seed: 136 })
    r.world.open = 511
    r.run(28, [], [0,1])
    r.run(45)
    assert.ok(r.me.x > 17 && r.me.x < 18.5 && Math.abs(r.me.z-z) < .01)
    r.ask(3, wave)
    let first = 0, hit = 0
    for (let tick = 1; tick <= 600 && !hit; tick++) {
      for (const e of r.tick()) {
        if (e.tag === 40) {
          first ||= tick
          const spot = r.deck.spots[e.value]
          assert.deepEqual([e.kind,e.x,e.z], [spot.kind,spot.x,spot.z])
          assert.ok(Math.hypot(e.x-r.me.x,e.z-r.me.z) >= 8)
          assert.equal(r.s.foes[e.who].state, 0)
        }
        if (e.tag === 50) hit = tick
      }
    }
    assert.ok(first >= 36 && hit > first+15, 'a normal warning and approach must still lead to contact')
  }
})

test('a lone runner can leave the oil tank passage by either end', () => {
  for (const x of [16,20]) {
    const r = yard(0, { x, z: 4 })
    Object.assign(r.world, { open: 511, left: 0, round: 44 })
    r.run(48)
    const f = r.foe(17.99,9.65,{ seed: 451 })
    for (let tick = 0; tick < 180 && Math.hypot(f.x-x,f.z-4) > 2; tick++) {
      const px = f.x, pz = f.z
      assert.ok(!r.tick().some(e => e.tag === 40))
      assert.equal(f.seed,451)
      assert.ok(Math.hypot(f.x-px,f.z-pz) < .16)
      const gap = Math.hypot(Math.max(16.5-f.x,0,f.x-19),Math.max(6.5-f.z,0,f.z-9))
      assert.ok(gap >= .33, 'the tank is still solid')
    }
    assert.ok(Math.hypot(f.x-x,f.z-4) <= 2)
  }
})
