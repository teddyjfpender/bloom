import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { castings, createWarden, detail } from '../warden.js'
import { createFoundry, forms, layers, openForge } from '../forge.js'
import { foeCastings } from '../cinderkin.js'
import { worldCastings } from '../world.js'
import { createWardenMotion, clips } from '../motion.js'
import { createClash } from '../clash.js'
import { resolve, schema } from '../schema.js'
const read = path => readFileSync(new URL(path, import.meta.url)), file = JSON.parse(read('../vigil.json')), names = Object.keys(file.classes)
const sample = await createWardenMotion(new WebAssembly.Module(read('../../afterglow/studio/studio.wasm'))), cast = await openForge(await WebAssembly.compile(read('../forge/forge.wasm')))
const foundry = createFoundry(cast), sketch = 4
test('every class can wear every kit part', async () => {
  for (const name of names) for (const slot of ['helm', 'back', 'shoulders', 'weapon', 'gun']) for (const part of schema['kit.' + slot].options) {
    const doc = structuredClone(resolve(file, name)); doc.kit[slot] = part; await foundry.prepare(castings(doc, sketch)); const rig = createWarden(doc, foundry, sketch), label = `${name} with ${part}`
    for (const clip of ['idle', 'slash', 'fire']) for (const t of [0, .3, .6]) {
      rig.pose(sample(doc, clip, t)); const size = new Box3().setFromObject(rig.root).getSize(new Vector3())
      assert.ok([size.x, size.y, size.z].every(v => Number.isFinite(v) && v > .5 && v < 7), `${label} ${clip} ${size.toArray()}`)
    }
    rig.root.traverse(o => { if (o.isMesh) for (const s of o.userData.settings) assert.ok(s in schema, `${label}: ${o.name} names unknown setting ${s}`) }); rig.dispose()
  }
})
test('every casting at the size it is shown fits the packet and is sound', () => {
  const seen = new Set(), found = new Set()
  for (const r of [...names.flatMap(n => castings(resolve(file, n), detail.hero)), ...foeCastings(), ...worldCastings()]) {
    const id = JSON.stringify(r); if (seen.has(id)) continue; seen.add(id); const m = cast(r); if (!m) continue; found.add(r.form); const count = m.position.length / 3, label = `form ${r.form} ${layers[r.layer]}`
    assert.ok(m.index.length % 3 === 0 && m.position.every(Number.isFinite), label); let top = 0; for (const i of m.index) if (i > top) top = i; assert.ok(top < count, label)
    let short = 0; for (let i = 0; i < count; i++) if (Math.hypot(m.normal[i * 4], m.normal[i * 4 + 1], m.normal[i * 4 + 2]) < 100) short++; assert.ok(short < count * .01, `${label}: ${short} of ${count} normals are short`)
  }
  assert.deepEqual([...found].sort((a, b) => a - b), Object.values(forms).sort((a, b) => a - b))
})
test('a cached casting is reused and a missing one is reported', async () => {
  let runs = 0; const f = createFoundry(r => (runs++, cast(r))), r = { form: forms.boot, layer: 0, voxel: .06, a: 1 }
  assert.throws(() => f.take(r), /Not cast yet/); await Promise.all([f.prepare([r]), f.prepare([r])]); await f.prepare([r]); assert.equal(runs, 1); assert.equal(f.take(r), f.take(r))
})
for (const name of names) test(`${name}: no limb or weapon passes through the armour`, async () => {
  const doc = resolve(file, name); await foundry.prepare(castings(doc, 3)); const rig = createWarden(doc, foundry, 3), clash = createClash(rig, cast.feel)
  for (const clip of clips.filter(c => c !== 'combo')) { const { duration } = sample(doc, clip, 0)
    for (let i = 0; i < 24; i++) { rig.pose(sample(doc, clip, duration * i / 24)); const [h] = clash(); assert.ok(!(h?.depth > .055), `${clip} at ${(duration * i / 24).toFixed(2)} s: ${h?.part} is ${(h?.depth * 100).toFixed(1)} cm into ${h?.into}`) } }
  rig.dispose()
})
test('the overlap probe finds an arm put through the chest', async () => {
  const doc = resolve(file, 'warden'); await foundry.prepare(castings(doc, 3)); const rig = createWarden(doc, foundry, 3), p = sample(doc, 'idle', 0)
  rig.pose({ ...p, bx: 0, by: 1.5, bz: -.1 }); assert.ok(createClash(rig, cast.feel)()[0].depth > .1); rig.dispose()
})
