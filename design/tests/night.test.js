// The story, the hall and the fight joined up, played through the real rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve } from '../schema.js'
import { createPlay } from '../play.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden'), still = { x: 0, y: 0, aim: 0 }
const make = (night = {}, seed = 5) => createPlay({ code, contact: clip => contactTime(doc, clip), seed, night: () => ({ class: 'warden', ...night }) })
const run = (p, seconds, input = {}, each) => { const told = []; for (let i = 0; i < seconds * 60; i++) { p.state.health = p.state.full; p.step(1 / 60, { ...still, ...input }, doc); told.push(...p.state.events.splice(0)); each?.(p.state) } return told }
const slay = s => { for (const f of s.foes) if (!f.out) { f.vow = false; f.hp = .01 } }
// Stand at the goal and let everything burn, until something is true.
const until = (p, done, limit = 160) => { const told = []; for (let i = 0; i < limit * 4 && !done(p.state); i++) { if (p.state.reward?.near) p.collect(); if (p.state.offer) p.choose(0); told.push(...run(p, .25, { slash: i % 2 > 0 }, s => { const g = s.goal; if (['hold', 'walk', 'reward'].includes(g.type)) { s.x = g.x; s.z = g.z } slay(s) })) } assert.ok(done(p.state), 'it never came: ' + done); return told }
test('a lamp catches when its stage is won, and the hall shows it before the walk is over', () => {
  const p = make(), s = p.state; assert.equal(s.arena.lit, 0); p.begin(3); run(p, .1); assert.equal(s.arena.lit, 2)
  const told = until(p, s => s.goal.type === 'walk'); assert.equal(s.arena.lit, 3); assert.equal(s.stage, 3); assert.ok(told.some(e => e.type === 'lamp' && e.n === 3)); assert.ok(told.some(e => e.type === 'doorshut')); assert.equal(told.filter(e => e.type === 'knock').length, 3)
})
test('gates open behind the player only after the breath, with a warning first', () => {
  const p = make(), s = p.state; p.begin(3); let warned = 0; const told = []; for (let i = 0; i < 240 && !s.tale.half; i++) { told.push(...run(p, .25, {}, s => { s.x = s.goal.x; s.z = s.goal.z; slay(s) })); if (!s.tale.half) assert.ok(!told.some(e => e.type === 'turned')) } warned = s.arena.favoured.length; told.push(...run(p, .5)); assert.ok(told.some(e => e.type === 'turned')); run(p, 2); assert.ok(s.arena.favoured.length > warned)
})
test('Falling House starts with every pillar cracked, and an ordinary night does not', () => { const state = night => make(night).state.arena.props.filter(p => p.kind === 'pillar').map(p => p.state); assert.ok(state({ mods: ['falling'] }).every(k => k === 'cracked')); assert.ok(state({}).every(k => k === 'standing')) })
test('nothing can hurt the player once the Prior is down, and what landed the last blow is remembered', () => {
  const p = make(), s = p.state; p.begin(7); run(p, 1); s.tale.phase = 'dawn'; const f = s.foes.find(f => f.kind === 'prior'); Object.assign(s, { x: f.x, z: f.z + 1.5, grace: 0 }); s.bolts.push({ x: s.x, y: 1, z: s.z, vx: 0, vz: 0, mine: false, hit: 50, from: f }); p.step(1 / 60, still, doc); assert.ok(!s.events.some(e => e.type === 'wounded'))
  const q = make(), t = q.state; q.begin(1); run(q, .2); t.grace = 0; t.bolts.push({ x: t.x, y: 1, z: t.z, vx: 0, vz: 0, mine: false, hit: 5, from: f }); q.step(1 / 60, still, doc); assert.equal(t.last, 'volley')
})
test('the pack still comes at somebody with their back to a corner', async () => {
  const { siege } = await import('../../tools/siege.mjs'); const m = siege('corner', { seed: 2, stage: 6 }); assert.ok(m.hits > 1, `${m.hits} hits in 45 s`); assert.equal(m.blind, 0)
})
test('the ending kneels, sends up seven lights and cannot be walked out of', () => {
  const p = createPlay({ code, seed: 7, contact: c => contactTime(doc, c) }), s = p.state; p.begin(7); const told = []
  const go = (t, more = {}) => { for (let i = 0; i < t * 60 && !s.over; i++) { p.step(1 / 60, { x: 0, y: 0, aim: 0, ...more }, doc); told.push(...s.events.splice(0)) } }
  for (let i = 0; i < 60 * 80 && s.tale.phase === 'fight'; i++) { s.health = s.full; const b = s.boss; if (b && !b.out && !['rend', 'crush'].includes(s.clip)) { b.reel = 3; b.hp = Math.min(b.hp, b.max * .02 + 1); s.x = b.x; s.z = b.z + 2.6 } go(1 / 60, { slash: i % 12 < 3 }) }
  go(5); assert.equal(s.tale.phase, 'last'); Object.assign(s, { x: 2.6, z: -26 }); go(.1, { slash: true }); assert.equal(s.tale.phase, 'dawn'); assert.equal(s.tale.lamps, 7)
  go(8.5); assert.equal(s.clip, 'kneel'); assert.equal(s.tale.risen, 7); assert.ok(Math.hypot(s.x - s.goal.x, s.z - s.goal.z) < .5, 'the suit walks round the altar to its place'); go(1, { y: 1, slash: true, charge: true, fire: true }); assert.equal(s.clip, 'kneel'); go(6); assert.equal(s.over, 'won')
  assert.deepEqual([...new Set(told.map(e => e.type).filter(t => ['slab', 'climb', 'daybreak', 'kneel'].includes(t)))].sort(), ['climb', 'daybreak', 'kneel', 'slab'])
})
