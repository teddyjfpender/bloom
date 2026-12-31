// The hall in play: what arena.js says, felt by real bodies.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve } from '../schema.js'
import { createPlay, kinds } from '../play.js'
import { tune } from '../arena.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden'), still = { x: 0, y: 0, aim: 0 }
const make = () => { const p = createPlay({ code, contact: () => contactTime(doc), seed: 5 }); p.step(1 / 60, still, doc); for (const f of p.state.foes) Object.assign(f, { out: true, idle: -1e9 }); return p }
const put = (p, i, kind, x, z, more) => Object.assign(p.state.foes[i], { kind, out: false, rise: 0, x, z, yaw: 0, hp: kinds[kind].hp, max: kinds[kind].hp, daze: 60, move: null, reel: 0, poise: 0, flung: 0, spent: true, gripped: false, fuse: 0, blow: [0, 0, 0], vx: 0, vz: 0, mx: 0, mz: 0, bare: false, mark: false, ...more })
const run = (p, seconds, input = {}) => { const told = []; for (let i = 0; i < seconds * 60; i++) { p.step(1 / 60, { ...still, ...input }, doc); told.push(...p.state.events.splice(0)); for (const f of p.state.foes) if (f.out) f.idle = -1e9 } return told }
test('one heavy cut and a few light ones bring a pillar down on whoever stands under it', () => {
  const p = make(), s = p.state; Object.assign(s, { x: -5, z: -3.1, yaw: Math.PI / 2 }); put(p, 0, 'pilgrim', -7.05, 3.2); put(p, 1, 'bearer', -7.05, 4.6); const told = []
  for (let i = 0; i < 12 && !told.some(e => e.type === 'topple'); i++) told.push(...run(p, .6, { aim: Math.PI / 2, slash: i % 2 === 0 })); assert.ok(told.some(e => e.type === 'topple')); told.push(...run(p, tune.pillar.warn + .2)); assert.ok(told.some(e => e.type === 'crash')); assert.ok(s.foes[0].out); assert.ok(s.foes[1].hp < kinds.bearer.hp || s.foes[1].reel > 0); assert.equal(s.health, s.full, 'it fell on the one who cut it')
})
test('a brute that charges into a pillar brings it down and is left open', () => {
  const p = make(), s = p.state, f = s.foes[0], told = []; put(p, 0, 'bearer', -4.2, -2.5, { wait: 9 }); for (let i = 0; i < 60 * 9 && !told.some(e => e.type === 'topple'); i++) { s.health = s.full; Object.assign(s, { x: -10.6, z: -2.5 }); if (!f.move) Object.assign(f, { x: -4.2, z: -2.5, daze: 0, wait: 0, yaw: -Math.PI / 2 }); told.push(...run(p, 1 / 60)) }
  assert.ok(told.some(e => e.type === 'topple')); assert.ok(told.some(e => e.type === 'staggered')); assert.ok(f.reel > 0)
})
test('fire burns whoever stands in it and a dash goes through', () => {
  const p = make(), s = p.state; Object.assign(s, { x: 11.4, z: -7 }); put(p, 0, 'pilgrim', 13, -7); const told = run(p, 9); assert.ok(told.filter(e => e.type === 'wounded').length >= 2); assert.ok(s.foes[0].out || s.foes[0].hp < kinds.pilgrim.hp)
  const q = make(), t = q.state; Object.assign(t, { x: 11.4, z: -5 }); run(q, 6.6); assert.equal(t.health, t.full); const past = run(q, .5, { y: 1, charge: true }); assert.ok(t.z < -8); assert.equal(t.health, t.full); assert.ok(past.some(e => e.type === 'charge'))
})
test('the bell stops the crowd, and nobody passes a wall', () => {
  const p = make(), s = p.state; Object.assign(s, { x: -9.2, z: -8.4 }); put(p, 0, 'pilgrim', -3, -4, { daze: 0, wait: 9 }); const told = run(p, .4, { slash: true }).concat(run(p, 1, {})); assert.ok(told.some(e => e.type === 'toll')); assert.ok(s.foes[0].daze > .3)
  Object.assign(s, { x: -9.2, z: -8.4 }); run(p, 3, { y: 1 }); assert.ok(s.z > -9.5, 'walked through the bell house')
})
