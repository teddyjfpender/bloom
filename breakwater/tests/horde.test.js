import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../../design/casts.js'
import { castings, wears } from '../dead/castings.js'
import { createHorde } from '../dead/horde.js'
import { morgue } from '../dead/morgue.js'
import { keyOf } from '../view/foundry.js'
import { start } from './rig.js'
import { zoomFor } from '../data/guns.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url))
const bytes = read('wasm/dead.wasm')
const packed = new Map(unpack(gunzipSync(read('casts/dead.bin'))).casts)

test('each torso and its shoulder blades stay one surface at all three distances', () => {
  for (const variant of [0, 1, 3]) {
    const torso = packed.get(keyOf(203, 2, [variant, 0, 0]))
    for (const level of ['index', 'lean', 'far']) {
      const triangles = torso[level]
      // Reduced meshes refer to a subset of the original vertices.
      const used = new Set(triangles)
      const parent = new Map(Array.from(used, i => [i, i]))
      function root(i) {
        while (parent.get(i) !== i) i = parent.get(i)
        return i
      }
      for (let i = 0; i < triangles.length; i += 3) {
        const group = root(triangles[i])
        parent.set(root(triangles[i + 1]), group)
        parent.set(root(triangles[i + 2]), group)
      }
      assert.equal(new Set(Array.from(used, root)).size, 1, `torso ${variant} ${level}`)
    }
  }
})

function fixture(made = new Map(packed), pack = async () => made.size, pose) {
  const { s, deck } = start(11), { p, run } = morgue(bytes, deck)
  const camera = new T.PerspectiveCamera(57, 16 / 9, .05, 400)
  const recast = []
  const foundry = {
    made, pack, get: (...args) => made.get(keyOf(...args)),
    async cast(form, layer, size, voxel) {
      const key = keyOf(form, layer, size), g = packed.get(key)
      assert.ok(voxel > 0 && packed.has(key))
      recast.push(key)
      const piece = g && { ...g, wear: g.wear.slice() }
      made.set(key, piece)
      return piece
    }
  }
  const settings = { blood: 'full' }
  const h = createHorde({ scene: new T.Scene(), dead: { pack: p, run: pose ? () => pose(p.rows, run) : run }, foundry, deck, blood: () => settings.blood })
  const step = () => h.step({ dt: 1 / 60, camera, foes: { u: s.u.subarray(s.at.foes, s.at.things) }, hits: [], water: -2, state: s })
  return { h, s, step, camera, recast, foundry, settings }
}

test('an absent, stale or corrupt pack cannot start play with shadow-only enemies', async () => {
  for (const pack of [async () => 0, async () => { throw Error('bad gzip') }]) {
    const { h, recast } = fixture(new Map(), pack)
    await h.ready
    assert.equal(new Set(recast).size, castings.length)
    for (const name of wears) for (let i = 0; i < 3; i++) {
      const mesh = h.mesh.children.find(m => m.name === name + i)
      assert.ok(mesh.geometry.index.count > 300, name + i)
    }
  }
})

test('only missing layers are recast and play waits for their geometry', async () => {
  const made = new Map(packed), id = keyOf(200, 2, [1, 0, 0])
  assert.ok(made.delete(id))
  let send
  const pending = new Promise(resolve => { send = resolve })
  const { h, recast } = fixture(made, () => pending)
  assert.equal(h.about, undefined)
  send(made.size)
  await h.ready
  assert.deepEqual(recast, [id])
})

test('failure of both the pack and sculptor rejects startup instead of hiding enemies', async () => {
  const made = new Map(packed)
  made.delete(keyOf(200, 2, [1, 0, 0]))
  const { h, foundry } = fixture(made)
  foundry.cast = async () => { throw Error('sculptor unavailable') }
  await assert.rejects(h.ready, /sculptor unavailable/)
})

test('blood settings update existing bodies and wounds without rebuilding the shader', async () => {
  const { h, settings, step } = fixture()
  await h.ready
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  h.mesh.children[0].material.onBeforeCompile(shader)
  for (const [mode, amount] of [['less', .25], ['brine', 0], ['full', 1]]) {
    settings.blood = mode
    step()
    assert.equal(shader.uniforms.bloodLevel.value, amount)
  }
})

