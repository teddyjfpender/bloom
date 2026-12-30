// The player's arms, what they hold, and in third person the body. BLOCKOUT:
// boxes on the bones that the hands module makes.
import * as T from 'three'
import { inHand } from '../view/lens.js'
import { gaff, models, round } from './weapons.js'
const sleeve = 0x2f3b3f, skin = 0xb08d74, coat = 0x39474a, boot = 0x1f2324
const arm = [[0, 0, .15, 0, .10, .32, .10, sleeve], [1, 0, .15, 0, .085, .30, .085, sleeve], [2, 0, .05, 0, .075, .11, .06, skin], [3, 0, .15, 0, .10, .32, .10, sleeve], [4, 0, .15, 0, .085, .30, .085, sleeve], [5, 0, .05, 0, .075, .11, .06, skin]]
const body = [[24, 0, .11, 0, .32, .24, .22, coat], [25, 0, .21, 0, .42, .44, .26, coat], [26, 0, .13, 0, .20, .27, .23, skin], [26, 0, .22, 0, .25, .10, .29, 0x4e4632], ...[27, 30].flatMap(b => [[b, 0, .22, 0, .17, .46, .18, coat], [b + 1, 0, .22, 0, .13, .46, .14, boot], [b + 2, 0, .11, 0, .11, .26, .10, boot]])]
export function createHands({ scene, camera, hands }) {
  const { pack, run } = hands, most = 48, box = new T.BoxGeometry(1, 1, 1), near = new T.InstancedMesh(box, inHand(new T.MeshStandardMaterial({ roughness: .6 })), most), far = new T.InstancedMesh(box, new T.MeshStandardMaterial({ roughness: .75 }), most), a = new T.Matrix4(), b = new T.Matrix4(), c = new T.Color(), root = new T.Group()
  for (const m of [near, far]) { m.setColorAt(0, c); m.frustumCulled = false; m.count = 0 } far.castShadow = true; near.receiveShadow = false; root.add(far); scene.add(root, near); near.matrixAutoUpdate = false
  let since = 9, yaw = 0, pitch = 0; const muzzle = new T.Vector3()
  return {
    // Where the barrel ends, in the world, as drawn this frame.
    muzzle,
    step({ dt, me, state, events, look, view, water, clock }) {
      since += dt; for (const e of events) if (e.tag === 1 && !e.a) since = 0
      pack.me.copy(state.me); for (const k of ['stride', 'kick_x', 'kick_y', 'aim', 'dip', 'vx', 'vz']) pack.me[k] = me[k]; pack.me.pitch = look.pitch + me.kick_y; pack.me.yaw = look.yaw; pack.arms[0].copy(state.arms[0]); pack.arms[1].copy(state.arms[1]); pack.dt = dt; pack.third = view.body ? 1 : 0; pack.water = water
      const k = Math.max(dt, .004); pack.eye[0] = Math.atan2(Math.sin(look.yaw - yaw), Math.cos(look.yaw - yaw)) / k; pack.eye[1] = (look.pitch - pitch) / k; pack.eye[2] = since; pack.eye[5] = clock; yaw = look.yaw; pitch = look.pitch; run()
      const mesh = view.body ? far : near, idle = view.body ? near : far; idle.count = 0; let n = 0; const p = pack.bones, id = state.arms[state.me.slot].id, busy = state.me.act === 4
      const put = ([bone, x, y, z, w, h, d, hue]) => { const o = bone * 16; if (!p[o] && !p[o + 1] && !p[o + 2]) return; a.set(p[o], p[o + 1], p[o + 2], p[o + 3], p[o + 4], p[o + 5], p[o + 6], p[o + 7], p[o + 8], p[o + 9], p[o + 10], p[o + 11], 0, 0, 0, 1); b.makeScale(w, h, d).setPosition(x, y, z); a.multiply(b); mesh.setMatrixAt(n, a); mesh.setColorAt(n++, c.set(hue)) }
      if (state.world.over !== 1 || view.body) { arm.forEach(put); (models[id] ?? []).forEach(put); if (busy) gaff.forEach(put); if (state.me.act === 2 && round[id]) put(round[id]); if (view.body) body.forEach(put) }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
      if (view.body) { root.position.set(me.x, me.y, me.z); root.rotation.y = look.yaw; root.updateMatrixWorld(); muzzle.set(pack.muzzle[0], pack.muzzle[1], pack.muzzle[2]).applyMatrix4(root.matrixWorld) } else { near.matrix.copy(camera.matrixWorld); near.matrixWorldNeedsUpdate = true; muzzle.set(pack.muzzle[0], pack.muzzle[1], pack.muzzle[2]).applyMatrix4(camera.matrixWorld) }
    }
  }
}
