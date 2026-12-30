// Every sound is made, is finite, starts promptly and is not silence; the score is
// the same each time and stays within what the sound card can carry.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { bank, jobs, RATE, roomOf, syllables } from '../loop/sound.js'
import { bar, home, paceOf, tune } from '../loop/score.js'
import { make } from '../loop/sound-worker.js'
const x = (await WebAssembly.instantiate(readFileSync(new URL('../wasm/sound.wasm', import.meta.url)))).instance.exports; x.__wasm_call_ctors?.(); const LONG = 262152, ptr = x.blood_alloc(LONG * 4, 16) >>> 0, m = { x, ptr, rate: RATE, u: new Uint32Array(x.memory.buffer, ptr, LONG), f: new Float32Array(x.memory.buffer, ptr, LONG) }
test('every sound in the bank is there to be heard', () => {
  const keys = new Set(), t0 = performance.now(); let secs = 0; for (const j of jobs(48000)) { assert.ok(!keys.has(j.key), j.key); keys.add(j.key); const w = make(m, j); secs += w.length / (j.rate ?? RATE); let top = 0, sum = 0; for (const v of w) { if (!Number.isFinite(v)) assert.fail(j.key + ' is not a number'); top = Math.max(top, Math.abs(v)); sum += v * v } assert.ok(w.length > 700, j.key); assert.ok(top > .3 && top <= 1, `${j.key} peaks at ${top}`); assert.ok(Math.sqrt(sum / w.length) > .01, j.key + ' is all but silent'); assert.ok(Math.abs(w.at(-1)) < .3 || j.id >= 120 && j.id < 130, j.key + ' ends in a click') }
  assert.ok(secs < 400); console.log(`${keys.size} sounds, ${secs.toFixed(0)} s, made in ${(performance.now() - t0).toFixed(0)} ms, ${(secs * RATE * 4 / 1e6).toFixed(0)} MB`)
})
test('the same number and seed make the same samples; another seed does not', () => { const j = { id: 31, seed: 5 }; assert.deepEqual(make(m, j), make(m, j)); assert.notDeepEqual(make(m, j), make(m, { id: 31, seed: 6 })) })
test('what warns you starts at once', () => { for (const n of ['windup', 'gurgle', 'scrape', 'net']) { const w = make(m, { id: bank[n][0], seed: 9 }); let at = 0; const top = Math.max(...w.map(Math.abs)); while (Math.abs(w[at]) < top * .12) at++; assert.ok(at / RATE < .16, `${n} is heard after ${(at / RATE).toFixed(2)} s`) } })
test('the tune stops a step short of home, and only the ending arrives', () => { assert.equal(tune.at(-1)[0][0], 64); assert.equal(home.at(-1)[0][0], 62); for (const t of [tune, home]) for (const b of t) assert.equal(b.reduce((n, [, l]) => n + l, 0), 6) })
test('more heat is more music, the Hush is nearly none, and nothing asks for too much', () => {
  const loud = (mood, heat) => { let n = 0; for (let b = 0; b < 8; b++) { const l = bar(mood, heat, b, { round: 9 }); assert.ok(l.length < 40); for (const o of l) { assert.ok(bank[o.name], o.name); assert.ok(o.at >= 0 && o.at < 6 && o.loud > 0 && o.loud < 1.2); n += o.loud } } return n }; assert.ok(loud('fight', 1) > loud('fight', .5) && loud('fight', .5) > loud('fight', 0)); assert.ok(loud('hush', 1) < 1); assert.deepEqual(bar('boss', .8, 5), bar('boss', .8, 5)); assert.ok(paceOf('fight', 1) < paceOf('fight', 0))
})
test('a line is a sound a syllable, and questions rise', () => { const n = syllables('Is it chained?'); assert.equal(n.length, 3); assert.ok(n.at(-1).lift > n[0].lift); assert.ok(syllables("You came! Boat's gone? Never mind. It's nearly morning.").length > 9); assert.equal(syllables('').length, 0) })
test('the cellar, a hall and the yard do not sound alike', () => { assert.deepEqual([roomOf(0, 5), roomOf(0, -14), roomOf(20, 21), roomOf(99, 99)], [0, 1, 2, 0]) })