test('a detached hand can still be seen after the pelvis leaves the frame', async () => {
  let handX = 0
  const { h, step } = fixture(undefined, undefined, rows => {
    const o = 32 * 368
    rows[o + 354] = 1
    rows[o + 366] = 1.1
    for (let b = 0; b < 22; b++) {
      const j = o + 16 * b
      rows[j] = rows[j + 5] = rows[j + 10] = 1
      rows[j + 3] = b === 14 ? handX : 12
      rows[j + 11] = -4
      rows[j + 15] = b === 14 ? 1 : -1
    }
  })
  await h.ready
  const visible = () => h.mesh.children.some(m => !m.castShadow && m.visible)
  step()
  assert.ok(visible())
  handX = 11
  step()
  assert.ok(!visible())
})

test('a severed arm keeps its sleeve and shadow without submitting an absent face and coat', async () => {
  const { h, s, camera, step } = fixture()
  await h.ready
  camera.position.y = 1.6
  const f = s.foes[0]
  Object.assign(f, { on: 1, state: 1, kind: 0, size: 1, seed: 27523, z: -3 })
  step()
  f.lost = 1
  step()
  const limb = 32
  assert.equal(h.poses[limb * 368 + 354], 1)
  let arm = false, sleeve = false, shadow = false
  for (const mesh of h.mesh.children) {
    if (!mesh.visible) continue
    const { index, attributes: { made, pick }, instanceCount } = mesh.geometry
    for (let i = 0; i < instanceCount; i++) {
      if (pick.getX(i) !== limb) continue
      let attached = false
      for (let j = 0; j < index.count; j += 3) {
        const b = made.getX(index.getX(j))
        if (b === 3 || b === 4 || b === 14) { attached = true; break }
      }
      assert.ok(attached, mesh.name + ' has no surface on the detached arm')
      if (mesh.castShadow) shadow = true
      else if (mesh.userData.body) arm = true
      else sleeve = true
    }
  }
  assert.ok(arm && sleeve && shadow)
})

test('a nonzero cut normal retains the surface even with a negative plane offset', async () => {
  const at = 32 * 368
  const { h, s, camera, step } = fixture(undefined, undefined, (rows, run) => {
    run()
    rows.copyWithin(at, 0, 368)
    for (let b = 0; b < 22; b++) rows.set([0, 0, 0, -1], at + 16 * b + 12)
    rows.set([0, 4, 0, -.8], at + 16 * 2 + 12)
  })
  await h.ready
  camera.position.y = 1.6
  Object.assign(s.foes[0], { on: 1, state: 1, kind: 0, seed: 27523, size: 1, z: -3 })
  step()
  const seen = new Set()
  for (const mesh of h.mesh.children) {
    if (!mesh.visible) continue
    const { index, attributes: { made, pick }, instanceCount } = mesh.geometry
    for (let i = 0; i < instanceCount; i++) {
      if (pick.getX(i) !== 32) continue
      assert.ok(index.array.some(j => made.getX(j) === 2), mesh.name)
      seen.add(mesh.castShadow ? 'shadow' : 'face')
    }
  }
  assert.deepEqual(seen, new Set(['face', 'shadow']))
})

