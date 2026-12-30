// Every single thing the use button can do has a sign, a state on it that agrees
// with the rules, and a card that says what, how much, and why not.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { edges, heightAt, spots } from '../data/map.js'
import { OFF, READY, SHORT, DARK, LACKS, OPEN, DONE, createKnown, firstWant, looks, placeOf, useOf, uses } from '../data/uses.js'
import { offerOf, sub } from '../loop/hud.js'
import { sayOf } from '../loop/prompt.js'
import { start } from './rig.js'
const put = (r, x, z, yaw) => { r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.me.vx = r.me.vz = r.me.vy = 0; r.input.yaw = yaw }
const set = (o = {}) => { const r = start(5); r.world.phase = 0; r.world.phase_t = 9999; r.world.open = o.open ?? 0x1ff; r.world.power = o.power ?? 1; r.me.salvage = o.cash ?? 60000; r.world.round = o.round ?? 5; r.world.quest_bits = o.bits ?? 0; r.world.tide = o.tide ?? 0; return r }
// Stand beside a sign's spot, facing it, until the rules offer it.
function stand(r, u) {
  const [x, z] = u.at; for (const d of [.5, .9, 1.3]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, h = heightAt(px, pz); if (Number.isNaN(h) || Math.abs(h - u.base) > .5) continue; const cash = r.me.salvage, tide = r.world.tide; put(r, px, pz, a); r.tick(); r.world.tide = tide; r.me.salvage = cash; const now = useOf(r.s); if (now && (now === u || now.kind === u.kind && now.id === u.id && u.sort !== 'window')) return now }
  return null
}
const fixed = uses.filter(u => ![31, 50].includes(u.kind) && u.kind !== 14)
// What the reason in the rules must look like on the lamp.
const lookOf = why => why === 0 ? [READY] : why === 1 ? [SHORT] : why === 2 ? [DARK] : why === 6 ? [DONE, OPEN] : [LACKS]
function agree(r, u, what) {
  const now = stand(r, u); if (!now) return false; const m = r.me, says = now.now(r.s, r.known), offer = offerOf(r.s); assert.ok(offer, `${what}: no card`); assert.ok(lookOf(m.use_why).includes(says.look), `${what}: the rules say ${m.use_why}, the lamp ${looks[says.look]}`)
  if (says.price && m.use_why < 2) assert.equal(says.price, m.use_cost, `${what}: the price`); const card = sayOf(r.s, offer, sub(r.s)); assert.ok(card.name && card.name !== 'undefined', `${what}: no name`); assert.ok(card.verb, `${what}: no verb`); assert.equal(card.ok, m.use_why === 0, what); if (m.use_why) assert.ok(card.note, `${what}: no reason`); if (m.use_why === 1) assert.match(card.note, /^\d+ more needed$/)
  assert.ok(placeOf(r.s), `${what}: the card has nowhere to hang`); return true
}
test('every spot and every door leaf in the map has its sign', () => {
  for (const s of spots) if ([3, 10, 12, 14].includes(s.kind) || s.kind > 19 && s.kind < 27) assert.ok(uses.some(u => u.key === s.name || u.kind === s.kind && u.at[0] === s.at[0] && u.at[1] === s.at[1]), s.name ?? s.kind)
  edges.forEach((e, i) => { if (e.door) assert.ok(uses.some(u => u.sort === 'door' && u.id === e.door), `edge ${i}`) })
  for (let id = 1; id < 10; id++) assert.equal(uses.filter(u => u.sort === 'door' && u.id === id).length, 2, `door ${id} is signed on both sides`)
})
for (const [name, o] of [['rich', {}], ['poor', { cash: 5 }], ['with the generator off', { power: 0 }]]) test(`the lamps agree with the rules, ${name}`, () => {
  let met = 0; for (const u of fixed) { if (u.sort === 'door') continue; const r = set(o); if (u.sort === 'window') r.world.boards = 0; r.known = createKnown(); assert.ok(agree(r, u, u.key) || u.kind === 10 && r.world.power, `${u.key} cannot be stood at`); met++ } assert.ok(met > 25)
  for (const u of uses.filter(u => u.sort === 'door')) { const r = set({ ...o, open: 0x1ff & ~(1 << u.id - 1) }); assert.ok(agree(r, u, u.key), u.key) }
})
test('what is bought, full or built says so', () => {
  const held = (r, id) => { r.s.arms[1].id = id; r.s.arms[1].mag = 1; r.s.arms[1].reserve = 0 }
  for (const u of fixed.filter(u => u.sort === 'gun')) { const r = set(); held(r, u.id); assert.ok(agree(r, u, `${u.key} rounds`)); assert.equal(u.now(r.s).word, 'ROUNDS') }
  for (const u of fixed.filter(u => u.sort === 'bench')) { const r = set(); r.me.parts = 63; assert.ok(agree(r, u, `${u.key} with its part`)); assert.equal(u.now(r.s).look, READY) }
  for (const u of fixed.filter(u => u.sort === 'ink')) { const r = set(); r.me.ink.set([u.id]); assert.equal(u.now(r.s).look, DONE) }
  { const u = uses.find(u => u.key === 'shop tins'), r = set(); r.me.tins = 3; r.me.belts |= 2; assert.ok(agree(r, u, 'full tins')) }
})
test('the bulkhead levers are signed only where they work', () => {
  let met = 0; for (const u of uses.filter(u => u.sort === 'bulkhead')) { const r = set(); r.world.phase = 1; r.world.left = 9; r.known = createKnown(); assert.equal(u.now(set({ open: 0 }).s).look, OFF); if (agree(r, u, u.key)) met++ } assert.ok(met >= 9, `${met} levers reached`)
})
test('each step of the story has a sign that turns ready with the rules', () => {
  const at = (key, o, id) => { const u = uses.find(u => u.key === key), r = set(o); if (o.carry) r.me.carry = 1; assert.ok(stand(r, u), `${key} cannot be stood at`); assert.equal(r.me.use_kind, 50, key); assert.equal(r.me.use_id, id, key); const n = u.now(r.s); assert.ok(lookOf(r.me.use_why).includes(n.look), `${key}: ${r.me.use_why} and ${looks[n.look]}`); assert.ok(offerOf(r.s)?.[0], key) }
  at('crane lever', { bits: 1 << 7, tide: 0 }, 1); at('shackle0', { bits: 1 << 18 }, 2); at('shackle1', { bits: 1 << 18 }, 2); at('shackle2', { bits: 1 << 18 }, 2); at('tower lamp', { carry: 1 }, 4); at('hut door', { bits: 0 }, 5); at('hut door', { bits: 1 << 6 }, 5)
})
test('a loose thing in reach has a card that hangs by it', () => { const r = set(); for (const [kind, id] of [[40, 20], [50, 3], [50, 11], [50, 12], [50, 13]]) { r.me.use_kind = kind; r.me.use_id = id; r.me.use_why = 0; const o = offerOf(r.s); assert.ok(o?.[0], `${kind} ${id}`); assert.ok(sayOf(r.s, o).verb, `${kind} ${id} has no verb`) } })
test('six lamps are six shapes, and every word is lettered', () => {
  const code = readFileSync(new URL('../place/marks.js', import.meta.url), 'utf8'), list = [...code.match(/const words = \[(.*?)\]\n/s)[1].matchAll(/'([^']+)'/g)].map(m => m[1]), src = readFileSync(new URL('../data/uses.js', import.meta.url), 'utf8')
  for (let n = 1; n < 7; n++) assert.ok(code.includes(`look<${n}.5`) || n === 6); for (const m of src.matchAll(/word: '([^']+)'|lack\('([^']+)'\)/g)) assert.ok(list.includes(m[1] ?? m[2]), m[1] ?? m[2])
  for (const u of uses) for (const o of [{}, { cash: 0 }, { power: 0 }, { bits: 0x3ffff }, { round: 14 }]) { const w = u.now(set(o).s, createKnown()).word; if (w) assert.ok(list.includes(w), `${u.key}: ${w}`) }
})
test('a new player is led to a gun, then to the generator, then left alone', () => {
  const r = set({ open: 0, cash: 500, round: 1 }); assert.equal(firstWant(r.s).key, 'gun rifle'); r.s.arms[1].id = 2; assert.equal(firstWant(r.s).id, 2); r.world.open = 2; assert.equal(firstWant(r.s), null); r.world.open = 0; r.world.round = 5; assert.equal(firstWant(r.s), null)
})
