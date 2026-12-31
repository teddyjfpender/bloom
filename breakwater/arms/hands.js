// The keeper's arms and body, and whatever he holds. Blood moves the bones
// (blood/hands/hands.blood); this keeps one mesh for each weapon, one for the
// arms and one for the body, and hands them the bones as a small picture.
import * as T from 'three'
import { ensurePack } from '../view/foundry.js'
import { castings } from '../arms/castings.js'
import { createRoom, createSkin, room } from './skin.js'
import { assemble, build, fittings, handContacts, keeper, kits } from './weapons.js'
import { blocks, edges } from '../data/map.js'
import { panes } from '../place/kit.js'

// Short feelers for the carried weapon. Build each 4 m cell's list once,
// including surfaces in neighbouring rooms within reach of either hand.
// Door and shutter states are read fresh even when the player stands still.
const reach = 1.55, margin = reach + .55, cells = new Map(), cell = n => Math.floor(n / 4)
for (const shape of [...edges, ...blocks]) {
  const [x0, z0, x1, z1] = shape.box
  const part = {
    x0, z0, x1, z1, bottom: shape.base - (shape.floor === undefined ? 0 : .5), top: shape.top,
    bit: shape.door ? 1 << (shape.door - 1) : 0, round: shape.round, windows: panes.filter(p => p.e === shape)
  }
  for (let i = cell(x0 - margin); i <= cell(x1 + margin); i++) for (let j = cell(z0 - margin); j <= cell(z1 + margin); j++) {
    const key = i + 64 * j
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(part)
  }
}
function distance(list, open, boards, x, y, z, dx, dy, dz) {
  let best = reach
  solids: for (let k = 0; k < list.length; k++) {
    const b = list[k]
    if (open & b.bit) continue
    // Clip the short segment against all three slabs. Zero-width walls
    // work from either side, including when the player crosses a jamb.
    let from = 0, to = best
    if (Math.abs(dy) < 1e-8) {
      if (y < b.bottom || y > b.top) continue
    } else {
      from = Math.max(from, ((dy > 0 ? b.bottom : b.top) - y) / dy)
      to = Math.min(to, ((dy > 0 ? b.top : b.bottom) - y) / dy)
      if (from > to) continue
    }
    if (b.round) {
      const rx = x - (b.x0 + b.x1) / 2, rz = z - (b.z0 + b.z1) / 2, r = (b.x1 - b.x0) / 2
      const a = dx * dx + dz * dz, dot = rx * dx + rz * dz, gap = rx * rx + rz * rz - r * r
      const disc = dot * dot - a * gap
      if (disc < 0) continue
      const root = Math.sqrt(disc)
      from = Math.max(from, (-dot - root) / a)
      to = Math.min(to, (-dot + root) / a)
    } else {
      if (Math.abs(dx) < 1e-8) {
        if (x < b.x0 || x > b.x1) continue
      } else {
        from = Math.max(from, ((dx > 0 ? b.x0 : b.x1) - x) / dx)
        to = Math.min(to, ((dx > 0 ? b.x1 : b.x0) - x) / dx)
      }
      if (Math.abs(dz) < 1e-8) {
        if (z < b.z0 || z > b.z1) continue
      } else {
        from = Math.max(from, ((dz > 0 ? b.z0 : b.z1) - z) / dz)
        to = Math.min(to, ((dz > 0 ? b.z1 : b.z0) - z) / dz)
      }
    }
    if (from > to) continue
    for (let i = 0; i < b.windows.length; i++) {
      const w = b.windows[i], h = y + dy * from - w.h, boardsHere = boards >>> (3 * w.n) & 7
      const offset = w.e.nx ? z + dz * from - w.z : x + dx * from - w.x
      if (Math.abs(offset) < .62 && h > .75 + .272 * boardsHere && h < 2.1) continue solids
    }
    best = from
  }
  return Math.max(.001, best) // zero means no measurement to the pose solver
}
// A Hand drops its head well in front of its root during a lunge.
// Judge that reach in camera space. Keep this separate from hard
// barriers so a close target never triggers the sideways wall fold.
function closeTarget(me, foes, c, s, slope, until = 2.55) {
  let best = 0
  for (let i = 0; i < foes.length; i++) {
    const foe = foes[i]
    if (!foe.on || !foe.state || foe.state === 8 || foe.hp <= 0) continue
    const x = foe.x - me.x, z = foe.z - me.z
    const front = -x * s - z * c
    if (front < .13 || front > until) continue
    const side = Math.abs(x * c - z * s - .07)
    if (side > .63) continue
    const target = foe.y + (foe.state === 6 ? .4 : 1.42)
    const high = Math.abs(me.y + me.eye - me.dip + slope * front - target)
    best = Math.max(best, Math.min(1, (2.55 - front) / 1.06, (.63 - side) / .36, (.95 - high) / .42))
    if (best === 1) break
  }
  return best
}
export function probeClearance(parts, me, world, yaw, pitch, foes) {
  const x = me.x, z = me.z, list = cells.get(cell(x) + 64 * cell(z))
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const tilt = Math.max(-1.54, Math.min(1.54, pitch))
  parts[106] = reach
  if (!list) {
    parts[100] = parts[101] = reach
    parts[158] = foes ? closeTarget(me, foes, c, s, Math.tan(tilt)) : 0
    return
  }
  const open = world.open & ~world.shut, boards = world.boards
  const f = Math.cos(tilt), dx = -s * f, dy = Math.sin(tilt), dz = -c * f
  const hip = 1 - me.aim, side = .13 * hip, y = me.y + me.eye - me.dip - .06 - .13 * hip
  parts[100] = distance(list, open, boards, x + c * side, y, z - s * side, dx, dy, dz)
  parts[101] = distance(list, open, boards, x - c * .04, y - .07, z + s * .04, dx, dy, dz)
  // A target beyond a closed door must not move the stock.
  const barrier = Math.max(parts[100], parts[101])
  parts[158] = foes ? closeTarget(me, foes, c, s, dy / f, barrier < reach - .001 ? barrier * f : 2.55) : 0
  // One short look ahead of the leading hand while strafing. This
  // anticipates an edge without changing either measured clearance.
  const lateral = me.vx * c - me.vz * s
  if (hip > .01 && Math.abs(lateral) > .45 && parts[100] > 1.45 && parts[101] > 1.45) {
    const shift = lateral > 0 ? side + Math.min(.4, lateral * .074) : -.04 + Math.max(-.4, lateral * .074)
    parts[106] = distance(list, open, boards, x + c * shift, lateral > 0 ? y : y - .07, z - s * shift, dx, dy, dz)
  }
}

