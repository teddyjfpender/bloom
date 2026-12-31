import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../design/casts.js'
import { assemble, build, fittings, keeper, kits } from '../arms/weapons.js'
import { acceptsMod, guns, modern, EXTENDED, RAPID, RELOAD, STOCK, BRAKE } from '../data/guns.js'
import { load, rooms } from '../abi.js'

const read = name => readFileSync(new URL('../' + name, import.meta.url))
const casts = name => unpack(gunzipSync(read('casts/' + name + '.bin'))).casts
const hands = casts('hands'), arms = casts('arms')
const pieces = new Map([...hands, ...arms])
const get = (form, layer) => pieces.get([form, layer, 0, 0, 0].join(':'))

test('the streamed castings carry baked visibility and signed curvature in both wear bytes', () => {
  for (const pack of [hands, arms, casts('dead')]) {
    let total = 0, dark = 0, light = 0, ridge = 0, recess = 0
    for (const [, mesh] of pack) if (mesh) {
      const { wear } = mesh
      for (let i = 0; i < wear.length; i += 2) {
        const a = wear[i], b = wear[i + 1]
        assert.ok((a === 255 || !(a % 4)) && (b === 255 || !(b % 8)))
        dark += a < 72
        light += a > 228
        ridge += b > 164
        recess += b < 92
        total++
      }
    }
    assert.ok(dark > total * .05 && light > total * .20)
    assert.ok(recess > total * .02 && ridge > total * .10)
  }
})

test('thin fingertips transmit more light than the palm and the material receives it', () => {
  const { position, normal } = get(350, 2), { arms } = keeper(get)
  const wear = build([arms[0]]).attributes.wear
  let tips = 0, n = 0, palm = 0, m = 0
  for (let i = 0; i < wear.count; i++) {
    const x = position[i * 3], z = position[i * 3 + 2]
    const light = wear.getZ(i)
    assert.equal(light, 2 * normal[4 * i + 3] / 255)
    if (z < -.14) { tips += light; n++ }
    if (z < -.03 && z > -.065 && Math.abs(x) < .02) { palm += light; m++ }
  }
  assert.ok(tips / n > 2 * palm / m && palm > 0)
  assert.ok(arms.some(o => o.bone === 79 && o.tag === 6 && o.mesh.index.length), 'wrist compass face')
})

test('both forearm tendons stay under the leather and clasp in the assembled wrist', () => {
  // The back of each band and the skin there follow the same rigid joint.
  // Slice the actual triangles. Some span almost the width of the strap.
  const wrists = keeper(get).arms.filter(o => o.stuff === 0 && o.tag >= 3)
  assert.equal(wrists.length, 2)
  for (const wrist of wrists) {
    const g = build([wrist]), p = g.attributes.position, ix = g.index.array
    for (let mm = 24; mm <= 40; mm++) {
      const z = mm / 1000
      let min = Infinity, max = 0
      for (let i = 0; i < ix.length; i++) {
        const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1]
        if (p.getZ(a) > z || p.getZ(b) <= z) continue
        const t = (z - p.getZ(a)) / (p.getZ(b) - p.getZ(a))
        const x = p.getX(a)*(1 - t) + p.getX(b)*t, y = p.getY(a)*(1 - t) + p.getY(b)*t
        const r = Math.hypot(x/1.18, y) // ar_strap inner radius 22.6 mm, outer 25.4 mm
        min = Math.min(min, r)
        max = Math.max(max, r)
      }
      assert.ok(min > .022 && max < .0252, `wrist at ${mm} mm has radii ${min}–${max}`)
    }
  }
})

// Use the byte-quantised influences on both mirrored hands.
function handSkin() {
  const hands = build(keeper(get).arms.filter(o => o.stuff === 0 && (o.tag === 1 || o.tag === 2)))
  const { rig } = hands.attributes, position = hands.attributes.position.array, index = hands.index.array
  const posed = new Float32Array(position.length)
  function pose(p, i) {
    const a = rig.getX(i), b = rig.getY(i), t = rig.getZ(i) / 255, k = 3 * i
    const at = offset => p.bones[offset] * position[k] + p.bones[offset + 1] * position[k + 1] + p.bones[offset + 2] * position[k + 2] + p.bones[offset + 3]
    for (let j = 0; j < 3; j++) posed[k + j] = at(12 * a + 4 * j) * (1 - t) + at(12 * b + 4 * j) * t
  }
  const length = (points, i, j) => Math.hypot(points[i] - points[j], points[i + 1] - points[j + 1], points[i + 2] - points[j + 2])
  const stretch = (i, j) => length(posed, 3 * i, 3 * j) - length(position, 3 * i, 3 * j)
  return { rig, index, position, pose, stretch }
}

