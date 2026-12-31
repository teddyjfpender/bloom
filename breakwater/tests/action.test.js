import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../../design/casts.js'
import { load, rooms } from '../abi.js'
import { createHands, probeClearance, trackGrip } from '../arms/hands.js'
import { createGear } from '../arms/gear.js'
import { assemble, kits } from '../arms/weapons.js'
import { room } from '../arms/skin.js'
import { capacity, guns, modern, QUICKDRAW } from '../data/guns.js'
import { yard } from './yard.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url))
const code = new WebAssembly.Module(read('wasm/hands.wasm'))
const shot = e => e.tag === 1 && !e.a
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const point = (p, bone, x = 0, y = 0, z = 0) => [0, 4, 8].map(row => {
  const i = bone * 12 + row
  return p.bones[i] * x + p.bones[i + 1] * y + p.bones[i + 2] * z + p.bones[i + 3]
})

// Drive the real rules and the hands solver on the same 60 Hz clock.
async function player(id, third = 0, dt = 1 / 60) {
  const r = yard(id, { x: 3, z: 14 }), e = await load(code), [p] = rooms(e, ['HandsPack'])
  p.third = third
  p.water = -3
  p.parts[25] = 1
  p.eye.set([0, 0, 9, 9, 9, 0])
  const draw = () => e.hands(p.ptr)
  function step(keys, move, turn = 0) {
    const events = r.tick(keys, move)
    p.me.copy(r.me)
    p.arms[0].copy(r.s.arms[0])
    p.dt = dt
    p.eye[0] = turn
    p.eye[2] = events.some(shot) ? 0 : p.eye[2] + p.dt
    p.eye[5] += p.dt
    draw()
    return events
  }
  for (let i = 0; i < 8; i++) step()
  return { r, p, step, draw }
}

test('first-person history follows the moving grip, holds still at rest and resets across cameras',()=>{
  const raw = new Float32Array(80*12)
  const track=trackGrip()
  for(const b of [56,2,20]) raw[b*12+11]=-.5
  assert.equal(track(raw,500),0)
  // A tenth of a pixel is within the settling band, two pixels are not.
  raw[56*12+3]=.0001
  assert.equal(track(raw,500),0)
  raw[56*12+3]=.0025
  assert.equal(track(raw,500),1)
  assert.equal(track(raw,500),.45)
  for(let i=0;i<16;i++) track(raw,500)
  assert.ok(track(raw,500)<.00001)
  raw[20*12+7]=.004
  assert.ok(track(raw,500)>.85)
  assert.equal(track(null,500),0)
  raw[2*12+7]=.005
  assert.equal(track(raw,500),0)
  // A missing socket must never poison the following frames.
  raw[2*12+3]=NaN
  assert.equal(track(raw,500),0)
  raw[2*12+3]=0
  assert.equal(track(raw,500),0)
  raw[2*12+7]=0
  assert.ok(track(raw,500)>.85)
})

test('modern box changes accept a tap directly after firing, discard stale commands and preserve cycling', () => {
  for (const id of modern) {
    const g = guns[id], ready = Math.ceil(60 / g.rate)
    const r = yard(id)
    r.tick(['reload']) // already full
    assert.ok(r.tick(['fire']).some(shot), g.name)
    assert.ok(!r.run(20).some(e => e.tag === 3), g.name + ' reloaded on an old press')
    assert.ok(r.tick(['fire']).some(shot))
    assert.ok(r.tick(['fire', 'reload']).some(e => e.tag === 3))
    assert.ok(!r.run(20, ['fire']).some(shot))
    assert.equal(r.me.act, 2, g.name + ' held trigger cancelled a reload')
    r.tick()
    assert.ok(r.tick(['fire']).some(shot), g.name + ' fresh pull was ignored')

    const both = yard(id)
    both.s.arms[0].mag--
    const events = both.tick(['fire', 'reload'])
    assert.ok(events.some(shot) && !events.some(e => e.tag === 3))
    const q = yard(id)
    q.tick(['fire'])
    q.tick()
    q.tick(['fire']) // buffered before the reload
    q.tick(['reload'])
    assert.ok(!q.run(20).some(shot))
    assert.equal(q.me.act, 2)
    const a = yard(id)
    a.tick(['fire'])
    a.tick(['reload'])
    for (let frame = 2; frame <= ready; frame++) {
      const fired = a.tick(frame === ready - 1 ? ['fire'] : []).some(shot)
      assert.equal(fired, frame === ready, g.name + ' fire tick ' + frame)
    }
  }
})

