import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../design/casts.js'
import { wide } from '../abi.js'
import { kin } from '../data/kin.js'
import { heightAt, map } from '../data/map.js'
import { bit } from '../dead/castings.js'
import { lookOf } from '../dead/looks.js'
import { morgue } from '../dead/morgue.js'
import { start } from './rig.js'
import { yard } from './yard.js'

const dead = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
const { deck } = start()
const point = (a, bone, y = 0, z = 0) => [0, 4, 8].map(axis => {
  const i = 16 * bone + axis
  return a[i + 3] + y * a[i + 1] + z * a[i + 2]
})
const distance = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])

// Feed measured travel and the same filtered gait velocity as Watch.
// Judge the submitted palette, after posing and contact solving.
function runner(kind, seed, hz, slope = 0) {
  const { p, run } = morgue(dead, deck), f = p.foes[0]
  p.dt = 1 / hz
  p.floors_n = 1
  p.blocks_n = 0
  p.water = -2
  Object.assign(p.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100, axis: slope ? 2 : 0, h0: -100 * slope, h1: 100 * slope, reach: 0, door: 0 })
  Object.assign(f, { on: 1, state: 1, size: 1, seed, kind })
  return (yaw = 0, speed = kin[kind].run) => {
    f.yaw = yaw
    f.vx = Math.sin(yaw) * speed
    f.vz = Math.cos(yaw) * speed
    f.x += f.vx / hz
    f.z += f.vz / hz
    f.y = f.z * slope
    f.fwd += (speed - f.fwd) * (1 - .75 ** (60 / hz))
    p.eye[0] = f.x
    p.eye[2] = f.z + 3
    run()
    return p.rows
  }
}

test('the seven sprint styles keep distinct postures while the opposite arm drives each step', () => {
  const lean = []
  let lifted = 0
  for (const seed of [15, 30, 1, 7, 3, 13, 11]) {
    const step = runner(0, seed, 120)
    let pitch = 0, opposed = 0, high = -Infinity
    for (let i = -120; i < 120; i++) {
      const a = step()
      if (i < 0) continue
      const z = b => a[b * 16 + 11], y = b => a[b * 16 + 7]
      if ((z(8) - z(10)) * (z(15) - z(14)) > 0) opposed++
      high = Math.max(high, y(14) - y(3), y(15) - y(5))
      pitch += Math.atan2(a[16 + 9], a[16 + 5])
    }
    assert.ok(opposed >= 90, 'arms swinging with the same-side knees')
    lean.push(pitch / 120)
    if (high > -.10) lifted++
  }
  assert.ok(lifted >= 5, 'most sprinters should raise a wrist near shoulder height')
  assert.ok(Math.max(...lean) < .90, 'runner folded over the waist')
  assert.ok(Math.max(...lean) - Math.min(...lean) > .28, 'every posture runs alike')
})

test('a sprint banks both ways without kicking a planted heel or toe across the turn', () => {
  const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
  for (const hz of [30, 60, 120]) for (const seed of [7, 13, 18]) {
    const step = runner(0, seed, hz), plants = [], knees = []
    let right = 0, left = 0, held = 0
    for (let i = -hz; i < 2 * hz; i++) {
      const t = i / hz
      const yaw = Math.PI * (.5 * smooth((t - .34) / .32) - .7 * smooth((t - 1.25) / .43))
      const a = step(yaw)
      if (i < 0) continue
      const lean = (a[17] * Math.cos(yaw) - a[25] * Math.sin(yaw)) / a[366]
      if (t >= .48 && t <= .74) right += lean
      if (t >= 1.41 && t <= 1.72) left += lean
      for (let j = 0; j < 2; j++) {
        const knee = point(a, 8 + 2 * j)
        if (knees[j]) assert.ok(distance(knees[j], knee) * hz < 24, 'knee snapped on release')
        knees[j] = knee
        for (let k = 0; k < 2; k++) {
          const sole = point(a, 12 + j, -.075, k ? .14 : -.05), n = 2 * j + k
          assert.ok(sole[1] >= -.003, 'boot penetrated the floor')
          if (sole[1] > .0024) { plants[n] = null; continue }
          if (plants[n]) {
            held++
            assert.ok(distance(sole, plants[n]) < .015, 'boot slid while loaded')
          } else plants[n] = sole
        }
      }
    }
    assert.ok(held > hz * .6)
    assert.ok(right > hz * .015 && left < -hz * .015, 'torso did not bank into the cut')
  }
})

