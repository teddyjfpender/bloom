import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { wide } from '../abi.js'
import { morgue } from '../dead/morgue.js'
import { yard } from './yard.js'

const code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))

// Keep one attacker in a clear stretch of the yard. The last two Hands
// always run. Let Watch pick the attack and issue the real warning.
function approach(kind, distance, seed = 11) {
  const r = yard(0, { x: 5, z: 9, seed })
  r.world.left = 0
  r.world.round = 1
  const f = r.foe(5, 9 - distance, { kind, seed })
  return { r, f }
}

test('a lunge, swipe and pounce commit before impact and a sidestep clears them', () => {
  for (const [kind, distance, act, dodge] of [[0, 7, 2, 25], [0, 1.2, 1, 24], [1, 1.4, 4, 32], [1, 4, 4, 32]]) {
    for (const side of [-1, 0, 1]) {
      const { r, f } = approach(kind, distance)
      let warning = 0, launch = 0, hit = 0, turned = 0, speed = 0
      for (let tick = 1; tick <= 180; tick++) {
        const move = warning && tick - warning >= dodge
        const before = f.yaw
        const events = r.tick([], [move ? side : 0, 0])
        for (const e of events) {
          if (e.tag === 33) {
            warning = tick
            assert.equal(e.kind, act)
            assert.ok(e.value >= .6)
          }
          if (e.tag === 35) launch = tick
          if (e.tag === 50) { hit = tick; speed = Math.hypot(f.vx, f.vz) }
        }
        if (move && (f.state === 2 || launch === tick)) turned += Math.abs(f.yaw - before)
        if (warning && (hit || f.state === 1)) break
      }
      assert.ok(warning && (!kind || launch - warning >= 42))
      assert.ok(turned < .01, `act ${act} redirected after committing by ${turned} radians`)
      if (side) assert.equal(hit, 0, `act ${act} followed a sidestep`)
      else {
        assert.ok(hit - warning >= 36, `act ${act} failed to hit a standing keeper on time`)
        if (act === 2) assert.ok(speed > 2, 'the runner came to a stop before the lunge')
      }
    }
  }
})

test('the hands reach the keeper on the damage tick and the planted soles hold through recovery', () => {
  for (const seed of [1, 3, 11, 15, 44]) for (const distance of [1.2, 7]) {
    const { r, f } = approach(0, distance, seed), { p, run } = morgue(code, r.deck)
    const plants = [], a = p.rows
    let warned = false, struck = false, loaded = 0
    for (let tick = 0; tick < 160; tick++) {
      const events = r.tick()
      p.u.set(r.s.u.subarray(f.at, f.at + wide('Foe')), p.foes[0].at)
      p.water = r.world.water
      run()
      if (events.some(e => e.tag === 33)) warned = true
      if (!warned) continue
      if (events.some(e => e.tag === 50)) {
        struck = true
        const knuckle = b => {
          const at = 16 * b
          const point = i => a[i + 3] - .11 * a[i + 1]
          return Math.hypot(point(at) - r.me.x, point(at + 8) - r.me.z, Math.max(0, point(at + 4) - r.me.eye - r.me.y))
        }
        assert.ok(Math.min(knuckle(14), knuckle(15)) < .40, 'the player took damage out of reach')
      }
      for (let j = 0; j < 2; j++) {
        const b = (12 + j) * 16
        const sole = k => a[k + 3] - .075 * a[k + 1]
        if (Math.abs(sole(b + 4)) > .0025 * a[366] || Math.abs(a[b + 6]) > .03) { plants[j] = null; continue }
        const x = sole(b), z = sole(b + 8)
        if (!plants[j]) plants[j] = { x, z }
        else {
          assert.ok(Math.hypot(x - plants[j].x, z - plants[j].z) < .02, 'boot slid through a blow')
          loaded++
        }
      }
      if (f.state === 1) break
    }
    assert.ok(struck && loaded > 4)
  }
})

