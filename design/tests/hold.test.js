// What a held impact frame does to the fight: nothing moves, nobody is hurt, no press is lost.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve } from '../schema.js'
import { attacks, createPlay, kinds } from '../play.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden')
const still = { x: 0, y: 0, aim: 0, slash: false, charge: false, burst: false, parry: false }
const make = (x = 0, z = -2.2, more = {}) => {
  const p = createPlay({ code, contact: clip => contactTime(doc, clip) }); p.step(1 / 60, still, doc); for (const f of p.state.foes) Object.assign(f, { out: true, idle: -1e9 })
  Object.assign(p.state.foes[0], { kind: 'bearer', out: false, idle: 0, rise: 0, x, z, yaw: Math.PI, hp: 1e6, max: 1e6, size: 1, blow: [0, 0, 0], vx: 0, vz: 0, mx: 0, mz: 0, reel: 0, daze: 99, poise: 0, spent: true, wait: 99, move: null, ...more }); p.state.clock = 20; p.state.events.length = 0; return p
}
const tick = (p, input = {}) => { p.step(1 / 60, { ...still, ...input }, doc); return p.state.events.splice(0) }
// Runs to the release and returns how many ticks of it stood quite still.
const through = (p, input = () => ({})) => { let held = 0, n = 0; const told = []; while (p.state.staged && n++ < 90) { told.push(...tick(p, input(n))); if (p.state.staged && !p.state.slow) held++ } return { held, n, told } }
test('a big one stands still for a quarter of a second and more, a small one never stops the fight', () => {
  const p = make(), s = p.state; assert.equal(p.impact('cut', 'small', [0, 1, -2]), 'small'); assert.equal(s.staged, null); s.clock += 5
  assert.equal(p.impact('cut', 'big', [0, 1, -2], [1, 0, 0]), 'big'); const { held, n, told } = through(p); assert.ok(held >= 32 && n < 58, `${held} of ${n}`); assert.deepEqual(told.filter(e => e.type === 'release').map(e => [e.kind, e.size]), [['cut', 'big']]); assert.equal(s.freeze, 0); tick(p); assert.equal(s.slow, 1)
})
test('nothing moves and nobody is hurt while it stands', () => {
  const p = make(0, -2.0, { daze: 0 }), s = p.state, f = s.foes[0]; Object.assign(f, { move: attacks.slam ?? Object.values(attacks)[0], name: 'slam', t: 0, landed: false, feint: false, pace: 1 }); f.t = f.move.wind - .02; const health = s.health
  p.impact('execute', 'big', [0, 1, -2]); let was = null; while (s.staged) { tick(p, { x: 1, y: 1 }); if (s.staged && !s.slow) { const now = [s.x, s.z, s.clock, s.time, f.x, f.z, f.t]; if (was) assert.deepEqual(now, was); was = now } } assert.ok(was); assert.equal(s.health, health)
})
for (const [name, key, clip] of [['strike', 'slash', 'slash'], ['dash', 'charge', 'charge'], ['guard', 'parry', 'parry']]) test(`a ${name} tapped while it stands is answered as it lets go`, () => {
  const p = make(), s = p.state; p.impact('slam', 'big', [0, 1, -2]); through(p, n => ({ [key]: n > 9 && n < 13 })); for (let i = 0; i < 3 && s.clip !== clip; i++) tick(p); assert.equal(s.clip, clip)
})
test('a strike button held all the way through is not a new press', () => {
  const p = make(), s = p.state; tick(p, { slash: true }); const swings = []; p.impact('slam', 'big', [0, 1, -2]); const { told } = through(p, () => ({ slash: true })); swings.push(...told.filter(e => e.type === 'swing')); for (let i = 0; i < 3; i++) swings.push(...tick(p, { slash: true }).filter(e => e.type === 'swing')); assert.equal(swings.length, 0)
})
test('asked for on every tick, big ones stay apart and the rest shrink', () => {
  const p = make(), s = p.state, at = { big: [], medium: [], small: [] }; for (let i = 0; i < 60 * 180; i++) { const size = p.impact('cut', 'big', [0, 1, -2]); if (size) at[size].push(s.clock); tick(p) }
  for (let i = 1; i < at.big.length; i++) assert.ok(at.big[i] - at.big[i - 1] >= 14); const inked = [...at.big, ...at.medium].sort((a, b) => a - b); for (let i = 1; i < inked.length; i++) assert.ok(inked[i] - inked[i - 1] >= 1.1); assert.ok(at.big.length > 3 && at.small.length > 3); assert.equal(at.medium.length, 0)
})
test('a dash that kills is drawn when the last great blow is a while back', () => {
  const p = make(0, -2.6, { kind: 'pilgrim', hp: 1, max: 10 }), s = p.state;
  const told = []; for (let i = 0; i < 40; i++) told.push(...tick(p, { charge: i < 3, y: 1 })); assert.ok(s.foes[0].out, 'the dash kills'); const e = told.find(e => e.type === 'impact' && e.size !== 'small'); assert.equal(e?.kind, 'thrust'); assert.equal(e.size, 'big')
})