// The arms share one draw. Trim only whole pieces at its ends when
// every point is below the frame. Each weighted point lies between
// its two transformed bone boxes, including at the wrist and thumb.
function frameArms(mesh, pieces, camera, joints) {
  const g = mesh.geometry, { position, rig } = g.attributes, point = new T.Vector3()
  let vertex = 0, end = 0
  const sections = pieces.map(({ mesh }) => {
    const boxes = [], start = end
    end += mesh.index.length
    for (const stop = vertex + mesh.position.length / 3; vertex < stop; vertex++) {
      point.fromBufferAttribute(position, vertex)
      const influences = rig.getZ(vertex) ? 2 : 1
      for (let j = 0; j < influences; j++) {
        const bone = rig.array[vertex * 4 + j]
        const box = boxes[bone] ??= { offset: bone * 12, bounds: new T.Box3() }
        box.bounds.expandByPoint(point)
      }
    }
    return { start, end, boxes: boxes.filter(Boolean) }
  })
  if (vertex !== position.count || end !== g.index.count) return
  const bottom = new T.Plane()
  function below({ boxes }) {
    const { x, y, z } = bottom.normal
    for (let k = 0; k < boxes.length; k++) {
      const { offset: i, bounds: { min, max } } = boxes[k]
      const a = x * joints[i] + y * joints[i + 4] + z * joints[i + 8]
      const b = x * joints[i + 1] + y * joints[i + 5] + z * joints[i + 9]
      const c = x * joints[i + 2] + y * joints[i + 6] + z * joints[i + 10]
      const d = x * joints[i + 3] + y * joints[i + 7] + z * joints[i + 11] + bottom.constant
      const gap = d + a * (a < 0 ? max.x : min.x) + b * (b < 0 ? max.y : min.y) + c * (c < 0 ? max.z : min.z)
      if (!(gap > .02)) return false
    }
    return true
  }
  mesh.onBeforeRender = (renderer, scene, eye) => {
    if (!eye || eye !== camera || mesh.castShadow || !mesh.matrixWorld.equals(eye.matrixWorld)) return
    // Read the actual jittered projection, with a further 2 cm to spare.
    const p = eye.projectionMatrix.elements
    bottom.setComponents(-p[1] - p[3], -p[5] - p[7], -p[9] - p[11], -p[13] - p[15]).normalize()
    let lo = 0, hi = sections.length - 1
    while (lo <= hi && below(sections[lo])) lo++
    while (lo < hi && below(sections[hi])) hi--
    if (lo > hi) g.setDrawRange(0, 0)
    else g.setDrawRange(sections[lo].start, sections[hi].end - sections[lo].start)
  }
  mesh.onAfterRender = mesh.onBeforeShadow = () => g.setDrawRange(0, Infinity)
}


