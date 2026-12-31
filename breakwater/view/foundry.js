// Castings: sculpted pieces, unpacked from casts/*.bin off this thread, or made
// afresh in a worker when a pack is missing or older than the sculptor.
//   const foundry = createFoundry(); await foundry.pack('yard'); foundry.get(form, layer)
// A piece is { position, normal, wear, index, lean, far, bounds }, or null while it is on its way.
import { stampOf } from '../../design/casts.js'
export const keyOf = (form, layer = 0, size = [0, 0, 0]) => [form, layer, ...size].join(':')
// The player, equipment effects and wall displays share one arsenal. If a
// download is incomplete, rebuild each absent layer once before handing
// the pack to any of its consumers. A present null is an intentional void.
const ready = new WeakMap()
export function ensurePack(foundry, name, list) {
  if (!ready.has(foundry)) ready.set(foundry, new Map())
  const packs = ready.get(foundry)
  if (!packs.has(name)) packs.set(name, complete(foundry, name, list))
  return packs.get(name)
}
async function complete(foundry, name, list) {
  const count = await foundry.pack(name).catch(() => 0)
  const missing = list.filter(({ pack, form, layer, size }) =>
    pack === name && (foundry.made ? !foundry.made.has(keyOf(form, layer, size)) : !count))
  await Promise.all(missing.map(async ({ form, layer, size, voxel }) => {
    const piece = await foundry.cast(form, layer, size, voxel)
    if (!piece || form < 200) return
    // Match the baked wear convention for clothing, skin and weapons.
    // Runtime casts have local occlusion and inward curvature.
    const w = piece.wear
    for (let i = 0; i < w.length; i += 2) {
      w[i] = Math.round(Math.sqrt(w[i] / 255) * 255)
      w[i + 1] = 255 - w[i + 1]
    }
  }))
  return count + missing.length
}

export function createFoundry({ hands = Math.min(3, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 4)) } = {}) {
  const made = new Map(), asked = new Map(), crew = [], queue = []; let code = null, next = 0
  const forge = () => code ??= fetch(new URL('../wasm/forge.wasm', import.meta.url)).then(r => r.arrayBuffer()).then(async b => ({ stamp: stampOf(new Uint8Array(b)), module: await WebAssembly.compile(b) }))
  // A slow pack may still be downloading after the island has finished.
  // Count jobs from their request, including the wait for the shared forge.
  let pending = 0, resting = false
  function drain() {
    if (!resting || pending) return
    for (const w of crew) w.port.terminate()
    crew.length = 0
    resting = false
  }
  async function send(job) {
    pending++
    try {
      const { stamp, module } = await forge()
      return await new Promise((ok, no) => { queue.push({ job, stamp, module, ok, no }); pump() })
    } finally {
      pending--
      drain()
    }
  }
  function pump() {
    while (queue.length) {
      let w = crew.find(w => !w.busy)
      if (!w) {
        if (crew.length >= hands) return
        try {
          w = { port: new Worker(new URL('./forge-worker.js', import.meta.url), { type: 'module' }) }
          crew.push(w)
        } catch (error) {
          for (const q of queue.splice(0)) q.no(error)
          return
        }
      }
      const q = queue.shift(), id = ++next
      w.busy = true
      w.port.onmessage = ({ data }) => {
        if (data.id !== id) return
        w.busy = false
        data.error ? q.no(Error(data.error)) : q.ok(data.out)
        pump()
      }
      const fail = e => {
        // A worker that failed to load cannot serve the next waiting job.
        w.port.terminate()
        crew.splice(crew.indexOf(w), 1)
        q.no(Error(e.message || 'The sculptor worker failed'))
        pump()
      }
      w.port.onerror = w.port.onmessageerror = fail
      try { w.port.postMessage({ id, job: q.job, module: q.module, stamp: q.stamp }) }
      catch (e) { fail(e) }
    }
  }
  return {
    made, get: (form, layer, size) => made.get(keyOf(form, layer, size)) ?? null,
    // Everything in one pack. Resolves to how many pieces it held; 0 if there is no such pack yet.
    pack: name => asked.get(name) ?? asked.set(name, send({ pack: new URL(`../casts/${name}.bin`, import.meta.url).href }).then(list => { for (const [id, m] of list) made.set(id, m); return list.length })).get(name),
    // One piece made here and now, some tens of milliseconds in a worker.
    async cast(form, layer = 0, size = [0, 0, 0], voxel = .02) { const id = keyOf(form, layer, size); if (!made.has(id)) made.set(id, await send({ cast: { form, layer, size, voxel } })); return made.get(id) },
    rest() { resting = true; drain() }
  }
}