test('a braking boot rolls clear and a Slip folds the hock without pushing its nails into the deck', () => {
  const { e, s } = start(), out = e.blood_alloc(300 * 4, 16)
  for (const [kind, seed] of [[0, 13], [0, 21], [1, 23], [1, 25]]) {
    const step = runner(kind, seed, 120), actor = kin[kind]
    e.drive_sample(s.ptr, out, 300, actor.mass, actor.run, kind ? 13 : 29, 24, 150)
    const speed = new Float32Array(e.memory.buffer, out, 300)
    for (let i = -120; i < 480; i++) {
      const a = step(0, i < 0 ? 0 : speed[i >> 1])
      if (i < 300) continue
      if (kind === 1) {
        for (let b = 12; b < 16; b++) assert.ok(point(a, b, -.226, .111)[1] >= -.003)
      } else {
        for (const z of [-.05, .14]) for (const b of [12, 13]) assert.ok(point(a, b, -.075, z)[1] >= -.003)
      }
    }
  }
})

// The toe marker alone cannot catch an overhanging sole. Use every
// vertex of each foot, including its heel, tread and individual nails.
const casts = unpack(gunzipSync(readFileSync(new URL('../casts/dead.bin', import.meta.url)))).casts
function foot(form, a, b = 0) {
  const vertices = []
  for (const [key, mesh] of casts) {
    const [shape, , size, part] = key.split(':').map(Number)
    if (mesh && shape === form && size === a && part === b) vertices.push(...mesh.position)
  }
  assert.ok(vertices.length)
  return vertices
}

test('the cast soles and outer nails clear the deck through toe-off and braking', () => {
  for (const kind of [0, 1, 3, 4, 7]) {
    const size = +(kind === 3 || kind === 4)
    const feet = kind === 1 ? [foot(214, 8)] : kind === 7 ? [foot(216, 8)] :
      [foot(210, size, 1), foot(210, size, 4)]
    const step = runner(kind, 11, 60)
    const nearest = feet.map(() => Infinity)
    for (let tick = 0; tick < 180; tick++) {
      const speed = kin[kind].run * Math.min(1, Math.max(0, (140 - tick) / 36))
      const pose = step(Math.sin(tick / 23), speed)
      for (let bone = 12; bone < (kind === 1 ? 16 : 14); bone++) {
        const i = bone * 16 + 4, side = bone % 2 ? -1 : 1
        for (const [j, points] of feet.entries()) {
          for (let k = 0; k < points.length; k += 3) {
            const y = pose[i + 3] + side * pose[i] * points[k] + pose[i + 1] * points[k + 1] + pose[i + 2] * points[k + 2]
            nearest[j] = Math.min(nearest[j], y)
          }
        }
      }
    }
    for (const y of nearest) assert.ok(y > -.003 && y < .006, `kind ${kind}: ${y} m`)
  }
})

function deckGap(rows, bone, points, side = 1) {
  const b = bone * 16
  let gap = Infinity
  for (let n = 0; n < points.length; n += 3) {
    const x = side * points[n], y = points[n + 1], z = points[n + 2]
    const wx = rows[b + 3] + rows[b] * x + rows[b + 1] * y + rows[b + 2] * z
    const wy = rows[b + 7] + rows[b + 4] * x + rows[b + 5] * y + rows[b + 6] * z
    const wz = rows[b + 11] + rows[b + 8] * x + rows[b + 9] * y + rows[b + 10] * z
    gap = Math.min(gap, wy - heightAt(wx, wz))
  }
  return gap
}