test('a sprint shot stays in hand and a sliding shot meets the exact sight deadline while turning', async () => {
  const heights = [.055, .072, .096, .081, .082, .073]
  for (const id of modern) for (const quick of [false, true]) {
    const { r, p, step } = await player(id)
    if (quick) r.s.arms[0].mods = QUICKDRAW
    for (let i = 0; i < 35; i++) step(['sprint'], [0, 1])
    assert.ok(-r.me.vz > 8)
    const l = point(p, 20), h = point(p, 2), tip = [...p.muzzle.slice(0, 3)]
    const start = quick ? ['fire', 'slide'] : ['fire', 'sprint']
    assert.ok(step(start, [0, 1]).some(shot))
    if (quick) assert.equal(r.me.stance, 2)
    assert.ok(distance(l, point(p, 20)) < .105 && distance(h, point(p, 2)) < .105, guns[id].name)
    assert.ok(distance(tip, p.muzzle) < .235)
    const ticks = [5, 6, 7, 10, 12, 8][id - 21] - (quick ? 2 : 0)
    for (let i = 1; i <= ticks + 8; i++) {
      step(['aim'], [0, 1], i < ticks ? -8 : 8)
      assert.equal(r.me.aim === 1, i >= ticks)
      if (i >= ticks) for (const depth of [-.45, .03]) {
        const [x, y] = point(p, 56, 0, heights[id - 21], depth)
        assert.ok(Math.hypot(x, y) < .00001)
      }
    }
  }
})

test('the gaff sweeps through the actual hit on tick twelve, low during crouches and slides', async () => {
  for (const id of modern) for (const third of [0, 1]) for (const stance of [0, 1, 2]) {
    const { r, p, step } = await player(id, third)
    if (stance === 1) { step(['slide']); r.run(22) }
    if (stance === 2) r.run(35, ['sprint'], [0, 1])
    const target = r.foe(r.me.x, r.me.z - (stance === 2 ? 3.6 : 1.65), { hp: 5000, hp_max: 5000 })
    let palm = point(p, 20), hits = 0
    for (let i = 0; i < 35; i++) {
      const hp = target.hp
      const events = step(i ? [] : stance === 2 ? ['gaff', 'slide'] : ['gaff'])
      const now = point(p, 20)
      if (!stance) assert.ok(distance(palm, now) < .16, guns[id].name + ' hand step on tick ' + i)
      palm = now
      const hit = events.find(e => e.tag === 30 && e.a === 2)
      if (!hit) continue
      hits++
      assert.equal(hp - target.hp, 130)
      assert.equal(i, 12)
      assert.equal(r.me.stance, stance)
      assert.equal(hit.kind, stance ? 2 : 0)
      assert.ok(Math.abs(hit.y - target.y - (stance ? .4 : 1.25)) < .001)
      const [x, y, z] = point(p, 76, 0, -.07, -.93) // steel barb
      assert.ok(Math.abs(x) < .01 && z < -1.3)
      assert.ok(Math.abs(y + r.me.y + (third ? 0 : r.me.eye) - hit.y) < .01)
    }
    assert.equal(hits, 1)
  }
})

