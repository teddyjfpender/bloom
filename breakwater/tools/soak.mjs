// Long simulation and draw-list check. Run alongside drive.cjs visibility,
// which checks actual WebGL pixels across a short revival in Chromium.
//   node breakwater/tools/soak.mjs [seconds] [seed] [starting round]
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../../design/casts.js'
import { createHorde } from '../dead/horde.js'
import { morgue } from '../dead/morgue.js'
import { keyOf } from '../view/foundry.js'
import { start } from '../tests/rig.js'
import { createKeeper, turnTo } from './keeper.js'

const seconds = Number(process.argv[2] || 1400), seed = Number(process.argv[3] || 13)
assert.ok(Number.isFinite(seconds) && seconds > 0,'duration must be a positive number of seconds')
assert.ok(Number.isInteger(seed),'seed must be an integer')
const round = Number(process.argv[4] ?? 13)
assert.ok(Number.isInteger(round) && round > 0 && round <= 0xffffffff, 'starting round must be a positive 32-bit integer')
const ticks = Math.ceil(seconds * 60)
const read = file => readFileSync(new URL('../'+file,import.meta.url))
const casts = new Map(unpack(gunzipSync(read('casts/dead.bin'))).casts)
const foundry = { pack: async () => casts.size, get: (...args) => casts.get(keyOf(...args)) }
const r = start(seed), { s, deck, me, world, input } = r
const { p, run } = morgue(read('wasm/dead.wasm'),deck)
const camera = new T.PerspectiveCamera(57,16/9,.05,400)
const frustum = new T.Frustum(), view = new T.Matrix4(), point = new T.Vector3()
const horde = createHorde({ scene:new T.Scene(), dead:{pack:p,run}, foundry, deck })
await horde.ready
const bot = createKeeper({ skill:.91, buys:false, seed })
world.open = 511
r.ask(3,round)
assert.equal(world.round,round)
const foes = { u:s.u.subarray(s.at.foes,s.at.things) }
let poses = 0, inView = 0, peak = 0, tick = 0
let stalled = 0, swings = 0
for (; tick < ticks && !world.over; tick++) {
  // Keep this one session alive so death, revival and slot reuse accumulate.
  me.hp = me.hp_max
  s.arms[0].reserve = 150
  if (tick % 240 === 0 && me.act === 0) Object.assign(s.arms[0],{id:20, mag:45, mods:3})
  const k = bot.think(s,1/60)
  input.yaw = turnTo(input.yaw,k.yaw,.08)
  input.pitch += Math.max(-.05,Math.min(.05,k.pitch-input.pitch))
  const [x,z] = k.move, c = Math.cos(input.yaw), sn = Math.sin(input.yaw)
  // With health restored the bot can spend hours tracking the same
  // head just above the hitbox in a crowd. Try one hook swing after
  // four idle seconds. Use a fresh input list, as the bot reuses its set.
  const keys = [...k.keys]
  stalled = me.act === 0 && me.target < 2 && k.target?.d < 4 ? stalled + 1 : 0
  if (stalled >= 240) { keys.push('gaff'); swings++; stalled = 0 }
  const events = r.tick(keys,[x*c-z*sn,-x*sn-z*c])
  if (world.spare[1]) r.ask(1,0)
  camera.position.set(me.x,me.y+me.eye,me.z)
  camera.rotation.set(input.pitch,input.yaw,0,'YXZ')
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  horde.step({ dt:1/60, camera, foes, hits:events.filter(e => e.tag>=30 && e.tag<=32), events, water:world.water, state:s })

  let drawn = 0, shadows = 0
  for (const mesh of horde.mesh.children) {
    if (!mesh.visible || !mesh.userData.body) continue
    if (mesh.castShadow) mesh.onBeforeShadow()
    const g = mesh.geometry
    for (let j=0; j<g.instanceCount; j++) {
      const slot = g.attributes.pick.getX(j)
      if (slot>=s.foes.length) continue // bodies and detached parts have their own slots
      if (mesh.castShadow) shadows |= 1 << slot
      else drawn |= 1 << slot
    }
    if (mesh.castShadow) mesh.onBeforeRender()
  }
  peak = Math.max(peak,world.alive)
  for (let i=0; i<s.foes.length; i++) {
    const f = s.foes[i]
    if (!f.on || f.state===8) continue
    poses++
    const row = i*368
    assert.ok(p.rows[row+354]>0 && p.rows[row+352]===f.kind,`wrong pose at tick ${tick}, slot ${i}`)
    // A Buoy can float well above the ground point of its simulation body.
    // Count a body once if any attached joint is inside the actual frustum.
    let inside = false
    for (let j=row; j<row+22*16; j+=16) {
      if (p.rows[j+15]<-.5) continue
      point.set(p.rows[j+3],p.rows[j+7],p.rows[j+11])
      assert.ok(Number.isFinite(point.x+point.y+point.z),`invalid pose at tick ${tick}, slot ${i}`)
      if (!inside && frustum.containsPoint(point)) inside = true
    }
    if (!inside) continue
    inView++
    assert.ok(drawn & (1<<i),`${shadows & (1<<i) ? 'shadow only' : 'missing'} at tick ${tick}, slot ${i}, kind ${f.kind}`)
  }
}
console.log({ seed, tick, round:world.round, kills:me.kills, peak, poses, inView, swings })
assert.equal(tick,ticks,'the round ended before the requested duration')
assert.ok(inView>0,'no live bodies reached the camera')