// Check the actual worn boots against the island, including the flat
// landings beyond either end of a ramp. Each paw has the same four nails.
function feetOnDeck(kind) {
  const size = +(kind === 3)
  const soles = kind === 1 ? [foot(214, 8)] : kind === 7 ? [foot(216, 8)] : [foot(210, size, 1), foot(210, size, 4)]
  return rows => {
    const worn = lookOf(kind, rows[353]).data[0]
    let gap = Infinity
    for (let j = 0; j < (kind === 1 ? 4 : 2); j++) {
      const points = soles.length === 1 ? soles[0] : soles[(worn >> (j ? bit.bootL : bit.bootR)) & 1]
      gap = Math.min(gap, deckGap(rows, 12 + j, points, j % 2 ? -1 : 1))
    }
    return gap
  }
}

test('crossing 15 metres from an idle actor cannot drop boots or claws through a ramp', () => {
  for (const id of ['wreckRamp', 'courtSteps', 'seaGate']) for (const kind of [0, 1, 3, 7]) {
    const { box: [x0, z0, x1, z1], axis } = map.ramps.find(r => r.id === id)
    const { p, run } = morgue(dead, deck), clearance = feetOnDeck(kind)
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2
    Object.assign(p.foes[0], { on: 1, state: 1, size: 1, seed: 15, kind, x, z, y: heightAt(x, z), yaw: axis === 'x' ? Math.PI / 2 : 0 })
    p.water = map.tide.ebb
    p.eye[0] = x
    p.eye[2] = z - 14.99
    for (let tick = 0; tick < 60; tick++) run()
    for (const distance of [14.99, 15.01, 24, 4]) {
      p.eye[2] = z - distance
      for (let tick = 0; tick < 30; tick++) {
        run()
        if (tick !== 0 && tick !== 29) continue
        const gap = clearance(p.rows)
        assert.ok(gap > -.004 && gap < .018, `${id} kind ${kind} at ${distance} m: ${gap}`)
      }
    }
  }
})

test('the leading toe and four paws clear both ends of the wreck ramp in motion', () => {
  const { box: [x0, z0, x1, z1] } = map.ramps.find(r => r.id === 'wreckRamp')
  for (const [kind, seed, hz, dir] of [[0, 15, 30, 1], [7, 15, 60, -1], [1, 23, 120, -1], [1, 25, 60, 1]]) {
    const { p, run } = morgue(dead, deck), f = p.foes[0], clearance = feetOnDeck(kind)
    const speed = kin[kind].run
    Object.assign(f, { on: 1, state: 1, size: 1, seed, kind, x: (x0 + x1) / 2,
      yaw: dir > 0 ? 0 : Math.PI, fwd: speed, vz: speed * dir })
    p.dt = 1 / hz
    p.water = map.tide.ebb
    for (let tick = -15; tick * speed / hz <= z1 - z0 + 1; tick++) {
      f.z = (dir > 0 ? z0 : z1) + tick * f.vz / hz
      f.y = heightAt(f.x, f.z)
      p.eye[0] = f.x
      p.eye[2] = f.z - 18
      run()
      if (tick < 0) continue
      const gap = clearance(p.rows)
      assert.ok(gap > -.004, `kind ${kind} at ${hz} Hz, tick ${tick}: ${gap}`)
    }
  }
})

test('a Slip chasing downhill carries every tail link and the fork over the crest', () => {
  const links = [11, 17, 18].map((b, j) => [b, foot(214, 9 + j)])
  for (const [x, z, fromX, fromZ] of [[-18, 20.7, -18, 28.55], [5.7, -15.25, 15.55, -15.25]]) {
    const r = yard(1, { x, z, seed: 23 }), { p, run } = morgue(dead, r.deck)
    r.world.open = 511
    r.world.left = 0
    r.world.water = map.tide.ebb
    const f = r.foe(fromX, fromZ, { kind: 1, seed: 23, yaw: Math.atan2(x - fromX, z - fromZ) })
    let samples = 0, last
    for (let i = 0; i < 180; i++) {
      r.tick()
      p.u.set(r.s.u.subarray(f.at, f.at + wide('Foe')), p.foes[0].at)
      p.water = r.world.water
      run()
      if (f.state !== 1 || Math.hypot(f.vx, f.vz) < 1) { last = null; continue }
      for (const [b, mesh] of links) {
        const gap = deckGap(p.rows, b, mesh)
        assert.ok(gap > -.004, `tail link ${b} at tick ${i} cleared deck by ${gap} m`)
      }
      const tip = point(p.rows, 18, -.43)
      if (last) assert.ok(distance(last, tip) < .25, 'tail tip snapped')
      last = tip
      assert.ok(distance(point(p.rows, 11, -.30), point(p.rows, 17)) < .00001)
      assert.ok(distance(point(p.rows, 17, -.30), point(p.rows, 18)) < .00001)
      if (Math.abs(f.y - heightAt(fromX, fromZ)) > .30) samples++
    }
    assert.ok(samples > 15, 'missed the downhill pursuit')
  }
})

