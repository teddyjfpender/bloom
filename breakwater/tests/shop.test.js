import test from 'node:test'
import assert from 'node:assert/strict'
import { heightAt, spots } from '../data/map.js'
import { guns, modern, capacity } from '../data/guns.js'
import { usesFor, useFor, DONE, READY } from '../data/uses.js'
import { inks } from '../data/ink.js'
import { prices } from '../data/shop.js'
import { start } from './rig.js'
const put = (r, x, z, yaw = 0) => { r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.me.vx = r.me.vz = r.me.vy = 0; r.input.yaw = yaw }
const rich = (seed = 2, night) => { const r = start(seed, night); r.world.phase_t = 9999; r.world.open = 0x1ff; r.world.power = 1; r.ask(4, 60000); return r }
// Stand by a spot, looking at it, wherever there is floor beside it.
export function by(r, name, offer) { const s = spots.find(p => p.name === name), [x, z] = s.at; for (const [a, b] of [[.9, 0], [-.9, 0], [0, .9], [0, -.9], [.6, .6], [-.6, .6], [.6, -.6], [-.6, -.6]]) { const h = heightAt(x + a, z + b); if (Number.isNaN(h) || Math.abs(h - heightAt(x, z)) > .3) continue; put(r, x + a, z + b, Math.atan2(a, b)); r.tick(); if (r.me.use_kind === s.kind && (s.kind === 12 || r.me.use_id === (offer ?? s.id) || s.kind === 10)) return s } throw Error('cannot use ' + name + ', have ' + r.me.use_kind) }
const hold = (r, seconds = 1.4) => { const { x, y, z } = r.me, all = []; for (let i = 0; i < seconds * 60; i++) { r.me.x = x; r.me.z = z; r.me.y = y; all.push(...r.tick(['use'])) } r.run(2); return all }

test('modern racks sell the pictured gun, refill it and offer a distinct refit', () => {
  for (const id of modern) {
    const r = rich(7, { weapon:id === 21 ? 22 : 21 })
    const sign = usesFor(r.world).find(u => u.kind === 20 && u.id === id)
    const name = guns[id].name
    assert.equal(sign.name, name)
    by(r, sign.key, id)
    assert.equal(useFor(r.s).name, name)
    assert.equal(sign.now(r.s).look, READY)
    assert.equal(r.me.use_cost,guns[id].price)
    const cash = r.me.salvage
    hold(r)
    const gun = r.s.arms[r.me.slot]
    assert.equal(gun.id,id,name)
    assert.equal(cash-r.me.salvage,sign.price)
    assert.equal(sign.now(r.s).look, DONE)
    gun.reserve = 0
    by(r, sign.key, id)
    assert.equal(r.me.use_cost, sign.price/2)
    assert.equal(sign.now(r.s).word, 'ROUNDS')
    hold(r)
    assert.equal(gun.reserve, guns[id].reserve)
    r.world.tank = 1
    by(r, 'tank')
    hold(r)
    assert.equal(gun.refit, 1)
    assert.equal(gun.mag,capacity(gun))
    gun.reserve = 0
    by(r, sign.key, id)
    assert.equal(r.me.use_cost, 4500)
    assert.equal(sign.now(r.s).price, r.me.use_cost)
  }
})

