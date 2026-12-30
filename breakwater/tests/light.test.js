import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { SPECIAL, WEDGES, grid } from '../place/glow.js'
import { lamps } from '../place/lamps.js'
import { solids } from '../place/solid.js'
import { keyOf, sourcesOf } from '../tools/light.mjs'
import { stampOf } from '../../design/casts.js'
import { castings as weapons } from '../arms/castings.js'
import { castings as people } from '../dead/castings.js'
import { castings as island } from '../place/castings.js'
import { createFlares } from '../view/flares.js'

test('the full casting list matches this forge and the download fits 20 MB with lighting', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url))
  const stamp = stampOf(read('wasm/forge.wasm')), rows = [...weapons, ...people, ...island]
  let bytes = read('light.bin').length
  for (const name of new Set(rows.map(row => row.pack))) {
    const file = read('casts/' + name + '.bin'), raw = gunzipSync(file)
    bytes += file.length
    const head = JSON.parse(raw.subarray(0,raw.indexOf(10)))
    assert.equal(head.stamp, stamp, 'Recast ' + name)
    const expected = rows.filter(r => r.pack === name).map(r => [r.form, r.layer ?? 0, ...r.size ?? [0,0,0]].join(':'))
    assert.deepEqual(head.casts.map(r => r[0]).sort(), expected.sort(), name)
  }
  assert.ok(bytes <= 20_000_000, bytes + ' bytes. Run tools/compact.py after casting.')
})

test('automatic fire sustains one light and comfort mode removes even an active flash', () => {
  const lights = []
  let calm = false
  const pool = createFlares({ add: light => lights.push(light) }, () => calm)
  for (let i=0; i<60; i++) {
    if (i%6===0) pool.muzzle(0, 1, 0, 15)
    pool.step(1/60)
    assert.equal(lights.length, 3)
    assert.equal(lights[0].intensity, 15 * .105)
    assert.equal(lights[1].intensity, 0)
  }
  pool.add({ power: 220, x: 0, y: 1, z: 2 })
  pool.step(1/60)
  assert.ok(lights[0].intensity > 20)
  calm = true
  pool.step(1/60)
  pool.add({ power: 220, x: 0, y: 1, z: 2 })
  pool.muzzle(0, 1, 0, 15)
  calm = false
  pool.step(1/60)
  assert.ok(lights.every(l => !l.intensity))
})

test('the light on file was traced through the place as it now stands', () => {
  const raw = gunzipSync(readFileSync(new URL('../light.bin', import.meta.url))), head = JSON.parse(raw.subarray(0, raw.indexOf(10)).toString())
  assert.equal(head.key, keyOf(solids(), sourcesOf()), 'run: node breakwater/tools/light.mjs'); assert.equal(head.sources.length, SPECIAL + lamps.length + WEDGES)
  assert.equal(raw.length - raw.indexOf(10) - 1, grid.nx * grid.ny * grid.nz * 2 * head.sources.length * 4)
})