test('all eight suits retain visible instances through turns, zoom, LOD blends and shadow passes', async () => {
  const { h, s, step, camera, recast } = fixture()
  await h.ready
  assert.deepEqual(recast, [])
  const f = s.foes[31]
  for (const [kind, name] of wears.entries()) {
    const base = h.mesh.children.filter(m => [0, 1, 2].some(i => m.name === name + i))
    const shadow = h.mesh.children.find(m => m.name === name + 3)
    const seen = new Set()
    Object.assign(f, { on: 1, kind, state: 1, seed: 441 + kind, x: 0, y: 0, z: 3, size: 1, fwd: 4 })
    for (let i = 0; i < 80; i++) {
      const turn = i * 1.6, d = .6 + i * .17
      camera.position.set(d * Math.sin(turn), 1.5, 3 + d * Math.cos(turn))
      camera.lookAt(0, 1.2, 3)
      camera.fov = [36, 57, 86][i % 3]
      camera.updateProjectionMatrix()
      step()
      const onscreen = base.filter(m => m.visible)
      assert.ok(onscreen.length > 0, name + ' at ' + d)
      if (onscreen.length === 2) {
        const [a, b] = onscreen.map(m => m.geometry.attributes.pick.getY(0))
        assert.equal(a, -b)
      }
      shadow.onBeforeShadow()
      assert.equal(shadow.geometry.instanceCount, 1)
      shadow.onBeforeRender()
      assert.equal(shadow.geometry.instanceCount, 0)
      for (const mesh of onscreen) {
        seen.add(mesh.name)
        assert.equal(mesh.geometry.instanceCount, 1)
        assert.equal(mesh.geometry.attributes.pick.getX(0), 31)
      }
    }
    assert.equal(seen.size, 3, name)
  }
  h.reset()
  assert.ok(h.mesh.children.every(m => !m.visible))
})

test('unchanged wardrobe draws retain their upload through turns, row swaps and LOD fades', async () => {
  const { h, s, step, camera } = fixture()
  await h.ready
  camera.position.y = 1.2
  const spawn = row => Object.assign(s.foes[row], { on: 1, state: 1, seed: 27523, z: -5, size: 1, fwd: 4 })
  spawn(0)
  spawn(31)
  let changes = 0, blended = false
  const uploaded = new Map()
  function draw() {
    step()
    const rows = new Set()
    for (const m of h.mesh.children) {
      if (!m.visible) continue
      if (m.castShadow) m.onBeforeShadow()
      const { attributes: { pick }, instanceCount } = m.geometry
      // Emulate a renderer retaining its buffer until the version changes.
      if (uploaded.get(pick)?.version !== pick.version) {
        uploaded.set(pick, { version: pick.version, values: pick.array.slice() })
        changes++
      }
      const { values } = uploaded.get(pick)
      for (let i = 0; i < instanceCount; i++) {
        assert.equal(values[i * 2], pick.getX(i))
        assert.equal(values[i * 2 + 1], pick.getY(i))
        if (values[i * 2 + 1]) blended = true
        if (!m.castShadow) rows.add(values[i * 2])
      }
      if (m.castShadow) m.onBeforeRender()
    }
    return [...rows].sort((a, b) => a - b)
  }
  assert.deepEqual(draw(), [0, 31])
  const first = changes
  assert.ok(first > 0)
  for (let i = 0; i < 15; i++) assert.deepEqual(draw(), [0, 31])
  assert.equal(changes, first)
  camera.rotation.y = Math.PI
  assert.deepEqual(draw(), [])
  s.foes[0].on = 0
  spawn(12)
  camera.rotation.y = 0
  assert.deepEqual(draw(), [12, 31])
  for (let i = 0; i < 120; i++) {
    camera.position.z = -3 + i * .06
    assert.deepEqual(draw(), [12, 31])
  }
  assert.ok(blended)
  h.reset()
  s.foes[12].on = 0
  assert.deepEqual(draw(), [31])
})

test('a new falling body keeps the right motion history through a change of row', async () => {
  const { h, s, step } = fixture()
  await h.ready
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  h.mesh.children[0].material.onBeforeCompile(shader)
  const { data, width, height } = shader.uniforms.bones.value.image
  const stride = width * 4, previous = height / 2 * stride
  const slots = [6, 17, 29]
  // Wardrobe seeds repeat every 8191. Keep two matching Slips in range.
  for (const [i, slot] of slots.entries()) {
    Object.assign(s.foes[slot], { on: 1, state: 1, kind: i === 2 ? 0 : 1, size: 1,
      seed: 73 + i * 8191, x: i - 1, z: -4, fwd: 5 })
  }
  for (let i = 0; i < 20; i++) step()
  const before = slots.map(slot => data.slice(slot * stride, slot * stride + 352))
  for (const slot of slots) Object.assign(s.foes[slot], { state: 8, fate: 1, blow_z: -2.5 })
  step()
  const first = 32 * stride
  for (let i = 0; i < slots.length; i++) {
    const at = first + i * stride
    assert.equal(data[at + 354], 1)
    assert.deepEqual(data.slice(previous + at, previous + at + 352), before[i])
  }
  const fallen = data.slice(first, first + 352)
  Object.assign(s.foes[0], { on: 1, state: 1, kind: 0, size: 1, seed: 707, z: -4, fwd: 5 })
  step()
  assert.deepEqual(data.slice(previous + first, previous + first + 352), fallen)
  const intact = data.slice(0, 352)
  s.foes[0].lost = 1
  step()
  const limb = first + slots.length * stride
  assert.equal(data[limb + 354], 1)
  assert.deepEqual(data.slice(previous + limb, previous + limb + 352), intact)
})

