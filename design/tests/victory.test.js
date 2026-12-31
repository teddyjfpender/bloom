import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Vector3 } from 'three'
import { unpack } from '../casts.js'
import { createClash } from '../clash.js'
import { createFlow } from '../flow.js'
import { createFoundry, keyOf, openForge } from '../forge.js'
import { createWardenMotion } from '../motion.js'
import { resolve } from '../schema.js'
import { plantTime, victoryPoint, victoryPose } from '../victory.js'
import { castings, createWarden, detail } from '../warden.js'

const read = path => readFileSync(new URL(path, import.meta.url))
const file = JSON.parse(read('../vigil.json')), suits = Object.keys(file.classes)
const code = new WebAssembly.Module(read('../../afterglow/studio/studio.wasm'))
const sample = await createWardenMotion(code)
const forge = await openForge(await WebAssembly.compile(read('../forge/forge.wasm')))
const packed = new Map(['suit', ...suits].flatMap(k => unpack(gunzipSync(read('../casts/' + k + '.bin'))).casts))
const foundry = createFoundry(request => packed.get(keyOf(request)))

// Sample every visible layer. The Vesper's hook and the Stoker's metal
// knuckles make the nominal trail tip a poor substitute for the real mesh.
function sole(blade, impact) {
  let lowest = Infinity, miss = Infinity
  const at = new Vector3()
  for (const mesh of blade.children) if (mesh.isMesh) {
    const points = mesh.geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      at.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld)
      lowest = Math.min(lowest, at.y)
      if (at.y < .025) miss = Math.min(miss, Math.hypot(at.x - impact.x, at.z - impact.z))
    }
  }
  return { lowest, miss }
}

for (const name of suits) test(name + ' raises the weapon, plants the forged surface and pulls free without sliding', async t => {
  const doc = resolve(file, name), flow = createFlow(code)
  await foundry.prepare(castings(doc, detail.field))
  const rig = createWarden(doc, foundry, detail.field), j = rig.joints
  t.after(rig.dispose)
  const clash = createClash(rig, forge.feel, 600), point = victoryPoint(doc)
  const v = { age: 0, duration: 1.35, yaw: 1.23, weight: 1 }
  const motion = { clip: 'idle', dt: 1 / 120, x: 4, z: 2, yaw: v.yaw, scale: rig.root.scale.x, doc }
  const state = { ...motion, victory: v }
  let first, fixed, wrist
  for (let i = 0; i <= 162; i++) {
    v.age = i / 120
    const time = v.age + .38
    const base = flow.blend(sample(doc, 'idle', time), { ...motion, time })
    const p = victoryPose(base, state, doc, j.blade)
    rig.pose(p)
    const { lowest, miss } = sole(j.blade, point)
    assert.ok(lowest > -.001, 'floor penetration at ' + v.age)
    if (i === 40 || i === 132) assert.ok(lowest > .24)
    if (v.age >= plantTime && v.age <= .91) {
      fixed ??= j.blade.position.clone()
      assert.ok(lowest < .001, 'unseated at ' + v.age)
      assert.ok(miss < .125, 'sparks missed the edge by ' + miss)
      assert.ok(fixed.distanceTo(j.blade.position) < .001)
      assert.ok(p.py < base.py - .05)
    }
    if (wrist) assert.ok(j.handR.position.distanceTo(wrist) < .13, 'wrist jump at ' + v.age)
    wrist = j.handR.position.clone()
    assert.ok(wrist.distanceTo(new Vector3(p.bx, p.by, p.bz)) < .002)
    assert.ok(j.handL.position.distanceTo(new Vector3(p.gx, p.gy, p.gz)) < .002)
    first ??= [j.footL.position.clone(), j.footR.position.clone()]
    for (const [k, foot] of [j.footL, j.footR].entries()) {
      assert.ok(foot.position.distanceTo(first[k]) < .001)
      assert.ok(Math.abs(foot.position.y - .15) < .001)
    }
    if (i % 10 === 0 || i === 62) {
      const hit = clash(.055)[0]
      assert.ok(!hit, hit?.part + ' crossed ' + hit?.into + ' at ' + v.age)
    }
    if (!i || i === 162) assert.equal(p, base)
  }
  assert.ok(fixed)
})

test('a paused celebration samples deterministically and hands the live pose back on interruption', () => {
  for (const name of suits) {
    const doc = resolve(file, name), base = Object.freeze(sample(doc, 'idle', 1))
    const state = { yaw: .1, victory: { age: .65, duration: 1.35, yaw: .1, weight: 1 } }
    const held = victoryPose(base, state, doc)
    assert.deepEqual(victoryPose(base, state, doc), held)
    state.victory.weight = .5
    const half = victoryPose(base, state, doc)
    for (const k of ['bx', 'by', 'bz', 'bpitch', 'py', 'syaw', 'gx']) {
      assert.ok(Math.abs(half[k] - (base[k] + held[k]) / 2) < .00001)
    }
    state.victory.weight = 0
    assert.equal(victoryPose(base, state, doc), base)
    state.victory = null
    assert.equal(victoryPose(base, state, doc), base)
  }
})
