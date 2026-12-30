import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../../design/casts.js'
import { load, rooms } from '../abi.js'
import { createGore } from '../arms/gore.js'
import { createSparks } from '../arms/sparks.js'
import { guns } from '../data/guns.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url))

test('each modern shot ejects one case from the action and respects comfort mode', async () => {
  const casts = new Map(unpack(gunzipSync(read('casts/arms.bin'))).casts)
  const foundry = { pack: async () => casts.size, get: (form, layer) => casts.get([form,layer,0,0,0].join(':')) }
  const e = await load(new WebAssembly.Module(read('wasm/spray.wasm'))), [pack] = rooms(e, ['SprayPack'])
  const scene = new T.Scene(), camera = new T.PerspectiveCamera()
  const cases = []
  const run = () => {
    if (!pack.task) for (const r of pack.gore.slice(0, pack.gore_n)) if (r.kind === 6) {
      cases.push({ x: r.x, z: r.z, nx: r.nx, ny: r.ny, nz: r.nz, amount: r.amount })
    }
    e.spray(pack.ptr)
  }
  const gore = createGore({ scene, spray: { pack, run } })
  const me = { slot: 0, aim: 1, vx: 0, vz: 0 }
  const state = { me, arms: [], things: [], cables: [], foes: [], world: { water: -3, wind_x: 0, wind_z: 0 } }
  const muzzle = new T.Vector3(0, 1.55, -.5), port = new T.Vector3(.05, 1.5, -.21)
  const lamps = [], flares = { muzzle: (x,y,z,light) => lamps.push(light) }
  let calm = false, clock = 0
  const fx = createSparks({ scene, camera, flares, foundry, calm: () => calm })
  await fx.gear.ready
  const star = scene.children.find(m => m.material?.uniforms?.points && m.material.uniforms.turn)
  for (const id of [21, 22, 23, 24, 25, 26]) for (const reduced of [false, true]) {
    calm = reduced
    lamps.length = 0
    state.arms[0] = { id, mag: 0, mods: reduced ? 2 : 0 }
    const shot = Array.from({ length: guns[id].pellets }, (_, a) => ({ tag: 1, kind: id, a, nx: 0, ny: 1.55, nz: -21 }))
    const label = guns[id].name + ' comfort ' + calm
    gore.clear()
    cases.length = 0
    for (let i = 0; i < 8; i++) {
      const dt = 1 / 30, events = i ? [] : shot
      clock += dt
      fx.step({ events, dt, port, muzzle, state, me, clock, look: { yaw: 0, pitch: 0 }, view: {} })
      if (!i) {
        assert.equal(star.visible, !calm, label)
        assert.ok(star.material.depthTest, label + ' flash must sit behind the sight')
      }
      if (calm) assert.equal(fx.gear.lines.visible, false, label)
      gore.step({ dt, state, events, gore: [], camera, calm })
    }
    assert.equal(cases.length, 1, label)
    const [r] = cases
    assert.ok(Math.abs(r.x - port.x) < .00001 && Math.abs(r.z - port.z) < .00001, label)
    if (id === 23) assert.ok(r.nz < 0, label)
    assert.equal(r.amount, [3, 3, 5, 1, 4, 2][id - 21], label)
    assert.equal(lamps.length, calm ? 0 : 1, label)
    if (!calm && id === 22) assert.ok(lamps[0] < 5, label)
    assert.equal(star.visible, false, label)
  }

  // The barrel tip can pass the camera's hit on a wall. Keep the
  // extraction stroke, but don't send light or a line back at the eye.
  calm = false
  lamps.length = cases.length = 0
  state.arms[0] = { id: 23, mag: 2, mods: 0 }
  const blocked = [{ tag: 1, kind: 23, a: 0, nx: 0, ny: 1.55, nz: -.31 }]
  const line = []
  fx.gear.line = (...args) => line.push(args)
  const dt = 1 / 120
  for (let i = 0; i < 6; i++) {
    const events = i ? [] : blocked
    // Roll the port after release but before the case comes free.
    if (i === 1) {
      port.axes = new T.Matrix3().set(-1,0,0, 0,-1,0, 0,0,1)
      port.x += .12
      me.vy = -.5
    }
    clock += dt
    fx.step({ events, dt, port, muzzle, state, me, clock, look: { yaw: 0, pitch: 0 }, view: {} })
    assert.equal(star.visible, false)
    gore.step({ dt, state, events, gore: [], camera, calm })
  }
  assert.equal(lamps.length, 0)
  assert.equal(line.length, 0)
  assert.equal(cases.length, 1)
  assert.ok(Math.abs(cases[0].x - port.x) < .00001)
  assert.ok(cases[0].nx < -1.4 && cases[0].ny < -2.1 && cases[0].nz < 0)
})
