import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../design/casts.js'
import { wide } from '../abi.js'
import { lookOf } from '../dead/looks.js'
import { morgue } from '../dead/morgue.js'
import { createRecall } from '../view/recall.js'
import { yard } from './yard.js'

const code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
const casts = unpack(gunzipSync(readFileSync(new URL('../casts/dead.bin', import.meta.url)))).casts

// The packed hand, shield, mandible and fist are rigid pieces. Project all
// their vertices through the submitted matrices, including the left mirror.
function cast(form, size, part = 0) {
  const points = []
  for (const [key, mesh] of casts) {
    const [id, , a, b] = key.split(':').map(Number)
    if (mesh && form === id && size === a && part === b) points.push(...mesh.position)
  }
  assert.ok(points.length)
  return new Float32Array(points)
}
const hand = cast(208, 0, 1), paw = cast(214, 8), shield = cast(213, 1), fist = cast(216, 5)
const jaws = [0, 1, 2, 3].map(i => cast(201, i)), mandible = cast(214, 3)

function gap({ a, x, y, z, eye, look }, points, bone) {
  const o = bone * 16, sign = bone === 6 || bone === 15 || bone === 19 ? -1 : 1
  const girth = bone === 6 ? 1 + .26 * .4 * (look.data[3] - .5) : 1
  let nearest = Infinity
  for (let i = 0; i < points.length; i += 3) {
    const u = sign * points[i] * girth, v = points[i + 1], w = points[i + 2] * girth
    const dx = a[o + 3] - x + a[o] * u + a[o + 1] * v + a[o + 2] * w
    const h = a[o + 7] - y + a[o + 4] * u + a[o + 5] * v + a[o + 6] * w
    const dz = a[o + 11] - z + a[o + 8] * u + a[o + 9] * v + a[o + 10] * w
    const dy = Math.max(.15 - h, h - eye, 0)
    nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
  }
  // Distance from the keeper's .32 m body, rounded above the eye line.
  return Math.sqrt(nearest) - .32
}
const both = (frame, points) => Math.min(gap(frame, points, 14), gap(frame, points, 15))

function rotation(a, bone, b, other = bone) {
  let trace = 0
  for (let i = 0; i < 12; i++) if (i % 4 !== 3) trace += a[bone * 16 + i] * b[other * 16 + i]
  return Math.acos(Math.max(-1, Math.min(1, (trace / (a[366] * b[366]) - 1) / 2))) * 180 / Math.PI
}

// Let Watch choose the attack, move both actors and apply the blow. Keep
// the same tick history and fractional remainder as the first-person view.
function attack(hz, kind, distance, act, { seed = 11, lost = 0, size = 1, dodge } = {}) {
  const r = yard(0, { x: 5, z: 9, seed })
  r.world.left = 0
  r.world.round = act === 3 ? 5 : 1
  const foe = r.foe(5, 9 - distance, { kind, seed, lost, size, plate: kind === 3 ? 1 : 0 })
  if (kind === 7) { r.world.boss = 1; r.world.boss_phase = 1 }
  const { p, run } = morgue(code, r.deck)
  const recall = createRecall(r.s, r.e.stand), frames = []
  p.dt = 1 / hz
  let tick = 0, carry = 0, warning = 0, look
  recall.keep()
  while (tick < 190) {
    carry += 120 / hz
    let damage = 0, launch = false
    while (carry >= 2) {
      carry -= 2
      tick++
      recall.keep()
      const side = warning && tick - warning >= dodge ? 1 : 0
      for (const e of r.tick([], [side, 0])) {
        if (e.tag === 33) { warning = tick; assert.equal(e.kind, act) }
        if (e.tag === 35) launch = true
        if (e.tag === 50) damage = e.value
      }
    }
    const view = recall.blend(carry / 2), { x, y, z, eye } = view.me
    p.u.set(view.u.subarray(view.at.foes, view.at.foes + wide('Foe')), p.foes[0].at)
    p.water = r.world.water
    p.eye.set([x, y + eye, z])
    run()
    if (!warning) continue
    look ??= lookOf(kind, p.rows[353])
    frames.push({ a: p.rows.slice(0, 368), x, y, z, eye, look, damage, launch, target: damage ? r.head(foe) : null })
    if (foe.state === 1) break
  }
  assert.ok(warning && frames.length > 10)
  const impacts = frames.filter(f => f.damage)
  assert.equal(impacts.length, dodge ? 0 : act === 3 ? 3 : 1)
  return { frames, impacts }
}