test('the tread bears on both edges of the wreck ramp, including the Diver’s lead boots', () => {
  for (const kind of [0, 3, 7]) for (const slope of [-.65, .65]) {
    const step = runner(kind, 15, 60, slope)
    const [heel, ball, width] = kind === 7 ? [-.101, .22, .074] : [-.05, .14, .04]
    const contact = [0, 0]
    for (let i = 0; i < 160; i++) {
      const pose = step(.18, kind ? 2.6 : 5)
      if (i < 24) continue
      for (const foot of [0, 1]) {
        const j = (12 + foot) * 16 + 4
        const gap = (x, z) => pose[j + 3] - slope * pose[j + 7]
          + x * (pose[j] - slope * pose[j + 4])
          - .075 * (pose[j + 1] - slope * pose[j + 5])
          + z * (pose[j + 2] - slope * pose[j + 6])
        const sole = [gap(0, heel), gap(0, ball), gap(-width, .07), gap(width, .07)]
        assert.ok(Math.min(...sole) > -.004, `kind ${kind} through ${slope} ramp`)
        if (Math.max(...sole) < .006) contact[foot]++
      }
    }
    assert.ok(contact.every(n => n > 10), `kind ${kind} on ${slope} had ${contact} contacts`)
  }
})

test('a Diver rolls over the crest of the wreck ramp without clipping through the middle of the sole', () => {
  const { p, run } = morgue(dead, deck), f = p.foes[0]
  p.floors_n = 2
  p.blocks_n = 0
  p.water = -2
  Object.assign(p.floors[0], { x0: -10, x1: 10, z0: -10, z1: 0, axis: 0, h0: 0, h1: 0, reach: 0 })
  Object.assign(p.floors[1], { x0: -10, x1: 10, z0: 0, z1: 4, axis: 2, h0: 0, h1: -2.6, reach: 0 })
  Object.assign(f, { on: 1, state: 1, size: 1, seed: 1, kind: 7, z: -2.6, fwd: 2.6, vz: 2.6 })
  const level = z => -.65 * Math.max(0, z)
  let straddles = 0
  for (let i = 0; i < 100; i++) {
    f.z += 2.6 / 60
    f.y = level(f.z)
    run()
    if (i < 24) continue
    for (const boot of [12, 13]) {
      const [, heel, hz] = point(p.rows, boot, -.075, -.101)
      const [, toe, tz] = point(p.rows, boot, -.075, .22)
      if (hz >= 0 || tz <= 0) continue
      // Intersect the straight tread with the line between decks at z=0.
      const gap = heel + (toe - heel) * -hz / (tz - hz)
      assert.ok(gap > -.004, `Diver missed crest by ${gap} m`)
      if (gap < .012) straddles++
    }
  }
  assert.ok(straddles > 2)
})

test('a Crier folds its elbow while the Netter swings the weighted hem clear of the ground', () => {
  const crier = runner(2, 11, 60), netter = runner(4, 11, 60), bends = []
  for (let i = -60; i < 60; i++) {
    const a = crier(), b = netter()
    if (i < 0) continue
    const dot = [0, 4, 8].reduce((n, axis) => n + a[3 * 16 + axis + 1] * a[4 * 16 + axis + 1], 0)
    bends.push(Math.acos(dot / a[366] ** 2))
    // Eight weights around a .17 m ring, .64 m below the grip.
    const y = b[11 * 16 + 5] / b[366]
    const hem = .64 * y + .17 * Math.sqrt(Math.max(0, 1 - y * y)) + .036
    assert.ok(b[11 * 16 + 7] >= hem * b[366] - .005)
  }
  assert.ok(Math.max(...bends) - Math.min(...bends) > .3, 'elbow held almost rigid')
})

