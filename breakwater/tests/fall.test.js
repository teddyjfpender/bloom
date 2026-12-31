import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heightAt } from '../data/map.js'
import { morgue } from '../dead/morgue.js'
import { start } from './rig.js'

const code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
const deck = start().deck
const firstBody = 32 * 368

test('the fall inherits the last animated head, torso and shoulder sockets', () => {
  for (const climbing of [false, true]) {
    const { p, run } = morgue(code, deck)
    p.floors_n = 1
    p.blocks_n = 0
    p.water = -2
    Object.assign(p.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100, axis: 0, h0: 0, h1: 0, reach: 0 })
    for (let i = 0; i < 8; i++) {
      Object.assign(p.foes[i], { on: 1, state: 1, kind: i, seed: i + 17, size: 1, x: 4 * i, vz: 5, fwd: 5 })
    }
    for (let tick = 0; tick < 48; tick++) {
      for (let i = 0; i < 8; i++) {
        const f = p.foes[i]
        f.z += f.vz / 60
        if (climbing) Object.assign(f, { state: 0, act: 15, way: 1, k: tick / 80, y: tick * .005, nh: 1.7 })
      }
      run()
    }
    // Do the transfer without advancing the solver. A neutral skull or a
    // chest inferred from the midpoint of the arms would pop on this frame.
    const before = p.rows.slice(0, firstBody)
    for (let i = 0; i < 8; i++) Object.assign(p.foes[i], { state: 8, act: 0, fate: 1, blow_z: -2.5 })
    p.dt = 0
    run()
    for (let i = 0; i < 8; i++) {
      const row = i * 368
      assert.equal(p.rows[firstBody + row + 354], 1)
      assert.equal(p.rows[firstBody + row + 353], before[row + 353])
      for (const bone of [1, 2, 3, 5]) for (let j = 0; j < 12; j++) {
        const k = row + 16 * bone + j
        assert.ok(Math.abs(before[k] - p.rows[firstBody + k]) < .0001,
          `kind ${i}, climbing ${climbing}, bone ${bone}, component ${j}`)
      }
    }
  }
})

// Sample the hips and the two shoulders. A detached head or hand may be
// airborne long after the body has come to rest.
function torso(p, row = firstBody) {
  const hips = p.rows[row + 7]
  const shoulders = (p.rows[row + 55] + p.rows[row + 87]) / 2
  return { hips, shoulders }
}

test('every kind loses support immediately and collapses under a body or head shot', () => {
  for (const [part, pace] of [[0, 0], [1, 7]]) {
    const { p, run } = morgue(code, deck)
    p.floors_n = 1
    p.blocks_n = 0
    p.water = -2
    Object.assign(p.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100, axis: 0, h0: 0, h1: 0, reach: 0 })
    for (let kind = 0; kind < 8; kind++) {
      Object.assign(p.foes[kind], { on: 1, state: 1, kind, size: 1, seed: 129, x: 12 * kind, vz: pace, fwd: pace })
    }
    for (let t = 0; t < 31; t++) {
      for (let i = 0; i < 8; i++) p.foes[i].z += pace / 60
      run()
    }
    const before = []
    for (let i = 0; i < 8; i++) {
      const f = p.foes[i]
      before.push(torso(p, i * 368).hips)
      Object.assign(f, { state: 8, fate: part ? 4 : 1, blow_z: -2.5, blow_y: .975 })
      Object.assign(p.hits[i], { tag: 30, who: i, kind: part, x: f.x, y: (part ? 1.62 : 1.12) * p.rows[i * 368 + 366], z: f.z, nz: -1, value: 128, a: 1 })
    }
    p.hits_n = 8
    for (let tick = 1; tick <= 60; tick++) {
      run()
      for (let i = 0; i < 8; i++) {
        const row = firstBody + i * 368, scale = p.rows[row + 366]
        const { hips, shoulders } = torso(p, row)
        assert.equal(p.rows[row + 354], 1)
        assert.equal(p.rows[row + 352], i)
        assert.ok(hips >= 0 && hips < before[i] + .1, `kind ${i} hip height ${hips}`)
        if (tick === 6) assert.ok(hips < before[i] - .05, `kind ${i} stalled on impact`)
        if (tick >= 45) assert.ok(hips < .4 * scale && shoulders < .55 * scale, `kind ${i} still up at tick ${tick}`)
      }
    }
  }
})

test('falls reach the local floor in a doorway, on steps and in a flooded boathouse', () => {
  for (const [x, z, vx, vz, water] of [[0, -.5, 0, 2, -1.6], [11, 3.8, 3, 0, -1.6], [-13, 6, 2, 0, -2.4], [-17, 8, 0, 2, -.4]]) {
    const { p, run } = morgue(code, deck), f = p.foes[0]
    p.water = water
    Object.assign(f, { on: 1, state: 1, seed: 129, size: 1, vx, vz, fwd: Math.hypot(vx, vz), yaw: Math.atan2(vx, vz) })
    for (let j = 30; j >= 0; j--) {
      f.x = x - j * vx / 60
      f.z = z - j * vz / 60
      f.y = heightAt(f.x, f.z)
      run()
    }
    Object.assign(f, { state: 8, fate: 1, blow_x: -vx * .4, blow_y: 1, blow_z: -vz * .4 })
    for (let tick = 0; tick < 48; tick++) run()
    const ground = heightAt(p.rows[firstBody + 3], p.rows[firstBody + 11])
    const { hips, shoulders } = torso(p)
    assert.ok(hips >= ground && hips < ground + .4 && shoulders < ground + .5)
    // Let the body settle, then track it until the final fade.
    for (let tick = 48; tick < 300; tick++) run()
    const settled = torso(p)
    for (let tick = 300; tick < 1230; tick++) run()
    assert.ok(p.rows[firstBody + 354] > 0 && p.rows[firstBody + 354] < .3)
    assert.ok(Math.abs(torso(p).hips - settled.hips) < .01)
    assert.ok(Math.abs(torso(p).shoulders - settled.shoulders) < .01)
    for (let tick = 0; tick < 45; tick++) run()
    assert.equal(p.rows[firstBody + 354], 0)
  }
})

