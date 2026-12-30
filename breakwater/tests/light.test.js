import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { SPECIAL, WEDGES, grid } from '../place/glow.js'
import { lamps } from '../place/lamps.js'
import { solids } from '../place/solid.js'
import { keyOf, sourcesOf } from '../tools/light.mjs'
test('the light on file was traced through the place as it now stands', () => {
  const raw = gunzipSync(readFileSync(new URL('../light.bin', import.meta.url))), head = JSON.parse(raw.subarray(0, raw.indexOf(10)).toString())
  assert.equal(head.key, keyOf(solids(), sourcesOf()), 'run: node breakwater/tools/light.mjs'); assert.equal(head.sources.length, SPECIAL + lamps.length + WEDGES)
  assert.equal(raw.length - raw.indexOf(10) - 1, grid.nx * grid.ny * grid.nz * 2 * head.sources.length * 4)
})