test('crossing either Generator Hall jamb folds into the opening at 30, 60 and 120 Hz', async () => {
  for (const id of modern) for (const hz of [30, 60, 120]) for (const side of [-1, 1]) {
    const { p, draw } = await player(id), m = p.me
    const world = { open: 2, shut: 0, boards: 0 }
    p.dt = 1 / hz
    let tip
    for (let i = 0; i < hz; i++) {
      const t = i / hz
      m.x = side * (1.18 + Math.min(.4, t, 1 - t) * 5.4)
      m.z = .42
      m.vx = side * (t < .5 ? 5.4 : -5.4)
      probeClearance(p.parts, m, world, 0, 0)
      draw()
      const [x, , z] = p.muzzle
      assert.ok(Math.abs(x + m.x) < 1.8 || z + m.z >= 0, guns[id].name + ' crossed a jamb')
      if (tip) assert.ok(distance(tip, p.muzzle) * hz < 20, guns[id].name + ' snapped to a tuck')
      tip = [...p.muzzle.slice(0, 3)]
    }
  }
})

test('the Diver never takes the supporting hand or adds a cable to the muzzle', async () => {
  for (const id of modern) for (const third of [0, 1]) {
    const { r, p, step } = await player(id, third), clean = await player(id, third)
    Object.assign(p.cables[1], { on: 1, kind: 2, count: 32 })
    for (let i = 0; i < 65; i++) {
      const keys = i < 12 ? ['aim'] : i === 12 ? ['fire'] : i === 14 ? ['reload'] : []
      step(keys)
      clean.step(keys)
      assert.equal(distance(point(p, 20), point(clean.p, 20)), 0, guns[id].name)
      assert.equal(point(p, 78)[2], 0)
    }
    assert.equal(r.me.act, 2)
  }
})

async function held(t) {
  const casts = new Map(['arms', 'hands'].flatMap(name => [...unpack(gunzipSync(read('casts/' + name + '.bin'))).casts]))
  const foundry = { pack: async () => casts.size, get: (form, layer) => casts.get([form, layer, 0, 0, 0].join(':')) }
  const e = await load(code), [pack] = rooms(e, ['HandsPack'])
  const scene = new T.Scene(), camera = new T.PerspectiveCamera()
  // The tattoo atlas normally comes from a DOM canvas.
  const atlas = room.inkMap.value
  room.inkMap.value = new T.Texture()
  t.after(() => { room.inkMap.value = atlas })
  const hands = createHands({ scene, camera, foundry, hands: { pack, run: () => e.hands(pack.ptr) } })
  return { scene, camera, pack, hands, foundry }
}

test('shared refits restore the exact triangle sequence after bare and fitted weapon swaps', async t => {
  const { hands, foundry } = await held(t)
  await hands.rest
  const r = yard(2), args = { state: r.s, me: r.me, dt: 1 / 60, clock: 0, view: {}, events: [], water: -3, look: { yaw: 0, pitch: 0 } }
  assert.equal(hands.sets.get('1:0').all[0].geometry.index.array.BYTES_PER_ELEMENT, 2)
  for (let id = 2; id <= 10; id++) {
    const kit = hands.sets.get(id + ':0')
    assert.ok(kit === hands.sets.get(id + ':1'))
    const g = kit.all[0].geometry, index = g.index, original = index.array.slice(), uploaded = original.slice()
    const count = refit => assemble(kits[id], foundry.get, refit).solid.reduce((n, part) => n + part.mesh.index.length, 0)
    const prefix = count(false), full = count(true), tail = original.length - full
    function frame(refit, mods, draw = true) {
      r.hold(id, refit)
      r.s.arms[0].mods = mods
      args.clock += args.dt
      hands.step(args)
      if (!draw) return
      assert.ok(kit.all.every(m => m.visible))
      for (const { start, count } of index.updateRanges) uploaded.set(index.array.subarray(start, start + count), start)
      index.clearUpdateRanges()
      const first = refit ? full : prefix
      assert.equal(g.drawRange.count, first + (mods ? tail : 0))
      assert.deepEqual(uploaded.subarray(0, first), original.subarray(0, first))
      if (mods) assert.deepEqual(uploaded.subarray(first, first + tail), original.subarray(full))
    }
    frame(0, 1023)
    const version = index.version
    frame(0, 1023 ^ QUICKDRAW)
    assert.equal(index.version, version, 'handling changes leave mounted hardware intact')
    frame(0, 0)
    frame(1, 0, false)
    frame(1, 1023)
    frame(0, 1023, false)
    frame(1, 0)
    frame(0, 0)
    if (!tail) assert.equal(index.version, 0, 'a static refit only changes draw count')
  }
})

