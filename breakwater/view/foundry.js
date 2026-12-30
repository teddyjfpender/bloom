// Castings: sculpted pieces, unpacked from casts/*.bin off this thread, or made
// afresh in a worker when a pack is missing or older than the sculptor.
//   const foundry = createFoundry(); await foundry.pack('yard'); foundry.get(form, layer)
// A piece is { position, normal, wear, index, lean, far, bounds }, or null while it is on its way.
import { stampOf } from '../../design/casts.js'
export const keyOf = (form, layer = 0, size = [0, 0, 0]) => [form, layer, ...size].join(':')
export function createFoundry({ hands = Math.min(3, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 4)) } = {}) {
  const made = new Map(), asked = new Map(), crew = [], queue = []; let code = null, next = 0
  const forge = () => code ??= fetch(new URL('../wasm/forge.wasm', import.meta.url)).then(r => r.arrayBuffer()).then(async b => ({ stamp: stampOf(new Uint8Array(b)), module: await WebAssembly.compile(b) }))
  async function send(job) { const { stamp, module } = await forge(); return new Promise((ok, no) => { queue.push({ job, stamp, module, ok, no }); pump() }) }
  function pump() {
    while (queue.length) { let w = crew.find(w => !w.busy); if (!w) { if (crew.length >= hands) return; w = { port: new Worker(new URL('./forge-worker.js', import.meta.url), { type: 'module' }) }; crew.push(w) }
      const q = queue.shift(), id = ++next; w.busy = true; w.port.onmessage = ({ data }) => { if (data.id !== id) return; w.busy = false; data.error ? q.no(Error(data.error)) : q.ok(data.out); pump() }; w.port.onerror = e => { w.busy = false; q.no(e); pump() }; w.port.postMessage({ id, job: q.job, module: q.module, stamp: q.stamp }) }
  }
  return {
    made, get: (form, layer, size) => made.get(keyOf(form, layer, size)) ?? null,
    // Everything in one pack. Resolves to how many pieces it held; 0 if there is no such pack yet.
    pack: name => asked.get(name) ?? asked.set(name, send({ pack: new URL(`../casts/${name}.bin`, import.meta.url).href }).then(list => { for (const [id, m] of list) made.set(id, m); return list.length })).get(name),
    // One piece made here and now, some tens of milliseconds in a worker.
    async cast(form, layer = 0, size = [0, 0, 0], voxel = .02) { const id = keyOf(form, layer, size); if (!made.has(id)) made.set(id, await send({ cast: { form, layer, size, voxel } })); return made.get(id) },
    rest() { for (const w of crew) w.port.terminate(); crew.length = 0 }
  }
}