test('a running reach and a Slip rake travel around the socket without flipping the elbow', () => {
  for (const hz of [30, 60, 120]) for (const [kind, d, act, seed] of [[0, 7, 2, 11], [1, 1.1, 1, 1], [1, 1.1, 1, 11]]) {
    const { frames, impacts } = attack(hz, kind, d, act, { seed })
    assert.ok(both(impacts[0], kind ? paw : hand) < 0)
    for (let i = 1; i < frames.length; i++) for (const bone of [3, 4, 5, 6]) {
      const turn = rotation(frames[i].a, bone, frames[i - 1].a)
      assert.ok(turn < 2300 / hz, `kind ${kind} at ${hz} Hz turned arm ${bone} by ${turn} degrees`)
    }
  }
})

test('a leaping Slip keeps the jaws open through flight and bites on contact', () => {
  for (const hz of [30, 60, 120]) for (const distance of [1.4, 4, 5]) {
    const { frames, impacts: [hit] } = attack(hz, 1, distance, 4)
    const launch = frames.findIndex(f => f.launch)
    assert.ok(launch > 0)
    if (distance > 2) {
      const { a } = frames[Math.floor((launch + frames.indexOf(hit)) / 2)]
      assert.ok(rotation(a, 2, a, 16) > 45, 'the jaw closed early')
    }
    assert.ok(rotation(hit.a, 2, hit.a, 16) < 26)
    assert.ok(Math.min(gap(hit, mandible, 16), gap(hit, mandible, 19)) < 0)
  }
})

test('the leading plate and the descending gauntlet meet the keeper on the damage frame', () => {
  for (const hz of [30, 60, 120]) for (const [kind, d, act, seed] of [[3, 5, 6, 11], [3, 7, 6, 11], [7, 1.8, 10, 1], [7, 2.7, 10, 1]]) {
    const { frames, impacts } = attack(hz, kind, d, act, { seed })
    const touch = f => (kind === 3 ? gap(f, shield, 6) : both(f, fist)) <= 0
    assert.ok(touch(impacts[0]), `kind ${kind} missed from ${d} m at ${hz} Hz`)
    const lead = frames.indexOf(impacts[0]) - frames.findIndex(touch)
    assert.ok(lead / hz <= .105, `contact ${lead} frames ahead of damage at ${hz} Hz`)
  }
})

test('a sidestep clears the reach, the pounce, the charge and the hammer', () => {
  for (const [kind, d, act, seed, dodge, part] of [[0, 7, 2, 11, 25, hand], [1, 4, 4, 11, 32, paw], [3, 5, 6, 11, 90, shield], [7, 1.8, 10, 1, 40, fist]]) {
    const { frames } = attack(60, kind, d, act, { seed, dodge })
    assert.ok(frames.every(f => (kind === 3 ? gap(f, part, 6) : both(f, part)) > 0), `kind ${kind} hit after the dodge`)
  }
})

test('a Hand bites on the damage beat, with or without the use of its arms', () => {
  for (const hz of [30, 60, 120]) for (const [lost, seed, size, d] of [[3, 11, 1, 1.2], [3, 3, 1.06, .77], [0, 12, 1, 1.2]]) {
    const { impacts } = attack(hz, 0, d, lost ? 1 : 3, { lost, seed, size })
    for (const f of impacts) {
      const { a, target } = f
      if (!lost) {
        assert.ok(Math.max(gap(f, hand, 14), gap(f, hand, 15)) <= 0, 'the grip opened')
        if (f.damage === 8) continue
      }
      const head = jaws.find((_, i) => f.look.on.has(i))
      assert.ok(gap(f, head, 16) < 0, 'the teeth fell short')
      assert.ok(rotation(a, 2, a, 16) < 4, 'the jaw was open')
      const error = target.map((v, i) => { const j = 32 + 4 * i; return a[j + 3] + .135 * a[j + 1] + .055 * a[j + 2] - v })
      assert.ok(Math.hypot(...error) < .10, 'the skull left its hit volume')
      assert.ok(Math.hypot(target[0] - f.x, target[1] - f.y - f.eye, target[2] - f.z) > .44)
    }
  }
})
