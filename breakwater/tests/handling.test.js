import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, Euler, Matrix4, Mesh, Quaternion, Raycaster, Triangle, Vector3 } from 'three'
import { unpack } from '../../design/casts.js'
import { load, rooms } from '../abi.js'
import { assemble, build, keeper, kits } from '../arms/weapons.js'
import { capacity, EXTENDED, guns, modern, RAPID } from '../data/guns.js'
import { openForge } from '../view/cast.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url))
const code = new WebAssembly.Module(read('wasm/hands.wasm'))
const receivers = guns.flatMap((g, id) => g?.reserve || id === 11 ? [id] : [])

// Follow a complete reach, including opening, repeated feeds and recovery.
// The Wreck Gun has no reload. Inspect it to check heavy handling instead.
async function cycle(id, third, mods, visit, fire = false, hz = 60) {
  const e = await load(code), [p] = rooms(e, ['HandsPack'])
  Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62 })
  const arm = p.arms[0]
  Object.assign(arm, { id, mods, mag: capacity({ id, mods }), reserve: 100, charge: 1 })
  p.eye.set([0, 0, 9, 9, 9, 0])
  p.third = third
  p.parts[25] = 1
  p.water = -3
  p.dt = 1 / hz
  let frame = -hz / 2
  function run(act, duration) {
    for (let i = 0; i < Math.ceil(duration * hz); i++) {
      Object.assign(p.me, { act, act_t: i / hz, act_len: duration })
      p.eye[2] += p.dt
      p.eye[5] += p.dt
      e.hands(p.ptr)
      if (frame >= 0) visit(p, frame)
      frame++
    }
  }
  run(0, .5)
  if (fire) {
    arm.mag--
    p.eye[2] = -p.dt
    return run(0, .55)
  }
  if (id === 11) return run(6, 1.75)
  arm.mag = 0
  const speed = mods & 4 ? .7 : 1
  if (guns[id].single) {
    run(2, .28 * speed)
    run(2, guns[id].reload * speed)
    arm.mag++
  }
  run(2, guns[id].reload * speed)
  run(0, .3)
}

function joint(p, b, out = new Matrix4()) {
  const m = p.bones, i = b * 12
  return out.set(m[i], m[i+1], m[i+2], m[i+3], m[i+4], m[i+5], m[i+6], m[i+7],
    m[i+8], m[i+9], m[i+10], m[i+11], 0, 0, 0, 1)
}

test('reloads fold the elbow, keep both sleeve seams attached and turn the wrist continuously', async () => {
  for (const id of receivers) for (const third of [0, 1]) for (const mods of [0, 4]) {
    const side = [2, 14, 16, 24].includes(id) ? 0 : 18
    const name = guns[id].name + ' camera ' + third + ' mods ' + mods
    const bend = []
    let previous, peak = 0, swing = 0, shoulder
    await cycle(id, third, mods, p => {
      const upper = joint(p, side), lower = joint(p, side + 1), hand = joint(p, side + 2)
      const base = new Vector3(0, 0, .52).applyMatrix4(upper)
      const elbow = new Vector3(0, 0, .25).applyMatrix4(lower)
      const wrist = new Vector3().setFromMatrixPosition(hand)
      assert.ok(elbow.distanceTo(new Vector3(0, 0, .25).applyMatrix4(upper)) < .00001, name)
      assert.ok(wrist.distanceTo(new Vector3().setFromMatrixPosition(lower)) < .00001, name)
      shoulder ??= base
      swing = Math.max(swing, base.distanceTo(shoulder))
      bend.push(base.clone().sub(elbow).angleTo(wrist.clone().sub(elbow)))
      const orientation = new Quaternion().setFromRotationMatrix(hand)
      if (previous) {
        peak = Math.max(peak, wrist.distanceTo(previous.wrist))
        assert.ok(orientation.angleTo(previous.orientation) < .57, name + ' wrist flip')
        if ([4, 20, 22, 23, 26].includes(id)) assert.ok(base.distanceTo(previous.base) < .055, name + ' shoulder snap')
      }
      previous = { wrist, orientation, base }
    })
    assert.ok(peak < .1, name + ' wrist jump ' + peak)
    assert.ok(Math.max(...bend) - Math.min(...bend) > .23, name + ' rigid arm')
    if (id === 11) assert.ok(swing < .09, name + ' swings from the shoulder')
  }
})