test('a live runner struck in the leg goes down before the recovery animation', () => {
  const { p, run } = morgue(code, deck), f = p.foes[0]
  p.water = -1.6
  Object.assign(f, { on: 1, state: 1, seed: 129, size: 1, x: 5, z: 3, vz: 6, fwd: 6 })
  for (let t = 0; t < 30; t++) { f.z += .1; run() }
  Object.assign(f, { state: 7, nz: -1 })
  p.hits_n = 1
  Object.assign(p.hits[0], { tag: 30, who: 0, kind: 2, x: f.x, y: .32, z: f.z, nz: -1, value: 100, a: 1 })
  for (let tick = 1; tick <= 24; tick++) {
    f.z += (6 - tick * .15) / 60
    f.k = tick / 54
    run()
  }
  assert.equal(p.rows[354], 1)
  assert.equal(p.rows[firstBody + 354], 0)
  assert.ok(torso(p, 0).hips < .4 && torso(p, 0).shoulders < .5)
  assert.ok(p.rows[11] > 7)
})

test('the studio can pose a recovering Hand in an empty or reused slot', () => {
  for (const reused of [false, true]) for (const missed of [1, 0, 4]) {
    const { p, run } = morgue(code, deck), i = 20, o = i * 368, f = p.foes[i]
    p.water = -1.6
    if (reused) {
      Object.assign(f, { on: 1, state: 1, seed: 35, size: 1, x: -12, z: 3 })
      run()
      f.state = 7
      for (let j = 0; j < 45; j++) run()
      f.on = 0
      run()
    }
    // A call starts at u = 1. Watch may already have advanced one or
    // more ticks before the next pose. There may be no corpse left.
    Object.assign(f, { on: 1, state: 7, way: 6, seed: 6344, size: 1, x: 5, z: 3 })
    for (let tick = missed; tick < 69; tick++) {
      f.k = 1 + tick / 69
      run()
      assert.equal(p.rows[o + 354], 1)
      assert.ok(p.rows.subarray(o, o + 368).every(Number.isFinite), `reused ${reused}, tick ${tick}`)
      assert.ok(Math.hypot(p.rows[o + 3] - f.x, p.rows[o + 11] - f.z) < 1.2)
      if (tick === missed) assert.ok(torso(p, o).hips < .5, 'rise starts on the ground')
    }
    assert.ok(torso(p, o).hips > .65, 'back on its feet')
  }
})

test('a revival takes the matching fallen pose and leaves nearby casualties alone', () => {
  const { p, run } = morgue(code, deck)
  p.water = -1.6
  for (let i = 0; i < 2; i++) Object.assign(p.foes[i], {
    on: 1, state: 1, seed: 389 + i, size: 1, x: 4.2 + .8 * i, z: 3
  })
  run()
  for (let i = 0; i < 2; i++) Object.assign(p.foes[i], { state: 8, fate: 1 })
  for (let tick = 0; tick < 145; tick++) run()
  const target = firstBody + 368
  const hips = [3, 7, 11].map(j => p.rows[target + j])
  assert.equal(p.rows[target + 354], 1)
  Object.assign(p.foes[2], { on: 1, state: 7, way: 6, seed: 390, size: 1, x: 5, z: 3, k: 1 + 1 / 69 })
  run()
  assert.equal(p.rows[firstBody + 354], 1)
  assert.equal(p.rows[target + 354], 0)
  assert.ok(Math.hypot(...hips.map((v, axis) => v - p.rows[2 * 368 + 3 + 4 * axis])) < .1)
})

test('a second fall cannot press a settled casualty through the floor', () => {
  for (const fps of [30, 60, 90, 120]) {
    const { p, run } = morgue(code, deck)
    p.water = -1.6
    p.dt = 1 / fps
    function drop(i, x, z) {
      Object.assign(p.foes[i], { on: 1, state: 1, seed: 389 + i, size: 1, x, z })
      run()
      Object.assign(p.foes[i], { state: 8, fate: 1 })
    }
    drop(0, 4.2, 3)
    // The first body's individual solver sleeps after six seconds, while
    // a new arrival can still make contact during the following second.
    for (let t = 0; t < 6.1 * fps; t++) run()
    drop(1, 4.3, 2.85)
    for (let t = 0; t < 1.25 * fps; t++) {
      run()
      assert.equal(p.rows[firstBody + 354], 1)
      const { hips } = torso(p)
      assert.ok(hips > .06 && hips < .25, fps + ' fps, hip at ' + hips)
    }
  }
})