test('a rescue goes to the left hand, yields to aim, and never fires the gun', async t => {
  const { scene, camera, pack, hands, foundry } = await held(t)
  const gear = createGear({ scene, foundry })
  await Promise.all([hands.rest, gear.ready])
  const r = yard(23, { x: 8, z: 14 })
  const frame = events => {
    const { me, s: state } = r
    camera.position.set(me.x, me.y + me.eye, me.z)
    camera.updateMatrixWorld()
    const args = { state, events, me, camera, dt: 1 / 60, clock: r.seq / 60, water: -3, view: {}, look: { yaw: r.input.yaw, pitch: r.input.pitch } }
    hands.step(args)
    gear.step({ ...args, muzzle: hands.muzzle, lineHook: hands.lineHook })
  }
  // A belt-line miss shares an event number with a Meridian dry fire.
  Object.assign(r.s.cables[1], { on: 1, kind: 2, count: 32 })
  frame([{ tag: 2, kind: 23 }, { tag: 14 }])
  const axis = hands.place(56, new T.Vector3(0, 0, -1)).sub(hands.place(56, new T.Vector3()))
  assert.ok(axis.distanceTo(new T.Vector3(0, 0, -1).applyMatrix3(hands.muzzle.axes)) < .00001)
  assert.equal(hands.port.axes, hands.muzzle.axes)
  assert.equal(pack.parts[24], 0)
  assert.ok(pack.eye[2] > 1)
  assert.ok(gear.tubes.every(m => !m.visible))
  r.s.cables[1].on = 0
  Object.assign(r.me, { belts: 1, belt: 1 })
  r.foe(8, 5)
  r.face(8, 5, 1.1)
  r.run(2)
  const rescue = r.tick(['belt'])
  assert.ok(rescue.some(e => e.tag === 18 && e.kind === 2))
  frame(rescue)
  assert.ok(pack.eye[2] > 1)
  for (let i = 0; i < 10; i++) frame(r.tick())
  assert.ok(hands.lineHook && gear.tubes[0].visible)
  const g = gear.tubes[0].geometry, center = new T.Vector3()
  for (let i = 6; i < 12; i++) center.add(new T.Vector3().fromBufferAttribute(g.attributes.position, i))
  assert.ok(center.divideScalar(6).distanceTo(hands.lineHook) < .0001)
  assert.ok(hands.muzzle.distanceTo(hands.lineHook) > .1)
  for (let i = 0; i < 8; i++) frame(r.tick(['aim']))
  assert.equal(r.me.aim, 1)
  assert.equal(hands.lineHook, null)
  assert.ok(gear.tubes[0].visible)
})

// The receiver can turn through a large angle in a box change. Measure
// the action and grips relative to it, independent of view and recoil.
function inReceiver(p, bone) {
  const here = point(p, bone), base = point(p, 56)
  return [0, 1, 2].map(i => here.reduce((s, x, row) =>
    s + (x - base[row]) * p.bones[56 * 12 + 4 * row + i], 0))
}