function obstacle(wall) {
  const r = yard(0, { x: 5, z: 9 })
  if (wall) {
    Object.assign(r.deck.blocks[0], { x0: 4, x1: 6, z0: 8.50, z1: 8.55, base: 0, top: 2.6 })
    r.e.boot(r.s.ptr, r.deck.ptr)
    r.world.phase_t = 1e6
    Object.assign(r.me, { x: 5, z: 9, y: 0 })
  }
  return r
}

test('a wall stops a strike, even if the keeper is within arm’s reach', () => {
  for (const [kind, act] of [[0, 1], [1, 4], [3, 6], [7, 10], [7, 11], [7, 12]]) for (const wall of [false, true]) {
    const r = obstacle(wall)
    // Begin on the last frame of wind-up. Approach behaviour would
    // otherwise steer the attacker around the obstacle first.
    r.foe(5, kind === 7 ? 7.43 : 8.01, { kind, act, state: 2, k: .996 })
    if (kind === 7) r.world.boss = 1
    const hit = r.run(4).some(e => e.tag === 50)
    assert.equal(hit, !wall, `act ${act}, wall ${wall}`)
  }
})

test('the net and mooring block stop at cover on the same tick they would reach the keeper', () => {
  for (const kind of [8, 12]) for (const wall of [false, true]) {
    const r = obstacle(wall)
    Object.assign(r.s.things[88], { on: 1, kind, x: 5, z: 8.36, y: 1.05, vz: 13.5, owner: 0, ttl: 2 })
    const events = r.tick()
    if (kind === 8) assert.equal(r.me.held_by, wall ? 0 : 1)
    else assert.equal(events.some(e => e.tag === 50), !wall)
  }
})

test('breaking a grab frees the keeper before the next bite', () => {
  for (const when of ['wind-up', 'hold']) {
    const { r, f } = approach(0, .95)
    Object.assign(f, { state: 2, act: 3, k: .99 })
    if (when === 'wind-up') f.lost = 1
    r.tick()
    if (when === 'hold') {
      assert.equal(r.me.held_by, 1)
      f.lost = 1
      r.tick()
    }
    assert.equal(r.me.held_by, 0)
    assert.equal(f.state, 3)
    assert.ok(!r.run(48).some(e => e.tag === 50 && e.kind === 3))
  }
})

test('running Hands close on a backpedalling keeper before winding up, while a sprint opens the gap', () => {
  for (const sprint of [false, true]) {
    const r = yard(0, { x: 8, z: 5, yaw: sprint ? Math.PI : 0 })
    r.world.left = 0
    const f = r.foe(8, 1.2, { vz: 7, fwd: 7 })
    let gap = 0, warning = 0, hit = 0
    for (let i = 1; i <= 78; i++) {
      const events = sprint ? r.tick(['sprint'], [0, 1]) : r.tick([], [0, -1])
      for (const e of events) {
        if (e.tag === 33) { gap = r.me.z - f.z; warning = i }
        if (e.tag === 50) hit = i
      }
    }
    if (sprint) {
      assert.equal(warning, 0)
      assert.ok(r.me.z - f.z > 4)
    } else {
      assert.ok(gap > 1.5 && gap < 2.3)
      assert.ok(warning && hit - warning >= 36)
    }
  }
})

test('pressing a pair of Hands against a wall cannot squeeze one body through the other', () => {
  const r = yard(0, { x: 8, z: 1.69 })
  // The first back is against the north wall. The keeper tries to
  // shoulder the second one through it for a full second.
  const back = r.foe(8, .34, { state: 4, reel: 5 })
  const front = r.foe(8, 1.024, { state: 4, reel: 5 })
  for (let tick = 0; tick < 60; tick++) {
    r.tick([], [0, 1])
    assert.ok(front.z - back.z >= .68)
    assert.ok(r.me.z - front.z >= .66)
  }
})
