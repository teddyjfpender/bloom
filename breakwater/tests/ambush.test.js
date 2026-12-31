import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { yard } from './yard.js'

// Use the same six witnesses throughout. Holding their positions lets
// us exercise route memory without stray kills or admissions changing it.
function patrol() {
  const r = yard(0, { x: 4.4, z: 8.5 })
  Object.assign(r.world, { open: 511, phase: 1, round: 12, left: 0 })
  for (const x of [-6, -4, -2, 2, 4, 6]) r.foe(x, 14.5, { role: x > 0 ? 1 : 0 })
  let frames = 0, angle = 0
  const heard = []
  const waiters = () => r.foes().filter(f => f.role === 2).length
  function move(count, route = 'circle') {
    for (let i = 0; i < count; i++) {
      const x = (route === 'line' ? 6 : 4.4) * Math.cos(angle)
      const z = route === 'line' ? 1.5 : 8.5 + 4.4 * Math.sin(angle)
      Object.assign(r.me, { x, z, vx: 0, vz: 0, hp: 100 })
      for (const e of r.tick()) if (e.tag === 45) heard.push(frames/60)
      assert.ok(waiters() <= 4)
      if (route !== 'stop') angle += (route === 'reverse' ? -1 : 1)*.7/60
      frames++
    }
  }
  return { r, move, waiters, heard }
}

test('two real laps can draw an ambush, shuttling along a straight lane cannot', () => {
  const direct = patrol()
  direct.move(35*60, 'line')
  assert.deepEqual(direct.heard, [])
  assert.equal(direct.waiters(), 0)
  const loop = patrol()
  loop.move(25*60)
  assert.equal(loop.heard.length, 1)
  // A circuit takes 8.98 s. Allow for the sampled closing distance.
  assert.ok(loop.heard[0] >= 17 && loop.heard[0] < 20)
  assert.ok(loop.waiters() > 0)
})

test('reversing the loop, stopping, a kill and a new wave all break the ambush', () => {
  for (const change of ['reverse', 'stop', 'kill', 'round']) {
    const p = patrol()
    p.move(23*60)
    assert.ok(p.waiters())
    if (change === 'kill') p.r.me.kills++
    if (change === 'round') p.r.world.round++
    p.move(['kill', 'round'].includes(change) ? 1 : 100, change)
    assert.equal(p.waiters(), 0, change)
    assert.deepEqual(p.r.foes().map(f => f.role), [0, 0, 0, 1, 1, 1])
    p.move(12*60, change)
    assert.equal(p.heard.length, 1, 'old samples reused after ' + change)
    if (change !== 'stop') {
      p.move(10*60, change)
      assert.equal(p.heard.length, 2)
      assert.ok(p.waiters())
    }
  }
})

test('a sprint through Court and Cellar completes two whole circuits before the cue', () => {
  const r = start(2)
  r.world.open = 511
  r.ask(3, 13)
  const route = [[9, 3.5], [22.7, 3.5], [22.7, 15.2], [8, 15.2], [8, 5]]
  Object.assign(r.me, { x: 9, z: 3.5, y: 0 })
  let laps = 0, goal = 1, cues = 0, crossing, posted = false
  const guards = new Map()
  for (let t = 0; t < 30*60 && laps < 3; t++) {
    const [x, z] = route[goal]
    r.face(x, z)
    r.me.hp = 100
    for (const e of r.tick(['sprint'], [0, 1])) {
      if (e.tag !== 45) continue
      assert.equal(laps, 2)
      cues++
      crossing = e
      for (const f of r.foes()) if (!f.kind && f.state) {
        guards.set(f, { seed: f.seed, x: f.x, z: f.z, still: 0 })
      }
    }
    // Follow the same live actors from the warning. A guard should
    // reach the announced crossing on foot and wait for the runner.
    for (const [f, last] of guards) {
      if (!f.on || f.state === 8 || f.seed !== last.seed) continue
      if (f.role === 2) {
        assert.ok(Math.hypot(f.x-last.x, f.z-last.z) < .45)
        const waiting = f.state === 1 && Math.hypot(f.vx, f.vz) < .65
        const here = Math.hypot(f.x-crossing.x, f.z-crossing.z) < 1.8
        last.still = waiting && here ? last.still+1 : 0
        if (last.still >= 12) posted = true
      } else last.still = 0
      last.x = f.x
      last.z = f.z
    }
    if (Math.hypot(x-r.me.x, z-r.me.z) < .72) {
      goal = (goal + 1) % route.length
      if (goal === 1) laps++
    }
  }
  assert.equal(cues, 1)
  assert.equal(laps, 3)
  assert.ok(posted)
})
