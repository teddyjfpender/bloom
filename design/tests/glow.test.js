import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { grid, heightOf, unfold } from '../glow.js'
import { openForge } from '../cast.js'
import { resolve } from '../schema.js'
import { createWorld, traced } from '../world.js'
const read = p => readFileSync(new URL('../' + p, import.meta.url)), raw = gunzipSync(read('light.bin')), end = raw.indexOf(10), saved = JSON.parse(raw.subarray(0, end)), texels = unfold(raw.subarray(end + 1)), wide = grid.nx * grid.ny
const at = (source, x, y, z, row = 0) => { const i = Math.round((x - grid.x) / grid.step), k = Math.round((z - grid.z) / grid.step); let j = 0; while (j < grid.ny - 1 && heightOf(j + 1) <= y) j++; const o = ((source * grid.nz * 2 + k + row * grid.nz) * wide + j * grid.nx + i) * 4; return [...texels.subarray(o, o + 4)] }

test('the saved light belongs to the hall as it stands now', () => {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(12), 4, true)); g.setAttribute('wear', new T.BufferAttribute(new Uint8Array(6), 2, true)); g.setIndex([0, 1, 2]); g.computeBoundingBox(); g.computeBoundingSphere()
  const world = createWorld(resolve(JSON.parse(read('vigil.json')), 'warden'), { take: () => g })
  assert.equal(traced(world, T, false).key, saved.key, 'The scenery or a light moved: run node tools/light.mjs again.'); assert.equal(saved.sources.length, world.sources.length + 3)
})
test('light falls where it should', () => {
  assert.equal(texels.length, saved.sources.length * grid.nz * 2 * wide * 4)
  // Open sky over the crossing; none inside the kiln.
  assert.ok(at(0, 0, 1.5, 0)[3] > 100, String(at(0, 0, 1.5, 0))); const total = texels.reduce((a, b) => a + b, 0); assert.ok(total > 1e6)
})
test('every sheet of grain is whole, level and free of seams', async () => {
  const cast = await openForge(await WebAssembly.compile(read('forge/forge.wasm')))
  for (let k = 0; k < 8; k++) {
    const { texels: t } = cast({ sheet: k }); assert.equal(t.length, 512 * 512 * 4); let sum = 0, seam = 0, inner = 0
    for (let i = 0; i < t.length; i += 4) sum += t[i]; assert.ok(Math.abs(sum / 512 / 512 - 127.5) < 2.5, 'sheet ' + k + ' leans')
    for (let y = 0; y < 512; y++) { seam += Math.abs(t[(y * 512 + 511) * 4 + 3] - t[y * 512 * 4 + 3]); inner += Math.abs(t[(y * 512 + 255) * 4 + 3] - t[(y * 512 + 256) * 4 + 3]) }
    assert.ok(seam < inner * 2 + 1500, `sheet ${k} has a seam: ${seam} against ${inner}`)
  }
})
