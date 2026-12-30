// Keeps what the sculptor has cast. A form number and its measurements give one
// mesh per material; almost all of them arrive ready made in design/casts, and workers cast the rest.
import * as T from 'three'
import { forms } from './cast.js'
import { stampOf } from './casts.js'
export { forms, layers, openForge } from './cast.js'
// Slowest to cast, so they go first: one left to the end holds up the whole load.
const slow = ['front', 'bellhouse', 'hive', 'ossuary', 'saint', 'pillar', 'kiln', 'sealed', 'creeper', 'polyp', 'lure', 'tomb', 'crag', 'statue', 'carcass', 'pier', 'rubble', 'buttress', 'keep', 'rib'].map(n => forms[n])
const urgent = ({ form, voxel, sheet }) => sheet !== undefined ? 6 : (slow.includes(form) ? slow.length - slow.indexOf(form) : 0) - voxel
export const keyOf = r => r.sheet !== undefined ? 'sheet' + r.sheet : [r.form, r.layer, r.voxel, r.a ?? 0, r.b ?? 0, r.c ?? 0].join()
function geometryOf(m) {
  if (!m) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(m.position, 3)); g.setAttribute('normal', new T.BufferAttribute(m.normal, 4, true)); g.setAttribute('wear', new T.BufferAttribute(m.wear, 2, true)); g.setIndex(new T.BufferAttribute(m.index, 1))
  const b = m.bounds; if (b) { g.boundingBox = new T.Box3(new T.Vector3(b[0], b[1], b[2]), new T.Vector3(b[3], b[4], b[5])); g.boundingSphere = new T.Sphere(new T.Vector3(b[6], b[7], b[8]), b[9]) } else { g.computeBoundingBox(); g.computeBoundingSphere() } Object.assign(g.userData, { shared: true, lean: m.lean, far: m.far }); return g
}
// Geometry is cached by its measurements, so a colour change casts nothing.
export function createFoundry(run, limit = 700) {
  const done = new Map(), busy = new Map(); let grain
  const want = r => { const id = keyOf(r); if (done.has(id)) return null; if (!busy.has(id)) busy.set(id, Promise.resolve(run(r)).then(m => { done.set(id, geometryOf(m)); busy.delete(id) }, error => { busy.delete(id); throw error })); return busy.get(id) }
  return {
    ready: list => list.every(r => done.has(keyOf(r))),
    prepare: list => Promise.all(list.map(want)),
    take(r) { const id = keyOf(r); if (!done.has(id)) throw Error('Not cast yet: ' + id); const g = done.get(id); done.delete(id); done.set(id, g); return g },
    // The eight sheets of fine grain every surface shares, made once.
    grain: () => grain ??= Promise.all(Array.from({ length: 8 }, (_, sheet) => run({ sheet }))).then(list => list.map(m => m.texels)),
    trim(keep) { const kept = new Set(keep.map(keyOf)); for (const [id, g] of done) { if (done.size <= limit) break; if (!kept.has(id)) { g?.dispose(); done.delete(id) } } },
    get size() { return done.size }
  }
}
// Pieces cast on an earlier visit, for exactly this build of the sculptor. Only
// needed for what the packs in design/casts do not hold.
async function openStore(stamp) {
  const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
  try {
    const open = indexedDB.open('bloom-forge', 1); open.onupgradeneeded = () => open.result.createObjectStore('casts')
    const db = await done(open), casts = mode => db.transaction('casts', mode).objectStore('casts'); let saved = new Map()
    if (await done(casts('readonly').get('build')) === stamp) { const s = casts('readonly'), [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); keys.forEach((k, i) => saved.set(k, values[i])) } else { const s = casts('readwrite'); s.clear(); await done(s.put(stamp, 'build')) }
    return { take: id => { const m = saved.get(id); saved.delete(id); return m }, keep: (id, mesh) => { try { casts('readwrite').put(mesh ?? 'empty', id) } catch { } } }
  } catch { return null } // Private windows may refuse storage: cast everything again.
}
// packs: which of design/casts to unpack, before anything is asked for. Whatever
// they lack, or all of it when the sculptor has changed since, is cast here.
export async function startForge({ keep = false, packs = [], onCast = () => {} } = {}) {
  const idle = [], queue = [], busy = new Map(), most = Math.min(12, Math.max(2, (navigator.hardwareConcurrency ?? 4) - 2)); let next = 0, resting, store
  // Workers start when there is work and stop when there has been none for a
  // while: each one that has sculpted holds on to thirty megabytes.
  const hire = () => {
    const w = new Worker(new URL('./forge-worker.js', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }) => { const job = busy.get(w); busy.delete(w); idle.push(w); data.error ? job.reject(Error(data.error)) : job.resolve(data.out); feed() }
    w.onerror = event => { const job = busy.get(w), error = Error('A forge worker failed: ' + (event.message ?? 'it did not load')); busy.delete(w); w.terminate(); job?.reject(error); feed() }
    return w
  }
  const feed = () => {
    while (queue.length && (idle.length || busy.size < most)) { let best = 0; for (let i = 1; i < queue.length; i++) if (queue[i].rank > queue[best].rank) best = i; const w = idle.pop() ?? hire(), [job] = queue.splice(best, 1); busy.set(w, job); w.postMessage(job.work) }
    clearTimeout(resting); if (!busy.size) resting = setTimeout(() => { for (const w of idle.splice(0)) w.terminate() }, 4000)
  }
  const send = (work, rank) => new Promise((resolve, reject) => { queue.push({ work, rank, resolve, reject }); feed() })
  const wasm = fetch(new URL('./forge/forge.wasm', import.meta.url)).then(r => { if (!r.ok) throw Error('Could not load forge.wasm'); return r.arrayBuffer() }), stamp = wasm.then(b => stampOf(new Uint8Array(b))); let code
  const ready = new Map(), opened = new Map(); let opening = Promise.resolve()
  const open = names => { for (const name of names) if (!opened.has(name)) opened.set(name, Promise.all([send({ pack: new URL(`./casts/${name}.bin`, import.meta.url).href }, 99), stamp]).then(([p, now]) => { if (p.stamp === now) for (const [id, m] of p.casts) ready.set(id, m) }, () => {})); return opening = Promise.all(opened.values()) }
  open(packs)
  let asked = 0, made = 0; const count = mesh => { onCast(++made, asked); return mesh }
  async function live(request, id) {
    if (keep) { store ??= stamp.then(openStore); const old = (await store)?.take(id); if (old) return old === 'empty' ? null : old }
    const mesh = await send({ code: await (code ??= wasm.then(b => WebAssembly.compile(b))), request }, urgent(request)); if (keep) (await store)?.keep(id, mesh); return mesh
  }
  const foundry = createFoundry(async request => { asked++; const id = keyOf(request); await opening; if (ready.has(id)) { const m = ready.get(id); ready.delete(id); return count(m) } return count(await live(request, id)) })
  // Every scene needs the grain, so it starts before anyone asks.
  foundry.grain().catch(() => {}); await wasm; return Object.assign(foundry, { open })
}
