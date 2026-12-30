import test from 'node:test'
import assert from 'node:assert/strict'
import { heightAt } from '../data/map.js'
import { gridOf } from '../tools/bot.mjs'
import { start } from './rig.js'
const put = (r, x, z, yaw = 0) => { r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.me.vx = r.me.vz = r.me.vy = 0; r.input.yaw = yaw }
const look = (r, x, z, tx, tz) => put(r, x, z, Math.atan2(x - tx, z - tz)), sweep = r => { for (const f of r.s.foes) if (f.on && f.state !== 8 && f.state !== 0 && f !== r.s.foes[r.world.boss - 1]) { f.on = 0; f.state = 8 } }
const hold = (r, seconds) => { const { x, z, y } = r.me, all = []; for (let i = 0; i < seconds * 60; i++) { r.me.x = x; r.me.z = z; r.me.y = y; r.me.hp = 100; all.push(...r.tick(['use'])) } r.tick(); return all }
const free = (x, z, water = -2.4) => gridOf(0x1ff, water)[Math.floor((z + 24) * 2) * 144 + Math.floor((x + 36) * 2)]
// Next to a point, facing it.
const to = (r, x, z, id) => { for (const d of [.7, 1, 1.3]) for (let a = 0; a < 6.28; a += .5) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (!free(px, pz, r.world.water) || Math.abs(heightAt(px, pz) - heightAt(x, z)) > .4) continue; look(r, px, pz, x, z); r.tick(); if (r.me.use_kind === 50 && r.me.use_id === id) return true } return false }

