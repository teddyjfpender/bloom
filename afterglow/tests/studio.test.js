import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate, names } from '../studio/generate.js'
import { unpack } from '../studio/assets.js'

const code = readFileSync(new URL('../studio/studio.wasm', import.meta.url))

test('Bloodshot produces deterministic, self-contained indexed assets and four noise channels', async () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(code)), [])
  const data = await generate(code)
  assert.deepEqual(data, await generate(code))
  const kit = unpack(data)
  for (const name of names) {
    const { geometry: g } = kit[name]
    const { position, normal, color } = g.attributes
    assert.ok(g.index.count > 200 && g.index.count % 3 === 0)
    assert.ok(g.index.array.every(i => i < position.count))
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(color.array.every(Number.isFinite))
    for (let i = 0; i < normal.count; i++) {
      const len = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
      assert.ok(Math.abs(len - 1) < 0.002, name + ' normal ' + i)
    }
  }
  for (let k = 0; k < 4; k++) {
    const band = data.weather.filter((_, i) => i % 4 === k)
    assert.ok(Math.max(...band) - Math.min(...band) > 120)
  }
})
