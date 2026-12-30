import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { morgue } from '../dead/morgue.js'
import { start } from './rig.js'
import { yard } from './yard.js'

test('a runner leads the first wave and commits to a dodgeable, warned lunge', () => {
  for (const seed of [1, 3, 11, 29]) for (const dodge of [false, true]) {
    const r = start(seed)
    r.ask(3, 1)
    let speed = 0, warning = 0, hit = 0
    for (let tick = 1; tick <= 360; tick++) {
      const events = r.tick([], warning && dodge ? [1, 0] : [0, 0])
      const f = r.s.foes[0]
      if (f.state === 1) speed = Math.max(speed, Math.hypot(f.vx, f.vz))
      for (const e of events) {
        if (e.tag === 33 && !warning) {
          assert.equal(e.who, 0)
          assert.equal(e.kind, 2)
          assert.ok(e.value >= .6)
          warning = tick
        }
        if (e.tag === 50) hit ||= tick
      }
      if (warning && tick > warning + 42) break
    }
    assert.ok(speed > 6 && speed < 8, `seed ${seed} reached ${speed} m/s`)
    assert.ok(warning > 0 && warning < 300, `first warning at tick ${warning}`)
    if (dodge) assert.equal(hit, 0)
    else assert.ok(hit - warning >= 36 && hit - warning <= 38, `${hit - warning} ticks to dodge`)
  }
})

test('pressure builds from round three to six without waiting for the last two to run', () => {
  const pressure = round => {
    const r = start(11)
    r.ask(3, round)
    let close = 0
    const runners = new Set()
    for (let i = 0; i < 1200; i++) {
      r.me.hp = r.me.hp_max
      r.tick()
      if (i < 300) continue
      for (const f of r.foes()) {
        if (f.state === 0) continue
        if (Math.hypot(f.x - r.me.x, f.z - r.me.z) < 5) close++
        if (f.kind === 0 && f.state === 1 && Math.hypot(f.vx, f.vz) > 5) runners.add(f.seed)
      }
    }
    return { close: close / 900, runners: runners.size }
  }
  const early = pressure(3), late = pressure(6)
  assert.ok(early.runners >= 3 && late.runners > early.runners)
  assert.ok(early.close > 2 && late.close > early.close, `${early.close} then ${late.close} within five metres`)
})

test('a running leg shot trips forward and a rifle can bowl over a second body', () => {
  const r = yard(1, { x: 8, z: 12 })
  const f = r.foe(8, 6, { hp: 1000, hp_max: 1000, vz: 7, fwd: 7 })
  r.face(8, 6, .32)
  assert.ok(r.tick(['fire']).some(e => e.tag === 30 && e.kind === 2))
  assert.equal(f.state, 7)
  assert.ok(f.vz > 5)
  r.run(12)
  assert.ok(f.z > 7, 'the runner slides on')

  const s = yard(2, { x: 8, z: 12 })
  const first = s.foe(8, 6)
  const second = s.foe(8.42, 5.1)
  s.face(8, 6, 1.07)
  s.tick(['fire'])
  assert.equal(first.state, 8)
  assert.equal(second.hp, 100, 'the bullet missed the second body')
  assert.equal(second.state, 7)
  assert.ok(second.vz < -2)
})

test('the final kill of the round has a stronger impulse from the same shot', () => {
  function force(left) {
    const r = yard(1, { x: 8, z: 12 })
    Object.assign(r.world, { phase: 1, round: 1, left })
    const f = r.foe(8, 6, { hp: 1 })
    r.face(8, 6, 1.07)
    r.tick(['fire'])
    assert.equal(f.state, 8)
    return Math.hypot(f.blow_x, f.blow_z)
  }
  assert.ok(force(0) > 1.25 * force(1))
})

const code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))