test('everything the story hides lies where a person can stand, on any night', () => {
  for (let seed = 1; seed < 25; seed++) { const r = start(seed); r.world.open = 0x1ff; for (const t of r.s.things) if (t.on) { let ok = false; for (const [a, b] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) if (free(t.x + a, t.z + b)) ok = true; assert.ok(ok, `thing ${t.kind}/${t.state} at ${t.x}, ${t.z}`) } }
})
test('the turbines: thrown over, held twelve seconds, lost if you walk away', () => {
  const r = start(2); r.world.open = 0x1ff; r.world.phase_t = 999; look(r, 0, -19.3, 0, -20.2); r.tick(); assert.equal(r.me.use_kind, 10); hold(r, 1.4); assert.equal(r.world.power, 0); assert.equal(r.world.spare[5], 1); for (let i = 0; i < 300; i++) { put(r, 0, -19); r.tick() } const half = r.world.quest_t; assert.ok(half > .3 && half < .6); for (let i = 0; i < 60 * 5; i++) { put(r, 0, 4); r.tick() } assert.equal(r.world.spare[5], 0, 'they run down'); assert.equal(r.world.power, 0); look(r, 0, -19.3, 0, -20.2); r.tick(); hold(r, 1.4); for (let i = 0; i < 60 * 13; i++) { put(r, 0, -19); r.me.hp = 100; r.tick() } assert.equal(r.world.power, 1); assert.equal(r.world.quest, 1)
})
test('the whole of the Long Call can be done, and ends both ways', () => {
  for (const end of [0, 1]) {
    const r = start(7); const w = r.world, steps = [], note = ev => steps.push(...ev.filter(e => e.tag === 94).map(e => e.kind)); w.open = 0x1ff; w.power = 1; w.phase_t = 9999; w.tide = 0; w.water = w.water_to = -2.4; const go = (x, z, id, secs = 1.6) => { assert.ok(to(r, x, z, id), `step ${id} cannot be reached at ${x}, ${z}; have ${r.me.use_kind}/${r.me.use_id}`); assert.equal(r.me.use_why, 0, `step ${id} says ${r.me.use_why}`); note(hold(r, secs)) }
    for (const k of [80, 81, 82, 83]) go(r.s.things[k].x, r.s.things[k].z, 11, .5); assert.equal(w.quest, 2)
    // The Diver's own round is in round.test.js; here her key is laid down.
    Object.assign(r.s.things[87], { on: 1, kind: 13, state: 30, ttl: 999, x: 4, y: 0, z: 4 }); go(4, 4, 12, .5); assert.equal(w.quest, 3)
    go(-3.7, 30, 1); for (const [x, z] of [[-28, 20.4], [-24, 19.2], [-20, 20.4]]) go(x, z, 2, 1.6); assert.equal(w.spare[5], 2); let water = w.water; for (let i = 0; i < 60 * 70 && !(w.quest_bits & 2048); i++) { put(r, -14, 21); r.me.hp = 100; note(r.tick()); if (i % 20 === 0) sweep(r) } assert.ok(w.quest_bits & 2048, 'the bell is up'); assert.ok(w.water > water + .3, 'and the sea is on its way back'); assert.equal(w.quest, 4)
    for (const k of [84, 85, 86]) { go(r.s.things[k].x, r.s.things[k].z, 3, .5); assert.ok(r.me.carry); go(22, .5, 4, .5); assert.equal(r.me.carry, 0) } assert.equal(w.quest, 5)
    for (let i = 0; i < 60 * 200 && w.phase !== 0; i++) { r.me.hp = 100; r.tick(); sweep(r) } w.phase_t = 9999; go(20.75, -13, 5); assert.ok(to(r, 20.75, -13, 6)); const { x, y, z } = r.me; const tap = n => { for (let i = 0; i < n + 14; i++) { Object.assign(r.me, { x, y, z }); note(r.tick(i < n ? ['use'] : [])) } }
    tap(6); assert.equal(w.spare[4], 0, 'a wrong one starts it over'); for (const n of [24, 6, 24, 24, 24]) tap(n); assert.ok(w.quest_bits & 1 << 16); assert.equal(w.quest, 6)
    w.round = 11; assert.ok(to(r, 22, .5, 7)); assert.equal(r.me.use_why, 12, 'not before round twelve'); w.round = 12; go(22, .5, 7, 1.4); assert.equal(w.phase, 3); let bell = false; for (let i = 0; i < 60 * 240 && !(w.quest_bits & 1 << 17); i++) { r.me.hp = r.me.hp_max; if (i % 40 === 0) sweep(r); put(r, 30.5, 7.4, Math.PI); const near = r.me.use_kind === 50 && r.me.use_id === 8 && r.me.use_why === 0; if (near) bell = true; if (w.boss) { const f = r.s.foes[w.boss - 1]; f.hp = Math.max(f.hp, 900) } note(r.tick(near ? ['use'] : [])) }
    assert.ok(bell, 'she comes to the glass'); assert.ok(w.quest_bits & 1 << 17); assert.equal(r.foes().length, 0, 'they lie down'); r.run(60 * 6); assert.equal(w.spare[1], 2); r.ask(1, end); r.run(2); if (end === 0) assert.equal(w.over, 3); else { assert.equal(w.over, 0); assert.equal(w.night, 1); assert.equal(w.phase, 0) } assert.equal(w.quest, 7); for (const k of [20, 21, 22, 28, 24, 27, 26, 30, 31, 32, 33, 35]) assert.ok(steps.includes(k), `the page is told of ${k}`)
  }
})
test('a hard blow makes you drop the prism, and it can be picked up again', () => {
  const r = start(5); r.world.phase_t = 999; r.me.carry = 2; r.run(5); assert.equal(r.me.carry, 2); r.world.phase_t = 0; for (let i = 0; i < 60 * 60 && r.me.carry; i++) r.tick(); assert.equal(r.me.carry, 0); const t = r.s.things[85]; assert.equal(t.on, 1); assert.equal(t.kind, 14); assert.ok(Math.hypot(t.x - r.me.x, t.z - r.me.z) < 1)
})
test('the beam of the great light goes where you look and stops them', () => {
  const r = start(3); r.world.open = 0x1ff; r.world.power = 1; r.world.quest_bits = 0x1fffff & ~(1 << 17); r.world.round = 12; r.world.phase_t = 999; look(r, 21.2, .5, 22, .5); r.tick(); hold(r, 1.4); assert.equal(r.world.phase, 3); let hurt = 0; for (let i = 0; i < 60 * 25; i++) { put(r, 21, 6); r.me.hp = 100; const f = r.foes().filter(f => f.state !== 0)[0]; if (f) r.face(f.x, f.z, f.y + .2); for (const e of r.tick()) if (e.tag === 30 && e.a === 3) hurt++ } assert.ok(hurt > 4, `${hurt} touches`)
})
