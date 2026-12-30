// Opens the grain sheets and the baked light off the main thread.
import { unpack } from '../../design/casts.js'
onmessage = async ({ data: { id, url, light } }) => {
  try {
    const r = await fetch(url); if (!r.ok) throw Error('Not there: ' + url); const raw = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    if (!light) { const list = unpack(raw).casts.map(([, m]) => m.texels); return postMessage({ id, out: list }, list.map(t => t.buffer)) }
    const { unfold } = { unfold: p => { const n = p.length / 4, out = new Uint8Array(p.length); for (let c = 0; c < 4; c++) for (let i = 0, v = 0; i < n; i++) out[i * 4 + c] = v = v + p[c * n + i] & 255; return out } }, end = raw.indexOf(10), head = JSON.parse(new TextDecoder().decode(raw.subarray(0, end))), texels = unfold(raw.subarray(end + 1)); postMessage({ id, out: { ...head, texels } }, [texels.buffer])
  } catch (e) { postMessage({ id, error: String(e.message ?? e) }) }
}