// Apply the packed two-joint weights, including the wrist seam and sleeves.
// Sample spatially on each bone, then query the production Bloodshot field
// in the moving part's local space. No bounding proxy decides contact.
const pieces = new Map(['hands', 'arms'].flatMap(name => unpack(gunzipSync(read('casts/' + name + '.bin'))).casts))
const get = (f, layer) => pieces.get([f, layer, 0, 0, 0].join(':'))
const forge = openForge(new WebAssembly.Module(read('wasm/forge.wasm')))
function samples() {
  const { position, rig } = build(keeper(get).arms).attributes
  const bins = new Map()
  for (let i = 0; i < position.count; i++) {
    const point = new Vector3().fromBufferAttribute(position, i)
    const a = rig.getX(i), b = rig.getY(i), w = rig.getZ(i) / 255
    const bone = w > .5 ? b : a
    // The support index contacts the narrow Kestrel box on its curved
    // pad. Keep the full tip instead of discarding that patch in a bin.
    const tip = bone % 18 === 5 || bone % 18 === 17 || bone === 8
    const key = bone === 23 ? i : [bone, ...point.toArray().map(x => Math.floor(x / (tip ? .002 : .007)))].join('/')
    if (bone < 36 && !bins.has(key)) bins.set(key, { point, a, b, w, bone })
  }
  return [...bins.values()]
}

const skin = samples()
const point = new Vector3(), other = new Vector3()
const matrices = Array.from({ length: 36 }, () => new Matrix4())

function contactField([form, bone, offset = {}], filter, margin = 0) {
  const bounds = new Box3()
  for (let layer = 0; layer < 16; layer++) {
    const cast = get(form, layer)
    if (cast) bounds.union(new Box3().setFromArray(cast.position))
  }
  bounds.expandByScalar(margin)
  const scale = new Vector3(...offset.stretch ?? [1, 1, 1]).multiplyScalar(offset.scale ?? 1)
  const part = new Matrix4().compose(new Vector3(...offset.at ?? [0, 0, 0]),
    new Quaternion().setFromEuler(new Euler(...offset.turn ?? [0, 0, 0])), scale).invert()
  const vertices = skin.filter(s => filter(s.bone))
  const data = [], source = []

  function sample(p) {
    const local = joint(p, bone).invert().premultiply(part)
    matrices.forEach((m, i) => joint(p, i, m).premultiply(local))
    for (const { point: vertex, a, b, w, bone } of vertices) {
      point.copy(vertex).applyMatrix4(matrices[a])
      if (w) point.lerp(other.copy(vertex).applyMatrix4(matrices[b]), w)
      if (bounds.containsPoint(point)) {
        data.push(point.x, point.y, point.z)
        source.push(bone)
      }
    }
  }
  function verify(name, touch = false) {
    assert.ok(data.length, name + ' missed the entire contact region')
    const depths = forge.feel({ form }, new Float32Array(data))
    let worst = 0
    for (let j = 1; j < depths.length; j++) if (depths[j] < depths[worst]) worst = j
    const gap = depths[worst] * Math.min(scale.x, scale.y, scale.z)
    assert.ok(gap > -.003 && (!touch || gap < .003),
      name + ' bone ' + source[worst] + ' at ' + (gap * 1000).toFixed(1) + ' mm')
  }
  return { sample, verify }
}

test('the reaching hand and both sleeves clear the actual receiver during the exchange', async () => {
  for (const id of receivers) for (const third of [0, 1]) {
    const side = [2, 14, 16, 24].includes(id) ? 0 : 18
    const stock = kits[id].parts.find(([, b]) => b === 56)
    const field = contactField(stock, b => b % 18 < 2 || (b >= side && b < side + 18))
    await cycle(id, third, 0, (p, frame) => {
      if (frame % 3 === 0) field.sample(p)
    })
    field.verify(guns[id].name + ' camera ' + third)
  }
})