test('every place where something is sold can be stood at and used', () => {
  for (const s of spots.filter(s => [10, 20, 22, 23, 24, 25, 26].includes(s.kind))) { const r = rich(); if (s.kind === 10) r.world.power = 0; by(r, s.name); assert.equal(r.me.use_why, 0, s.name) }
})
test('four tattoos fit, a fifth when the bell is up, and each does its work', () => {
  const r = rich(); let cash = r.me.salvage; for (const [name, n] of [['ink anchor', 5], ['ink star', 6], ['ink rope', 7], ['ink swallow', 3]]) { by(r, name); const ev = hold(r); assert.ok(ev.some(e => e.tag === 89 && e.kind === n)); assert.equal(cash - r.me.salvage, inks[n - 1].price); cash = r.me.salvage; r.run(150) }
  assert.equal(r.me.hp_max, 160); by(r, 'ink shark'); assert.equal(r.me.use_why, 5); r.world.quest_bits = 1 << 11; r.tick(); assert.equal(r.me.use_why, 0); hold(r); assert.deepEqual([...r.me.ink], [5, 6, 7, 3, 4])
  put(r, 0, 3, 0); r.me.sprint = .01; r.run(60 * 9, ['sprint'], [0, 0]); assert.equal(r.me.sprint, 1, 'the swallow does not tire'); by(r, 'trap glass'); assert.equal(r.me.use_cost, prices.trap[0] / 2, 'rope halves a trap')
})
test('hold fast loads a third faster', () => {
  const time = ink => { const r = rich(); if (ink) r.me.ink[0] = 2; r.s.arms[0].mag = 0; r.s.arms[0].reserve = 48; let n = 0; for (; n < 900 && r.s.arms[0].mag < 6; n++) r.tick(); return n }; const a = time(false), b = time(true); assert.ok(b < a * .75 && b > a * .55, `${a} and ${b} ticks`)
})
test('the shark doubles the hook and closes wounds with it', () => {
  const blow = ink => { const r = start(3); r.ask(3, 7); if (ink) r.me.ink[0] = 4; r.me.hp = 40; for (let i = 0; i < 3000; i++) { const f = r.foes().filter(f => f.state === 1).sort((a, b) => Math.hypot(a.x - r.me.x, a.z - r.me.z) - Math.hypot(b.x - r.me.x, b.z - r.me.z))[0]; r.me.hp = 40; if (f) r.face(f.x, f.z, f.y + 1.2); const near = f && Math.hypot(f.x - r.me.x, f.z - r.me.z) < 1.7, ev = r.tick(near ? ['gaff'] : []), hit = ev.filter(e => e.tag === 30 && e.a === 2); if (hit.length) return { dead: ev.some(e => e.tag === 31), hp: r.me.hp, n: hit[0].value } } }
  const a = blow(false), b = blow(true); assert.equal(a.dead, false, 'at round seven one swing does not'); assert.equal(b.n, a.n * 2, 'twice as hard'); const c = start(3); c.me.ink[0] = 4; c.ask(3, 1); let healed = false; for (let i = 0; i < 3000 && !healed; i++) { const f = c.foes().filter(f => f.state !== 0)[0]; c.me.hp = 30; if (f) c.face(f.x, f.z, f.y + 1.2); const ev = c.tick(f && Math.hypot(f.x - c.me.x, f.z - c.me.z) < 1.7 ? ['gaff'] : []); if (ev.some(e => e.tag === 31)) { assert.ok(c.me.hp >= 54); healed = true } } assert.ok(healed)
})
test('a lifeline: down, a kill with the gun, up again, and what it costs', () => {
  const r = rich(4); by(r, 'ink pig'); hold(r); r.run(150); r.me.ink[1] = 3; assert.equal(r.me.lifelines, 1); r.world.phase_t = 0; r.ask(3, 2); let down = 0, up = 0; for (let i = 0; i < 60 * 90 && !up && !r.world.over; i++) { const f = r.foes().filter(f => f.state !== 0).sort((a, b) => Math.hypot(a.x - r.me.x, a.z - r.me.z) - Math.hypot(b.x - r.me.x, b.z - r.me.z))[0]; if (f && r.me.down > 0) { r.face(f.x + Math.sin(f.yaw) * .1, f.z + Math.cos(f.yaw) * .1, f.y + 1.55 * f.size); if (f.hp > 30) f.hp = 30 } if (!down) r.me.hp = Math.min(r.me.hp, 20); const ev = r.tick(r.me.down > 0 && f && i % 20 < 2 ? ['fire'] : []); if (ev.some(e => e.tag === 51)) down++; if (ev.some(e => e.tag === 52)) up++ }
  assert.equal(down, 1); assert.equal(up, 1); assert.equal(r.me.lifelines, 0); assert.deepEqual([...r.me.ink], [0, 0, 0, 0, 0], 'the pig and the newest are gone'); assert.equal(r.me.hp, r.me.hp_max); by(rich(4), 'ink pig'); r.world.phase = 0; r.world.phase_t = 999; r.world.open = 0x1ff; for (const f of r.s.foes) f.on = 0; by(r, 'ink pig'); assert.equal(r.me.use_cost, 1500, 'the next one costs more')
})
test('the tank wants power, a charge and 4,000, and makes a gun new', () => {
  const r = rich(); r.world.power = 0; r.world.tank = 0; by(r, 'tank'); assert.equal(r.me.use_why, 2); r.world.power = 1; r.tick(); assert.equal(r.me.use_why, 4); r.world.tank = 1; r.tick(); assert.equal(r.me.use_why, 0); const cash = r.me.salvage; hold(r); assert.equal(cash - r.me.salvage, 4000); assert.equal(r.s.arms[r.me.slot].refit, 1); assert.equal(r.world.tank, 0); r.tick(); assert.equal(r.me.use_why, 6)
})
test('the winch brings up two things and lets you keep one', () => {
  const kept = new Set(); for (let seed = 1; seed < 30; seed++) { const r = rich(seed); by(r, 'haul boat'); const cash = r.me.salvage; hold(r, .6); assert.equal(cash - r.me.salvage, prices.haul); r.run(60 * 6); const { haul_a: a, haul_b: b } = r.world; assert.ok(a && b && a !== b, `${a} and ${b}`); for (const h of [a, b]) kept.add(h); const t = r.s.things[89]; let ok = false; for (const [dx, dz] of [[.9, 0], [-.9, 0], [0, .9], [0, -.9]]) { if (Number.isNaN(heightAt(t.x + dx, t.z + dz))) continue; put(r, t.x + dx, t.z + dz, Math.atan2(dx, dz)); r.tick(); if (r.me.use_kind === 40 && r.me.use_id === b) { ok = true; break } } assert.ok(ok, 'the second can be taken'); hold(r, .5); assert.equal(r.world.haul_at, 0); if (b > 1 && b < 5) assert.ok([...r.s.arms].some(x => x.id === b && x.reserve === guns[b].reserve / 2)) } assert.ok(kept.size >= 4, [...kept].join(' '))
})
test('a bulkhead shuts one way for twelve seconds, once a round', () => {
  const r = rich(); r.ask(3, 3); put(r, .9, .8, 0); r.run(1); let ok = false; for (const x of [1.4, 1.2, -1.2, -1.4]) { put(r, x, .7, 0); r.tick(); if (r.me.use_kind === 31) { ok = true; break } } assert.ok(ok, 'the lever is on the jamb'); hold(r, .5); assert.equal(r.world.shut, 2); assert.ok(r.world.shut_t > 11); for (let i = 0; i < 60 * 12; i++) { r.me.hp = 100; r.tick() } assert.equal(r.world.shut, 0); r.tick(); assert.notEqual(r.me.use_kind, 31)
})
test('eight in a row leave something, and walking over it is enough', () => {
  const r = rich(3); r.ask(3, 8); let found = null; for (let i = 0; i < 60 * 60 && !found; i++) { r.me.hp = 100; r.me.streak_t = 3; const f = r.foes().filter(f => f.state === 1 && f.kind < 2).sort((a, b) => Math.hypot(a.x - r.me.x, a.z - r.me.z) - Math.hypot(b.x - r.me.x, b.z - r.me.z))[0]; if (f) { f.hp = 1; r.face(f.x, f.z, f.y + .95) } r.tick(i % 16 < 2 ? ['fire'] : []); r.s.arms[0].reserve = 48; found = [...r.s.things].slice(92).find(t => t.on) } assert.ok(found, 'something is left'); assert.ok(Number.isFinite(heightAt(found.x, found.z)), 'reachable loot even during a vault'); put(r, found.x, found.z); const ev = r.tick(); assert.ok(ev.some(e => e.tag === 86 && e.kind === 60))
})
test('the four kits', () => {
  assert.equal(start(1, { kit: 0 }).me.salvage, 500); const b = start(1, { kit: 1 }); assert.equal(b.me.tins, 3); assert.equal(b.me.salvage, 250); const c = start(1, { kit: 2 }); assert.equal(c.me.belt, 1); const d = start(1, { kit: 3 }); assert.equal(d.s.arms[1].id, 2); assert.equal(d.s.arms[1].reserve, 16); assert.equal(d.me.salvage, 0)
})
test('a machine: its part, its bench, and it waits there afterwards', () => {
  // Rows for the machines, whether or not the weapons' owner has written his yet.
  const was = guns.length; while (guns.length < 12) guns.push({ ...guns[1], name: 'trial', fuel: 1 }); try { const r = rich(); by(r, 'bench capstan'); assert.equal(r.me.use_why, 3); const t = r.s.things[70]; assert.equal(t.on, 1); put(r, t.x, t.z + .3); r.tick(); assert.equal(r.me.use_id, 13); hold(r, .5); assert.equal(r.me.parts, 1); by(r, 'bench capstan'); assert.equal(r.me.use_cost, prices.bench); hold(r); assert.equal(r.s.arms[1].id, 5); assert.equal(r.s.arms[1].charge, 1); assert.equal(r.me.parts, 0) } finally { guns.length = was }
})

test('each new rack sells its gun, reserve and a charged tank refit', () => {
  const racks=spots.filter(s=>s.kind===20 && s.id>=13)
  assert.equal(racks.length,8)
  for (const rack of racks) {
    const r=rich(), g=guns[rack.id]
    by(r,rack.name)
    const cash=r.me.salvage
    hold(r)
    const gun=r.s.arms[r.me.slot]
    assert.equal(gun.id,rack.id,g.name)
    assert.equal(r.me.salvage,cash-g.price)
    assert.equal(gun.mag,g.mag)
    gun.reserve=0
    by(r,rack.name)
    assert.equal(r.me.use_cost,g.price/2)
    hold(r)
    assert.equal(gun.reserve,g.reserve)
    gun.reserve=1; gun.mag=1; r.world.tank=1
    by(r,'tank'); hold(r)
    assert.equal(gun.refit,1)
    assert.equal(gun.mag,g.refit_mag)
    assert.equal(gun.reserve,g.reserve)
  }
})
