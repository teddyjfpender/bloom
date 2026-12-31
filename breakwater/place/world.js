// The station, drawn. Everything sculpted is laid out by kit.js and drawn as one
// batch for each pack, near pieces in full and far ones from a coarser copy; the
// ground is land.js. What moves (doors, boards, wheels, the lamp's head) is a
// batch of its own. createWorld(ctx) gives { root, ready, step(frame), hear(events) }.
import * as T from 'three'
import { patches } from './patches.js'
import { createSight } from './sight.js'
import { ways } from '../data/uses.js'
import { layout, moving, panes, pieces } from './kit.js'
import { ensurePack } from '../view/foundry.js'
import { castings, nameOf, packs } from './castings.js'
import { floorMesh, groundMaterial, rockMesh } from './land.js'
import { layGrain, sculpted } from './surface.js'
import { open } from './open.js'
import { createSigns } from './signs.js'
import { createWorks } from './works.js'
import { createBacking } from './backing.js'
import { createBreaches } from './breaches.js'
import { createDetailView, detailRanges, detailOf, sortPieces } from './detail.js'
const at = new T.Object3D(), tone = new T.Vector4(), hue = new T.Color()
export function matrixOf(o, out = new T.Matrix4()) { at.position.set(...o.at); at.rotation.set(...o.turn, 'YXZ'); at.scale.set(...o.s); at.updateMatrix(); return out.copy(at.matrix) }
// All the layers of a piece sewn into one, each point marked with its layer and,
// the grain direction on wood or the handle finish on bare metal. how: 'index' in full, 'lean' or
// 'far' for the same piece with fewer triangles and only the points they use.
export function sew(foundry, o, how) {
  const [form, layersOf, grainOf] = pieces[o.name], parts = Object.keys(layersOf).map(l => [+l, foundry.get(form, +l, o.size)]).filter(([, m]) => m).map(([l, m]) => { const from = m[how] ?? m.index, name = new Int32Array(m.position.length / 3).fill(-1), used = [], index = new Uint32Array(from.length); for (let i = 0; i < from.length; i++) { const v = from[i]; if (name[v] < 0) { name[v] = used.length; used.push(v) } index[i] = name[v] } return [l, m, index, used] }); if (!parts.length) return null
  const n = parts.reduce((a, p) => a + p[3].length, 0), k = parts.reduce((a, p) => a + p[2].length, 0), position = new Float32Array(n * 3), normal = new Int8Array(n * 4), wear = new Uint8Array(n * 4), index = new (n < 65536 ? Uint16Array : Uint32Array)(k); let v = 0, i = 0
  for (const [layer, m, list, used] of parts) {
    const handle = o.name === 'door' && layer === 3 ? 255 : 0
    const frost = o.name === 'vault' && layer === 7
    const start = v
    for (const u of used) {
      const x = m.position[u * 3], z = m.position[u * 3 + 2]
      let y = m.position[u * 3 + 1]
      if (frost && y < 0) {
        // Icicles stop short of the rails and signs at the vault edges.
        // Keep their long tips over the middle of a ceiling panel.
        const rim = Math.min(o.size[0] * .5 - Math.abs(x), o.size[1] * .5 - Math.abs(z))
        y *= Math.max(.22, Math.min(1, 1.3 * rim - .75))
      }
      position[v * 3] = x
      position[v * 3 + 1] = y
      position[v * 3 + 2] = z
      for (let c = 0; c < 4; c++) normal[v * 4 + c] = m.normal[u * 4 + c]
      wear[v * 4] = m.wear[u * 2]
      wear[v * 4 + 1] = m.wear[u * 2 + 1]
      wear[v * 4 + 2] = layer
      wear[v * 4 + 3] = layer === 2 ? 255 * (grainOf ? grainOf(x, y, z, o.size) : .5) : handle
      v++
    }
    for (let j = 0; j < list.length; j++) index[i++] = start + list[j]
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 4, true)); g.setAttribute('wear', new T.BufferAttribute(wear, 4, true)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}
const grades = ['index', 'far']
export function createWorld(ctx) {
  const { scene, renderer, foundry, camera } = ctx, root = new T.Group(), kit = sculpted(); scene.add(root)
  const land = groundMaterial(), floor = patches(floorMesh(), land, 10), rock = patches(rockMesh(), land, 8); for (const m of [floor, rock]) { m.receiveShadow = true; m.castShadow = m === rock; m.frustumCulled = false; root.add(m) } floor.name = 'floor'; rock.name = 'rock'
  const batches = [], bits = {}, backing = createBacking(), sight = createSight(), select = createDetailView(camera, sight)
  const breaches = createBreaches()
  root.add(backing.root, breaches.root)
  // One pack of castings, laid out.
  function lay(list, name) {
    const shapes = new Map(); let vs = 0, is = 0
    for (const o of list) for (const how of grades) {
      const id = nameOf(o) + how
      if (shapes.has(id)) continue
      const g = sew(foundry, o, how)
      const ranges = g && how === 'far' ? detailRanges(g, o.name) : null
      shapes.set(id, { g, ranges })
      if (g) { vs += g.attributes.position.count; is += g.index.count }
    }
    if (!vs) return null
    const b = new T.BatchedMesh(list.length, vs, is, kit)
    b.name = name
    b.castShadow = b.receiveShadow = true
    for (const s of shapes.values()) if (s.g) {
      s.id = b.addGeometry(s.g)
      const { start, count } = b.getGeometryRangeAt(s.id)
      s.draw = s.ranges ? s.ranges.map(r => ({ start: r.start + start, count: r.count })) : { start, count }
      s.g.dispose()
    }
    const kept = [], bounds = new T.Sphere()
    for (const o of list) {
      const full = shapes.get(nameOf(o) + 'index'), far = shapes.get(nameOf(o) + 'far')
      if (full.id === undefined) continue
      const id = b.addInstance(full.id), transform = matrixOf(o)
      b.setMatrixAt(id, transform)
      hue.set(o.tint)
      b.setColorAt(id, tone.set(hue.r, hue.g, hue.b, o.code))
      b.getBoundingSphereAt(full.id, bounds)
      const detail = detailOf(o, full.draw, far.draw, bounds)
      detail.center.applyMatrix4(transform)
      if (!o.id) detail.box = b.getBoundingBoxAt(full.id, new T.Box3()).applyMatrix4(transform)
      kept.push({ id, o, detail })
      if (o.id) bits[o.id] = { batch: b, id, o, detail, local: bounds.center.clone() }
    }
    sortPieces(b, kept, camera)
    b.computeBoundingSphere(); b.computeBoundingBox(); root.add(b); batches.push({ b, kept }); return b
  }
  const grainy = open('../../design/casts/grain.bin').then(layGrain).catch(e => console.warn('No grain sheets', e))
  async function room(pack) {
    const count = await ensurePack(foundry, pack, castings)
    if (pack === 'yard') await grainy
    else await new Promise(resolve => setTimeout(resolve, 30))
    const fixed = layout.filter(o => o.pack === pack), mobile = moving.filter(o => o.pack === pack)
    const still = lay(fixed, pack), moves = lay(mobile, pack === 'yard' ? 'moves' : 'moves ' + pack)
    if (count && still?.instanceCount === fixed.length && (!mobile.length || moves?.instanceCount === mobile.length)) backing.ready(pack)
  }
  const started = room('yard')
  // The rest comes while the first round is played, a pack at a time.
  const rest = started.then(async () => {
    for (const p of packs) if (p !== 'yard') await room(p)
    await signs.load
  })
  const signs = createSigns(ctx); root.add(signs.root)
  const m4 = new T.Matrix4(); let boards = -1, count = 0
  const place = (bit, change) => {
    const b = bits[bit]
    if (!b) return false
    const o = b.o, c = { ...o, at: [...o.at], turn: [...o.turn], s: [...o.s] }
    change(c)
    b.batch.setMatrixAt(b.id, matrixOf(c, m4))
    b.detail.center.copy(b.local).applyMatrix4(m4)
    return true
  }
  const doors = ways.map(u => ({ u, k: -1 }))
  const works = createWorks(ctx, { place, bits }); root.add(works.root)
  const world = {
    root, ready: started, rest, bits, batches, place, signs, backing, breaches,
    hear() {},
    step(f) {
      const { dt, state } = f, w = state.world; backing.step(w); if (count !== batches.length) { count = batches.length; boards = -1; for (const d of doors) d.k = -1 }
      if (w.boards !== boards) {
        boards = w.boards
        for (const p of panes) for (let k = 0; k < 5; k++) {
          const bit = bits[`board${p.n}.${k}`]
          if (bit) bit.batch.setVisibleAt(bit.id, k < (boards >> p.n * 3 & 7))
        }
      }
      // Each steel leaf runs inside the passage, behind the wall. Recess
      // first, then travel on the rail, never across a neighbouring gun rack.
      let sliding = 0
      for (const d of doors) {
        const u = d.u, bit = 1 << (u.id - 1), want = w.open & bit && !(w.shut & bit) ? 1 : 0
        if (d.k === want) continue
        d.k = d.k < 0 || f.calm ? want : want ? Math.min(1, d.k + dt / .39) : Math.max(0, d.k - dt / .22)
        if (d.k > 0 && d.k < 1) sliding |= bit
        const recess = Math.min(1, 6 * d.k) * .48, slide = Math.max(0, (d.k - .1) / .9)
        const offset = u.wide * (1 - (1 - slide) ** 2)
        place(u.key, c => {
          c.at[0] += u.nz * offset - u.nx * recess
          c.at[2] -= u.nx * offset + u.nz * recess
        })
        const leaf = bits[u.key]
        if (leaf) leaf.batch.setVisibleAt(leaf.id, d.k < 1)
      }
      sight.update(camera.position, w, sliding)
      works.step(f, count); signs.step(f); breaches.step(f); select(batches)
    }
  }
  return world
}