test('bullpup and side feed hands clear the box and its extension before grabbing the handle', async () => {
  for (const id of [20, 22, 23, 26]) for (const third of [0, 1]) for (const mods of [0, 1, 4, 5]) {
    const kit = kits[id]
    const parts = [kit.parts.find(([, b]) => b === 57)]
    if (mods & 1) parts.push(kit.hardware.find(([, b]) => b === 69))
    const fields = parts.map(part => contactField(part, b => b >= 18))
    await cycle(id, third, mods, p => {
      for (const field of fields) field.sample(p)
    })
    fields.forEach((field, i) => field.verify(guns[id].name + ' camera ' + third + ' mods ' + mods, i === fields.length - 1))
  }
})

test('the Twins pinch both loose shells together before insertion', async () => {
  for (const third of [0, 1]) {
    const shells = [66, 67].map(bone => contactField(kits[15].parts.find(([, b]) => b === bone), b => b >= 21))
    await cycle(15, third, 0, p => {
      const t = p.me.act_t / p.me.act_len
      if (p.me.act === 2 && t >= .36 && t <= .45) {
        for (const shell of shells) shell.sample(p)
      }
    })
    shells.forEach((shell, i) => shell.verify('Twins shell ' + (i + 1), true))
  }
})

test('the Picket hand decelerates to seat the magazine before accelerating toward the charging handle', async () => {
  for (const third of [0, 1]) for (const mods of [0, 4]) {
    let previous, approach = 0, seated = Infinity, departure = 0
    await cycle(20, third, mods, p => {
      const wrist = new Vector3().setFromMatrixPosition(joint(p, 20))
      const t = p.me.act_t / p.me.act_len
      if (previous && p.me.act === 2) {
        const travel = wrist.distanceTo(previous)
        if (t >= .48 && t <= .59) approach = Math.max(approach, travel)
        if (t >= .62 && t <= .65) seated = Math.min(seated, travel)
        if (t >= .69 && t <= .77) departure = Math.max(departure, travel)
      }
      previous = wrist
    })
    assert.ok(approach > .015 && seated < .003 && departure > .02)
  }
})

test('the lever, pump, hinged fore-end and belt clear the fingers as they move', async () => {
  for (const [id, form, joint] of [[14, 373, 57], [3, 311, 57], [15, 311, 57], [17, 315, 59]]) {
    const part = kits[id].parts.find(([f, b]) => f === form && b === joint)
    const fingers = id === 14 ? b => b >= 3 && b < 18 : b => b >= 21
    for (const fire of [false, true]) {
      if (fire && id !== 14 && id !== 3) continue
      const field = contactField(part, fingers)
      await cycle(id, 0, 0, p => field.sample(p), fire)
      field.verify(guns[id].name + (fire ? ' cycle' : ' reload'), true)
    }
  }
})

test('the Osprey carrier clears the thumb on recoil and during a charger exchange', async () => {
  const bolt = kits[24].parts.find(([form, bone]) => form === 306 && bone === 57)
  for (const fire of [false, true]) for (const mods of [0, 6]) {
    const field = contactField(bolt, b => b >= 2 && b < 18)
    await cycle(24, 0, mods, p => field.sample(p), fire)
    field.verify('Osprey ' + (fire ? 'shot' : 'reload') + ' mods ' + mods)
  }
})

test('interrupted reaches clear the moving receivers, chargers and extended magazines', async () => {
  for (const id of [21, 22, 23, 24, 25, 26]) for (const mods of [6, 7]) {
    const kit = kits[id], arm = id === 24 ? 0 : 18
    const moving = [58, 57, 57, 57, 59, 57][id - 21]
    const parts = [56, moving].map(b => kit.parts.find(([, bone]) => bone === b))
    if (mods & 1 && id !== 24) {
      // The Bastion palm lands entirely on the extension when fitted.
      if (id === 25) parts.pop()
      parts.push(kit.hardware.find(([, b]) => b === 69))
    }
    const fields = parts.map(piece => contactField(piece, b => b >= arm && b < arm + 18))
    const e = await load(code), [p] = rooms(e, ['HandsPack'])
    Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62 })
    Object.assign(p.arms[0], { id, mods, mag: guns[id].mag - 2 })
    p.dt = 1 / 120
    p.water = -3
    for (const phase of [.04, .096, .111, .16, .18, .26, .35, .42, .56, .62, .638, .685, .742, .79, .86, .895]) {
      p.parts.fill(0)
      p.arms[0].mag = phase > .65 && phase < .75 ? 1 : 3
      p.eye.set([0, 0, 9, 9, 9, 0])
      const len = guns[id].reload * .7
      Object.assign(p.me, { act: 2, act_len: len, act_t: phase * len })
      e.hands(p.ptr)
      p.me.act = 1
      p.arms[0].mag--
      p.me.act_len = 1 / guns[id].rate
      for (let i = 0; i <= 12; i++) {
        p.eye[2] = p.me.act_t = i * p.dt
        e.hands(p.ptr)
        for (const f of fields) f.sample(p)
      }
    }
    fields.forEach((f, i) => f.verify(guns[id].name + ' mods ' + mods + ' part ' + parts[i][0]))
  }
})

