import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createBeat, createFractures, createImpact, inks, kinds, sizes, webQuads } from '../impact.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
let roll = 7; const rnd = () => (roll = roll * 16807 % 2147483647) / 2147483647, any = list => list[Math.floor(rnd() * list.length)]
// Every change of the whole picture, with its time, while blows land at every chance.
function storm(seconds, step, { calm = false, chance = 1 } = {}) {
  const impact = createImpact(code, { calm }), changes = []; let t = 0, was = 0
  while (t < seconds) {
    if (rnd() < chance) impact.hit({ x: rnd() * 9, y: 1, z: rnd() * 9, size: any(sizes), kind: any(kinds), dir: rnd() * 6 })
    const dt = step(); t += dt; const amount = impact.step(dt)?.amount ?? 0; if (amount !== was) changes.push(t); was = amount
  }
  return changes
}
test('the whole picture never flashes faster than is safe, whatever the blows or the frame rate', () => {
  const rates = [() => 1 / 60, () => 1 / 144, () => 1 / 30, () => .1, () => .002 + rnd() ** 3 * .24, () => rnd() < .02 ? .6 : 1 / 60]
  for (const step of rates) for (const chance of [1, .2, .02]) {
    const seen = storm(60, step, { chance }); assert.ok(seen.length > 8, 'impact frames do happen')
    // In, out, in, out: from the end of one drawing to the start of the next.
    for (let i = 2; i < seen.length; i += 2) assert.ok(seen[i] - seen[i - 1] >= .78, `a new drawing ${seen[i] - seen[i - 1]} s after the last`)
    for (let i = 3; i < seen.length; i++) assert.ok(seen[i] - seen[i - 3] > 1, `four changes in ${seen[i] - seen[i - 3]} s`)
  }
})
test('comfort mode never changes the whole picture, and is gentle with the rest', () => {
  assert.equal(storm(20, () => 1 / 60, { calm: true }).length, 0)
  for (const kind of kinds) {
    const calm = createImpact(code, { calm: true }); calm.hit({ size: 'big', kind }); let still = 0
    for (let f; f = calm.step(1 / 60);) { assert.ok(!f.amount && f.zoom === 1 && !f.sink && f.lines < .401 && f.shock.strength < .401, kind); still += f.still }
    assert.ok(still > 8, 'the pause itself is kept')
  }
})
test('no page or ink is saturated red or pure white', () => {
  for (const [name, { page, ink, hot }] of Object.entries(inks)) { for (const [r, g, b] of [page, ink, hot]) assert.ok(r < .1 || r / (r + g + b) < .8, name); assert.ok(Math.max(...page) <= .9, name) }
  assert.deepEqual(Object.keys(inks), kinds)
})
// Plays one blow out and says how long, in milliseconds, each part of it was on screen.
function timed(kind, size, make = createImpact) {
  const i = make(code), out = { gather: 0, ink: 0, release: 0, still: 0 }; if (make === createBeat) i.hit(kind, size); else i.hit({ kind, size })
  for (let n = 0; n < 200; n++) { const f = i.step(1 / 60), o = make === createBeat ? i : f; if (o?.stage) { out[o.stage] += 1000 / 60; out.still += (make === createBeat ? !i.pace : f.still) ? 1000 / 60 : 0 } } return out
}
test('a great blow gathers, stands long enough to be seen, and lets go', () => {
  for (const kind of kinds) {
    const big = timed(kind, 'big'), medium = timed(kind, 'medium'), last = timed(kind, 'final'), small = createImpact(code)
    assert.ok(big.gather >= 30 && big.gather <= 100 && big.ink >= 595 && big.ink <= 910 && big.still >= 500, `${kind} ${JSON.stringify(big)}`)
    assert.ok(medium.ink >= 195 && medium.ink <= 270 && medium.still > 60, `${kind} ${JSON.stringify(medium)}`); assert.ok(last.ink >= 1350 && last.ink < 1450)
    small.hit({ kind, size: 'small' }); for (let f; f = small.step(1 / 60);) assert.ok(!f.amount && !f.still, 'a small one never stops the fight')
  }
})
test('the rules and the picture keep the same beat', () => {
  for (const kind of kinds) for (const size of ['medium', 'big', 'final']) { const a = timed(kind, size), b = timed(kind, size, createBeat); for (const k of ['gather', 'ink', 'still']) assert.ok(Math.abs(a[k] - b[k]) < 1, `${kind} ${size} ${k}`) }
  const beat = createBeat(code); assert.equal(beat.hit('cut', 'small'), false); assert.equal(beat.step(1 / 60), 1); for (let i = 0; i < 60; i++) beat.step(1 / 60)
  assert.equal(beat.hit('cut', 'big'), true); assert.equal(beat.hit('boss', 'big'), false, 'busy'); let slow = 1; for (let i = 0; i < 25; i++) { const p = beat.step(1 / 60); if (beat.stage === 'ink') { assert.ok(p <= slow); slow = p } } assert.equal(slow, 0)
})
test('one of the greatest that lands a hair too soon waits for its drawing instead of losing it', () => {
  const i = createImpact(code); i.hit({ kind: 'boss', size: 'medium' }); while (i.step(1 / 60)?.stage !== 'release'); for (let n = 0; n < 36; n++) i.step(1 / 60)
  i.hit({ kind: 'boss', size: 'final' }); let gather = 0, ink = 0; for (let f; f = i.step(1 / 60);) { gather += f.stage === 'gather'; ink += f.amount } assert.ok(gather > 7 && gather < 19 && ink > 40, `${gather} ${ink}`)
})
test('in one piece: the ink comes once, the picture closes in as it stands and the ring runs on after', () => {
  for (const kind of kinds) for (const size of ['medium', 'big']) {
    const impact = createImpact(code); assert.equal(impact.step(1 / 60), null); impact.hit({ x: 3, y: 1, z: -2, size, kind, dir: [0, 0, -1] }); let radius = 0, zoom = 1, turns = 0, was = 0, seed
    for (let f; f = impact.step(1 / 60);) { turns += f.amount !== was; was = f.amount; assert.ok(f.shock.radius >= radius && f.zoom >= 1 && f.zoom < 1.14); if (f.stage === 'ink') { assert.ok(f.zoom >= zoom - 1e-6 && !f.shock.strength); zoom = f.zoom; seed ??= f.seed; assert.equal(f.seed, seed, 'the same drawing throughout') } radius = f.shock.radius; assert.deepEqual(f.at, [3, 1, -2]); assert.equal(f.kind, kind) }
    assert.equal(turns, 2); assert.ok(radius > 3)
  }
})
test('a blow is drawn even on a very late frame, and none cuts into a picture already inked', () => {
  const i = createImpact(code); i.hit({ size: 'big', kind: 'cut' }); i.step(.5); assert.equal(i.step(.6).amount, 1)
  const j = createImpact(code); assert.equal(j.hit({ kind: 'cut', x: 1 }), true); assert.equal(j.hit({ kind: 'boss', x: 5 }), false); let f; while ((f = j.step(1 / 60)).stage !== 'release') { assert.equal(f.kind, 'cut'); assert.equal(f.at[0], 1) }
  assert.equal(j.hit({ kind: 'cut', size: 'small', x: 7 }), false, 'a small one does not cut the flight short'); assert.equal(j.hit({ kind: 'execute', size: 'medium', x: 5 }), true); const g = j.step(1 / 60); assert.equal(g.amount, 0, 'too soon for a second flash'); assert.ok(g.lines > 0); assert.equal(g.at[0], 5)
  assert.throws(() => createImpact(code).hit({ kind: 'nonsense' })); assert.throws(() => createImpact(code).hit({ size: 'huge' }))
})
test('strokes are sound, repeat for a seed and differ between kinds', () => {
  const draw = (kind, seed) => { const i = createImpact(code); i.hit({ size: 'big', kind, seed }); return Array.from(i.step(1 / 60).rays) }, looks = new Set()
  for (const kind of kinds) { const a = draw(kind, 11); assert.deepEqual(a, draw(kind, 11)); assert.notDeepEqual(a, draw(kind, 12)); looks.add(a.join()); assert.equal(a.length, 512); const drawn = a.filter((v, i) => i % 4 === 1 && v > 0).length; assert.ok(a.every(Number.isFinite) && drawn > 5 && drawn < 120, `${kind} has ${drawn} strokes`) } assert.equal(looks.size, kinds.length)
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
test('a small hit draws its strokes and ring but never the whole picture, and does not hold up a great one', () => {
  const impact = createImpact(code); impact.hit({ kind: 'execute', size: 'small' }); const a = impact.step(1 / 60); assert.equal(a.amount, 0); assert.ok(a.lines > 0); for (let i = 0; i < 10; i++) assert.equal(impact.step(1 / 60)?.amount ?? 0, 0); assert.equal(impact.hit({ size: 'big', kind: 'execute' }), true); let ink = 0; for (let f; f = impact.step(1 / 60);) ink += f.amount; assert.ok(ink > 20)
})
test('great blows burn or show bone, small ones and comfort mode never do', () => {
  const seen = new Set(); for (let i = 0; i < 12; i++) { const p = createImpact(code); p.hit({ kind: 'cut', size: 'big', seed: i }); seen.add(p.step(1 / 60).blaze) } assert.deepEqual([...seen].sort(), [1, 2])
  for (const [o, calm, want] of [[{ kind: 'boss', size: 'final' }, false, 2], [{ kind: 'cut', size: 'small' }, false, 0], [{ kind: 'boss', size: 'final' }, true, 0]]) { const p = createImpact(code); p.calm = calm; p.hit(o); assert.equal(p.step(1 / 60).blaze, want) }
})
