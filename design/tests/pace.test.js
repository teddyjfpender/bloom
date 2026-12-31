import test from 'node:test'
import assert from 'node:assert/strict'
import { createPace } from '../pace.js'
// A machine that needs `full` seconds for a full picture, on a 60 Hz screen that shows only whole frames.
const run = (p, full, secs, quiet = () => false) => { let t = 0, steps = 0; while (t < secs) { const dt = Math.ceil(full * p.share ** 2 * 60 - 1e-6) / 60; t += dt; if (p.step(dt, quiet(t))) steps++ } return steps }
test('a quick machine keeps the full picture, hiccups or not', () => { const p = createPace(); for (let i = 0; i < 3600; i++) p.step(i % 40 ? 1 / 60 : .1); assert.equal(p.share, 1); const q = createPace(); run(q, .012, 60, () => true); assert.equal(q.share, 1) })
test('a slow machine reaches 60 frames a second in small steps and stops there', () => { for (const full of [.018, .025, .04]) { const p = createPace(), steps = run(p, full, 20); assert.ok(full * p.share ** 2 <= 1 / 60 + 1e-6, `${full} s: ${p.share}`); assert.ok(p.share > Math.sqrt(1 / 60 / full) * .68, `${full} s went too far: ${p.share}`); assert.ok(steps < 8); assert.equal(run(p, full, 60), 0) } })
test('a very slow machine is helped as well, and never below the least', () => { const p = createPace(); for (let i = 0; i < 400; i++) p.step(.1, false, .5); assert.equal(p.share, .5) })
test('after a busy spell the picture gets finer again, only in quiet moments', () => { const p = createPace(); run(p, .022, 10); const low = p.share; assert.ok(low < 1); run(p, .010, 60); assert.equal(p.share, low); run(p, .010, 90, () => true); assert.equal(p.share, 1) })
test('on a slow machine it tries less and less often', () => { const p = createPace(); run(p, .022, 20); assert.ok(run(p, .022, 600, () => true) < 22) })
