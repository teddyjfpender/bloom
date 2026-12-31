// Traces the light of the necropolis and saves it as design/light.bin.
//   . .toolchain/env.sh; sh design/bake/build.sh; node tools/light.mjs [rays for each point]
// Run it again whenever the scenery, the map or a light in design/world.js
// moves: design/tests/glow.test.js fails until you do.
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { gzipSync } from 'node:zlib'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { grid, heightOf, pack } from '../design/glow.js'
const { nx, nz, ny } = grid, cells = nx * nz * ny, FACES = 900000, MOST = 40, words = { sun: 8, sources: 12, points: 172, faces: 120172, light: 120172 + FACES * 10 }
if (!isMainThread) {
  const { code, faces, count, sources, points, rays, sun, first, last } = workerData, e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc((words.light + 12800000) * 4, 16), f = new Float32Array(e.memory.buffer, base), u = new Uint32Array(e.memory.buffer, base); f.set(faces, words.faces); f.set(sources, words.sources); f.set(sun, words.sun); f.set(points, words.points); u.set([count, sources.length / 4, 0, 0, rays], 0)
  // Memory may have grown since, so look at it afresh each time.
  for (let i = first; i < last; i += 64) { const n = Math.min(last, i + 64); new Uint32Array(e.memory.buffer, base).set([i, n], 2); e.bake(base) }
  parentPort.postMessage(new Float32Array(e.memory.buffer, base + (words.light + first * MOST * 8) * 4, (last - first) * MOST * 8).slice())
} else {
  const T = await import('three'), { createFoundry, openForge } = await import('../design/forge.js'), { createWorld, traced } = await import('../design/world.js'), { resolve } = await import('../design/schema.js')
  const read = p => readFileSync(new URL('../' + p, import.meta.url)), rays = Number(process.argv[2] ?? 384), t0 = performance.now()
  // Coarse castings are plenty: light does not notice a hand's width of carving.
  const cast = await openForge(await WebAssembly.compile(read('design/forge/forge.wasm'))), made = new Map(), foundry = createFoundry(() => null)
  foundry.take = r => { const v = Math.max(r.voxel, .22), id = [r.form, r.layer, v, r.a, r.b, r.c].join(); if (!made.has(id)) { const m = cast({ ...r, voxel: v }); let g = null; if (m) { g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.position, 3)); g.setAttribute('normal', new T.BufferAttribute(m.normal, 4, true)); g.setAttribute('wear', new T.BufferAttribute(m.wear, 2, true)); g.setIndex(new T.BufferAttribute(m.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere() } made.set(id, g) } return made.get(id) }
  const doc = resolve(JSON.parse(read('design/vigil.json')), 'warden'), world = createWorld(doc, foundry), { faces, count, key } = traced(world, T), l = doc.light, rad = Math.PI / 180
  const sources = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], ...world.sources.map(s => [s.at.x, s.at.y, s.at.z, s.r])], sun = [Math.sin(l.azimuth * rad) * Math.cos(l.elevation * rad), Math.sin(l.elevation * rad), -Math.cos(l.azimuth * rad) * Math.cos(l.elevation * rad), 0]
  if (sources.length > MOST) throw Error('Too many lights to trace'); if (count > FACES) throw Error(`Too much stone to trace: ${count}`)
  const points = new Float32Array(cells * 3); for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) points.set([grid.x + x * grid.step, heightOf(y), grid.z + z * grid.step], ((y * nz + z) * nx + x) * 3)
  const code = await WebAssembly.compile(read('.toolchain/bake.wasm')), light = new Float32Array(cells * MOST * 8), many = Math.max(2, availableParallelism() - 4), chunk = Math.ceil(cells / many / 6); let next = 0
  console.log(count, 'triangles,', sources.length, 'sources,', cells, 'points,', rays, 'rays each', Math.round(performance.now() - t0), 'ms to prepare')
  await Promise.all(Array.from({ length: many }, async () => { while (next < cells) { const first = next, last = next = Math.min(cells, next + chunk); const part = await new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { code, faces, count, sources: Float32Array.from(sources.flat()), points, rays, sun, first, last } }); w.once('message', ok); w.once('error', no) }); light.set(part, first * MOST * 8) } }))
  // Points inside stone know nothing: they borrow from neighbours in the open.
  const at = (x, y, z) => (y * nz + z) * nx + x, good = new Uint8Array(cells); for (let i = 0; i < cells; i++) good[i] = light[i * MOST * 8 + 7] < .12 ? 1 : 0
  const buried = good.reduce((n, g) => n - g, cells); for (let pass = 0; pass < 6; pass++) { const fresh = []; for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const i = at(x, y, z); if (good[i]) continue; const from = []; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const X = x + a, Y = y + b, Z = z + c; if (X >= 0 && X < nx && Y >= 0 && Y < ny && Z >= 0 && Z < nz && good[at(X, Y, Z)]) from.push(at(X, Y, Z)) } if (!from.length) continue; for (let k = 0; k < MOST * 8; k++) { let s = 0; for (const j of from) s += light[j * MOST * 8 + k]; light[i * MOST * 8 + k] = s / from.length } fresh.push(i) } for (const i of fresh) good[i] = 1 }
  // Two bytes in place of eight numbers: the root of the mean, and a slope of up to twice it.
  const wide = nx * ny, texels = new Uint8Array(wide * nz * 2 * sources.length * 4), out = [], byte = v => Math.max(0, Math.min(255, Math.round(v * 255)))
  sources.forEach((s, n) => { let most = 1e-6; for (let i = 0; i < cells; i++) for (let c = 0; c < 3; c++) most = Math.max(most, light[(i * MOST + n) * 8 + c]); out.push({ at: s.slice(0, 3).map(v => +v.toFixed(3)), range: s[3], scale: +most.toPrecision(5) })
    for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const k = (at(x, y, z) * MOST + n) * 8, g = .3 * light[k] + .6 * light[k + 1] + .1 * light[k + 2], o = ((n * nz * 2 + z) * wide + y * nx + x) * 4, q = o + nz * wide * 4; for (let c = 0; c < 3; c++) { texels[o + c] = byte(Math.sqrt(light[k + c] / most)) + 1 & 254; texels[q + c] = g > most * 4e-4 ? Math.min(248, byte(light[k + 3 + c] * 2 / g / 4 + .5) + 4 & 248) : 128 } texels[o + 3] = byte(light[k + 6]) } })
  const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({ key, sources: out }) + '\n'), pack(texels)]), { level: 9 }); writeFileSync(new URL('../design/light.bin', import.meta.url), packed)
  console.log(buried, 'points were inside stone;', Math.round(packed.length / 1024), 'KB in', Math.round((performance.now() - t0) / 1000), 's')
}
