// Unpacks a pack of castings, or sculpts one piece. See foundry.js.
import { unpack } from '../../design/casts.js'
import { openForge } from './cast.js'
let forge
onmessage = async ({ data: { id, job, module, stamp } }) => {
  try {
    let out = []
    if (job.pack) { const r = await fetch(job.pack); if (r.ok) { const bytes = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), box = unpack(bytes); if (box.stamp === stamp) out = box.casts } }
    else out = (forge ??= openForge(module))(job.cast)
    const bits = []; const walk = o => { if (ArrayBuffer.isView(o)) bits.push(o.buffer); else if (o && typeof o === 'object') Object.values(o).forEach(walk) }; walk(out); postMessage({ id, out }, [...new Set(bits)])
  } catch (e) { postMessage({ id, error: String(e.message ?? e) }) }
}
