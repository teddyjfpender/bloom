// Keeps what the sculptor has cast. A form number and its measurements give one
// mesh per material; workers share the load in a browser.
import * as T from 'three'
export { forms, layers, openForge } from './cast.js'
export const keyOf = r => [r.form, r.layer, r.voxel, r.a ?? 0, r.b ?? 0, r.c ?? 0].join()
function geometryOf(m) {
  if (!m) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(m.position, 3)); g.setAttribute('normal', new T.BufferAttribute(m.normal, 4, true)); g.setAttribute('wear', new T.BufferAttribute(m.wear, 2, true)); g.setIndex(new T.BufferAttribute(m.index, 1))
  g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.shared = true; return g
}
// Geometry is cached by its measurements, so a colour change casts nothing.
export function createFoundry(run, limit = 700) {
  const done = new Map(), busy = new Map()
  const want = r => { const id = keyOf(r); if (done.has(id)) return null; if (!busy.has(id)) busy.set(id, Promise.resolve(run(r)).then(m => { done.set(id, geometryOf(m)); busy.delete(id) }, error => { busy.delete(id); throw error })); return busy.get(id) }
  return {
    ready: list => list.every(r => done.has(keyOf(r))),
    prepare: list => Promise.all(list.map(want)),
    take(r) { const id = keyOf(r); if (!done.has(id)) throw Error('Not cast yet: ' + id); const g = done.get(id); done.delete(id); done.set(id, g); return g },
    trim(keep) { const kept = new Set(keep.map(keyOf)); for (const [id, g] of done) { if (done.size <= limit) break; if (!kept.has(id)) { g?.dispose(); done.delete(id) } } },
    get size() { return done.size }
  }
}
export async function startForge() {
  const response = await fetch(new URL('./forge/forge.wasm', import.meta.url)); if (!response.ok) throw Error('Could not load forge.wasm')
  const code = await WebAssembly.compile(await response.arrayBuffer()), idle = [], queue = [], waiting = new Map(); let next = 0
  const feed = () => { while (idle.length && queue.length) { const w = idle.pop(), job = queue.shift(); waiting.set(job.id, job); w.postMessage({ id: job.id, request: job.request }) } }
  for (let i = 0; i < Math.min(8, Math.max(2, (navigator.hardwareConcurrency ?? 4) - 2)); i++) {
    const w = new Worker(new URL('./forge-worker.js', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }) => { idle.push(w); if (data.ready) return feed(); const job = waiting.get(data.id); waiting.delete(data.id); data.error ? job.reject(Error(data.error)) : job.resolve(data.mesh); feed() }
    w.onerror = event => { const error = Error('A forge worker failed: ' + (event.message ?? 'it did not load')); for (const job of [...queue.splice(0), ...waiting.values()]) job.reject(error); waiting.clear() }
    w.postMessage({ code })
  }
  return createFoundry(request => new Promise((resolve, reject) => { queue.push({ id: next++, request, resolve, reject }); feed() }))
}
