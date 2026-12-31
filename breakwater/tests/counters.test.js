import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'

function grab(ink = false) {
  const r = yard(0, { x: 5, z: 9 })
  if (ink) r.me.ink[0] = 2
  const hand = r.foe(5, 8.1, { state: 2, act: 3, k: .99 })
  r.tick()
  return { r, hand }
}

test('Hold Fast releases movement as well as the grab indicator, on a grab or a net', () => {
  for (const net of [false, true]) {
    for (const ink of [false, true]) {
      const r = net ? yard(0, { x: 5, z: 9 }) : grab(ink).r
      if (net) {
        if (ink) r.me.ink[0] = 2
        r.foe(5, 1, { kind: 4, act: 7, state: 3, k: 1.1 })
        Object.assign(r.s.things[88], { on: 1, kind: 8, x: 5, z: 8.3, y: 1, vz: 13.5, owner: 0, ttl: 2 })
        r.tick()
      }
      assert.equal(r.me.held_by, ink ? 0 : 1)
      r.run(19, [], [1, 0])
      assert.ok(ink ? r.me.vx > 4 : r.me.vx < 1, 'the secret snare still slows the player')
    }
  }
  const { r } = grab(true)
  assert.ok(!r.run(65).some(e => e.tag === 50 && e.kind === 3), 'a broken grab bit anyway')
})

test('a body knocked off its feet cannot keep a grip, and two nets cannot extend one another', () => {
  const { r, hand } = grab()
  assert.equal(r.me.held_by, 1)
  Object.assign(hand, { state: 7, act: 0, k: .1 })
  r.tick()
  assert.equal(r.me.held_by, 0)
  const p = yard(0, { x: 5, z: 9 })
  for (const x of [4, 6]) p.foe(x, 1, { kind: 4, act: 7, state: 3, k: 1.0 })
  const toss = i => Object.assign(p.s.things[88+i], {
    on: 1, kind: 8, x: p.me.x, z: p.me.z - .6, y: 1, vz: 13.5, owner: i, ttl: 2
  })
  toss(0)
  p.run(80)
  assert.equal(p.me.held_by, 1)
  toss(1)
  p.tick()
  assert.equal(p.me.held_by, 1)
  p.run(20)
  assert.equal(p.me.held_by, 0)
})

function throwAt(kind, side, interrupt = false) {
  const r = yard(0, { x: 5, z: 9, seed: 11 })
  const act = kind === 4 ? 7 : 13
  const f = r.foe(5, 1.1, { kind, act, state: 2 })
  if (kind === 7) { r.world.boss = 1; r.world.boss_phase = 2 }
  let spent = false, hit = false, heading, launch
  for (let i = 0; i < 116; i++) {
    if (f.k >= .81 && heading === undefined) heading = f.yaw
    const events = r.tick([], [heading === undefined ? 0 : side, 0])
    if (events.some(e => e.tag === 50 || (e.tag === 37 && e.kind === 1))) hit = true
    const o = r.s.things[88]
    if (!spent && o.on) {
      launch = { vx: o.vx, vz: o.vz, turn: Math.abs(f.yaw-heading) }
      spent = true
      if (interrupt) { f.on = 0; f.state = 8 }
    }
  }
  assert.ok(spent)
  return { ...launch, hit }
}

test('a late break beats the net and mooring block, standing still does not', () => {
  for (const kind of [4, 7]) {
    const idle = throwAt(kind, 0)
    assert.ok(idle.hit)
    for (const side of [-1, 1]) {
      const cut = throwAt(kind, side)
      assert.ok(cut.turn < .01, 'the shoulders turned after the release was loaded')
      assert.ok(Math.hypot(cut.vx-idle.vx, cut.vz-idle.vz) < .02, 'the missile followed a late sidestep')
      assert.equal(cut.hit, false)
    }
  }
  assert.equal(throwAt(4, 0, true).hit, false, 'a dead owner still hauled the keeper')
})

test('an equally close attacker in view gets the turn, a lone threat can still strike from behind', () => {
  for (const pair of [true, false]) {
    const r = yard(0, { x: 5, z: 9 })
    r.world.round = 1
    r.foe(5, 10, { yaw: Math.PI })
    if (pair) r.foe(5, 8)
    const warning = r.tick().find(e => e.tag === 33)
    assert.equal(warning?.who, pair ? 1 : 0)
    assert.ok(r.run(40).some(e => e.tag === 50))
  }
})

test('a Plater can charge along the mole wall, or hit it and shed armour after a dodge', () => {
  for (const dodge of [false, true]) {
    const r = yard(0, { x: 33.67, z: 27.3 })
    r.world.open = 511
    r.world.round = 6
    r.run(40)
    const suit = r.foe(27.6, 27.7, { kind: 3, yaw: Math.PI/2, plate: 1 })
    assert.ok(r.tick().some(e => e.tag === 33 && e.kind === 6))
    let hit = 0, wall = 0
    for (let tick = 1; tick <= 145; tick++) {
      for (const e of r.tick([], dodge && tick > 46 ? [0, -1] : [0, 0])) {
        if (e.tag === 50) hit = tick
        if (e.tag === 36 && e.kind === 0) wall = tick
      }
    }
    if (dodge) {
      assert.ok(!hit && wall >= 54)
      assert.ok(suit.state === 4 && suit.plate < .7)
    } else assert.ok(hit >= 54 && !wall)
  }
})

test('a Netter still leads the keeper running straight across its view', () => {
  const r = yard(0, { x: -4, z: 12 })
  r.foe(-4, 6, { kind: 4, act: 7, state: 2 })
  const hit = r.run(120, [], [1,0]).find(e => e.tag === 37 && e.kind === 1)
  assert.ok(hit && hit.x > 1, 'the throw must meet the runner beyond the starting position')
})
