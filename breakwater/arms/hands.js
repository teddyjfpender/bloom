// The keeper's arms and body, and whatever he holds. Blood moves the bones
// (blood/hands/hands.blood); this keeps one mesh for each weapon, one for the
// arms and one for the body, and hands them the bones as a small picture.
import * as T from 'three'
import { createRoom, createSkin, room } from './skin.js'
import { assemble, build, keeper, kits } from './weapons.js'
export function createHands({ scene, camera, hands, foundry }) {
  const { pack, run } = hands, raw = new Float32Array(3 * 80 * 4), joints = new T.DataTexture(raw, 3, 80, T.RGBAFormat, T.FloatType), about = createRoom(scene), near = new T.Group(), visible = [], sets = new Map(), muzzle = new T.Vector3(), port = new T.Vector3(), ports = Array.from({ length: 6 }, () => new T.Vector3())
  joints.needsUpdate = true; scene.add(near); near.matrixAutoUpdate = false
  let since = 9, snapped = 9, thrown = 9, yaw = 0, pitch = 0, arms, body, lastId, lastClock, hot = 0, bloody = 0, messy = 0, wash = 0
  const mesh = (list, skin) => { const m = new T.Mesh(build(list), skin.face); m.frustumCulled = false; m.matrixAutoUpdate = false; m.customDepthMaterial = skin.shade; m.receiveShadow = true; m.visible = false; m.skin = skin; near.add(m); return m }
  const get = (form, layer) => foundry.get(form, layer)
  function make(id, refit) {
    const kit = kits[id], { table, solid, glass } = assemble(kit, get, refit, true), o = { all: [] }
    if (!solid.length) return null
    // Bracket the base mesh with the two options. All four configurations
    // now take one draw and submit only their own triangles to the GPU.
    if (kit.hardware) {
      const order = x => x.bone === 69 ? -1 : x.bone === 70 ? 1 : 0
      solid.sort((a, b) => order(a) - order(b))
      const limits = [0, 0, 0]
      for (const piece of solid) limits[order(piece) + 1] += piece.mesh.index.length
      const [box, base, collar] = limits
      o.ranges = [[box, base], [0, box + base], [box, base + collar], [0, box + base + collar]]
    }
    const add = (list, clear) => {
      if (!list.length) return
      const skin = createSkin({ joints, table, glass: clear }), m = mesh(list, skin)
      if (kit.glow) skin.own.glowHue.value.setRGB(...kit.glow)
      if (clear) m.renderOrder = 4
      o.all.push(m)
    }
    add(solid, false); add(glass, true)
    return o
  }
  // The revolver, the gaff and the hands come first; the rest follows without holding up the start.
  const ready = foundry.pack('hands').then(() => { const { table, arms: a, body: b } = keeper(get), skin = createSkin({ joints, table }); arms = mesh(a, skin); body = mesh(b, skin); for (const id of [1, 'gaff']) sets.set(id + ':0', make(id, false)) })
  const rest = ready.then(() => foundry.pack('arms')).then(async () => {
    // Prepare all base kits before their refits. Yield between meshes so the
    // first room can open while the rest of the arsenal is being assembled.
    for (const r of [0, 1]) for (const id of Object.keys(kits)) {
      const k = id + ':' + r
      if (!kits[id].parts || sets.has(k) || r && !kits[id].more) continue
      const o = make(id, !!r)
      if (o) sets.set(k, o)
      await new Promise(ok => setTimeout(ok, 12))
    }
  })
  const reveal = m => { m.visible = true; visible.push(m) }
  const show = (id, refit) => { const o = sets.get(id + ':' + (refit ? 1 : 0)) ?? sets.get(id + ':0'); if (o) for (const m of o.all) reveal(m); return o }
  function reset() {
    since = snapped = thrown = 9
    hot = bloody = messy = 0
    lastId = lastClock = undefined
    pack.parts.fill(0)
  }
  return {
    // Where the barrel ends and where a case leaves, in the world, as drawn this frame.
    muzzle, port, ports, ready, rest, sets, joints, reset,
    get arms() { return arms }, get body() { return body },
    // The world position of a bone's own point, for smoke, sparks and light.
    place(bone, v) { const o = bone * 12, p = pack.bones, { x, y, z } = v; v.set(p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3], p[o + 4] * x + p[o + 5] * y + p[o + 6] * z + p[o + 7], p[o + 8] * x + p[o + 9] * y + p[o + 10] * z + p[o + 11]); return v.applyMatrix4(near.matrixWorld) },
    step({ dt, me, state, events, look, view, water, clock, calm, bob = 1 }) {
      if (clock < lastClock) reset()
      if (lastClock === undefined) { yaw = look.yaw; pitch = look.pitch }
      // The menu can still redraw the scene and switch camera while paused.
      if (clock === lastClock) dt = 0
      since += dt; snapped += dt; thrown += dt; const slot = state.me.slot, gun = state.arms[slot]
      if (gun.id !== lastId) {
        since = snapped = 9
        hot = 0
        lastId = gun.id
      }
      lastClock = clock
      pack.parts[25] = calm ? 0 : bob
      for (const e of events) {
        if (e.tag === 2) pack.parts[24] = 1
        if (e.tag === 1 && !e.a || [6, 13, 14, 18].includes(e.tag) && e.kind !== 9 || e.tag === 9 && [2, 3, 11, 12].includes(e.kind)) { since = 0; hot = Math.min(1, hot + (gun.id === 4 ? .035 : gun.id === 11 ? .02 : .05)) } if (e.tag === 3 && e.kind === 5) snapped = 0; if (e.tag === 9 && e.kind === 5) thrown = 0
        if (e.tag >= 30 && e.tag <= 35) { const f = state.foes[e.who], d = f ? Math.hypot(f.x - me.x, f.z - me.z) : 9; if (d < 3) { bloody = Math.min(1, bloody + .10 * (1 - d / 3.4)); messy = Math.min(.8, messy + .05 * (1 - d / 3.4)) } } if (e.tag === 50) bloody = Math.min(1, bloody + .12) }
      // The rain and the sea take it off again.
      wash = me.wade > .7 ? .25 : .010; bloody = Math.max(0, bloody - dt * wash); messy = Math.max(0, messy - dt * wash); hot = Math.max(0, hot - dt * .16); room.gore.value.set(bloody, messy); for (let i = 0; i < 5; i++) room.ink.value[i] = state.me.ink[i]
      const m = pack.me; m.copy(state.me); for (const k of ['stride', 'kick_x', 'kick_y', 'dip', 'vx', 'vz']) m[k] = me[k]; m.pitch = look.pitch + me.kick_y; m.yaw = look.yaw; pack.arms[0].copy(state.arms[0]); pack.arms[1].copy(state.arms[1]); pack.cables[0].copy(state.cables[0]); pack.cables[1].copy(state.cables[1]); pack.dt = dt; pack.third = view.body ? 1 : 0; pack.water = water
      const k = Math.max(dt, .004), e = pack.eye; e[0] = Math.atan2(Math.sin(look.yaw - yaw), Math.cos(look.yaw - yaw)) / k; e[1] = (look.pitch - pitch) / k; e[2] = since; e[3] = snapped; e[4] = thrown; e[5] = clock; yaw = look.yaw; pitch = look.pitch; run(); raw.set(pack.bones.subarray ? pack.bones.subarray(0, 960) : pack.bones); joints.needsUpdate = true
      about.step({ me, state, dt, clock }); for (const o of visible) o.visible = false
      visible.length = 0
      const third = view.body, id = gun.id, hidden = state.world.over === 1 && !third
      // One set of meshes: on the camera in first person, on his feet in third.
      if (third) { near.matrix.makeRotationY(look.yaw + me.kick_x).setPosition(me.x, me.y, me.z) } else near.matrix.copy(camera.matrixWorld); near.matrixWorldNeedsUpdate = true
      if (!hidden && arms) { reveal(arms); if (third) reveal(body); const o = show(id, gun.refit), glow = id === 7 ? .25 + gun.charge * .9 + clampPour(gun.b) * 5 : id === 8 ? gun.charge * 2.2 * (.7 + .3 * Math.sin(clock * 31) * Math.sin(clock * 17)) : id === 6 ? .3 + gun.mag / 8 : id === 9 ? gun.a * 2 : id === 10 ? .6 + .3 * Math.sin(clock * 1.3) : gun.mag ? .8 : .15
        if (o?.ranges && o.mods !== gun.mods) {
          o.mods = gun.mods
          const range = o.ranges[o.mods & 3]
          o.all[0].geometry.setDrawRange(range[0], range[1])
        }
        if (o) for (const g of o.all) { const w = g.skin.own; w.focus.value = id === 16 ? state.me.aim : 0; w.glow.value = glow; w.etch.value = gun.refit ? 1.6 : 0; w.heat.value = (id === 4 || id === 11 || id === 17 || id === 20) ? Math.max(0, hot - .45) * 2.2 : 0 }
        if (pack.bones[76 * 12 + 11] || pack.bones[76 * 12]) show('gaff'); if (pack.bones[77 * 12 + 11]) show('tin'); if (pack.bones[78 * 12 + 11]) show('hook') }
      for (const o of visible) { o.castShadow = third; if (o.skin) o.skin.own.held.value = third ? 0 : 1 }
      near.updateMatrixWorld(true)
      muzzle.fromArray(pack.muzzle).applyMatrix4(near.matrixWorld)
      port.fromArray(pack.muzzle, 3).applyMatrix4(near.matrixWorld)
      for (let i = 0; i < pack.parts[60]; i++) ports[i].fromArray(pack.parts, 42 + i * 3).applyMatrix4(near.matrixWorld)
    }
  }
}
const clampPour = b => Math.min(1, Math.max(0, b || 0))