// Accumulate barrel heat per shot. A sustained belt or shotgun burst
// heats the muzzle visibly, while a single shot stays below the threshold.
const heatPerShot = { 4: .035, 11: .02, 17: .05, 20: .05, 22: .03, 23: .055, 25: .047, 26: .092 }

// First-person joints are already in camera space. Project the gun root
// and both wrists, before temporal jitter. At rest we can accumulate fine
// detail. As the weapon crosses a pixel we need the new pose sooner.
export function trackGrip() {
  const previous = new Float32Array(6)
  let primed = false, weight = 0
  return (bones, scale) => {
    if (!bones || !(scale > 0)) {
      primed = false
      return weight = 0
    }
    let motion = 0
    for (let i = 0; i < 3; i++) {
      const at = (i === 0 ? 56 : i === 1 ? 2 : 20) * 12
      const lens = scale / Math.max(.07, -bones[at + 11])
      const x = bones[at + 3] * lens, y = bones[at + 7] * lens
      if (!Number.isFinite(x + y)) {
        primed = false
        return weight = 0
      }
      const dx = x - previous[i * 2], dy = y - previous[i * 2 + 1]
      motion += Math.min(4, Math.sqrt(dx * dx + dy * dy)) * (i ? .25 : .5)
      previous[i * 2] = x
      previous[i * 2 + 1] = y
    }
    // Retain a little of the response as the catch seats or the hand
    // stops, so the last moving edge clears in the next two frames.
    weight = primed ? Math.min(1, Math.max(weight * .45, (motion - .16) / .94)) : 0
    primed = true
    return weight
  }
}