// The mounted panels and extensions reuse scaled castings. The smallest
// scale factor alone cannot recover a distance across a long or curved
// axis. Keep each rendered triangle in carrier coordinates, including
// the weld on small pieces, and measure in metres there.
function fittedSurface(part) {
  const geometry = build([part]), pos = geometry.attributes.position
  const at = i => new Vector3().fromBufferAttribute(pos, geometry.index.getX(i))
  const core = new Box3().setFromBufferAttribute(pos).expandByScalar(-.003)
  if (core.isEmpty()) return
  const faces = []
  for (let i = 0; i < geometry.index.count; i += 3) {
    const face = new Triangle(at(i), at(i + 1), at(i + 2))
    const box = new Box3().setFromPoints([face.a, face.b, face.c])
    faces.push({ face, box })
  }
  const near = new Vector3(), direction = new Vector3()
  // For a closed fitting the nearest outward face is ahead of an
  // interior point. Allow up to 3 mm of soft finger pad compression.
  return p => {
    if (!core.containsPoint(p)) return false
    let distance = Infinity, inside = false
    for (const { face, box } of faces) {
      if (box.distanceToPoint(p) >= distance) continue
      const gap = face.closestPointToPoint(p, near).distanceTo(p)
      if (gap < .003) return false
      if (gap >= distance) continue
      inside = face.getNormal(direction).dot(near.sub(p)) > 0
      distance = gap
    }
    return inside
  }
}

test('the fitted modern grips, feed plates and barrel sleeves clear both sets of fingers', async () => {
  const steel = [315, 375, 377, 380].map(f => get(f, 3))
  const fingers = skin.filter(s => s.bone % 18 >= 2)
  for (const id of modern) {
    const { solid } = assemble(kits[id], get, true, true)
    const byCarrier = new Map()
    for (const part of solid) {
      if (!steel.includes(part.mesh.source ?? part.mesh)) continue
      const hit = fittedSurface(part)
      if (!hit) continue
      if (!byCarrier.has(part.bone)) byCarrier.set(part.bone, [])
      byCarrier.get(part.bone).push(hit)
    }
    assert.ok(byCarrier.has(69), guns[id].name + ' missing extension')
    await cycle(id, 0, EXTENDED | RAPID, (p, frame) => {
      for (const [bone, parts] of byCarrier) {
        const local = joint(p, bone).invert()
        matrices.forEach((m, i) => joint(p, i, m).premultiply(local))
        for (const { point: vertex, a, b, w, bone: hand } of fingers) {
          point.copy(vertex).applyMatrix4(matrices[a])
          if (w) point.lerp(other.copy(vertex).applyMatrix4(matrices[b]), w)
          for (const hit of parts) if (hit(point)) {
            assert.fail(guns[id].name + ' joint ' + hand + ' inside carrier ' + bone + ' frame ' + frame)
          }
        }
      }
    })
  }
})

