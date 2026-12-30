// Asks unpacker.js for a file, and lets it go when nothing more is wanted.
let worker, next = 0, busy = 0; const waits = new Map()
export function open(url, light = false) {
  worker ??= Object.assign(new Worker(new URL('./unpacker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data }) => { const w = waits.get(data.id); waits.delete(data.id); data.error ? w.no(Error(data.error)) : w.ok(data.out); if (!--busy) { worker.terminate(); worker = null } } })
  return new Promise((ok, no) => { busy++; waits.set(++next, { ok, no }); worker.postMessage({ id: next, url: new URL(url, import.meta.url).href, light }) })
}
