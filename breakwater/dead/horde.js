// Draws the dead from the bones the dead module makes. Each kind is one mesh
// with every piece of its wardrobe in it, drawn once for each distance and once
// for shadows; looks.js says which pieces each body has on.
import { hall } from '../place/glow.js'
import * as T from 'three'
import { layMap } from './morgue.js'
import { bit, castings, grainOf, groups, layerNames, wears } from './castings.js'
import { ensurePack } from '../view/foundry.js'
import { lookOf } from './looks.js'
import { createSkin, WIDE } from './skin.js'
import { createTackle } from './tackle.js'
const ROWS = 72, ROW = 368, stride = WIDE * 4, names = Object.keys(groups), nearest = 3.2, middle = 7.2, band = .24
// Keep the face, hands and silhouette detailed. At a distance the separate
// shells, dangling scraps and torn cuffs are smaller than the stitches.
function indices(g, level, form, bone, layer, choice) {
  const trim = form === 211 || form === 212
  // Keep the Netter's glass floats and the net in his fist. Drop
  // the finer strands wrapped around the pack at distance.
  const twine = form === 213 && layer === 1
  if (level >= 2) {
    if (twine && bone === 1) return null
    if (form === 213 && bone === 1 && layer === 7 && g.lean?.length) return g.lean
    // The Slip's rag lies flush on the chest. Distant webbing is less
    // than a pixel across. Keep the claws and all three dorsal fins.
    if (form === 214 && (layer === 0 || layer === 7 && bone >= 12 && bone <= 15)) return null
    if ((form === 204 || form === 205) && layer === 3) return null
  }
  if (level === 3) {
    // Only the outer silhouette can cast a useful shadow. The body already
    // has arms, legs, a skull and a trunk under the layers of clothing.
    if (trim || layer === 5 || form < 213 && (layer === 3 || layer === 4 || form === 202 || form === 204 || form === 206 || choice && bone < 12)) return null
  }
  if (level === 2 && trim) return null
  const lean = g.lean?.length ? g.lean : g.index
  if (level >= 2 || level === 1 && (trim || twine || form === 206 || choice)) {
    // A few narrow limb castings lose whole sections at the coarsest level.
    return g.far?.length >= 42 ? g.far : lean
  }
  return level === 1 || trim || choice ? lean : g.index
}
// One suit: three lists of triangles over one set of points.
function sew(foundry, pieces) { // the last list, for shadows, leaves out what is small
  const parts = [], masks = [0, 0, 0, 0]; let v = 0
  for (const [form, size, bone, choice, mirror] of pieces) for (const name of Object.keys(grainOf(form, size))) { const layer = layerNames.indexOf(name), g = foundry.get(form, layer, [0, 1, 2].map(i => size[i] ?? 0)); if (!g) continue; parts.push({ g, form, bone, layer, choice: choice === null ? 0 : choice + 1, mirror }); v += g.position.length / 3 }
  const position = new Float32Array(v * 3), normal = new Int8Array(v * 4), wear = new Uint8Array(v * 2), made = new Uint8Array(v * 4), order = [[], [], [], []]; let at = 0
  for (const { g, form, bone, layer, choice, mirror } of parts) {
    const c = g.position.length / 3; position.set(g.position, at * 3); normal.set(g.normal, at * 4); wear.set(g.wear, at * 2)
    for (let j = 0; j < c; j++) { made[(at + j) * 4] = bone; made[(at + j) * 4 + 1] = layer; made[(at + j) * 4 + 2] = choice; made[(at + j) * 4 + 3] = Math.max(0, g.normal[j * 4 + 3]); if (mirror) { position[(at + j) * 3] *= -1; normal[(at + j) * 4] *= -1 } }
    order.forEach((out, n) => {
      const k = indices(g, n, form, bone, layer, choice)
      if (!k?.length) return
      masks[n] |= 1 << bone
      for (let j = 0; j < k.length; j += 3) out.push(at + k[j], at + k[j + (mirror ? 2 : 1)], at + k[j + (mirror ? 1 : 2)])
    })
    at += c
  }
  return { count: v, masks, shared: { position: new T.BufferAttribute(position, 3), normal: new T.BufferAttribute(normal, 4, true), wear: new T.BufferAttribute(wear, 2, true), made: new T.BufferAttribute(made, 4) }, order: order.map(l => new T.BufferAttribute(v < 65536 ? Uint16Array.from(l) : Uint32Array.from(l), 1)) }
}
export function createHorde({ scene, dead, foundry, deck, lens, blood = () => 'full' }) {
  const { pack, run } = dead, page = ROWS * stride, sheet = new Float32Array(2 * page), bones = new T.DataTexture(sheet, WIDE, 2 * ROWS, T.RGBAFormat, T.FloatType), rows = pack.rows, root = new T.Group(); bones.needsUpdate = true; root.name = 'dead'; scene.add(root)
  const light = { comfort: { value:false }, bloodLevel: { value: 1 }, clock: { value: 0 }, airTop: { value: new T.Color(.30, .38, .42) }, airLow: { value: new T.Color(.05, .055, .05) }, moonDir: { value: new T.Vector3(0, 1, 0) }, moonTone: { value: new T.Color(1, 1, 1) } }, { m, d } = createSkin(bones, light, lens?.motion), tackle = createTackle({ scene, light })
  // Every mesh is there from the start with a triangle nobody sees, so that all
  // the shaders are made while the game loads.
  const stub = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(9).fill(-90), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(12), 4, true)); g.setAttribute('wear', new T.BufferAttribute(new Uint8Array(6), 2, true)); g.setAttribute('made', new T.BufferAttribute(new Uint8Array(12), 4)); g.setIndex([0, 1, 2]); return g }
  const kinds = names.map(name => groups[name].map(({ on, pieces }) => ({ on, pieces, levels: Array.from({ length: 4 }, (_, level) => {
    const g = stub(), pick = new T.InstancedBufferAttribute(new Float32Array(ROWS * 2), 2); pick.setUsage(T.DynamicDrawUsage); g.setAttribute('pick', pick); g.instanceCount = 0
    // Poses live in the bone sheet. These local transforms stay at identity.
    const mesh = new T.Mesh(g, m), part = { mesh, pick, n: 0, dirty: true }
    mesh.matrixAutoUpdate = false
    mesh.userData.body = on === null; mesh.name = name + (on ?? '') + level; mesh.customDepthMaterial = d; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.visible = false
    // The last is only for shadows: the camera is told there are none of it.
    if (level === 3) { mesh.castShadow = true; mesh.onBeforeShadow = () => { g.instanceCount = part.n }; mesh.onBeforeRender = () => { g.instanceCount = 0 } } root.add(mesh); return part
  }) })))
  const ready = ensurePack(foundry, 'dead', castings).then(() => {
    const about = {}
    kinds.forEach((list, i) => {
      about[names[i]] = list.map(({ on, pieces, levels }) => {
        const s = sew(foundry, pieces)
        if (on === null && !s.order[0].count) throw Error('No body for ' + names[i])
        levels.forEach((part, level) => {
          const { mesh } = part
          part.mask = s.masks[level]
          for (const k in s.shared) mesh.geometry.setAttribute(k, s.shared[k])
          mesh.geometry.setIndex(s.order[level])
        })
        return [on, s.count, ...s.order.map(o => o.count / 3)].join('/')
      })
    })
    horde.about = about
  })
  const looks = new Map(), wounds = new Map(), eye = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere(), at = new T.Vector3()
  // A fast test at the hips usually covers the whole pose. A reaching
  // hand, the Diver's helmet, or a detached part can remain on screen
  // after the hips have gone. Test their actual joint origins then.
  function inView(o, scale) {
    ball.center.copy(at); ball.radius = 1.55 * scale
    if (eye.intersectsSphere(ball)) return true
    ball.radius = .86 * scale
    for (let j = o; j < o + 352; j += 16) {
      if (sheet[j + 15] < -.5) continue
      ball.center.set(sheet[j + 3], sheet[j + 7], sheet[j + 11])
      if (eye.intersectsSphere(ball)) return true
    }
    return false
  }
  // Which bone was hit, and where on it, so that the hole stays where it was made.
  function mark(e) {
    if (e.who > 31) return; const o = e.who * stride, rows = sheet; if (!(rows[o + 354] > 0)) return; let best = 9, bone = 0; const p = [0, 0, 0]
    for (let b = 0; b < 11; b++) { const q = o + b * 16, s = Math.hypot(rows[q], rows[q + 4], rows[q + 8]); if (!s) continue; const x = e.x - rows[q + 3], y = e.y - rows[q + 7], z = e.z - rows[q + 11], u = [0, 1, 2].map(k => (rows[q + k] * x + rows[q + 4 + k] * y + rows[q + 8 + k] * z) / (s * s)), [lo, hi, r] = b === 2 ? [.0, .26, .10] : b === 1 ? [.02, .44, .19] : b === 0 ? [-.08, .10, .15] : b < 7 ? [-.29, 0, .05] : [-.41, 0, .07], d = Math.hypot(u[0], u[1] - Math.min(hi, Math.max(lo, u[1])), u[2] - (b === 1 ? .13 * Math.min(1, Math.max(0, (u[1] - .02) * 1.7)) : b === 2 ? .055 : 0)) - r; if (d < best) { best = d; bone = b; p.splice(0, 3, ...u) } }
    const key = rows[o + 353], list = wounds.get(key) ?? wounds.set(key, []).get(key); if (list.length > 3) list.shift(); list.push({ p, bone, age: 0 })
  }
  // The map, so that whoever falls lies on stairs, blocks and slipway, and not in walls.
  let laid = false; const lay = () => { laid = deck.floors_n > 0; layMap(pack, deck) }
  let near = nearest, mid = middle, faceGuide = nearest, bodyGuide = middle, previousZoom = 1
  const offs = [], visibleRows = new Uint8Array(ROWS), distance = new Float32Array(ROWS)
  const suits = wears.map(name => kinds[names.indexOf(name)])
  // A detached limb occupies its own row. Match the vertex shader's
  // absent-bone test exactly, retaining every partially cut surface.
  // Living rows keep their normal wardrobe and pose path.
  const present = new Uint32Array(ROWS).fill(0xffffffff)
  function remaining(o) {
    let mask = 0
    for (let b = 0, q = o + 12; b < 22; b++, q += 16) {
      if (sheet[q + 3] >= -.5 || sheet[q] || sheet[q + 1] || sheet[q + 2]) mask |= 1 << b
    }
    return mask
  }
  // The bones move every frame, but the rows and LOD blends in each
  // draw often stay the same. Compare the float32 pairs WebGL sees.
  // A shorter list can reuse the prefix by changing instanceCount.
  function put(suit, level, row, fade) {
    const q = row * stride + ROW, lo = sheet[q], hi = sheet[q + 1]
    fade = Math.fround(fade)
    for (const { on, levels } of suit) {
      if (on !== null && !((on < 24 ? lo >> on : hi >> (on - 24)) & 1)) continue
      const part = levels[level]
      if (!(part.mask & present[row])) continue
      const a = part.pick.array, i = part.n++ * 2
      if (a[i] === row && a[i + 1] === fade) continue
      a[i] = row
      a[i + 1] = fade
      part.dirty = true
    }
  }
  const held = new Uint8Array(32)
  // Only send finite poses to the GPU. A bad distance at either detail
  // cutoff would otherwise keep the entire crowd invisible on later frames.
  function copyPose(i, o, to) {
    for (let k = 0; k < ROW; k++) {
      const value = rows[o + k]
      if (!Number.isFinite(value)) {
        // Bridge one missed frame for the same living actor. A recycled slot
        // or a detached part cannot safely inherit the previous skeleton.
        const prev = page + to
        if (i < 32 && !held[i] && sheet[prev + 354] > 0 &&
            sheet[prev + 352] === rows[o + 352] && sheet[prev + 353] === rows[o + 353] &&
            sheet[prev + 362] <= rows[o + 362]) {
          sheet.copyWithin(to, prev, prev + ROW)
          held[i] = 1
          return true
        }
        sheet[to + 354] = 0
        return false
      }
      sheet[to + k] = value
    }
    if (i < 32) held[i] = 0
    return true
  }
  // The velocity pass reads the previous pose at the same row. A falling
  // body or a severed limb gets a new row. Carry the last frame
  // across, using the nearest hips if two actors share a wardrobe seed.
  function inheritMotion(to, kind, seed) {
    let from = -1, nearest = 2.25
    for (let i = 0; i < 32; i++) {
      const prev = page + i * stride
      if (sheet[prev + 354] <= 0 || sheet[prev + 352] !== kind || sheet[prev + 353] !== seed ||
          !pack.foes[i].on) continue
      const lost = sheet[to + 360] & ~sheet[prev + 360] & 15
      if (!lost && pack.foes[i].state !== 8) continue
      const x = sheet[prev + 3] - sheet[to + 3], y = sheet[prev + 7] - sheet[to + 7], z = sheet[prev + 11] - sheet[to + 11]
      const d = x * x + y * y + z * z
      if (d < nearest) { nearest = d; from = prev }
    }
    if (from >= 0) sheet.copyWithin(page + to, from, from + ROW)
  }
  let sun = null; scene.traverse(o => { if (o.isDirectionalLight) sun ??= o }); 
  const horde = {
    marks: pack.marks, poses: rows, mesh: root, ready, tackle,
    reset() {
      // The private state following DeadPack owns the fallen bodies. Clear
      // it too so a restarted night cannot inherit a corpse or its wounds.
      pack.u.fill(0)
      sheet.fill(0)
      held.fill(0)
      wounds.clear()
      tackle.reset()
      for (const mesh of root.children) mesh.visible = false
      near = faceGuide = nearest; mid = bodyGuide = middle; previousZoom = 1; offs.length = 0
      lay()
    },
    step({ dt, water, foes, hits, events = hits, camera, calm, state }) {
      if (!laid) lay(); pack.foes[0].u.set(foes.u, pack.foes[0].at); pack.dt = dt; pack.water = water; pack.calm = calm ? 1 : 0; camera.position.toArray(pack.eye); pack.hits_n = Math.min(64, hits.length); let n = 0; for (const e of hits) { if (n > 63) break; const h = pack.hits[n++]; for (const k in e) h[k] = e[k]; if (e.tag === 30) mark(e) } run()
      const mode = blood()
      light.comfort.value = !!calm
      light.bloodLevel.value = mode === 'brine' ? 0 : mode === 'less' ? .25 : 1
      camera.updateMatrixWorld()
      if (!sun) scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) sun = o }); light.clock.value = (light.clock.value + dt) % 1000
      if (sun) { light.moonDir.value.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse); light.moonTone.value.copy(sun.color).multiplyScalar(sun.intensity) } light.airTop.value.copy(hall.skyLow.value).multiplyScalar(3.4); light.airLow.value.copy(hall.skyLow.value).multiplyScalar(.9)
      eye.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const zoom = 1.84 / camera.projectionMatrix.elements[5]; for (const k of kinds) for (const { levels } of k) for (const l of levels) l.n = 0
      for (const list of wounds.values()) for (const w of list) w.age += dt
      // Size the crowd from this frame. Turning into a crowd should never
      // draw a full wardrobe on every body while the distance limits catch up.
      const entering = !offs.length
      let first = Infinity, second = Infinity
      offs.length = 0
      sheet.copyWithin(page, 0, page)
      for (let i = 0; i < ROWS; i++) {
        const o = i * ROW, to = i * stride
        if (!(rows[o + 354] > 0) || !suits[rows[o + 352]]) { sheet[to + 354] = 0; continue }
        if (!copyPose(i, o, to)) continue
        const kind = sheet[to + 352], seed = sheet[to + 353], key = seed * 8 + kind
        if (i >= 32 && sheet[to + 362] === 0) inheritMotion(to, kind, seed)
        let look = looks.get(key); if (!look) looks.set(key, look = lookOf(kind, seed).data); for (let k = 0; k < 16; k++) sheet[to + ROW + k] = look[k]
        // A Plater loses his iron piece by piece.
        if (sheet[to + 360] & 32) sheet[to + ROW + 1] = look[1] & ~(3 << bit.ironR - 24)
        const list = wounds.get(seed); sheet[to + 363] = list?.length ?? 0; for (let k = 0; k < 4; k++) { const w = list?.[k], q = to + 384 + k * 4; if (w) { sheet[q] = w.p[0]; sheet[q + 1] = w.p[1]; sheet[q + 2] = w.p[2]; sheet[q + 3] = 1 + w.bone + Math.min(.95, w.age * .1 + .02) } else sheet[q + 3] = 0 }
        const suit = suits[kind], scale = sheet[to + 366]
        at.set(sheet[to + 3], sheet[to + 7], sheet[to + 11])
        const far = at.distanceTo(camera.position)
        distance[i] = far * zoom / (scale / 1.1) + (i > 31 ? 1.5 : 0)
        if (!(scale > 0) || !Number.isFinite(distance[i])) { sheet[to + 354] = 0; continue }
        if (i >= 32) present[i] = remaining(to)
        if (far < 18) put(suit, 3, i, 0)
        if (!inView(to, scale)) continue
        if (i < 32 && distance[i] < second) {
          second = Math.max(first, distance[i])
          first = Math.min(first, distance[i])
        }
        visibleRows[offs.length] = i
        offs.push(distance[i])
      }
      // Keep the usual eased detail for the two closest living faces.
      // During a scope transition the whole crowd changes apparent size in
      // a few frames. Move the centre of each blend band with the lens,
      // only towards its target, then ease the remaining physical motion.
      offs.sort((a, b) => a - b)
      const front = second < Infinity ? second : first < Infinity ? first : 0
      const stretch = zoom / previousZoom
      previousZoom = zoom
      const budget = (now, limit, count, guide) => {
        const target = Math.min(limit, (offs[count] ?? Infinity) - band)
        if (entering || !Number.isFinite(now)) return target
        if (guide !== undefined && stretch !== 1) {
          const projected = (now + band / 2) * stretch - band / 2
          now = target < now ? Math.max(target, Math.min(now, projected)) : Math.min(target, Math.max(now, projected))
        }
        const eased = now + Math.max(-dt * 8, Math.min(dt * 3, target - now))
        if (guide === undefined) return eased
        // Allow four more bodies to transition on a sudden turn. Keep the
        // full band for a close pair even if several bodies are tied.
        const cap = (offs[count + 4] ?? Infinity) - band
        return Math.max(Math.min(guide, front), Math.min(eased, cap))
      }
      faceGuide = budget(faceGuide, nearest, 2)
      bodyGuide = Math.max(faceGuide + band, budget(bodyGuide, middle, 8))
      near = budget(near, nearest, 2, faceGuide)
      mid = Math.max(near + band, budget(mid, middle, 8, bodyGuide))
      for (let j = 0; j < offs.length; j++) {
        const i = visibleRows[j], suit = suits[sheet[i * stride + 352]]
        const a = (distance[i] - near) / band, c = (distance[i] - mid) / band
        // order4 in the skin shader covers [1/32, 31/32]. A level
        // outside those limits cannot contribute even a single pixel.
        if (a <= 31 / 32) put(suit, 0, i, Math.max(0, a))
        if (a > 1 / 32 && c <= 31 / 32) put(suit, 1, i, a < 1 ? -a : Math.max(0, c))
        if (c > 1 / 32) put(suit, 2, i, c < 1 ? -c : 0)
      }
      for (const k of kinds) for (const { levels } of k) for (const part of levels) {
        const { mesh, pick, n } = part
        mesh.geometry.instanceCount = n
        mesh.visible = n > 0 && mesh.geometry.index.count > 0
        if (mesh.visible && part.dirty) {
          pick.needsUpdate = true
          part.dirty = false
        }
      }
      bones.needsUpdate = true; if (looks.size > 400) looks.clear(); if (wounds.size > 160) for (const k of [...wounds.keys()].slice(0, 80)) wounds.delete(k); tackle.step({ dt, state, hits: events })
    },
    gore: () => pack.gore.slice(0, pack.gore_n)
  }
  return horde
}