test('the thumb web stays continuous when the keeper closes a fist around a grip', async () => {
  const e = await load(new WebAssembly.Module(read('wasm/hands.wasm')))
  const [p] = rooms(e, ['HandsPack'])
  const { rig, index, pose, stretch } = handSkin()
  Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, slot: 0 })
  p.third = 0; p.water = -3; p.dt = 1 / 60; p.eye.set([0, 0, 9, 9, 9, 0])
  const supportThumb = i => (rig.getZ(i) > 127 ? rig.getY(i) : rig.getX(i)) >= 33
  for (const id of [1, 13, 20, ...modern]) {
    const fitted = modern.includes(id)
    Object.assign(p.arms[0], { id, mag: 5, reserve: 50, refit: +fitted, mods: fitted ? EXTENDED | RAPID : 0 })
    for (let i = 0; i < 40; i++) e.hands(p.ptr)
    for (let i = 0; i < rig.count; i++) pose(p, i)
    let worst = 0, thumb = 0
    for (let k = 0; k < index.length; k++) {
      const i = index[k], j = index[k + (k % 3 === 2 ? -2 : 1)]
      const growth = stretch(i, j)
      worst = Math.max(worst, growth)
      if (supportThumb(i) && supportThumb(j)) thumb = Math.max(thumb, growth)
    }
    if (fitted) assert.ok(thumb < .006, 'support thumb on gun ' + id + ' stretched by ' + thumb * 1000 + ' mm')
    assert.ok(worst < .012, 'edge on gun ' + id + ' stretched by ' + worst * 1000 + ' mm')
  }
})

test('the back of each hand stays anchored as the thumb closes on a reload', async () => {
  const code = new WebAssembly.Module(read('wasm/hands.wasm'))
  const { rig, index, position, pose, stretch } = handSkin()
  // The back of the metacarpals, between the wrist and finger roots.
  const back = new Set(), edges = []
  for (let i = 0; i < rig.count; i++) {
    if (rig.getX(i) % 18 === 2 && position[3 * i + 1] > .008 && position[3 * i + 2] < -.018) back.add(i)
  }
  for (let k = 0; k < index.length; k++) {
    const i = index[k], j = index[k + (k % 3 === 2 ? -2 : 1)]
    if (i < j && back.has(i) && back.has(j)) edges.push([i, j])
  }
  assert.ok(edges.length, 'missing the back of the hand')
  for (const id of modern) {
    const e = await load(code), [p] = rooms(e, ['HandsPack'])
    Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62 })
    Object.assign(p.arms[0], { id, mag: 5, reserve: 50, refit: 1, mods: EXTENDED | RAPID })
    p.dt = 1 / 60; p.water = -3; p.eye.set([0, 0, 9, 9, 9, 0])
    p.parts[25] = 1
    for (let i = 0; i < 40; i++) e.hands(p.ptr)
    p.arms[0].mag = 0
    p.me.act = 2
    p.me.act_len = guns[id].reload
    let worst = 0
    for (let frame = 0; frame < 60 * guns[id].reload; frame++) {
      p.me.act_t = frame / 60
      e.hands(p.ptr)
      for (const i of back) pose(p, i)
      for (const [i, j] of edges) worst = Math.max(worst, stretch(i, j))
    }
    assert.ok(worst < .005, guns[id].name + ' stretched the back of a hand by ' + worst * 1000 + ' mm')
  }
})

test('every combination of carried fittings draws exactly the selected geometry', () => {
  const flags = [EXTENDED, RAPID, BRAKE, STOCK, RELOAD]
  for (const id of [1, 2, 3, 4, 13, 14, 15, 16, 17, 18, 19, 20]) {
    const stock = assemble(kits[id], get, true)
    assert.ok(stock.solid.every(piece => piece.bone < 69))
    const { solid, table } = assemble(kits[id], get, true, true)
    assert.ok(table.length <= 16)
    const g = build(solid), fit = fittings(g, solid), index = g.index, original = index.array.slice()
    const prefix = stock.solid.reduce((sum, piece) => sum + piece.mesh.index.length, 0)
    const counts = flags.map((flag, i) => {
      const n = solid.filter(p => p.bone === i + 69).reduce((sum, p) => sum + p.mesh.index.length, 0)
      assert.equal(n > 0, acceptsMod(id, flag))
      return n
    })
    for (let mask = 31; mask >= 0; mask--) {
      const mods = flags.reduce((bits, flag, i) => bits | (mask & (1 << i) ? flag : 0), 0)
      fit(mods)
      const version = index.version
      fit(mods)
      assert.equal(index.version, version, 'static fittings unexpectedly uploaded')
      const actual = flags.map(() => 0)
      for (let i = prefix; i < g.drawRange.count; i++) actual[g.attributes.rig.getX(index.array[i]) - 69]++
      assert.deepEqual(actual, counts.map((n, i) => mods & flags[i] ? n : 0))
    }
    assert.deepEqual(index.array.subarray(0, prefix), original.subarray(0, prefix))
    assert.equal(g.drawRange.count, prefix)
  }
})
