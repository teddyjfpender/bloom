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
    // Strafe past the mast. Use the actual crossing of the plinth to fire,
    // so a change in entrance duration doesn't move the shot up the lane.
    let shots = 0, firing = false
    for (let tick = 0; tick < 300; tick++) {
      if (f.on && f.state !== 0) {
        if (id === 2) r.face(f.x, f.z, f.y + .8)
        else {
          const [x, y, z] = r.head(f)
          r.face(x, z, y)
        }
        r.input.yaw -= r.me.kick_x
        r.input.pitch -= r.me.kick_y
      }
      if (!firing && f.state === 1 && f.x < .4) {
        assert.ok(f.vx < -6, 'the first shot catches a sprinting Hand')
        if (id === 2) f.hp = 1
        firing = true
      }
      const keys = firing ? ['aim', 'fire'] : f.state === 1 && f.x < 4 ? ['aim'] : []
      const events = r.tick(keys, [tick < 50 ? 0 : tick < 115 ? -.55 : r.me.z < 6.65 ? .55 : 0, 0])
      p.foes[0].u.set(f.u.subarray(f.at, r.s.foes[1].at), p.foes[0].at)
      p.water = r.world.water
      const hits = events.filter(e => e.who === 0 && e.tag === 30)
      for (const hit of hits) {
        assert.equal(hit.kind, id === 2 ? 0 : 1)
        shots++
      }
      p.hits_n = hits.length
      hits.forEach((e, i) => Object.assign(p.hits[i], e))
      run()
      if (f.state === 8) break
    }
    assert.ok(id === 2 ? shots === 1 : shots >= 2)
    assert.equal(f.fate, id === 2 ? 1 : 4)
    assert.ok(Math.abs(f.x) < 2 && f.z > 6.2 && f.z < 6.5)
    assert.equal(p.rows[body + 354], 1)
    p.hits_n = 0
    let shoulder = -Infinity
    for (let t = 0; t <= 60; t++) {
      if (t > 0) run()
      const hips = p.rows[body + 7], chest = p.rows[body + 23]
      shoulder = Math.max(shoulder, p.rows[body + 3 * 16 + 11], p.rows[body + 5 * 16 + 11])
      assert.ok(hips < 1.2 && chest < 1.4, `gun ${id}, tick ${t}, heights ${hips}, ${chest}`)
    }
    assert.ok(shoulder > 6.45, 'a shoulder brushes the plinth at z = 6.5')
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

test('loaded boots settle both heel and ball on a ramp in either direction', () => {
  for (const kind of [0, 2, 3, 4, 6, 7]) for (const slope of [-.22, .22]) {
    const { p, run } = flat(), f = p.foes[0], a = p.rows
    const speed = kind === 0 ? 5 : 2.6, contact = [0, 0]
    Object.assign(p.floors[0], { axis: 2, h0: -100 * slope, h1: 100 * slope })
    Object.assign(f, { state: 1, on: 1, size: 1, kind, seed: 15, fwd: speed, vz: speed })
    for (let i = 0; i < 180; i++) {
      f.z += speed / 60
      f.y = slope * f.z
      p.eye[2] = f.z
      run()
      if (i < 24) continue
      for (let foot = 0; foot < 2; foot++) {
        const j = (12 + foot) * 16
        // Signed height of a point on the actual sole over the ground at
        // that point. A level boot on this grade misses by about 4 cm.
        const gap = z => a[j + 7] - .075 * a[j + 5] + z * a[j + 6]
          - slope * (a[j + 11] - .075 * a[j + 9] + z * a[j + 10])
        if (Math.abs(gap(-.05)) < .008 && Math.abs(gap(.14)) < .008) contact[foot]++
      }
    }
    assert.ok(contact.every(n => n > 10), `kind ${kind} on ${slope} had ${contact} contacts`)
  }
})

test('the shoulders travel with a runner’s reach without stretching the arms', () => {
  const { p, run } = flat(), f = p.foes[0], a = p.rows
  Object.assign(f, { state: 1, on: 1, size: 1, kind: 0, seed: 15, fwd: 5 })
  const reach = [[], []]
  for (let i = 0; i < 180; i++) {
    f.yaw = 1.1 * i / 60
    f.vx = 5 * Math.sin(f.yaw)
    f.vz = 5 * Math.cos(f.yaw)
    f.x += f.vx / 60
    f.z += f.vz / 60
    run()
    const scale = Math.hypot(a[4], a[5], a[6])
    for (let side = 0; side < 2; side++) {
      const j = (3 + 2 * side) * 16
      const length = Math.hypot(a[j+3] - a[j+19], a[j+7] - a[j+23], a[j+11] - a[j+27])
      assert.ok(Math.abs(length / scale - .30) < .001)
      // Project the socket into the chest frame to exclude torso twist.
      const z = (a[j+3] - a[19]) * a[18] + (a[j+7] - a[23]) * a[22] + (a[j+11] - a[27]) * a[26]
      reach[side].push(z / (scale * scale))
    }
  }
  for (const travel of reach) assert.ok(Math.max(...travel) - Math.min(...travel) > .012)
})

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

test('a point-blank lunge stops the face at the keeper while the arms can land a blow', () => {
  for (const seed of [11, 17, 44]) {
    const r = start(seed)
    r.world.open = 511
    r.world.power = 1
    r.ask(3, 9)
    let close = 0, hits = 0, nearest = Infinity
    for (let i = 0; i < 1600; i++) {
      r.me.hp = r.me.hp_max
      if (r.tick().some(e => e.tag === 50)) hits++
      for (const f of r.foes()) {
        if (f.state === 0 || f.state === 7 || f.kind === 5 || f.kind === 1 || f.lost & 12) continue
        if (Math.hypot(f.x - r.me.x, f.z - r.me.z) > 1.42) continue
        const [x, y, z] = r.head(f)
        nearest = Math.min(nearest, Math.hypot(x - r.me.x, y - r.me.y - r.me.eye, z - r.me.z))
        close++
      }
    }
    assert.ok(close > 100 && hits, `seed ${seed} had ${close} approaches and ${hits} hits`)
    assert.ok(nearest > .44, `seed ${seed} reached ${nearest} m from the eye`)
  }
})
