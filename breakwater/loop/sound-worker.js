// Makes the samples away from the page, from sound.wasm. Asked with a list of
// { key, id, seed, arg }, it answers one at a time, first asked first.
const LONG = 262144, HEAD = 8
let ready
async function open(url, rate) { const x = (await WebAssembly.instantiate(await (await fetch(url)).arrayBuffer())).instance.exports; x.__wasm_call_ctors?.(); const ptr = x.blood_alloc((HEAD + LONG) * 4, 16) >>> 0; return { x, ptr, rate, u: new Uint32Array(x.memory.buffer, ptr, HEAD + LONG), f: new Float32Array(x.memory.buffer, ptr, HEAD + LONG) } }
export function make({ x, ptr, rate: usual, u, f }, { id, seed = 1, arg = 0, rate = usual }) { u[0] = id; u[1] = seed; f[2] = rate; u[3] = 0; f[4] = arg; x.voice(ptr); return f.slice(HEAD, HEAD + u[3]) }
if (typeof onmessage !== 'undefined' || typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data }) => {
  ready ??= open(data.url, data.rate); const m = await ready
  for (const job of data.jobs) { const wave = make(m, job); postMessage({ key: job.key, wave }, [wave.buffer]) } postMessage({ done: true })
}
