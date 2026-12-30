// The station, drawn. Everything sculpted is laid out by kit.js and drawn as one
// batch for each pack, near pieces in full and far ones from a coarser copy; the
// ground is land.js. What moves (doors, boards, wheels, the lamp's head) is a
// batch of its own. createWorld(ctx) gives { root, ready, step(frame), hear(events) }.
import * as T from 'three'
import { edges, floors, heightAt } from '../data/map.js'
import { layout, moving, panes, pieces } from './kit.js'
import { nameOf, packs } from './castings.js'
import { floorMesh, groundMaterial, rockMesh } from './land.js'
import { layGrain, sculpted } from './surface.js'
import { open } from './open.js'
import { createSigns } from './signs.js'
import { createWorks } from './works.js'
import { createMarks } from './marks.js'
const at = new T.Object3D(), tone = new T.Vector4(), hue = new T.Color()
export function matrixOf(o, out = new T.Matrix4()) { at.position.set(...o.at); at.rotation.set(...o.turn, 'YXZ'); at.scale.set(...o.s); at.updateMatrix(); return out.copy(at.matrix) }
// All the layers of a piece sewn into one, each point marked with its layer and,
// for timber, which way the grain runs there. how: 'index' in full, 'lean' or
// 'far' for the same piece with fewer triangles and only the points they use.
export function sew(foundry, o, how) {
  const [form, layersOf, grainOf] = pieces[o.name], parts = Object.keys(layersOf).map(l => [+l, foundry.get(form, +l, o.size)]).filter(([, m]) => m).map(([l, m]) => { const from = m[how] ?? m.index, name = new Int32Array(m.position.length / 3).fill(-1), used = [], index = new Uint32Array(from.length); for (let i = 0; i < from.length; i++) { const v = from[i]; if (name[v] < 0) { name[v] = used.length; used.push(v) } index[i] = name[v] } return [l, m, index, used] }); if (!parts.length) return null
  const n = parts.reduce((a, p) => a + p[3].length, 0), k = parts.reduce((a, p) => a + p[2].length, 0), position = new Float32Array(n * 3), normal = new Int8Array(n * 4), wear = new Uint8Array(n * 4), index = new (n < 65536 ? Uint16Array : Uint32Array)(k); let v = 0, i = 0
  for (const [layer, m, list, used] of parts) { for (const u of used) { const x = m.position[u * 3], y = m.position[u * 3 + 1], z = m.position[u * 3 + 2]; position[v * 3] = x; position[v * 3 + 1] = y; position[v * 3 + 2] = z; for (let c = 0; c < 4; c++) normal[v * 4 + c] = m.normal[u * 4 + c]; wear[v * 4] = m.wear[u * 2]; wear[v * 4 + 1] = m.wear[u * 2 + 1]; wear[v * 4 + 2] = layer; wear[v * 4 + 3] = layer === 2 ? 255 * (grainOf ? grainOf(x, y, z, o.size) : .5) : 0; v++ } const at = v - used.length; for (let j = 0; j < list.length; j++) index[i + j] = list[j] + at; i += list.length }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 4, true)); g.setAttribute('wear', new T.BufferAttribute(wear, 4, true)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}