test('the Meridian shows the extension during removal and seating without masking the target', async () => {
  const { solid } = assemble(kits[23], get, true, true)
  const body = new Mesh(build(solid.filter(o => o.bone === 56)))
  const aim = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  const box = build(solid.filter(o => o.bone === 69))
  box.computeBoundingBox()
  // First person uses camera space. Use the default field of view at 16:9.
  const wide = 1.54 * Math.tan(57 * Math.PI / 360)
  const seen = new Set()
  await cycle(23, 0, EXTENDED | RAPID, p => {
    if (p.me.act !== 2) return
    const t = p.me.act_t / p.me.act_len
    if (t > .20 && t < .72) {
      joint(p, 56, body.matrixWorld)
      assert.equal(aim.intersectObject(body).length, 0, 'receiver crossed the sight line')
    }
    if (Math.abs(t - .17) < .009 || Math.abs(t - .62) < .009) {
      const v = box.boundingBox.getCenter(new Vector3()).applyMatrix4(joint(p, 69))
      assert.ok(Math.abs(v.x) < -v.z * wide && Math.abs(v.y) < -v.z * wide * 9 / 16)
      seen.add(t < .5)
    }
  })
  assert.equal(seen.size, 2)
})

test('the modern controls are pinched on both sides when the hand pulls back', async () => {
  for (const id of [22, 23, 24, 25, 26]) {
    const side = id === 23 ? 18 : 0
    const latch = kits[id].parts.find(([form]) => form === (id === 24 ? 306 : 316))
    const clip = kits[id].parts.find(([form, bone]) => form === 348 && bone === 66)
    for (const part of clip ? [latch, clip] : [latch]) {
      const index = contactField(part, b => b === side + 5, .004)
      const thumb = contactField(part, b => b === side + 17, .004)
      await cycle(id, 0, EXTENDED | RAPID, p => {
        if (p.me.act !== 2) return
        const t = p.me.act_t / p.me.act_len
        const closed = part === clip ? [.32, .62] : id === 24 ? [.12, .18] : [.79, .83]
        if (t < closed[0] || t > closed[1]) return
        index.sample(p)
        thumb.sample(p)
      })
      const name = guns[id].name + ' part ' + part[0]
      index.verify(name + ' index', true)
      thumb.verify(name + ' thumb', true)
    }
  }
})

test('the hand pulls each charging handle through its stroke without slipping', async () => {
  for (const id of [22, 23, 24, 25, 26]) for (const mods of [0, EXTENDED | RAPID | 4]) {
    const pin = id === 24 ? 57 : 58
    const wrist = id === 23 ? 20 : 2
    // Measure the Osprey knob itself. Its cam turns beneath the palm.
    const grab = id === 24 ? new Vector3(.048, -.0015, .058) : new Vector3()
    let previous, locked, distance = 0
    await cycle(id, 0, mods, p => {
      if (p.me.act !== 2) return
      const knob = grab.clone().applyMatrix4(joint(p, pin))
      const z = knob.clone().applyMatrix4(joint(p, 56).invert()).z
      if (previous !== undefined && z > previous + .0001) {
        const hand = knob.applyMatrix4(joint(p, wrist).invert())
        locked ??= hand
        assert.ok(hand.distanceTo(locked) < .001, guns[id].name + ' slipped during charging')
        distance += z - previous
      }
      previous = z
    }, false, 360)
    assert.ok(distance > .06, guns[id].name + ' incomplete stroke')
  }
})

test('the top of a full Osprey charger clears the scope while the bottom reaches the port', async () => {
  const { solid } = assemble(kits[24], get, true, true)
  const rounds = build(solid.filter(o => o.bone === 66)).attributes.position
  const [form, bone, scope] = kits[24].parts.find(([f]) => f === 376)
  const at = new Vector3(...scope.at), data = new Float32Array(rounds.count * 3)
  let checked = 0, low = Infinity
  await cycle(24, 0, EXTENDED | RAPID, p => {
    if (!p.bones[66 * 12 + 11] || p.me.act_t / p.me.act_len < .52) return
    const clip = joint(p, bone).invert().multiply(joint(p, 66))
    low = Math.min(low, clip.elements[13])
    for (let i = 0; i < rounds.count; i++) point.fromBufferAttribute(rounds, i).applyMatrix4(clip).sub(at).toArray(data, i * 3)
    const depths = forge.feel({ form }, data)
    assert.ok(depths.every(d => d > .001), 'a round touched the optical tube')
    checked++
  })
  assert.ok(checked > 6 && low < .031)
})
