// Keep the exact water and terrain samples, but submit only groups inside
// this pass's frustum. Copy shared edge points identically to avoid seams.
import * as T from 'three'
export function patches(source, material, step, lift = 0) {
  const p = source.attributes.position.array, index = source.index.array
  const groups = new Map()
  let count = 0
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i]
    const key = Math.floor(p[a] / step) + 4096 * Math.floor(p[a + 2] / step)
    let patch = groups.get(key)
    if (!patch) groups.set(key, patch = { vertices: new Map(), indices: [] })
    for (let j = i; j < i + 3; j++) {
      const k = index[j]
      if (!patch.vertices.has(k)) { patch.vertices.set(k, patch.vertices.size); count++ }
      patch.indices.push(patch.vertices.get(k))
    }
  }
  const result = new T.BatchedMesh(groups.size, count, index.length, material)
  for (const { vertices, indices } of groups.values()) {
    const g = new T.BufferGeometry()
    for (const [name, attr] of Object.entries(source.attributes)) {
      const n = attr.itemSize, data = new attr.array.constructor(vertices.size * n)
      for (const [old, v] of vertices) for (let k = 0; k < n; k++) data[v * n + k] = attr.array[old * n + k]
      g.setAttribute(name, new T.BufferAttribute(data, n, attr.normalized))
    }
    g.setIndex(indices)
    g.computeBoundingSphere()
    g.boundingSphere.radius += lift
    result.addInstance(result.addGeometry(g))
    g.dispose()
  }
  result.frustumCulled = false
  source.dispose()
  return result
}
