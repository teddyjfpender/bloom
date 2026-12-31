// Sculpts everything the Vigil shows and packs it as design/casts/*.bin.
//   sh design/forge/build.sh && node tools/cast.mjs
// Run it again whenever the sculptor, a size in design/vigil.json or a list of
// castings changes: until then the game still plays, but casts those pieces on
// every first visit, and design/tests/casts.test.js fails.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { gzipSync } from 'node:zlib'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { openForge } from '../design/cast.js'
import { pack, stampOf } from '../design/casts.js'
const read = p => readFileSync(new URL('../design/' + p, import.meta.url))
// What goes in each pack, in the order a visit needs them. Nothing is packed twice.
export async function lists() {
  const [{ castings, detail }, { foeCastings }, { worldCastings }, { resolve }, { keyOf }] = await Promise.all(['warden', 'horde', 'world', 'schema', 'forge'].map(n => import(`../design/${n}.js`)))
  const file = JSON.parse(read('vigil.json')), seen = new Set(), fresh = list => list.filter(r => !seen.has(keyOf(r)) && seen.add(keyOf(r)))
  const suits = Object.fromEntries(Object.keys(file.classes).map(name => [name, castings(resolve(file, name), detail.field)])), times = new Map(); for (const r of Object.values(suits).flatMap(l => [...new Map(l.map(r => [keyOf(r), r])).values()])) times.set(keyOf(r), (times.get(keyOf(r)) ?? 0) + 1)
  const out = { grain: Array.from({ length: 8 }, (_, sheet) => ({ sheet })), world: fresh(worldCastings()), foes: fresh(foeCastings()), suit: fresh(Object.values(suits).flat().filter(r => times.get(keyOf(r)) > 1)) }
  for (const [name, list] of Object.entries(suits)) out[name] = fresh(list); return { packs: out, keyOf }
}
if (!isMainThread) { const cast = await openForge(workerData); parentPort.on('message', ([i, r]) => parentPort.postMessage([i, cast(r)])); parentPort.postMessage([-1]) }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now(), wasm = read('forge/forge.wasm'), code = await WebAssembly.compile(wasm), { packs, keyOf } = await lists(), jobs = Object.entries(packs).flatMap(([name, list]) => list.map(r => ({ name, r }))); let next = 0
  await Promise.all(Array.from({ length: Math.min(12, Math.max(2, availableParallelism() - 4)) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: code }); w.on('error', no); w.on('message', ([i, m]) => { if (i >= 0) jobs[i].m = m; if (next < jobs.length) w.postMessage([next, jobs[next++].r]); else { w.terminate(); ok() } }) })))
  const dir = new URL('../design/casts/', import.meta.url); mkdirSync(dir, { recursive: true }); for (const f of readdirSync(dir)) rmSync(new URL(f, dir)); let all = 0
  for (const name of Object.keys(packs)) { const bytes = gzipSync(pack(stampOf(wasm), jobs.filter(j => j.name === name).map(j => [keyOf(j.r), j.m])), { level: 9 }); all += bytes.length; writeFileSync(new URL(name + '.bin', dir), bytes); console.log(name.padEnd(8), String(packs[name].length).padStart(4), 'castings', Math.round(bytes.length / 1024), 'KB') }
  console.log((all / 1e6).toFixed(1), 'MB in', ((performance.now() - t0) / 1000).toFixed(1), 's')
}