test('runners climb the wing, table and plinth without flipping a knee through the hip', () => {
  for (const [kind, seed, x, z, sx, sz] of [
    [0, 11, -5.5, 6.2, -5.5, 1.5],
    [0, 11, -21.5, -11, -21, -17],
    [1, 55, 1, 14, -.9, 5.2],
    [1, 55, -6.5, 6.1, -5.1, 2],
  ]) {
    const r = yard(0, { x, z, seed }), { p, run } = morgue(dead, r.deck)
    r.world.open = 511
    r.world.left = 0
    const f = r.foe(sx, sz, { kind, seed, yaw: Math.atan2(x - sx, z - sz) })
    let rising = 0, last
    for (let frame = 0; frame < 99; frame++) {
      r.tick()
      p.u.set(r.s.u.subarray(f.at, f.at + wide('Foe')), p.foes[0].at)
      p.water = r.world.water
      run()
      if (!f.on || f.state !== 1) { last = null; continue }
      if (f.y > .08) rising++
      const pose = [8, 10, 12, 13].map(b => point(p.rows, b))
      if (last) for (let j = 0; j < pose.length; j++) {
        const move = distance(pose[j], last[j])
        assert.ok(move < .36, `kind ${kind}, frame ${frame}, joint ${j} moved ${move} m`)
      }
      last = pose
    }
    assert.ok(rising >= 5, 'did not start climbing the obstacle')
  }
})

test('the last running step flows into a lunge even when the trailing foot leads the jump', () => {
  for (const seed of [12, 44, 45, 46]) {
    const r = yard(0, { x: 5, z: 9, seed }), { p, run } = morgue(dead, r.deck)
    r.world.left = 0
    r.world.round = 1
    const f = r.foe(5, 2, { kind: 0, seed })
    let hit = false, previous
    for (let i = 0; i < 160; i++) {
      const events = r.tick()
      p.u.set(r.s.u.subarray(f.at, f.at + wide('Foe')), p.foes[0].at)
      p.water = r.world.water
      run()
      if (f.act !== 2) {
        if (hit) break
        continue
      }
      const joints = [8, 10, 12, 13].map(b => point(p.rows, b))
      if (previous) for (const [n, at] of joints.entries()) {
        assert.ok(distance(at, previous[n]) < .36, 'knee or boot jumped into the airborne pose')
      }
      previous = joints
      if (events.some(e => e.tag === 50)) {
        hit = true
        const claws = [14, 15].map(b => point(p.rows, b, -.11))
        assert.ok(claws.some(([x, y, z]) => Math.hypot(x - r.me.x, z - r.me.z) < .40 && y > r.me.y + 1.24))
      }
    }
    assert.ok(hit)
  }
})

test('a live wall entry absorbs its drop after contact and keeps the skull in the target', () => {
  const r = start(11), { p, run } = morgue(dead, r.deck)
  r.ask(3, 1)
  let f, floor
  const landed = []
  for (let i = 0; i < 580; i++) {
    const events = r.tick()
    if (!f) {
      const entry = events.find(e => e.tag === 40 && e.kind === 1 && r.s.foes[e.who].kind === 0)
      if (!entry) continue
      f = r.s.foes[entry.who]
      floor = entry.y
    }
    p.u.set(r.s.u.subarray(f.at, f.at + wide('Foe')), p.foes[0].at)
    p.water = r.world.water
    run()
    const a = p.rows
    assert.ok(distance(point(a, 2, .135, .055), r.head(f)) < .10)
    if (f.state !== 0) break
    if (f.k < .88) continue
    assert.ok(Math.abs(point(a, 12, -.075)[1] - floor) < .008)
    landed.push(a[7])
  }
  assert.ok(landed.length >= 5)
  const lowest = Math.min(...landed)
  assert.ok(landed[0] - lowest > .065 && landed.at(-1) - lowest > .065, 'no bend and recovery')
})