// The third and ninth distances set the detail limits for the entire crowd.
// Keep the camera on them throughout so an empty view cannot reset the limits.
test('one broken pose never hides the crowd or leaks into motion history', async () => {
  let bad = -1, word = 3
  const { h, s, step, camera } = fixture(undefined, undefined, (rows, run) => {
    run()
    if (bad >= 0) rows[bad * 368 + word] = NaN
  })
  await h.ready
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  h.mesh.children[0].material.onBeforeCompile(shader)
  const sheet = shader.uniforms.bones.value.image.data
  const crowd = new Set()
  for (let i = 0; i < 20; i++) {
    crowd.add(i)
    Object.assign(s.foes[i], { on: 1, state: 1, kind: 0, seed: 450 + i, x: 0, y: 0, z: -2 - i * .3, size: 1 })
  }
  camera.position.y = 1
  const check = (expected = crowd) => {
    step()
    const seen = new Set(), shadows = new Set()
    for (const m of h.mesh.children) {
      if (!m.visible) continue
      const { attributes, instanceCount } = m.geometry
      for (let j = 0; j < instanceCount; j++) (m.castShadow ? shadows : seen).add(attributes.pick.getX(j))
    }
    assert.deepEqual(seen, expected)
    assert.deepEqual(shadows, expected)
  }
  check()
  for (const i of [2, 8]) {
    bad = i
    check() // A single bad frame can keep this actor's last pose.
    bad = -1
    check()
    assert.ok(sheet.every(Number.isFinite))
    for (let t = 0; t < 120; t++) check()
  }
  // A new occupant cannot borrow the last one's pose, even for a frame.
  s.foes[8].seed++
  bad = 8
  const others = new Set(crowd)
  others.delete(bad)
  check(others)
  bad = -1
  check()
  bad = 8
  word = 16 * 3 + 5 // A shoulder axis, with valid hips.
  check()
  check(others) // Never pin an actor to a stale pose indefinitely.
  bad = -1
  check()
  assert.ok(sheet.every(Number.isFinite))
})

test('entering a dense crowd budgets the visible bodies and their shadows on frame one', async () => {
  for (const special of [0, 4]) {
    const { h, s, camera, step } = fixture()
    await h.ready
    camera.position.set(0, 2.2, 11)
    camera.lookAt(0, 1.65, 5.5)
    for (let i = 0; i < 24; i++) {
      Object.assign(s.foes[i], {
        on: 1, hp: 500, hp_max: 500, kind: i % 7 === 1 ? special : 0, seed: 320 + i,
        x: i % 6 - 2.5, y: .6, z: 9 - Math.floor(i / 6) * 1.3, state: 1, size: 1
      })
    }
    for (let frame = 0; frame < 45; frame++) {
      step()
      const seen = new Set()
      let triangles = 0
      for (const m of h.mesh.children) {
        if (!m.visible) continue
        const { index, instanceCount, attributes } = m.geometry
        triangles += index.count * instanceCount / 3
        if (!m.castShadow) for (let j = 0; j < instanceCount; j++) seen.add(attributes.pick.getX(j))
      }
      assert.equal(seen.size, 24)
      assert.ok(triangles <= 420000, `${triangles} triangles in frame ${frame}`)
    }
  }
})