test('a rifle hit or rapid headshots beside the mast cannot launch a runner off the plinth', () => {
  for (const id of [2, 4]) {
    const r = start(11), { p, run } = morgue(code, r.deck)
    const f = r.s.foes[0], body = 32 * 368
    Object.assign(r.s.arms[0], { id, mag: 6, reserve: 0 })
    r.input.yaw = -Math.PI / 2
    r.input.pitch = -.065
    r.run(11)
    r.ask(3, 4)
    // Strafe alongside the mast. The runner brushes the vertical face of
    // its 1.1 m plinth, with one shoulder above the lip and hips below.
    for (let tick = 0; tick < 240; tick++) {
      if (tick >= 68 && f.on) {
        r.face(f.x, f.z, f.y + (id === 2 ? .8 : 1.19))
        r.input.yaw -= r.me.kick_x
        r.input.pitch -= r.me.kick_y
      }
      if (tick === 194 && id === 2) f.hp = 1
      const keys = tick < 185 ? [] : tick < 194 ? ['aim'] : ['aim', 'fire']
      const events = r.tick(keys, [tick < 50 ? 0 : tick < 115 ? -.55 : tick < 199 ? .55 : 0, 0])
      p.foes[0].u.set(f.u.subarray(f.at, r.s.foes[1].at), p.foes[0].at)
      p.water = r.world.water
      const hits = events.filter(e => e.who === 0 && e.tag === 30)
      p.hits_n = hits.length
      hits.forEach((e, i) => Object.assign(p.hits[i], e))
      run()
      if (f.state === 8) break
    }
    assert.equal(f.fate, id === 2 ? 1 : 4)
    assert.ok(Math.abs(f.x) < 2 && f.z > 6.2 && f.z < 6.5)
    assert.equal(p.rows[body + 354], 1)
    for (let t = 0; t <= 60; t++) {
      if (t > 0) run()
      const hips = p.rows[body + 7], chest = p.rows[body + 23]
      assert.ok(hips < 1.2 && chest < 1.4, `gun ${id}, tick ${t}, heights ${hips}, ${chest}`)
    }
    assert.ok(p.rows[body + 7] < .4 && p.rows[body + 23] < .5, 'grounded after one second')
  }
})

function flat() {
  const rig = morgue(code, start().deck), { p } = rig
  p.floors_n = 1
  p.blocks_n = 0
  p.water = -2
  Object.assign(p.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100, axis: 0, h0: 0, h1: 0, reach: 0 })
  return rig
}

test('all eight kinds keep falling on the killing frame and settle on the actual floor', () => {
  for (let kind = 0; kind < 8; kind++) {
    const { p, run } = flat(), f = p.foes[0], corpse = 32 * 368
    Object.assign(f, { state: 0, on: 1, way: 4, act: 15, size: 1, kind, seed: 650, y: 2.5, look: kind === 5 ? .5 : 0 })
    for (let i = 0; i < 12; i++) {
      f.y -= .06
      f.k = .2 + i / 45
      run()
    }
    const height = p.rows[7]
    Object.assign(f, { state: 8, fate: 1, blow_z: 2.5, blow_y: .8 })
    run()
    const drop = height - p.rows[corpse + 7]
    assert.ok(drop > .01 && drop < .15, `kind ${kind} dropped ${drop} m in a frame`)
    for (let i = 0; i < 180; i++) run()
    assert.equal(p.rows[corpse + 354], 1)
    assert.ok(p.rows[corpse + 7] > -.02 && p.rows[corpse + 7] < .4, `kind ${kind} stays on the ground`)
  }
})

test('sprint cycles drive both arms, plant each sole and carry momentum into a fall', () => {
  const { p, run } = flat(), f = p.foes[0]
  Object.assign(f, { on: 1, kind: 0, seed: 15, size: 1, state: 1, vz: 7, fwd: 7 })
  const hands = [[], []], planted = [null, null], steps = [0, 0]
  for (let tick = 0; tick < 120; tick++) {
    f.z += 7 / 60
    run()
    if (tick < 20) continue
    for (let j = 0; j < 2; j++) {
      hands[j].push(p.rows[(14 + j) * 16 + 11] - p.rows[(3 + 2 * j) * 16 + 11])
      const q = (12 + j) * 16, x = p.rows[q + 3], y = p.rows[q + 7], z = p.rows[q + 11]
      if (y >= .083) planted[j] = null
      else if (!planted[j]) { planted[j] = { x, z }; steps[j]++ }
      else assert.ok(Math.hypot(x - planted[j].x, z - planted[j].z) < .02, 'a planted foot slides')
    }
  }
  for (const arm of hands) assert.ok(Math.max(...arm) - Math.min(...arm) > .5)
  assert.ok(steps.every(n => n >= 3))
  const before = p.rows[11], corpse = 32 * 368
  Object.assign(f, { state: 8, fate: 1, blow_y: 1, blow_z: -2 })
  run()
  assert.equal(p.rows[354], 0)
  assert.equal(p.rows[corpse + 354], 1)
  const delta = p.rows[corpse + 11] - before
  assert.ok(delta > .02 && delta < .24, `first-frame displacement ${delta} m`)
  for (let i = 0; i < 15; i++) run()
  assert.ok(p.rows[corpse + 11] - before > 1, 'forward momentum survives the shot')
  for (let i = 0; i < 150; i++) run()
  assert.ok(p.rows[corpse + 7] < .4, 'the pelvis settles')
  for (let i = 166; i < 1200; i++) run()
  assert.ok(p.rows[corpse + 354] > 0, 'the body lasts twenty seconds')
})
