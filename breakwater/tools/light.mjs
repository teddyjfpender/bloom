// Traces the light of the station and saves it as breakwater/light.bin.
//   . .toolchain/env.sh; sh breakwater/blood/bake/build.sh; node breakwater/tools/light.mjs [rays for each point] [threads]
// Run it again whenever data/map.js, place/kit.js, place/lamps.js or
// place/land.js moves something: tests/light.test.js fails until you do.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { WEDGES, grid, heightOf, pack } from '../place/glow.js'
import { harbour, lamps, moonWay, sunWay } from '../place/lamps.js'
import { solids } from '../place/solid.js'
const { nx, nz, ny } = grid, cells = nx * nz * ny, FACES = 300000, MOST = 48, words = { sun: 8, moon: 12, mast: 16, sources: 20, points: 212, faces: 120212, light: 120212 + FACES * 10 }
export const keyOf = (faces, sources) => createHash('sha256').update(Buffer.from(faces.buffer)).update(JSON.stringify([sources, harbour, sunWay, moonWay, grid])).digest('hex').slice(0, 16)
export const sourcesOf = () => [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], ...lamps.map(l => [l.x, l.y, l.z, l.r]), ...Array.from({ length: WEDGES }, () => [0, 0, 0, 0])]
if (!isMainThread && workerData?.code) {
  const { code, faces, count, sources, points, rays, first, last } = workerData, e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc((words.light + 15360000) * 4, 16), f = new Float32Array(e.memory.buffer, base), u = new Uint32Array(e.memory.buffer, base); f.set(faces, words.faces); f.set(sources, words.sources); f.set(sunWay, words.sun); f.set(moonWay, words.moon); f.set([harbour.x, harbour.y, harbour.z, harbour.out], words.mast); f.set(points, words.points); u.set([count, sources.length / 4, 0, 0, rays], 0)
  for (let i = first; i < last; i += 64) { const n = Math.min(last, i + 64); new Uint32Array(e.memory.buffer, base).set([i, n], 2); e.bake(base) }
  parentPort.postMessage(new Float32Array(e.memory.buffer, base + (words.light + first * MOST * 8) * 4, (last - first) * MOST * 8).slice())
} else if (process.argv[1]?.endsWith('light.mjs')) {
  const rays = Number(process.argv[2] ?? 256), many = Number(process.argv[3] ?? 3), t0 = performance.now(), faces = solids(), count = faces.length / 10, sources = sourcesOf(), key = keyOf(faces, sources)
  if (sources.length > MOST) throw Error('Too many lights to trace'); if (count > FACES) throw Error(`Too much to trace: ${count}`); if (cells > 40000) throw Error('Too many points')
  const points = new Float32Array(cells * 3); for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) points.set([grid.x + x * grid.step, heightOf(y), grid.z + z * grid.step], ((y * nz + z) * nx + x) * 3)
  const code = await WebAssembly.compile(readFileSync(new URL('../../.toolchain/breakwater-bake.wasm', import.meta.url))), light = new Float32Array(cells * MOST * 8), chunk = Math.ceil(cells / many / 6); let next = 0
  console.log(count, 'triangles,', sources.length, 'sources,', cells, 'points,', rays, 'rays each')
  await Promise.all(Array.from({ length: many }, async () => { while (next < cells) { const first = next, last = next = Math.min(cells, next + chunk), part = await new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { code, faces, count, sources: Float32Array.from(sources.flat()), points, rays, first, last } }); w.once('message', ok); w.once('error', no) }); light.set(part, first * MOST * 8) } }))
  // Points inside a wall or under the ground know nothing: they borrow from neighbours in the open.
  const at = (x, y, z) => (y * nz + z) * nx + x, good = new Uint8Array(cells); for (let i = 0; i < cells; i++) good[i] = light[i * MOST * 8 + 7] < .12 ? 1 : 0
  const buried = good.reduce((n, g) => n - g, cells); for (let pass = 0; pass < 8; pass++) { const fresh = []; for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const i = at(x, y, z); if (good[i]) continue; const from = []; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const X = x + a, Y = y + b, Z = z + c; if (X >= 0 && X < nx && Y < ny && Z >= 0 && Z < nz && good[at(X, Y, Z)]) from.push(at(X, Y, Z)) } if (!from.length) continue; for (let k = 0; k < MOST * 8; k++) { let s = 0; for (const j of from) s += light[j * MOST * 8 + k]; light[i * MOST * 8 + k] = s / from.length } fresh.push(i) } for (const i of fresh) good[i] = 1 }
  // Two bytes in place of eight numbers: the root of the mean, and a slope of up to twice it.
  const wide = nx * ny, texels = new Uint8Array(wide * nz * 2 * sources.length * 4), out = [], byte = v => Math.max(0, Math.min(255, Math.round(v * 255)))
  sources.forEach((s, n) => { const all = []; for (let i = 0; i < cells; i++) all.push(Math.max(light[(i * MOST + n) * 8], light[(i * MOST + n) * 8 + 1], light[(i * MOST + n) * 8 + 2])); all.sort((a, b) => a - b); const most = Math.max(1e-6, all[Math.floor(all.length * .9995)]); out.push({ at: s.slice(0, 3).map(v => +v.toFixed(3)), range: s[3], scale: +most.toPrecision(5) })
    for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const k = (at(x, y, z) * MOST + n) * 8, g = .3 * light[k] + .6 * light[k + 1] + .1 * light[k + 2], o = ((n * nz * 2 + z) * wide + y * nx + x) * 4, q = o + nz * wide * 4; for (let c = 0; c < 3; c++) { texels[o + c] = byte(Math.sqrt(light[k + c] / most)) + 1 & 254; texels[q + c] = g > most * 4e-4 ? Math.min(248, byte(light[k + 3 + c] * 2 / g / 4 + .5) + 4 & 248) : 128 } texels[o + 3] = byte(light[k + 6]) } })
  const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({ key, sources: out }) + '\n'), pack(texels)]), { level: 9 }); writeFileSync(new URL('../light.bin', import.meta.url), packed)
  console.log(buried, 'points were inside something;', Math.round(packed.length / 1024), 'KB in', Math.round((performance.now() - t0) / 1000), 's')
}
