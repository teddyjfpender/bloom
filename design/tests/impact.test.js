import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createFractures, createImpact, inks, kinds, webQuads } from '../impact.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
let roll = 7; const rnd = () => (roll = roll * 16807 % 2147483647) / 2147483647
// Every change of the whole picture, with its time, while blows land at every chance.
function storm(seconds, step, { calm = false, chance = 1 } = {}) {
  const impact = createImpact(code, { calm }), changes = []; let t = 0, was = 0
  while (t < seconds) {
    if (rnd() < chance) impact.hit({ x: rnd() * 9, y: 1, z: rnd() * 9, power: rnd(), kind: kinds[Math.floor(rnd() * 5)], dir: rnd() * 6 })
    const dt = step(); t += dt; const amount = impact.step(dt)?.amount ?? 0; if (amount !== was) changes.push(t); was = amount
  }
  return changes
}
test('the whole picture never flashes faster than is safe, whatever the blows or the frame rate', () => {
  const rates = [() => 1 / 60, () => 1 / 144, () => 1 / 30, () => .1, () => .002 + rnd() ** 3 * .24, () => rnd() < .02 ? .6 : 1 / 60]
  for (const step of rates) for (const chance of [1, .2, .02]) {
    const seen = storm(40, step, { chance }); assert.ok(seen.length > 8, 'impact frames do happen')
    const starts = seen.filter((_, i) => i % 2 === 0)
    for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= .8, `two flashes ${starts[i] - starts[i - 1]} s apart`)
    for (let i = 3; i < seen.length; i++) assert.ok(seen[i] - seen[i - 3] > 1, `four changes in ${seen[i] - seen[i - 3]} s`)
  }
})
test('comfort mode never changes the whole picture, and is gentle with the rest', () => {
  assert.equal(storm(20, () => 1 / 60, { calm: true }).length, 0)
  const loud = createImpact(code), calm = createImpact(code); calm.calm = true; for (const i of [loud, calm]) i.hit({ power: 1, kind: 'execute' })
  const a = loud.step(1 / 60), b = calm.step(1 / 60); assert.equal(a.amount, 1); assert.equal(b.amount, 0); assert.equal(b.zoom, 1); assert.ok(b.lines > 0 && b.lines < .401); assert.ok(b.shock.strength > 0 && b.shock.strength < .401)
})
test('no page or ink is saturated red or pure white', () => {
  for (const [name, { page, ink, hot }] of Object.entries(inks)) { for (const [r, g, b] of [page, ink, hot]) assert.ok(r < .1 || r / (r + g + b) < .8, name); assert.ok(Math.max(...page) <= .9, name) }
  assert.deepEqual(Object.keys(inks), kinds)
})
test('ink holds for two to four frames, then the ring runs on and the pass goes quiet', () => {
  for (const kind of kinds) for (const power of [0, .3, .6, 1]) {
    const impact = createImpact(code); assert.equal(impact.step(1 / 60), null); impact.hit({ x: 3, y: 1, z: -2, power, kind, dir: [0, 0, -1] })
    let held = 0, frames = 0, last = 0, zoom = 9
    for (let f; f = impact.step(1 / 60);) { frames++; if (f.amount) { assert.equal(held, frames - 1, 'ink comes first and in one piece'); held++ } assert.ok(f.shock.radius >= last && f.zoom <= zoom && f.zoom >= 1 && f.zoom < 1.1); last = f.shock.radius; zoom = f.zoom; assert.deepEqual(f.at, [3, 1, -2]); assert.equal(f.kind, kind) }
    assert.ok(held >= 2 && held <= 4, `${kind} ${power} held ${held}`); assert.ok(frames > held + 12 && frames < 32); assert.equal(impact.step(1 / 60), null)
  }
  const size = kind => { const i = createImpact(code); i.hit({ power: 1, kind }); let r = 0; for (let f; f = i.step(1 / 60);) r = f.shock.radius; return r }; assert.ok(size('execute') > 4)
})
test('a blow is drawn even on a very late frame, and none cuts into a picture already inked', () => {
  const i = createImpact(code); i.hit({ power: 1, kind: 'cut' }); assert.equal(i.step(.5).amount, 1); assert.equal(i.step(.5), null)
  const j = createImpact(code); assert.equal(j.hit({ kind: 'cut', x: 1 }), true); assert.equal(j.hit({ kind: 'boss', x: 5 }), false); const f = j.step(1 / 60); assert.equal(f.kind, 'cut'); assert.equal(f.at[0], 1)
  for (let n = 0; n < 8; n++) j.step(1 / 60); assert.equal(j.hit({ kind: 'execute', power: 1, x: 5 }), true); const g = j.step(1 / 60); assert.equal(g.amount, 0, 'too soon for a second flash'); assert.ok(g.lines > 0); assert.equal(g.at[0], 5)
  assert.throws(() => j.hit({ kind: 'nonsense' }))
})
test('strokes are sound, repeat for a seed and differ between kinds', () => {
  const draw = (kind, seed) => { const i = createImpact(code); i.hit({ power: .8, kind, seed }); return Array.from(i.step(1 / 60).rays) }, looks = new Set()
  for (const kind of kinds) { const a = draw(kind, 11); assert.deepEqual(a, draw(kind, 11)); assert.notDeepEqual(a, draw(kind, 12)); looks.add(a.join()); assert.equal(a.length, 512); const drawn = a.filter((v, i) => i % 4 === 1 && v > 0).length; assert.ok(a.every(Number.isFinite) && drawn > 15 && drawn < 120, `${kind} has ${drawn} strokes`) } assert.equal(looks.size, 5)
  // A cut throws its strokes along the blow.
  const cut = draw('cut', 5); for (let i = 0; i < 128; i++) if (cut[i * 4 + 1] > 0 && cut[i * 4 + 1] < 3) assert.ok(Math.abs(Math.cos((i + .5) / 128 * Math.PI * 2)) > .9)
})
test('broken paving is a jagged web that stays near the blow', () => {
  const crack = createFractures(code)
  for (const span of [1.4, 2.5, 4.4]) for (let seed = 1; seed < 40; seed++) {
    const { quads, web, slabs } = crack(span, seed); assert.ok(quads > 120 && quads <= webQuads); let far = 0, turns = 0
    for (let q = 0; q < quads; q++) { const o = q * 16; for (let c = 0; c < 4; c++) { const [x, z, v, d] = web.subarray(o + c * 4, o + c * 4 + 4); assert.ok(Number.isFinite(x + z) && Math.abs(v) === 1 && d >= 0 && d <= 1); far = Math.max(far, Math.hypot(x, z)) }
      if (q) { const a = Math.atan2(web[o + 9] - web[o + 1], web[o + 8] - web[o]), b = Math.atan2(web[o - 7] - web[o - 15], web[o - 8] - web[o - 16]); if (Math.abs(Math.sin(a - b)) > .3) turns++ } }
    assert.ok(far > span * .6 && far < span * 1.7, `${far} for ${span}`); assert.ok(turns > quads * .4, 'cracks kink'); assert.ok(slabs.every(Number.isFinite)); for (let i = 0; i < 14; i++) assert.ok(Math.hypot(slabs[i * 6], slabs[i * 6 + 1]) < span * .8)
  }
  const a = Array.from(crack(2, 5).web); assert.deepEqual(a, Array.from(crack(2, 5).web)); assert.notDeepEqual(a, Array.from(crack(2, 6).web))
})
test('a lite hit draws its strokes and ring but never the whole picture, and does not hold up a full one', () => {
  const impact = createImpact(code); impact.hit({ power: .6, kind: 'execute', lite: true }); const a = impact.step(1 / 60); assert.equal(a.amount, 0); assert.ok(a.lines > 0); for (let i = 0; i < 10; i++) assert.equal(impact.step(1 / 60)?.amount ?? 0, 0); assert.equal(impact.hit({ power: 1, kind: 'execute' }), true); assert.equal(impact.step(1 / 60).amount, 1)
})
