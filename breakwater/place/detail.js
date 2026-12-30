import * as T from 'three'
// The original casting at arm's length, a small set of index ranges for
// distance, and a silhouette for shadows. All ranges share the same vertices.
// A material boundary always splits a cluster, so paint never turns into
// timber or glass, even on a machine half way across the island.
const beam = new Set(['roof', 'ceiling', 'hall', 'parapet', 'cellar', 'concrete', 'timber', 'plaster', 'pier', 'door'])
const tiny = new Set(['coil', 'cask', 'coats', 'net', 'bollard', 'ringbuoy', 'board', 'bags', 'anchor', 'steps', 'pipes'])
const fixed = new Set(['concrete', 'timber', 'hall', 'cellar', 'plaster', 'parapet', 'ceiling', 'roof', 'pier'])
const detailed = new Set(['concrete', 'pier', 'door', 'fitting', 'rack', 'tower', 'mast', 'lamphead'])
const landmarks = new Set(['stores', 'wing', 'mast', 'turbine', 'oilTank', 'tank', 'winch', 'bench', 'fitting', 'plinth', 'switches', 'pipes', 'coats'])
const front = (a, b) => a.z - b.z

// Snap a subset of an existing index list to a grid. Only remap its indices,
// keeping the original wear, grain, position and normal of each chosen point.
function cluster(g, from, step) {
  const p = g.attributes.position.array, layer = g.attributes.wear.array
  const to = new Uint32Array(from.length), names = new Uint32Array(p.length / 3)
  const scale = 1 / step
  const cells = new Map()
  for (let j = 0; j < from.length; j++) {
    const v = from[j]
    if (names[v]) continue
    const i = v * 3
    const key = Math.floor(p[i] * scale) + Math.floor(p[i + 1] * scale) * 2048 + Math.floor(p[i + 2] * scale) * 4194304 + layer[v * 4 + 2] * 8589934592
    let name = cells.get(key)
    if (!name) cells.set(key, name = v + 1)
    names[v] = name
  }
  let k = 0
  for (let i = 0; i < from.length; i += 3) {
    const a = names[from[i]], b = names[from[i + 1]], c = names[from[i + 2]]
    if (a === b || b === c || a === c) continue
    to[k++] = a - 1; to[k++] = b - 1; to[k++] = c - 1
  }
  return to.subarray(0, k)
}

export function detailRanges(g, name) {
  const attrs = g.index, levels = [attrs.array]
  const size = fixed.has(name) ? .15 : .09
  for (const ratio of [1, 2, 4, 8]) {
    const last = levels[levels.length - 1]
    const next = last.length < 60 ? last : cluster(g, last, size * ratio)
    levels.push(next.length >= 24 ? next : last)
  }
  const all = new attrs.array.constructor(levels.reduce((n, level, i) => n + (level === levels[i - 1] ? 0 : level.length), 0))
  const ranges = []
  let offset = 0
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i]
    if (i && level === levels[i - 1]) { ranges.push(ranges[i - 1]); continue }
    all.set(level, offset)
    ranges.push({ start: offset, count: level.length })
    offset += level.length
  }
  g.setIndex(new attrs.constructor(all, 1))
  return ranges
}

export function detailOf(o, near, far, bounds) {
  const arm = tiny.has(o.name), architecture = beam.has(o.name)
  const max = Math.max(...o.s), r = bounds.radius * max
  return {
    ranges: [near, ...far], architecture, arm, center: bounds.center.clone(),
    reach: Math.min(1.5, o.far), r, high: detailed.has(o.name),
    near: o.name === 'tower' ? 42 : detailed.has(o.name) ? 24 : landmarks.has(o.name) ? 13 : 6.6,
    level: -1, visible: true, draw: 0, priority: 0
  }
}

const farFirst = (a, b) => b.priority - a.priority
const bands = [3.4, 6.6, 11, 18, 31]
function boundary(p, i) {
  return i === 1 ? p.near : i === 2 ? Math.max(11, p.near + 2) : bands[i]
}
function choose(p, d) {
  let level = Math.max(0, p.level), high = p.high ? 2 : 5
  // Retain the current choice on the boundary. A step or head bob must
  // not swap a wall's geometry twice in consecutive frames.
  while (level < high && d > boundary(p, level) * (p.level === level ? 1.07 : 1)) level++
  while (level > 0 && d < boundary(p, level - 1) * .96) level--
  return level
}

// Reserve room for the sea, rocks, weather, shadows and display weapons.
// On the long views across the station, reduce the farthest background
// detail first. Every solid keeps a drawn silhouette at every distance.
export function createDetailView(camera, sight) {
  const frustum = new T.Frustum(), matrix = new T.Matrix4(), sphere = new T.Sphere(), far = []
  return batches => {
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    far.length = 0
    let count = 0
    for (const { kept, b } of batches) for (const entry of kept) {
      const p = entry.detail
      if (!b.getVisibleAt(entry.id)) continue
      sphere.center.copy(p.center)
      sphere.radius = p.r + .08
      if (!frustum.intersectsSphere(sphere)) continue
      const d = p.center.distanceTo(camera.position)
      p.visible = !p.box || d < 3 || !sight.hidden(camera.position, p.box)
      if (!p.visible) continue
      p.draw = p.level = choose(p, d / p.reach)
      count += p.ranges[p.draw].count
      if (d > Math.max(10, p.near) && p.draw < 5) {
        p.priority = d / (p.reach * (p.high ? 2 : 1))
        far.push(p)
      }
    }
    const budget = 135000 * 3
    if (count > budget) {
      far.sort(farFirst)
      // Take one step at a time across the background. Keep architectural
      // detail until the skyline is small, even in a busy view.
      for (let pass = 0; pass < 3 && count > budget; pass++) for (const p of far) {
        const cap = p.high ? 2 : p.priority < 18 ? 3 : 5
        if (p.draw >= cap) continue
        count -= p.ranges[p.draw].count - p.ranges[p.draw + 1].count
        p.draw++
        if (count <= budget) break
      }
    }
  }
}

// BatchedMesh already tests each transformed piece against the pass's
// frustum. Shadows use an independent silhouette, including off-camera props.
export function sortPieces(batch, entries, eye) {
  batch.setCustomSort((list, camera) => {
    const shadow = camera !== eye
    let n = 0
    for (let j = 0; j < list.length; j++) {
      const item = list[j], p = entries[item.index].detail
      let level = p.draw
      if (shadow) {
        const d = p.center.distanceToSquared(eye.position)
        if (p.arm && d > 64 || d > 1156 && p.r < 1.5) continue
        level = p.architecture ? 5 : d < 36 ? 3 : d < 144 ? 4 : 5
      } else if (!p.visible) continue
      const range = p.ranges[level]
      item.start = range.start
      item.count = range.count
      list[n++] = item
    }
    list.length = n
    if (!shadow) list.sort(front)
  })
}
