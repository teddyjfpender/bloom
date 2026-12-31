import { openForge } from './cast.js'
import { unpack } from './casts.js'
// One job at a time: open a pack of castings, or sculpt a single piece.
let cast
self.onmessage = async ({ data }) => {
  try {
    if (data.pack) {
      const r = await fetch(data.pack); if (!r.ok) throw Error('No such pack')
      const out = unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
      return postMessage({ out }, out.casts.flatMap(([, m]) => m ? Object.values(m).map(x => x.buffer) : []))
    }
    cast ??= await openForge(data.code); const out = cast(data.request); postMessage({ out }, out ? Object.values(out).map(x => x.buffer) : [])
  } catch (error) { postMessage({ error: error.message }) }
}
