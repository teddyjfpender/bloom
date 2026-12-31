// Several geometries as one: position, normal and colour only.
import * as T from 'three'
export function mergeGeometries(list) {
  const out = new T.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3]]) { const all = new Float32Array(list.reduce((n, g) => n + g.attributes.position.count * size, 0)); let at = 0; for (const g of list) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length } out.setAttribute(name, new T.BufferAttribute(all, size)) }
  return out
}
