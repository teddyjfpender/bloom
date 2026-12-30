import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
// Hold the round open with nobody in it, so that only the sea acts.
const hold = (rig, special = 0) => { rig.world.phase = 1; rig.world.special = special; rig.me.hp = 100 }
const wait = (rig, ticks, special, at) => { const all = []; for (let i = 0; i < ticks; i++) { hold(rig, special); if (at) [rig.me.x, rig.me.y, rig.me.z] = at; all.push(...rig.tick().map(e => ({ ...e, t: i }))) } return all }
test('lightning gives three seconds, and never falls near the player before round 4', () => {
  for (const round of [1, 6]) { const rig = start(9); rig.world.round = round; let warned = 0, near = 0; for (let i = 0; i < 60 * 240; i++) { hold(rig); rig.world.round = round; [rig.me.x, rig.me.y, rig.me.z] = [6, 0, 14]; if (rig.world.bolt_t > .1) warned++; for (const e of rig.tick()) if (e.tag === 63) { const d = Math.hypot(e.x - 6, e.z - 14); if (d < 20) { near++; assert.ok(warned >= 170, 'warned for ' + warned + ' ticks'); assert.ok(d > 3) } warned = 0 } }
    if (round < 4) assert.equal(near, 0); else assert.ok(near > 2, near + ' near') }
})
test('Big Water: a warning, then a wave, again and again', () => {
  const rig = start(4); rig.world.round = 10; const all = wait(rig, 60 * 60, 2, [6, 0, 14]), warn = all.filter(e => e.tag === 61), wave = all.filter(e => e.tag === 62); assert.ok(wave.length >= 3, wave.length + ' waves')
  wave.forEach((w, i) => { const ahead = (w.t - warn[i].t) / 60; assert.ok(ahead > 2.3 && ahead < 2.8, 'warned ' + ahead); assert.equal(w.kind, warn[i].kind) })
})
test('the wave hurts who stands on the open mole, and no one in the yard', () => {
  const lost = at => { const rig = start(4); rig.world.round = 10; let low = 100; for (let i = 0; i < 60 * 30; i++) { hold(rig, 2); [rig.me.x, rig.me.y, rig.me.z] = at; rig.tick(); low = Math.min(low, rig.me.hp) } return 100 - low }
  assert.ok(lost([8, .6, 30]) > 10); assert.equal(lost([6, 0, 14]), 0)
})
test('the storm takes something at rounds 4, 7, 10 and 13, once each', () => {
  const rig = start(2), seen = []; for (const r of [1, 4, 7, 10, 13, 20]) { rig.world.round = r; for (const e of wait(rig, 30, 0, [6, 0, 14])) if (e.tag === 67) seen.push([r, e.kind]) } assert.deepEqual(seen, [[4, 1], [7, 2], [10, 3], [13, 4]])
})
