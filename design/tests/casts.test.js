// The castings shipped ready made: they must be what the sculptor makes today,
// and hold everything a visit asks for.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { openForge } from '../cast.js'
import { pack, stampOf, unpack } from '../casts.js'
import { files } from '../../site.js'
import { lists } from '../../tools/cast.mjs'
const read = p => readFileSync(new URL('../' + p, import.meta.url)), wasm = read('forge/forge.wasm'), { packs, keyOf } = await lists(), again = 'Run: node tools/cast.mjs'
const opened = Object.fromEntries(Object.keys(packs).map(name => [name, unpack(gunzipSync(read(`casts/${name}.bin`)))]))
test('the packs were made by this sculptor and lack nothing', () => {
  for (const [name, list] of Object.entries(packs)) { assert.equal(opened[name].stamp, stampOf(wasm), `${name} is out of date. ${again}`); assert.deepEqual(opened[name].casts.map(c => c[0]), list.map(keyOf), `${name} holds the wrong pieces. ${again}`); assert.ok(files.has(`/design/casts/${name}.bin`), name + ' is not served') }
})
test('a piece from a pack is the piece the sculptor makes', async () => {
  const cast = await openForge(await WebAssembly.compile(wasm))
  for (const [name, list] of Object.entries(packs)) for (const i of [0, Math.floor(list.length / 2), list.length - 1].map(from => { let i = from; while (i > 0 && !opened[name].casts[i][1]) i--; return i })) {
    const [id, got] = opened[name].casts[i], want = cast(list[i]); if (!want) { assert.equal(got, null); continue }
    for (const k of ['texels', 'normal', 'wear', 'index', 'lean', 'far']) assert.deepEqual(got[k], want[k], id + ' ' + k); if (want.texels) continue
    const long = Math.max(...[0, 1, 2].map(k => got.bounds[k + 3] - got.bounds[k])); let off = 0; want.position.forEach((v, n) => { off = Math.max(off, Math.abs(v - got.position[n])) }); assert.ok(off <= long / 65535, `${id} moved by ${off} m`)
    const far = (n, k) => got.position[n + k] - got.bounds[6 + k]; let r = 0; for (let n = 0; n < got.position.length; n += 3) r = Math.max(r, Math.hypot(far(n, 0), far(n, 1), far(n, 2))); assert.ok(Math.abs(r - got.bounds[9]) < 1e-3)
  }
})
test('packing survives odd shapes: nothing at all, a single flat triangle, more points than two bytes count', () => {
  const flat = { position: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 0, 1), normal: new Int8Array(12).fill(-127), wear: Uint8Array.of(0, 255, 255, 0, 1, 2), index: Uint16Array.of(2, 0, 1) }, n = 70000, big = { position: Float32Array.from({ length: n * 3 }, (_, i) => Math.fround(Math.sin(i))), normal: new Int8Array(n * 4), wear: new Uint8Array(n * 2), index: Uint32Array.from({ length: 300 }, (_, i) => (i * 7919) % n) }
  const { casts, stamp } = unpack(pack('x', [['none', null], ['flat', flat], ['big', big]])); assert.equal(stamp, 'x'); assert.deepEqual(casts[0], ['none', null]); assert.deepEqual(casts[1][1].index, flat.index); assert.deepEqual(casts[1][1].position, flat.position); assert.deepEqual(casts[2][1].index, big.index)
})
test('every class has its picture for the menu', () => { for (const name of Object.keys(JSON.parse(read('vigil.json')).classes)) { assert.ok(existsSync(new URL(`../posters/${name}.jpg`, import.meta.url)), 'Run: node tools/poster.cjs'); assert.ok(files.has(`/design/posters/${name}.jpg`)) } })