test('pulling up a scope keeps the front pair detailed without promoting the whole lane', async () => {
  const { h, s, camera, step } = fixture()
  await h.ready
  camera.aspect = 1512 / 982
  camera.rotation.x = -.06
  for (let i = 0; i < 24; i++) Object.assign(s.foes[i], {
    on: 1, hp: 300, hp_max: 300, state: 1, kind: 0, size: 1, seed: 300 + i, fwd: 4,
    x: (i % 6 - 2.5) * .8, z: 4.8 - Math.floor(i / 6) * 1.7
  })
  for (let tick = 0; tick < 72; tick++) {
    const aim = Math.max(0, Math.min(1, (tick - 18) / 10, (57 - tick) / 7))
    const fov = 80 / (1 + zoomFor(24) * aim)
    camera.position.set(0, 1.65, 8 - aim)
    camera.fov = 360 / Math.PI * Math.atan(Math.tan(fov * Math.PI / 360) / camera.aspect)
    camera.updateProjectionMatrix()
    for (const f of s.foes) if (f.on) f.stride += 4 / 60
    step()
    const visible = new Set(), detailed = new Set(), finest = new Set()
    for (const m of h.mesh.children) {
      if (m.castShadow || !m.userData.body || !m.visible) continue
      const { attributes: { pick }, instanceCount } = m.geometry
      for (let j = 0; j < instanceCount; j++) {
        const row = pick.getX(j)
        visible.add(row)
        if (m.name !== 'man2') detailed.add(row)
        if (m.name === 'man0') finest.add(row)
      }
    }
    assert.equal(visible.size, 24)
    assert.ok(detailed.has(2) && detailed.has(3), 'the front pair dropped to distant detail on tick ' + tick)
    assert.ok(finest.size <= 6 && detailed.size <= 12, 'the scope promoted the rows behind the front on tick ' + tick)
  }
})

test('distant specialists keep the claws, dorsal fin, floats and weighted net', async () => {
  const { h } = fixture()
  await h.ready
  function parts(name) {
    const { geometry } = h.mesh.children.find(m => m.name === name)
    const { index, attributes: { made } } = geometry
    const seen = new Set()
    for (let i = 0; i < index.count; i += 3) {
      const point = index.getX(i)
      seen.add(made.getX(point) + '/' + made.getY(point))
    }
    return (bone, layer) => seen.has(bone + '/' + layer)
  }
  const slip = parts('slip2'), netter = parts('netter2')
  for (const palm of [12, 13, 14, 15]) {
    assert.ok(slip(palm, 2) && slip(palm, 4))
    assert.ok(!slip(palm, 7))
  }
  for (const fin of [1, 11, 17, 18]) assert.ok(slip(fin, 7))
  assert.ok(netter(11, 1) && netter(11, 3))
  assert.ok(netter(1, 7) && !netter(1, 1))
})

test('unused nets, anchors, hose and droplets leave both passes after warmup and reset', async () => {
  const { h, s, step } = fixture()
  await h.ready
  const props = h.tackle.root.children
  const active = () => props.filter(m => m.visible)
  step()
  assert.equal(active().length, props.length)
  step()
  assert.equal(active().length, 0)
  Object.assign(s.things[88], { on: 1, kind: 8, state: 1, vy: 1, vz: 1 })
  Object.assign(s.things[89], { on: 1, kind: 12, state: 1 })
  Object.assign(s.cables[1], { on: 1, kind: 2, state: 1 })
  for (let i = 0; i < 32; i++) s.cables[1].node[i * 3] = i * .5
  step()
  assert.deepEqual(active().map(m => m.name), ['net', 'mooring block', 'hose'])
  h.tackle.step({ dt: 1 / 60, state: s, hits: [{ tag: 43, x: 0, y: 1, z: 0 }] })
  assert.ok(active().some(m => m.isInstancedMesh && m.count === 50))
  h.reset()
  assert.equal(active().length, 0)
  step()
  assert.equal(active().length, 3)
  s.things[88].on = s.things[89].on = s.cables[1].on = 0
  step()
  assert.equal(active().length, 0)
})
