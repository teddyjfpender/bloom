import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { castings, createWarden } from '../warden.js'
import { createFoundry, openForge } from '../forge.js'
import { createWardenMotion, moments } from '../motion.js'
import { createClash } from '../clash.js'
import { createGrip } from '../grip.js'
import { createKin } from '../horde.js'
import { kinds } from '../foes.js'
import { suitRadius } from '../play.js'
import { resolve } from '../schema.js'
const read = path => readFileSync(new URL(path, import.meta.url)), file = JSON.parse(read('../vigil.json')), code = new WebAssembly.Module(read('../../afterglow/studio/studio.wasm'))
const sample = await createWardenMotion(code), cast = await openForge(await WebAssembly.compile(read('../forge/forge.wasm'))), foundry = createFoundry(cast)
// Plays one execution as the stage does: enemies first, then the hand, then the rig.
async function play(name, clip, kind, each, after) {
  const doc = resolve(file, name); await foundry.prepare(castings(doc, 3)); const rig = createWarden(doc, foundry, 3), kin = createKin(code), grip = createGrip(), scale = doc.body.height / 2.34, m = moments(doc)[clip], at = { x: 2, z: -1, yaw: .7 }, far = suitRadius(doc) + kinds[kind].body + .3
  const f = { kind, x: at.x - Math.sin(at.yaw) * far, z: at.z - Math.cos(at.yaw) * far, yaw: at.yaw, seed: 3, act: 'gripped', u: 0, fresh: true, blow: [0, 0, 0], fell: null, rise: 0 }
  for (let t = 0; t < m[1] * (after ?? 1); t += 1 / 60) {
    f.u = t < m[0] ? .25 * t / m[0] : Math.min(1, .25 + .75 * (t - m[0]) / (m[1] - m[0])); kin.step(1 / 60, [f]); const neck = [...kin.neck(0)]
    const p = grip.hold(sample(doc, clip, t), { clip, time: t, dt: 1 / 60, doc, scale, at, foe: t < m[1] ? f : null, neck }); rig.root.position.set(at.x, 0, at.z); rig.pose(p); rig.root.rotation.y = at.yaw; rig.root.updateMatrixWorld(true); each({ t, m, p, f, rig, neck, kin, scale })
  }
  rig.dispose()
}
const palm = rig => rig.joints.grasp.localToWorld(new Vector3(.079, -.122, 0))
for (const name of Object.keys(file.classes)) test(`${name}: the hand is on the neck it holds, and what it lifts is off the floor`, async () => {
  let held = 0, high = 0
  await play(name, 'skewer', 'pilgrim', ({ t, m, p, rig, neck, f }) => {
    if (t < m[0] || t > m[1] * .92) return; held++; const gap = palm(rig).distanceTo(new Vector3(...neck)); assert.ok(gap < .06, `${t.toFixed(2)} s: the hand is ${(gap * 100).toFixed(0)} cm off`); assert.equal(p.grasp, 1); assert.equal(rig.joints.grasp.scale.x, 1); assert.ok(rig.joints.handL.scale.x < .01); high = Math.max(high, f.pull[1])
  })
  assert.ok(held > 8); assert.ok(high > .15, `lifted ${high.toFixed(2)} m`)
})
test('great ones are held where they stand, by a hand that reaches them', async () => {
  for (const kind of ['bearer', 'warder']) await play('warden', 'rend', kind, ({ t, m, f, p }) => { assert.ok(!(f.pull?.[1] > 0), kind + ' was lifted'); if (t > m[0] && t < m[1] * .75) assert.ok(p.grasp > .9, kind + ' was let go') })
})
// The limit is the deepest the studio allows any suit (kits.test.js), which is a
// centimetre more than most clips keep: the skewer's forearms still graze the chest.
for (const name of Object.keys(file.classes)) test(`${name}: the gun swung aside stays out of the armour`, async () => {
  for (const [clip, kind] of [['skewer', 'pilgrim'], ['rend', 'bearer']]) { let clash; await play(name, clip, kind, ({ t, rig }) => { clash ??= createClash(rig, cast.feel, Infinity); const [h] = clash(); assert.ok(!(h?.depth > .067), `${clip} at ${t.toFixed(2)} s: ${h?.part} is ${(h?.depth * 100).toFixed(1)} cm into ${h?.into}`) }, 1.6) }
})
test('the gun waits for the body to fall before it comes back up', async () => {
  let waited = 0; await play('warden', 'skewer', 'pilgrim', ({ t, m, p }) => { if (t > m[1] && t < m[1] + .25) { waited++; assert.ok(p.sling > .9, `back at ${t.toFixed(2)} s`) } if (t > m[1] + .6) assert.ok(!(p.sling > 0), 'it never came back') }, 2.2); assert.ok(waited > 8)
})
test('a shield that is broken falls and stays on the floor', () => {
  const kin = createKin(code), f = { kind: 'warder', x: 0, z: 0, yaw: 0, seed: 2, act: 'roam', u: 0, fresh: true, blow: [0, 0, 0], fell: null, rise: 0 }; for (let i = 0; i < 20; i++) kin.step(1 / 60, [f]); assert.equal(kin.many(2), 1)
  f.bare = true; kin.step(1 / 60, [f]); assert.equal(kin.many(2), 2); for (let i = 0; i < 150; i++) kin.step(1 / 60, [f]); assert.equal(kin.many(2), 2)
  const row = (kin.first(2) + 1) * 336, slab = row + 11 * 16; for (let b = 0; b < 20; b++) if (b !== 11) assert.equal(kin.rows[row + b * 16 + 15], -1, 'more than the shield fell'); assert.ok(kin.rows[slab + 7] < .5, 'it is still in the air')
})