const grades = ['index', 'lean', 'far']
export function createWorld(ctx) {
  const { scene, renderer, foundry, camera } = ctx, root = new T.Group(), kit = sculpted(); scene.add(root)
  const land = groundMaterial(), floor = new T.Mesh(floorMesh(), land), rock = new T.Mesh(rockMesh(), land); for (const m of [floor, rock]) { m.receiveShadow = true; m.castShadow = m === rock; m.frustumCulled = false; root.add(m) } floor.name = 'floor'; rock.name = 'rock'
  const batches = [], bits = {}
  // One pack of castings, laid out.
  function lay(list, name) {
    const shapes = new Map(); let vs = 0, is = 0
    for (const o of list) for (const how of grades) { const id = nameOf(o) + how; if (shapes.has(id)) continue; const g = sew(foundry, o, how); shapes.set(id, { g }); if (g) { vs += g.attributes.position.count; is += g.index.count } }
    if (!vs) return null; const b = new T.BatchedMesh(list.length, vs, is, kit); b.name = name; b.castShadow = b.receiveShadow = true; b.sortObjects = true
    for (const s of shapes.values()) if (s.g) { s.id = b.addGeometry(s.g); s.g.dispose() }
    const kept = []; for (const o of list) { const ids = grades.map(how => shapes.get(nameOf(o) + how).id); if (ids[0] === undefined) continue; const id = b.addInstance(ids[0]); b.setMatrixAt(id, matrixOf(o)); hue.set(o.tint); b.setColorAt(id, tone.set(hue.r, hue.g, hue.b, o.code)); const x = o.at[0], y = o.at[1], z = o.at[2]; kept.push({ o, id, ids, now: 0, x, y, z }); if (o.id) bits[o.id] = { batch: b, id, o } }
    b.computeBoundingSphere(); b.computeBoundingBox(); root.add(b); batches.push({ b, kept, turn: 0 }); return b
  }
  const own = packs.map(p => layout.filter(o => o.pack === p && !o.id)), first = ['yard'], later = packs.filter(p => p !== 'yard')
  const grainy = open('../../design/casts/grain.bin').then(layGrain).catch(e => console.warn('No grain sheets', e))
  const started = Promise.all([foundry.pack('yard'), grainy]).then(() => { lay(own[0], 'yard'); lay(moving.filter(o => o.pack === 'yard'), 'moves') })
  // The rest comes while the first round is played, a pack at a time.
  const rest = started.then(async () => { for (const p of later) { await foundry.pack(p).catch(() => 0); await new Promise(r => setTimeout(r, 30)); lay(own[packs.indexOf(p)], p); lay(moving.filter(o => o.pack === p), 'moves ' + p) } foundry.rest?.() })
  const signs = createSigns(ctx), marks = createMarks(ctx), leaves = new Map(); root.add(signs.root); started.then(() => rest).then(() => marks.arm()).catch(e => console.warn('No guns on the walls', e))
  const m4 = new T.Matrix4(), nil = new T.Matrix4().makeScale(0, 0, 0); let boards = -1, count = 0, tide = -1
  const place = (bit, change) => { const b = bits[bit]; if (!b) return false; const o = b.o, c = { ...o, at: [...o.at], turn: [...o.turn], s: [...o.s] }; change(c); b.batch.setMatrixAt(b.id, matrixOf(c, m4)); return true }
  const doors = edges.map((e, i) => ({ e, i })).filter(d => d.e.door).map(d => ({ ...d, k: -1 }))
  const works = createWorks(ctx, { place, bits }); root.add(works.root)
  const world = {
    root, ready: started, rest, bits, batches, place, signs, marks,
    hear() {},
    step(f) {
      const { dt, state, water } = f, w = state.world; if (count !== batches.length) { count = batches.length; boards = -1; for (const d of doors) d.k = -1 }
      // Near pieces in full, far ones from the coarse copy: a few looked at each frame.
      const eye = camera.position; for (const s of batches) { const n = Math.ceil(s.kept.length / 12); for (let i = 0; i < n; i++) { const p = s.kept[s.turn = (s.turn + 1) % s.kept.length], d = Math.hypot(p.x - eye.x, (p.y - eye.y) * .7, p.z - eye.z), wide = d / p.o.far + (p.now ? 1 : 0), want = wide > 17 ? 2 : wide > 7.5 ? 1 : 0; if (want !== p.now) { p.now = want; s.b.setGeometryIdAt(p.id, p.ids[want]) } } }
      if (w.boards !== boards) { boards = w.boards; for (const p of panes) for (let k = 0; k < 5; k++) { const have = boards >> p.n * 3 & 7; place(`board${p.n}.${k}`, c => { if (k >= have) c.s = [0, 0, 0] }) } }
      for (const d of doors) {
        const bit = 1 << d.e.door - 1, want = w.open & bit && !(w.shut & bit) ? 1 : 0, shake = marks.rattle(d.i); leaves.set(d.i, d); if (d.k === want && !shake && !d.shaken) continue
        // Opened: the bolts jump, the weight is taken up, it runs, and stops hard. A bulkhead just falls to.
        if (d.k < 0) { d.k = want; d.t = 9 } else if (d.k !== want) { if (d.want !== want) { d.want = want; d.t = 0; d.from = d.k } d.t += dt; const u = Math.min(1, Math.max(0, want ? (d.t - .34) / 1.45 : d.t / .34)); d.k = d.from + (want - d.from) * (want ? u * u * (2.6 - 1.6 * u) : u * u); if (u >= 1) d.k = want } d.shaken = shake
        // The leaf runs into the wall beside it, so nothing is left standing there that a hand could not feel.
        const wide = Math.max(d.e.box[2] - d.e.box[0], d.e.box[3] - d.e.box[1]), jolt = d.want && d.t < .34 ? Math.sin(d.t * 70) * .022 * (1 - d.t / .34) : 0, off = d.off = wide * d.k * .5 + shake + jolt; place('door' + d.i, c => { if (d.e.nx) c.at[2] += off; else c.at[0] += off; c.s = d.k > .995 ? [0, 0, 0] : [1 - d.k, 1, 1] }) }
      works.step(f, count); signs.step(f); marks.step(f, leaves)
    }
  }
  return world
}
