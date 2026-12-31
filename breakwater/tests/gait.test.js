import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { kin } from '../data/kin.js'
import { morgue } from '../dead/morgue.js'
import { start } from './rig.js'

const code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
const deck = start().deck

function actor(kind, speed, hz, seed = 11) {
  const { p, run } = morgue(code, deck)
  p.floors_n = 1
  p.blocks_n = 0
  p.water = -2
  p.dt = 1 / hz
  Object.assign(p.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100, axis: 0, h0: 0, h1: 0, reach: 0 })
  const f = p.foes[0]
  Object.assign(f, { state: 1, on: 1, size: 1, seed, kind, fwd: speed, vz: speed })
  return { f, p, step() { f.z += p.dt * f.vz; p.eye[2] = f.z; run(); return p.rows } }
}

// The X axes are the two ends of the same hinge. Y runs up each link.
// Inspect the actual render palette, including the sign of the bend.
function checkHinge(a, b) {
  const i = b * 16, scale = a[366]
  const dot = (u, v) => (a[u] * a[v] + a[u + 4] * a[v + 4] + a[u + 8] * a[v + 8]) / (scale * scale)
  const cosine = dot(i + 1, i + 17), sine = dot(i + 2, i + 17)
  assert.ok(dot(i, i + 16) > .999, 'a hinge twisted across the joint')
  assert.ok(cosine > -.82 && cosine < .995, 'joint folded closed or locked straight')
  assert.ok(b < 7 ? sine < 0 : sine > 0, 'inverted elbow or knee')
  assert.ok(b < 7 ? dot(i, 16) > .1 : a[i] > .6 * scale, 'limb turned inside out')
}

function checkPlant(a, j, support, slip, label) {
  // The centre of a level sole, or the two long nails on a Slip.
  const b = (12 + j) * 16
  const point = k => a[k + 3] - (slip ? .226 : .075) * a[k + 1] + (slip ? .111 : 0) * a[k + 2]
  const loaded = slip ? Math.abs(point(b + 4) - .005 * a[366]) < .0025
    : Math.abs(point(b + 4)) < .0025 * a[366] && Math.abs(a[b + 6]) < .03
  if (!loaded) { support[j] = null; return false }
  const x = point(b), z = point(b + 8)
  if (!support[j]) support[j] = { x, z }
  else assert.ok(Math.hypot(x - support[j].x, z - support[j].z) < .02, `${label} support ${j} slid`)
  return true
}

test('both legs and arms stay on their hinges through each attack, including overhead throws and slams', () => {
  const acts = [[2, .6, .5], [4, .7, .95], [5, 1.2, .9], [6, .9, 1.5], [7, 1, 1], [8, .8, .6], [1, .8, .8], [10, .9, 1]]
  for (const [kind, [act, seconds, recovery]] of acts.entries()) {
    const { f, step } = actor(kind, 0, 120)
    const support = []
    // Pre-roll a second, then wait for the attack cue at 0.20 s.
    for (let i = 1; i < 1.2 * 120; i++) step()
    const last = step().slice(0, 256)
    for (let frame = 0; frame <= (seconds + recovery) * 120; frame++) {
      const t = frame / 120
      f.state = t < seconds ? 2 : 3
      f.act = act
      f.k = t < seconds ? t / seconds : 1 + (t - seconds) / recovery
      const row = step()
      if (kind !== 1 && kind !== 5) for (let j = 0; j < 2; j++) checkPlant(row, j, support, false, kin[kind].name)
      for (const b of [3, 5, 7, 9]) checkHinge(row, b)
      for (const b of [4, 6, 8, 10, 14, 15]) {
        const i = b * 16
        const distance = Math.hypot(row[i + 3] - last[i + 3], row[i + 7] - last[i + 7], row[i + 11] - last[i + 11])
        assert.ok(distance < .18 * row[366], `kind ${kind} bone ${b} jumped ${distance} m`)
      }
      last.set(row.subarray(0, 256))
    }
  }
})

test('the opposite wrist leads the knee and every support stays on the same spot across frame rates', () => {
  for (const hz of [30, 60, 120]) for (const kind of [0, 1, 2, 3, 4, 6, 7]) {
    const { step } = actor(kind, kin[kind].run, hz)
    const slip = kind === 1, support = Array(slip ? 4 : 2), count = Array(support.length).fill(0)
    const balance = [0, 0]
    let opposed = 0
    for (let i = 0; i < hz * 3; i++) {
      const a = step()
      for (const b of [3, 5, 7, 9]) checkHinge(a, b)
      if (i < hz) continue
      const z = b => a[b * 16 + 11]
      if ((z(8) - z(10)) * (z(15) - z(14)) > 0) opposed++
      for (let j = 0; j < support.length; j++) {
        if (!checkPlant(a, j, support, slip, `${kin[kind].name} at ${hz} Hz`)) continue
        if (j < 2) balance[j] += a[3]
        count[j]++
      }
    }
    assert.ok(count.every(n => n > .12 * hz), `kind ${kind} missed support at ${hz} Hz`)
    if (kind === 0) assert.ok(opposed > 1.5 * hz)
    if (!slip) assert.ok(balance[0] / count[0] > balance[1] / count[1], 'pelvis fell away from the supporting leg')
  }
})

test('the Slip’s tail carries a delayed bend through the fin on land and in water', () => {
  for (const water of [-2, .52]) {
    const { p, step } = actor(1, kin[1].run, 120)
    p.water = water
    const tip = [], root = [], fin = []
    for (let i = 0; i < 360; i++) {
      const a = step()
      if (i < 120) continue
      const b = 18 * 16
      root.push(a[11 * 16 + 1])
      fin.push(a[b + 1])
      tip.push(a[b + 3] - .46 * a[b + 1])
      assert.ok(a[b + 7] - .425 * a[b + 5] - .17 * Math.abs(a[b + 6]) >= -.005, 'fin through the deck')
    }
    const alignment = lag => root.slice(0, 190).reduce((s, x, i) => s + x * fin[i + lag], 0)
    const scores = Array.from({ length: 50 }, (_, i) => alignment(i))
    const lag = scores.indexOf(Math.max(...scores))
    assert.ok(lag > 5 && lag < 45, `tail follows the haunches by ${lag} frames`)
    assert.ok(Math.max(...tip) - Math.min(...tip) > .42, 'tail must sweep, not spin on its axis')
  }
})