test('the carrier completes the same extraction stroke if reload follows the shot by one tick', async () => {
  for (const id of modern) for (const mods of [0, 2]) {
    const normal = await player(id), quick = await player(id)
    const carrier = id === 21 || id === 24 ? 57 : 58
    const rest = inReceiver(normal.p, carrier)
    let peak = 0
    for (const who of [normal, quick]) who.r.s.arms[0].mods = mods
    for (let i = 0; i < 8; i++) {
      normal.step(i === 0 ? ['fire'] : [])
      quick.step(i === 0 ? ['fire'] : i === 1 ? ['reload'] : [])
      if (i === 1) assert.equal(quick.r.me.act, 2)
      const expected = inReceiver(normal.p, carrier)
      peak = Math.max(peak, distance(expected, rest))
      assert.ok(distance(expected, inReceiver(quick.p, carrier)) < .0001, guns[id].name)
      // The Osprey bolt travels straight back over the thumb. Starting
      // the charger reach on the report frame puts the thumb in its path.
      if (id === 24 && distance(expected, rest) > .001) {
        assert.ok(distance(inReceiver(normal.p, 2), inReceiver(quick.p, 2)) < .0001, 'lifted through the bolt')
      }
    }
    assert.ok(peak > (id === 21 ? .031 : .056), guns[id].name)
  }
})

test('a rushed box change releases the loading hand by the first Quickdraw sight tick', async () => {
  for (const id of modern) for (const third of [0, 1]) {
    const { r, p, step } = await player(id, third)
    const hand = id === 24 ? 2 : 20
    r.s.arms[0].mods = QUICKDRAW | 7
    r.s.arms[0].mag--
    step()
    const grip = inReceiver(p, hand)
    step(['reload'])
    for (let i = 0; i < r.me.act_len * 60 * .4; i++) step()
    assert.equal(r.me.act, 2)
    let last = point(p, hand)
    const mag = r.s.arms[0].mag
    for (let i = 0; i <= 12; i++) {
      const events = step(i ? ['aim'] : ['aim', 'fire'])
      if (!i) assert.ok(events.some(shot))
      assert.ok(distance(last, point(p, hand)) < .16, guns[id].name + ' wrist jump')
      last = point(p, hand)
      if (r.me.aim === 1) break
    }
    assert.equal(r.me.aim, 1)
    assert.equal(r.s.arms[0].mag, mag - 1)
    assert.ok(distance(grip, inReceiver(p, hand)) < .0001, guns[id].name)
  }
})

test('a direct lunge clears the face at hip height and leaves the aimed ray undisturbed', async () => {
  for (const id of modern) {
    const { r, p, step } = await player(id)
    const foe = { x: r.me.x, y: r.me.y, z: r.me.z - 1.1, hp: 100, state: 2, on: 1 }
    const sample = f => probeClearance(p.parts, r.me, r.s.world, 0, 0, [f])
    const x = p.muzzle[0]
    for (const f of [{ state: 8 }, { hp: 0 }, { z: r.me.z + 1 }, { x: foe.x + .9 }, { y: 3 }]) {
      sample({ ...foe, ...f })
      assert.equal(p.parts[158], 0)
    }
    sample({ ...foe, z: r.me.z - 2 })
    assert.ok(p.parts[158] > 0 && p.parts[158] < 1)
    sample(foe)
    for (let i = 0; i < 14; i++) step()
    assert.ok(p.muzzle[0] > x + (id === 21 ? .04 : .14), guns[id].name)
    assert.ok(step(['fire']).some(shot))
    for (let i = 0; i < 12; i++) step(['aim'])
    assert.equal(r.me.aim, 1)
    const y = [.055, .072, .096, .081, .082, .073][id - 21]
    for (const z of [-.4, .03]) assert.ok(Math.hypot(...point(p, 56, 0, y, z).slice(0, 2)) < .00001)
  }
})

test('point-blank reports stay in front of the player and on their side of the wall', () => {
  for (const id of modern) {
    const r = yard(id, { x: 3, z: .44 })
    const parts = new Float32Array(256)
    const behind = { on: 1, state: 1, hp: 100, x: 3, y: 0, z: -.65 }
    probeClearance(parts, r.me, r.s.world, 0, 0, [behind])
    assert.equal(parts[158], 0)
    const shots = r.tick(['fire']).filter(e => e.tag === 1)
    assert.equal(shots.length, guns[id].pellets)
    for (const e of shots) {
      assert.ok(Math.abs(e.nz) < .0001, guns[id].name)
      assert.ok(e.z > e.nz + .07 && e.z < r.me.z)
    }
  }
})