export function createHands({ scene, camera, hands, foundry, blood = () => 'full', separateRefits = false }) {
  const { pack, run } = hands, raw = new Float32Array(3 * 80 * 4), joints = new T.DataTexture(raw, 3, 80, T.RGBAFormat, T.FloatType), about = createRoom(scene), near = new T.Group(), visible = [], sets = new Map(), muzzle = new T.Vector3(), port = new T.Vector3(), ports = Array.from({ length: 6 }, () => new T.Vector3())
  joints.needsUpdate = true; scene.add(near); near.matrixAutoUpdate = false
  let since = 9, snapped = 9, thrown = 9, yaw = 0, pitch = 0, arms, body, lastId, lastClock, hot = 0, bloody = 0, messy = 0, wash = 0
  const mesh = (list, skin) => { const m = new T.Mesh(build(list), skin.face); m.frustumCulled = false; m.matrixAutoUpdate = false; m.customDepthMaterial = skin.shade; m.receiveShadow = true; m.visible = false; m.skin = skin; near.add(m); return m }
  const get = (form, layer) => foundry.get(form, layer)
  function make(id, refit, share = false) {
    const kit = kits[id], stock = share && kit.more ? assemble(kit, get, false) : null
    const { table, solid, glass } = assemble(kit, get, refit || !!stock, true), o = { all: [] }
    if (!solid.length) return null
    // Share one opaque draw across variants. A different optic would need
    // an independent glass draw, so keep such kits separate.
    if (stock && stock.glass.length !== glass.length) return make(id, false)
    const add = (list, clear) => {
      if (!list.length) return
      const skin = createSkin({ joints, table, glass: clear }), m = mesh(list, skin)
      if (kit.glow) skin.own.glowHue.value.setRGB(...kit.glow)
      if (clear) m.renderOrder = 4
      o.all.push(m)
    }
    add(solid, false); add(glass, true)
    if (stock) {
      const prefix = stock.solid.reduce((n, part) => n + part.mesh.index.length, 0)
      o.fit = fittings(o.all[0].geometry, solid, prefix)
      o.shared = true
    } else if (kit.hardware) o.fit = fittings(o.all[0].geometry, solid)
    return o
  }
  // The revolver, the gaff and the hands come first; the rest follows without holding up the start.
  const ready = ensurePack(foundry, 'hands', castings).then(() => {
    const { table, arms: a, body: b } = keeper(get), skin = createSkin({ joints, table })
    arms = mesh(a, skin); body = mesh(b, skin)
    frameArms(arms, a, camera, raw)
    for (const id of [1, 'gaff']) sets.set(id + ':0', make(id, false))
  })
  const rest = ready.then(() => ensurePack(foundry, 'arms', castings)).then(async () => {
    // Share the background kits only. The already playable revolver keeps
    // its 16-bit base mesh. Yield between builds while the first room opens.
    for (const r of [0, 1]) for (const id of Object.keys(kits)) {
      const k = id + ':' + r
      if (!kits[id].parts || sets.has(k) || r && !kits[id].more) continue
      const o = make(id, !!r, !r && !separateRefits)
      if (o) sets.set(k, o)
      if (o?.shared) sets.set(id + ':1', o)
      await new Promise(ok => setTimeout(ok, 12))
    }
  })
  // The flash and the departing case need the actual receiver axes,
  // including camera pitch, cant, recoil and the over-shoulder view.
  // Keep a shared rotation on these two live attachment points.
  const local = new T.Matrix3(), axes = new T.Matrix3()
  const lineHook = new T.Vector3()
  const reveal = m => { m.visible = true; visible.push(m) }
  const show = (id, refit) => { const o = sets.get(id + ':' + (refit ? 1 : 0)) ?? sets.get(id + ':0'); if (o) for (const m of o.all) reveal(m); return o }
  const track = trackGrip()
  let motion = 0
  function reset() {
    motion = track(null)
    since = snapped = thrown = 9
    hot = bloody = messy = 0
    lastId = lastClock = undefined
    pack.parts.fill(0)
  }
  return {
    // Where the barrel ends and where a case leaves, in the world, as drawn this frame.
    muzzle, port, ports, ready, rest, sets, joints, reset,
    get motion() { return motion },
    get lineHook() { return pack.bones[78 * 12 + 11] ? this.place(78, lineHook.set(0, 0, 0)) : null },
    get arms() { return arms }, get body() { return body },
    // The world position of a bone's own point, for smoke, sparks and light.
    place(bone, v) { const o = bone * 12, p = pack.bones, { x, y, z } = v; v.set(p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3], p[o + 4] * x + p[o + 5] * y + p[o + 6] * z + p[o + 7], p[o + 8] * x + p[o + 9] * y + p[o + 10] * z + p[o + 11]); return v.applyMatrix4(near.matrixWorld) },
    step({ dt, me, state, events, look, view, water, clock, calm, bob = 1, height = 0 }) {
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
        // A rescue-line miss also uses tag 2 / kind 23. Throwing the
        // belt line (18) and a distant Fathom detonation (14) do not
        // operate the trigger or heat the currently equipped barrel.
        if (e.tag === 2 && e.kind === gun.id && (e.kind !== 23 || !gun.mag)) pack.parts[24] = 1
        if (e.tag === 1 && !e.a || e.tag === 6 && e.kind !== 9 || e.tag === 13 ||
            e.tag === 9 && (e.kind === 2 || e.kind === 3 || e.kind === 11 || e.kind === 12)) {
          since = 0
          hot = Math.min(1, hot + (heatPerShot[gun.id] ?? 0))
        }
        if (e.tag === 3 && e.kind === 5) snapped = 0
        if (e.tag === 9 && e.kind === 5) thrown = 0
        if (e.tag >= 30 && e.tag <= 35) { const f = state.foes[e.who], d = f ? Math.hypot(f.x - me.x, f.z - me.z) : 9; if (d < 3) { bloody = Math.min(1, bloody + .10 * (1 - d / 3.4)); messy = Math.min(.8, messy + .05 * (1 - d / 3.4)) } } if (e.tag === 50) bloody = Math.min(1, bloody + .12) }
      // The rain and the sea take it off again.
      wash = me.wade > .7 ? .25 : .010; bloody = Math.max(0, bloody - dt * wash); messy = Math.max(0, messy - dt * wash); hot = Math.max(0, hot - dt * .16)
      const level = blood(), stains = level === 'brine' ? 0 : level === 'less' ? .23 : .65; room.gore.value.set(bloody * stains, messy * stains); for (let i = 0; i < 5; i++) room.ink.value[i] = state.me.ink[i]
      const m = pack.me; m.copy(state.me); for (const k of ['x', 'z', 'stride', 'kick_x', 'kick_y', 'dip', 'vx', 'vz']) m[k] = me[k]; m.pitch = look.pitch + me.kick_y; m.yaw = look.yaw + me.kick_x; pack.arms[0].copy(state.arms[0]); pack.arms[1].copy(state.arms[1])
      // Hands only use the keeper's cable. Its 32 anchors stay with
      // the rope renderer, and the Diver's hose belongs to the horde.
      const cable = state.cables[0], line = pack.cables[0]
      line.on = cable.on
      if (line.on) { line.kind = cable.kind; line.state = cable.state; line.tension = cable.tension }
      pack.dt = dt; pack.third = view.body ? 1 : 0; pack.water = water
      probeClearance(pack.parts, me, state.world, look.yaw + me.kick_x, m.pitch, !view.body && gun.id >= 21 && gun.id <= 26 ? state.foes : null)
      const k = Math.max(dt, .004), e = pack.eye; e[0] = Math.atan2(Math.sin(look.yaw - yaw), Math.cos(look.yaw - yaw)) / k; e[1] = (look.pitch - pitch) / k; e[2] = since; e[3] = snapped; e[4] = thrown; e[5] = clock; yaw = look.yaw; pitch = look.pitch; run(); raw.set(pack.bones.subarray ? pack.bones.subarray(0, 960) : pack.bones); joints.needsUpdate = true
      about.step({ me, state, dt, clock }); for (const o of visible) o.visible = false
      handContacts(raw, room.contacts.value)
      visible.length = 0
      const third = view.body, id = gun.id, hidden = state.world.over === 1 && !third
      motion = track(third || hidden ? null : raw, height * camera.projectionMatrix.elements[5] * .5)
      // One set of meshes: on the camera in first person, on his feet in third.
      if (third) { near.matrix.makeRotationY(look.yaw + me.kick_x).setPosition(me.x, me.y, me.z) } else near.matrix.copy(camera.matrixWorld); near.matrixWorldNeedsUpdate = true
      if (!hidden && arms) { reveal(arms); if (third) reveal(body); const o = show(id, gun.refit), glow = id === 7 ? .25 + gun.charge * .9 + clampPour(gun.b) * 5 : id === 8 ? gun.charge * 2.2 * (.7 + .3 * Math.sin(clock * 31) * Math.sin(clock * 17)) : id === 6 ? .3 + gun.mag / 8 : id === 9 ? gun.a * 2 : id === 10 ? .6 + .3 * Math.sin(clock * 1.3) : gun.mag ? .8 : .15
        o?.fit?.(gun.mods, !!gun.refit)
        arms.skin.own.fitted.value = gun.mods
        if (o) for (const g of o.all) {
          const w = g.skin.own
          w.fitted.value = gun.mods
          w.focus.value = id === 16 || id >= 21 && id <= 26 ? state.me.aim : 0
          w.glow.value = glow
          w.etch.value = gun.refit ? 1.6 : 0
          w.heat.value = Math.max(0, hot - .45) * 2.2
        }
        if (pack.bones[76 * 12 + 11] || pack.bones[76 * 12]) show('gaff'); if (pack.bones[77 * 12 + 11]) show('tin'); if (pack.bones[78 * 12 + 11]) show('hook') }
      for (const o of visible) { o.castShadow = third; if (o.skin) o.skin.own.held.value = third ? 0 : 1 }
      // Project world north (-Z) onto the wrist compass, including roll
      // and pitch. Keep the last heading when the dial stands on edge.
      const a = near.matrix.elements, b = 79 * 12
      const nx = -(a[2] * raw[b] + a[6] * raw[b + 4] + a[10] * raw[b + 8])
      const nz = -(a[2] * raw[b + 2] + a[6] * raw[b + 6] + a[10] * raw[b + 10])
      if (nx * nx + nz * nz > .0001) room.north.value.set(nx, nz).normalize()
      near.updateMatrixWorld(true)
      muzzle.fromArray(pack.muzzle).applyMatrix4(near.matrixWorld)
      port.fromArray(pack.muzzle, 3).applyMatrix4(near.matrixWorld)
      if (id >= 21 && id <= 26) {
        const j = 56 * 12
        local.set(raw[j], raw[j+1], raw[j+2], raw[j+4], raw[j+5], raw[j+6], raw[j+8], raw[j+9], raw[j+10])
        axes.setFromMatrix4(near.matrixWorld).multiply(local)
        muzzle.axes = port.axes = axes
      } else muzzle.axes = port.axes = null
      for (let i = 0; i < pack.parts[60]; i++) ports[i].fromArray(pack.parts, 42 + i * 3).applyMatrix4(near.matrixWorld)
    }
  }
}
const clampPour = b => Math.min(1, Math.max(0, b || 0))
