// Enemies with a trick, the cards a road deals, the map under a changed order,
// and the short record in the menu, through the real rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { maps } from '../../afterglow/maps.js'
import { createArena } from '../arena.js'
import { attacks, kinds } from '../foes.js'
import { createPlay } from '../play.js'
import { boons, pairIds, pairLine } from '../run.js'
import { deeds } from '../campaign.js'
import { contactTime, resolve } from '../schema.js'
import { addNight, allCounsel, counselFor, elites, eventFor, eventWords, families, helpLine, layRoad, nightLine, readNights, take, tricks, waysOn } from '../nights.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden'), map = maps.necropolis, still = { x: 0, y: 0, aim: 0 }, words = t => t.trim().split(/\s+/).length
const make = (night = {}, seed = 5) => createPlay({ code, contact: clip => contactTime(doc, clip), seed, night: () => ({ class: 'warden', ...night }) })
// An empty floor with only the bodies a test puts there.
function floor(...held) {
  const p = make(), s = p.state, told = [], go = (t, input = {}, each) => { const from = told.length; for (let i = 0; i < t * 60; i++) { p.step(1 / 60, { ...still, ...input }, doc); told.push(...s.events.splice(0)); for (const f of s.foes) if (f.out) f.idle = -1e9; each?.(s) } return told.slice(from) }
  go(.1); s.foes.forEach(f => Object.assign(f, { out: true, idle: -1e9 })); s.boons.push(...held); s.lull = 0
  return { p, s, go, add: (i, kind, x, z, more) => Object.assign(s.foes[i], { kind, out: false, idle: 0, rise: 0, x, z, yaw: 0, hp: 60, max: 60, daze: 60, move: null, reel: 0, poise: 0, flung: 0, spent: true, blow: [0, 0, 0], vx: 0, vz: 0, mx: 0, mz: 0, fuse: 0, bare: false, mark: false, fell: null, gripped: false, burnt: -9, twist: null, rallies: 0, thief: false, vow: false, stout: false, size: 1, ...more }) }
}
test('beside the Doorward they take less harm, until its slab is split', () => {
  const lost = more => { const { s, go, add } = floor(); add(0, 'pilgrim', 0, -2); if (more) add(1, 'warder', 2.5, -4, { twist: 'ward', ...more }); go(.04, { slash: true }); go(.5); return 60 - s.foes[0].hp }
  const plain = lost(), kept = lost({}), split = lost({ bare: true }), stunned = lost({ reel: 9 }); assert.ok(plain > 0); assert.ok(Math.abs(kept - plain * tricks.wardShare) < .2, `${kept} of ${plain}`); assert.equal(split, plain); assert.equal(stunned, plain)
  const { s, go, add } = floor(); add(0, 'warder', 4, -4, { twist: 'ward' }); go(.05); const r = s.rings.find(r => r.calm); assert.ok(r && !r.red && r.r === tricks.wardReach, 'its reach is drawn on the floor')
})
test('the Answerer bats fire back, quicker each time, and loses the third exchange', () => {
  const { s, go, add } = floor(); add(0, 'cantor', 0, -7, { twist: 'rally', daze: 0, wait: 99, hp: 40, max: 40, mark: true, stout: true }); s.bolts.push({ x: 0, y: 1.3, z: -2.6, vx: 0, vz: 10, mine: false, hit: 5, from: s.foes[0] })
  const speeds = []; let pressed = 0; for (let i = 0; i < 360 && !(s.foes[0].reel > 0); i++) { const f = s.foes[0]; Object.assign(f, { x: 0, z: -7, wait: 99, move: null }); const b = s.bolts[0], near = b && !b.mine && Math.hypot(b.x - s.x, b.z - s.z) < 2.6; if (near && !pressed) { speeds.push(Math.hypot(b.vx, b.vz)); pressed = 12 } else if (pressed) pressed--; go(1 / 60, { parry: pressed === 12 }) }
  assert.equal(speeds.length, 3, speeds.join()); assert.ok(speeds[1] > speeds[0] && speeds[2] > speeds[1]); assert.ok(s.foes[0].reel > 0); assert.ok(s.foes[0].hp < 40); assert.equal(s.wounds, 0)
})
test('the Full Coffin warns, then bursts on friend and foe alike', () => {
  const act = stay => { const { s, go, add } = floor(); add(0, 'bearer', 0, -2.5, { twist: 'coffin', hp: .1 }); add(1, 'pilgrim', 2, -3.5); go(.04, { slash: true }); go(.5); assert.ok(s.foes[0].out); assert.ok(s.rings.some(r => r.red && r.r === tricks.coffin.radius)); assert.equal(s.wounds, 0); if (!stay) Object.assign(s, { x: 0, z: 9 }); go(1.6); return s }
  const near = act(true), far = act(false); assert.equal(near.wounds, 1); assert.equal(near.last, 'coffin'); assert.equal(far.wounds, 0); assert.ok(far.foes[1].hp < 50)
})
test('one Sister wakes the other unless both fall together', () => {
  const night = both => { for (let seed = 1; seed < 80; seed++) { const p = make({ vary: true, nights: 5, seed }), s = p.state; if (s.tale.road.elite !== s.tale.road.pool.indexOf(6) + 2) continue; p.begin(s.tale.road.elite); const told = [], go = (t, each) => { for (let i = 0; i < t * 60; i++) { s.health = s.full; p.step(1 / 60, still, doc); told.push(...s.events.splice(0)); each?.() } }
    if (s.work !== 6) continue; go(60, () => { if (told.some(e => e.type === 'elite')) return; for (const f of s.foes) if (!f.out && !f.mother && f.rise <= 0) f.hp = Math.min(f.hp, 0), f.out = true, f.idle = 0; s.stageClock += .1 }); const pair = s.foes.filter(f => !f.out && f.twist === 'sisters'); if (pair.length < 2) continue
    pair[0].out = true; pair[0].idle = 0; if (both) { pair[1].out = true; pair[1].idle = 0 } go(7, () => { for (const f of s.foes) if (!f.out) { f.wait = 9; f.move = null } }); return told.filter(e => e.type === 'woken').length } }
  assert.equal(night(false), 1); assert.equal(night(true), 0)
})
test('a thief keeps moving, goes under in the end, and can be run down', () => {
  const { s, go, add } = floor(); add(0, 'pilgrim', -7.6, 13.6, { thief: true, mark: true, left: 3, daze: 0, stolen: false }); Object.assign(s, { x: 0, z: -20 }); let stood = 0, top = 0; const told = go(40, {}, s => { const f = s.foes[0]; if (f.out) return; const v = Math.hypot(f.mx, f.mz); top = Math.max(top, v); if (v < 1) stood++ })
  assert.ok(told.some(e => e.type === 'stolen')); assert.ok(s.foes[0].out && s.foes[0].stolen); assert.ok(stood < 30, `${stood} frames standing about`); assert.ok(top < doc.gait.run * 1.34 - 1, 'a sprint catches it'); assert.equal(s.wounds, 0)
})
test('each of the new upgrades does what its card says', () => {
  const echo = held => { const { s, go, add } = floor(...held); s.combo = 2; s.link = 9; add(0, 'pilgrim', 0, -2.2, { hp: 500, max: 500 }); go(.04, { slash: true }); const told = go(2.2); return [500 - s.foes[0].hp, told] }; const [one] = echo([]), [two] = echo(['echo']); assert.ok(two > one * 1.4, `${one} then ${two}`)
  const kindle = held => { const { s, go, add } = floor(...held); add(0, 'pilgrim', 6, 0, { hp: .5 }); s.fires.push({ x: 6, z: 0, r: 1, age: 0 }); go(.9); return s.fires.length }; assert.equal(kindle([]), 1); assert.equal(kindle(['kindling']), 2)
  const bank = furnace => { const { s, go, add } = floor('banked'); s.furnace = furnace; add(0, 'pilgrim', 0, -2, { hp: 500, max: 500 }); go(.04, { slash: true }); go(.5); return 500 - s.foes[0].hp }; assert.ok(bank(1) > bank(0) * 1.4)
  const toll = held => { const { s, go, add } = floor(...held); let n = 0; for (let k = 0; k < 3; k++) { add(0, 'pilgrim', s.x, s.z - 2.4, { reel: 5, daze: 0 }); add(1, 'pilgrim', s.x + 5, s.z - 3, { daze: 0, wait: 99 }); go(.04, { slash: true }); n += go(1.2).filter(e => e.type === 'toll').length } return n }; assert.equal(toll([]), 0); assert.equal(toll(['gravetoll']), 1)
})
test('a lamp deals mostly the kind its way promised, and every pair on a card is real', () => {
  for (let seed = 1; seed < 7; seed++) { const p = make({ vary: true, nights: 5, seed }), s = p.state; p.begin(4); const own = s.tale.road.family[s.work]; for (let i = 0; i < 60 * 400 && !s.offer; i++) { s.health = s.full; if (s.goal.type === 'hold') Object.assign(s, { x: s.goal.x, z: s.goal.z }); for (const f of s.foes) if (!f.out && f.rise <= 0) { f.out = true; f.idle = 0 } p.step(1 / 60, still, doc); s.events.length = 0 } assert.ok(s.offer, `seed ${seed}`); assert.ok(s.offer.filter(o => o.family === own).length >= 2, `${own}: ${s.offer.map(o => o.family)}`) }
  const ids = boons.map(b => b.id); assert.ok(boons.every(b => families[b.family])); for (const f of Object.keys(families)) assert.equal(boons.filter(b => b.family === f).length, 6, f); for (const pair of pairIds) { const [a, b] = pair.split('+'); assert.ok(ids.includes(a) && ids.includes(b), pair); assert.ok(pairLine(a, [b]).line && pairLine(b, [a]).with); assert.ok(words(pairLine(a, [b]).line) <= 11) } assert.equal(pairLine('ram', []), null)
  const gifts = Object.values(deeds).flat().map(d => d.gift); assert.ok(gifts.every(g => ids.includes(g))); assert.equal(new Set(gifts).size, 12)
})
test('whatever the order, two ways in are open near every place, and the fires come with the ground', () => {
  const tried = new Set(); for (let seed = 1; seed < 60; seed++) { let q = seed; const luck = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 3; i++) luck(); const road = layRoad(luck, true); while (road.pool.length) { const ways = waysOn(road); take(road, ways[seed % ways.length]) }
    const order = road.order.map(w => road.ground[w]); if (tried.has(order.join())) continue; tried.add(order.join()); const arena = createArena({ map })
    order.forEach((zone, i) => { arena.stage(zone, order.slice(0, i)); const s = arena.state, [x, z] = map.zones[zone - 1].hold, near = map.gates.filter(g => s.open.includes(g.id) && Math.hypot(g.x - x, g.z - z) > 6 && Math.hypot(g.x - x, g.z - z) < 22); assert.ok(near.length >= 2, `${order} at ${zone}`)
      assert.equal(s.open.includes('southDoor'), !order.slice(0, i).includes(3)); const state = id => s.props.find(p => p.id === id).state; assert.equal(state('channelSaint') === 'asleep', !order.slice(0, i + 1).includes(4)); assert.equal(state('keystone') === 'held', !order.slice(0, i + 1).includes(5)); for (let t = 0; t < 200; t++) arena.step(1 / 30); assert.ok(Object.values(s.light).every(Number.isFinite)) }) }
  assert.ok(tried.size > 15)
})
test('rare things stay rare, and the second night always has the stranger', () => {
  const at = (seed, more) => { let q = seed * 7919; return eventFor(() => (q = q * 16807 % 2147483647) / 2147483647, { vary: true, nights: 6, ...more }) }, all = Array.from({ length: 600 }, (_, i) => at(i + 1)), some = all.filter(Boolean); assert.ok(some.length > 240 && some.length < 360, `${some.length}`); for (const k of ['late', 'thief', 'bargain']) assert.ok(some.filter(e => e.kind === k).length > 60, k)
  assert.equal(at(3, { nights: 1 }).kind, 'late'); assert.equal(at(3, { vary: false }), null)
})
test('a lesson is put another way each night, then left unsaid', () => {
  for (const kind of ['gun', 'blade', 'still', 'dash']) for (const side of [0, 1]) { const said = [0, 1, 2, 3].map(n => counselFor(kind, side, n)); assert.equal(new Set(said).size, 4); assert.equal(said[3], '') } assert.equal(new Set(allCounsel).size, allCounsel.length); for (const t of allCounsel) assert.ok(words(t) <= 12, t)
})
test('everything new to read is short and plain', () => { const lines = [...Object.values(elites).flatMap(e => [e.name, e.line]), ...Object.values(eventWords).flat(), helpLine(1), helpLine(3)]; for (const t of lines) assert.ok(words(t) <= 19, t); assert.doesNotMatch(lines.join(' '), /undefined|buff|debuff|spawn|marine|doom/i) })
test('the record of nights keeps the last few and survives damage', () => {
  let list = []; for (let i = 0; i < 20; i++) list = addNight(list, { id: i, day: '2026-12-30', name: 'warden', stage: 4, work: 6, clock: 300 }); assert.equal(list.length, 12); assert.equal(list[0].id, 19); list = addNight(list, { ...list[0], won: true, rank: 'C', falls: 2, clock: 600 }); assert.equal(list.length, 12); assert.equal(list.filter(o => o.id === 19).length, 1)
  assert.deepEqual(readNights(JSON.stringify(list)), list); for (const bad of [null, '', '{', '7', '[1,null,{"day":3}]']) assert.deepEqual(readNights(bad), []); assert.match(nightLine(list[0]).join(' '), /30 Dec.*Warden.*Morning, rank C, 2 falls.*10:00/); assert.match(nightLine(list[1]).join(' '), /Fell to the diggers/)
})