test('firing the last round during a box change never sends the palm to an empty-gun latch', async () => {
  for (const id of modern) for (const mods of [0, QUICKDRAW | 7]) {
    const { r, p, step } = await player(id)
    const a = r.s.arms[0]
    Object.assign(a, { mag: 1, mods, refit: mods ? 1 : 0 })
    step(['reload'])
    const phase = [.4, .44, .742, .68, .84, .42][id - 21]
    while (r.me.act === 2 && r.me.act_t < phase * r.me.act_len) step()
    assert.equal(r.me.act, 2)
    for (let i = 0; i < 21; i++) {
      const old = [point(p, 2), point(p, 20)]
      const events = step(i === 0 ? ['fire'] : [])
      assert.equal(events.some(shot), i === 0, guns[id].name + ' fire timing')
      assert.equal(a.mag, 0)
      for (const [j, b] of [2, 20].entries()) {
        assert.ok(distance(old[j], point(p, b)) < .16, guns[id].name + ' jumped on tick ' + i)
      }
    }
    assert.equal(r.me.act, 2, guns[id].name + ' missed the next automatic reload')
  }
})

test('resupply releases the Meridian hand even halfway to the charging pin', async () => {
  for (const phase of [.66, .695, .735, .79, .85]) {
    const { r, p, step } = await player(23)
    const a = r.s.arms[0]
    Object.assign(a, { mag: 0, mods: 7 })
    const grip = inReceiver(p, 20)
    step(['reload'])
    while (r.me.act === 2 && r.me.act_t < phase * r.me.act_len) step()
    assert.equal(r.me.act, 2)
    // A supply pickup fills the box before Watch closes the action.
    a.mag = capacity(a)
    for (let i = 0; i < 16; i++) {
      const last = point(p, 20)
      step()
      assert.ok(distance(last, point(p, 20)) < .12, 'wrist skipped the fore-end near ' + phase)
    }
    assert.equal(r.me.act, 0)
    assert.ok(distance(grip, inReceiver(p, 20)) < .0001)
  }
})

test('a 120 Hz display fills the space between Watch ticks without moving the shot or aim deadline', async () => {
  for (const id of modern) {
    const hand = id === 24 ? 2 : 20
    for (const task of ['reload', 'inspect', 'aim']) {
      const { p, r, draw, step } = await player(id, 0, 1 / 120)
      const a = r.s.arms[0]
      a.mag--
      a.mods = QUICKDRAW | 7
      const lastTick = task === 'aim' ? [3, 4, 5, 8, 10, 6][id - 21] : 36
      let gaps = 0, steps = 0
      for (let i = 1; i <= lastTick; i++) {
        const before = point(p, hand)
        step(i === 1 || task === 'aim' ? [task] : [])
        const now = point(p, hand)
        if (task === 'aim') assert.equal(r.me.aim === 1, i === lastTick)
        const time = r.me.act_t
        p.eye[5] += p.dt
        draw()
        const mid = point(p, hand)
        assert.equal(p.me.act_t, time)
        if (distance(before, now) > .002) {
          steps++
          if (distance(now, mid) < .0001) gaps++
        }
      }
      assert.ok(steps > 1 && gaps < 3, guns[id].name + ' ' + task + ' repeated ' + gaps + '/' + steps)
      assert.ok(step(['fire']).some(shot))
      assert.equal(p.eye[2], 0)
    }
  }
})

