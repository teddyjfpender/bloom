// Streaming can lag behind a runner, or a cast pack can fail to load. In
// either case give every solid its actual footprint until its models arrive.
// The normal, fully loaded scene draws none of these stand-ins.
import * as T from 'three'
import { blocks, edges, floors, floorAt } from '../data/map.js'
import { mid, packOf } from './kit.js'

export function createBacking() {
  const root = new T.Group(), rows = [], loaded = new Set()
  const material = new T.MeshStandardMaterial({ color: 0x726657, roughness: .84, emissive: 0x201e19 })
  let tower
  for (const b of blocks) {
    const [x, z] = mid(b), [l, t, r, d] = b.box, h = b.top - b.base
    if (b.round) {
      tower = new T.Mesh(new T.CylinderGeometry((r - l) / 2, (r - l) / 2, h, 32), material)
      tower.position.set(x, b.base + h / 2, z)
      root.add(tower)
    } else rows.push({ pack: packOf[floors[floorAt(x, z)].id], box: b.box, base: b.base, top: b.top })
  }
  for (const e of edges) {
    const f = floors[e.floor]
    if (e.door && !f.door) continue
    rows.push({ pack: packOf[f.id], box: e.box, base: e.base, top: e.door ? e.base + 2.98 : e.top, bit: e.door ? 1 << (e.door - 1) : 0 })
  }
  const walls = new T.InstancedMesh(new T.BoxGeometry(), material, rows.length), matrix = new T.Matrix4()
  walls.frustumCulled = false
  root.add(walls)
  let previous = -1, dirty = true
  return {
    root,
    ready(pack) { loaded.add(pack); dirty = true },
    step(w) {
      const open = w.open & ~w.shut
      if (!dirty && previous === open) return
      previous = open
      dirty = false
      let n = 0
      for (const row of rows) {
        if (loaded.has(row.pack) || row.bit & open) continue
        const [l, t, r, d] = row.box
        matrix.makeScale(r - l || .14, row.top - row.base, d - t || .14)
        walls.setMatrixAt(n++, matrix.setPosition((l + r) / 2, (row.base + row.top) / 2, (t + d) / 2))
      }
      walls.count = n
      walls.instanceMatrix.needsUpdate = true
      tower.visible = !loaded.has('yard')
      root.visible = n > 0 || tower.visible
    }
  }
}
