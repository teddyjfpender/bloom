import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { createWardenMotion, clips } from '../motion.js'
const read = path => readFileSync(new URL(path, import.meta.url))
const code = new WebAssembly.Module(read('../../afterglow/studio/studio.wasm')), file = JSON.parse(read('../vigil.json')), docs = Object.keys(file.classes).map(name => resolve(file, name))
const sample = await createWardenMotion(code)

for (const doc of docs) test(`${doc.class}: every clip is finite, repeatable and free of pops`, () => {
  for (const clip of clips) {
    const { duration } = sample(doc, clip, 0); assert.ok(duration > .3 && duration < 8, clip)
    let last
    for (let t = 0; t < duration; t += 1 / 240) {
      const p = sample(doc, clip, t)
      for (const [k, v] of Object.entries(p)) assert.ok(Number.isFinite(v), clip + ' ' + k)
      if (last) for (const k of ['px', 'py', 'pz', 'pyaw', 'spitch', 'syaw', 'bx', 'by', 'bz', 'gx', 'gy', 'rootZ'])
        assert.ok(Math.abs(p[k] - last[k]) < .14, `${clip} ${k} jumps ${Math.abs(p[k] - last[k]).toFixed(3)} at ${t.toFixed(3)}`)
      last = p
    }
    assert.deepEqual(sample(doc, clip, .2), sample(doc, clip, .2))
  }
})
for (const doc of docs) test(`${doc.class}: planted boots never slide`, () => {
  // The rules carry the body through a charge faster than legs can step, so it skids on purpose.
  for (const clip of clips.filter(c => c !== 'charge')) {
    const { duration } = sample(doc, clip, 0)
    for (const [y, z] of [['ly', 'lz'], ['ry', 'rz']]) for (let t = .01, a = sample(doc, clip, 0); t < duration; t += .01) {
      const b = sample(doc, clip, t)
      if (a[y] < .1501 && b[y] < .1501) assert.ok(Math.abs(b[z] + b.rootZ - a[z] - a.rootZ) < .012, `${clip} ${z} slides at ${t.toFixed(2)}`)
      a = b
    }
  }
})
for (const doc of docs) test(`${doc.class}: looping clips and combo joins meet the guard`, () => {
  const keys = ['px', 'py', 'bx', 'by', 'bz', 'gx', 'gy', 'gz', 'lz', 'rz']
  const near = (a, b, label) => { for (const k of keys) assert.ok(Math.abs(a[k] - b[k]) < .03, `${label} ${k} ${a[k]} ${b[k]}`) }
  for (const clip of ['idle', 'walk', 'fire', 'slash', 'return', 'charge', 'burst', 'hit', 'combo']) near(sample(doc, clip, 0), sample(doc, clip, sample(doc, clip, 0).duration - 1e-3), clip)
})
for (const doc of docs) test(`${doc.class}: no clip asks a standing leg to stretch past its length`, () => {
  for (const clip of ['idle', 'walk', 'fire', 'slash', 'return', 'charge', 'burst', 'hit', 'combo']) { const { duration } = sample(doc, clip, 0)
    for (let t = 0; t < duration; t += 1 / 120) { const p = sample(doc, clip, t)
      for (const [s, x, y, z] of [[-1, p.lx, p.ly, p.lz], [1, p.rx, p.ry, p.rz]]) {
        const d = Math.hypot(x - p.px - s * .19 * Math.cos(p.pyaw), y - p.py + .02, z - p.pz + s * .19 * Math.sin(p.pyaw)); assert.ok(d < .955, `${clip} ${s < 0 ? 'left' : 'right'} leg needs ${d.toFixed(3)} m at ${t.toFixed(2)}`) } } }
})
for (const doc of docs) test(`${doc.class}: both arms work in every strike, and weapons stay above the floor`, () => {
  for (const clip of ['slash', 'return', 'walk', 'charge', 'burst']) { const { duration } = sample(doc, clip, 0), lo = [9, 9, 9], hi = [-9, -9, -9]
    for (let t = 0; t < duration; t += 1 / 60) { const p = sample(doc, clip, t); ['gx', 'gy', 'gz'].forEach((k, i) => { lo[i] = Math.min(lo[i], p[k]); hi[i] = Math.max(hi[i], p[k]) }) }
    const span = Math.hypot(...hi.map((v, i) => v - lo[i])); assert.ok(span > (clip === 'walk' ? .15 : .3), `${clip}: the gun arm only travels ${span.toFixed(2)} m`) }
  for (const clip of clips) { const { duration } = sample(doc, clip, 0); for (let t = 0; t < duration; t += 1 / 60) { const p = sample(doc, clip, t); assert.ok(p.by + Math.sin(p.bpitch) * doc.blade.length > .03 && p.gy + Math.sin(p.gpitch) * doc.gun.length > .03, `${clip} at ${t.toFixed(2)}`) } }
})