test('inspecting, shouldering and firing leave the sleeves attached without sudden twists', async () => {
  for (const id of modern) {
    const { p, step, r } = await player(id)
    r.s.arms[0].mods = QUICKDRAW | 7
    const arms = () => [0, 18].map(b => {
      const i = b * 12, m = p.bones
      return {
        base: point(p, b, 0, 0, .52), palm: point(p, b + 2),
        angle: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(
          m[i], m[i+1], m[i+2], 0, m[i+4], m[i+5], m[i+6], 0,
          m[i+8], m[i+9], m[i+10], 0, 0, 0, 0, 1))
      }
    })
    let last = arms()
    for (let i = 0; i <= 95; i++) {
      const events = step(i === 0 ? ['inspect'] : i === 73 ? ['fire'] : i > 80 ? ['aim'] : [])
      if (i === 73) assert.ok(events.some(shot))
      const now = arms()
      now.forEach(({ angle, palm, base }, j) => {
        const name = guns[id].name + ' sleeve ' + j + ' tick ' + i
        assert.ok(angle.angleTo(last[j].angle) < 1.16, name + ' twist')
        assert.ok(distance(last[j].palm, palm) < .165, name + ' hand jumped')
        assert.ok(distance(last[j].base, base) < .18, name + ' shoulder jumped')
      })
      last = now
    }
  }
})

test('a reload at a wall leaves the tucked pose over several frames', async () => {
  for (const id of modern) {
    const { r, p, step } = await player(id)
    r.s.arms[0].mag--
    p.parts[100] = p.parts[101] = .42
    for (let i = 0; i < 22; i++) step()
    for (let i = 0; i < 12; i++) {
      const tip = Array.from(p.muzzle), hand = point(p, 20)
      step(!i ? ['reload'] : [])
      assert.equal(r.me.act, 2)
      assert.ok(distance(hand, point(p, 20)) < .11, guns[id].name + ' support palm')
      assert.ok(distance(tip, p.muzzle) < .18, guns[id].name + ' muzzle snapped forward')
    }
  }
})

test('held arm trimming preserves the jittered frame, studio and full shadow pose', async t => {
  const { scene, camera, hands } = await held(t)
  await hands.rest
  const r = yard(24), arm = hands.arms, g = arm.geometry, studio = camera.clone()
  const { position, rig } = g.attributes, index = g.index.array, raw = hands.joints.image.data
  const full = () => { assert.equal(g.drawRange.start, 0); assert.equal(g.drawRange.count, Infinity) }
  const axis = (i, bone, row) => {
    const k = 12 * bone + row
    return raw[k] * position.getX(i) + raw[k + 1] * position.getY(i) + raw[k + 2] * position.getZ(i) + raw[k + 3]
  }
  const visit = new Uint8Array(position.count)
  let omitted = 0
  for (let frame = 1; frame <= 48; frame++) {
    const body = frame % 6 === 0, events = r.tick(frame === 22 ? ['aim', 'fire'] : frame < 26 ? ['aim'] : frame === 27 ? ['reload'] : [])
    camera.position.set(6, 1.65, -13)
    camera.rotation.set(.14, frame * .047, .02)
    camera.fov = frame % 3 === 0 ? 58 : 21
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    hands.step({ state: r.s, me: r.me, dt: 1 / 60, clock: frame / 60, view: { body }, look: r.input, events, water: -3 })
    scene.updateMatrixWorld()
    const p = camera.projectionMatrix.elements
    p[9] += (frame % 2 ? .93 : -.87) / 180 // temporal jitter after the pose is set
    full()
    arm.onBeforeRender(null, scene, studio)
    full()
    arm.onAfterRender()
    if (body) { arm.onBeforeShadow(); full() }
    arm.onBeforeRender(null, scene, camera)
    if (body) full()
    const { start, count } = g.drawRange
    for (let j = 0; j < index.length; j++) {
      if (j >= start && j < start + count) continue
      const i = index[j]
      if (visit[i] === frame) continue
      visit[i] = frame
      const a = rig.getX(i), b = rig.getY(i), k = rig.getZ(i) / 255
      const y = (1 - k) * axis(i, a, 4) + k * axis(i, b, 4)
      const z = (1 - k) * axis(i, a, 8) + k * axis(i, b, 8)
      if (!((1 - p[9]) * z - p[5] * y > .01999 * Math.hypot(1 - p[9], p[5]))) assert.fail('visible point ' + i)
      omitted++
    }
    arm.onAfterRender()
    full()
  }
  assert.ok(omitted > 10000)
  assert.equal(g.index.version, 0)
})
