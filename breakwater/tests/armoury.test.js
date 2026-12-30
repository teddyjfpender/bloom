// The second rack: what sets each of its guns apart, in the rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { guns } from '../data/guns.js'
import { spots } from '../data/map.js'
import { yard } from './yard.js'
const PAIR = 12, LEVER = 13, BALLAST = 14, WATCHER = 15, SISTERS = 16, DISTRESS = 17, LIMPET = 18, RIVETER = 19, AXE = 22, STICKS = 23
const alive = f => f.on && f.state !== 8, big = { hp: 99999, hp_max: 99999 }, own = (list, kind) => list.filter(e => e.tag === 24 && e.kind === kind), shots = list => list.filter(e => e.tag === 1 && e.a === 0)
const hits = list => list.filter(e => e.tag === 30).reduce((n, e) => n + e.value, 0)

test('Port and Starboard: a trigger to a hand, each with its own beat, and one hand helps the other out', () => {
  let r = yard(PAIR, { x: 8, z: 12 }), a = r.s.arms[0]; const one = r.tick(['aim']); assert.equal(shots(one).length, 1); assert.equal(a.state, 1, 'the left'); const two = r.tick(['fire']); assert.equal(shots(two).length, 1, 'the right need not wait'); assert.equal(a.state, 0); assert.equal(a.mag, 14)
  for (let i = 0; i < 9; i++) { r.run(14); r.tick(['fire']) } assert.equal(a.mag, 5, 'the right is dry and the left goes on'); assert.equal(r.me.aim, 0, 'there are no sights')
  r = yard(PAIR, { refit: 1, x: 8, z: 12 }); r.foe(8, 6, big); r.foe(5, 5, big); r.face(8, 6, 1.1); r.tick(['fire']); const all = [...r.run(8), ...r.tick(['aim'])]; assert.equal(own(all, 1).length, 1, 'goes on to another')
})
test("the Purser's Carbine: held it fans, aimed it is slower and true, and a head puts a round back", () => {
  const count = keys => { const r = yard(LEVER, { x: 8, z: 12 }); r.run(20, keys.filter(k => k !== 'fire')); let n = 0; for (let i = 0; i < 100; i++) n += shots(r.tick(keys)).length; return n }
  const hip = count(['fire']), eye = count(['fire', 'aim']); assert.ok(hip >= 7 && eye <= 5 && eye >= 4, `${hip} ${eye}`)
  const r = yard(LEVER, { x: 8, z: 12 }), f = r.foe(8, 6, { hp: 10 }); r.face(8, 6, 1.62); r.run(20, ['aim']); const all = r.tick(['aim', 'fire']); assert.ok(!alive(f)); assert.equal(own(all, 13).length, 1); assert.equal(r.s.arms[0].mag, 10)
  const o = yard(LEVER, { refit: 1, x: 8, z: 12 }), g = o.foe(8, 6, big); o.face(8, 6, 1.1); o.run(20, ['aim']); const v = []; for (let i = 0; i < 10; i++) { v.push(hits(o.tick(['aim', 'fire']))); o.input.pitch = 0; o.face(g.x, g.z, 1.1); o.run(26, ['aim']) } const w = v.filter(Boolean); assert.ok(w.at(-1) > w[0] * 1.7, `${w.map(Math.round)}`)
})
test('the Ballast Gun wants a firm stand, runs hot, and refitted takes them off their feet', () => {
  const spread = keys => { const r = yard(BALLAST, { x: 8, z: 12 }); r.run(60, keys); return r.me.spread }
  const r = yard(BALLAST, { x: 8, z: 12 }); r.tick(['slide']); r.run(40); assert.equal(r.me.stance, 1); assert.ok(r.me.spread < .008); assert.ok(spread([]) > .05); assert.ok(spread(['aim']) < .008, 'still, with an eye behind it')
  let hot = 0, n = 0; for (let i = 0; i < 540; i++) { const e = r.tick(['fire']); hot += own(e, 6).length; n += shots(e).length } assert.equal(hot, 1); assert.ok(n > 55 && n < 80, `${n}`); r.run(200); assert.equal(r.s.arms[0].state, 0, 'and cools')
  const x = yard(BALLAST, { x: 8, z: 8 }), z0 = x.me.z; x.input.yaw = 0; x.run(40, ['fire']); assert.ok(x.me.z > z0 + .4, 'it pushes whoever stands')
  const d = yard(BALLAST, { refit: 1, x: 8, z: 12 }), f = d.foe(8, 6, big); d.tick(['slide']); d.run(40); let down = 0; for (let i = 0; i < 120; i++) { d.input.yaw = Math.atan2(-(f.x - d.me.x), -(f.z - d.me.z)); d.input.pitch = -.05; d.me.kick_y = 0; d.tick(['fire']); down += f.state === 7 } assert.ok(down > 0)
})
test('the Long Watch goes through iron and through five of them, and drifts until the breath is held', () => {
  let r = yard(WATCHER, { x: 8, z: 13 }); const p = r.foe(8, 6, { kind: 3, plate: 1, hp: 900, hp_max: 900 }); r.face(8, 6, 1.1); r.run(30, ['aim', 'sprint']); const hp = p.hp; r.face(8, 6, 1.1); r.tick(['aim', 'fire']); assert.ok(hp - p.hp > 400, `${hp - p.hp}`)
  r = yard(WATCHER, { x: 8, z: 13 }); const row = [8, 7, 6, 5, 4].map(z => r.foe(8, z)); r.face(8, 6, 1.1); r.run(30, ['aim', 'sprint']); r.face(8, 6, 1.1); r.tick(['aim', 'fire']); assert.equal(row.filter(alive).length, 0)
  const sway = keys => { const r = yard(WATCHER, { x: 8, z: 13 }); r.run(40, keys); let lo = 9, hi = -9; for (let i = 0; i < 120; i++) { r.tick(keys); lo = Math.min(lo, r.me.kick_x); hi = Math.max(hi, r.me.kick_x) } return hi - lo }
  const loose = sway(['aim']), held = sway(['aim', 'sprint']); assert.ok(loose > held * 4 && loose < .03, `${loose} ${held}`)
})
test('the Sisters: one barrel, or both, which cuts in half and throws whoever holds it', () => {
  let r = yard(SISTERS, { x: 8, z: 9 }); assert.equal(shots(r.tick(['fire'])).length, 1); assert.equal(r.s.arms[0].mag, 1)
  r = yard(SISTERS, { x: 8, z: 9 }); const f = r.foe(8, 5, { hp: 300, hp_max: 300 }); r.face(8, 5, 1.1); const z = r.me.z; r.tick(['aim']); assert.equal(r.s.arms[0].mag, 0); assert.ok(!alive(f)); assert.equal(f.fate, 2, 'parted'); r.run(20); assert.ok(r.me.z > z + .5, 'thrown back')
  r = yard(SISTERS, { refit: 1, x: 8, z: 10 }); const row = [6.4, 7.2, 8, 8.8, 9.6].map(x => r.foe(x, 5, { hp: 160, hp_max: 160 })); r.face(8, 5, 1.15); r.tick(['aim']); assert.ok(row.filter(alive).length <= 1, 'a chain across the whole row'); assert.equal(row.filter(f => f.fate === 2).length >= 3, true)
})
test('the Distress Pistol sets one alight, marks it for eight seconds, and refitted finds five more', () => {
  let r = yard(DISTRESS, { x: 8, z: 12 }); const f = r.foe(8, 6, { ...big, wet: 1 }); r.face(8, 6, 1.2); const all = [...r.tick(['fire']), ...r.run(20)]; assert.equal(own(all, 2).length, 1); assert.ok(f.burn > .5, 'even soaked')
  r.run(60 * 8); r.me.act = 0; r.hold(1); r.face(f.x, f.z, 1.1); const plain = hits(r.tick(['fire'])); r.hold(DISTRESS); r.run(60); r.face(f.x, f.z, 1.2); r.tick(['fire']); r.run(20); r.hold(1); r.run(5); r.face(f.x, f.z, 1.1); r.me.kick_y = r.me.kick_x = 0; const lit = r.tick(['fire']).filter(e => e.tag === 30 && e.a === 1)[0]?.value; assert.ok(Math.abs(lit / plain - 1.5) < .1, `${plain} ${lit}`)
  r = yard(DISTRESS, { refit: 1, x: 8, z: 13 }); for (const p of [[8, 6], [6.5, 6], [9.4, 6], [7, 4.6], [9, 4.6], [8, 3]]) r.foe(...p, big); r.face(8, 6, 1.2); const m = own([...r.tick(['fire']), ...r.run(20)], 2); assert.equal(m.length, 6)
})
test('the Limpet Gun sticks to what it meets, waits, and all of them go on the second trigger', () => {
  let r = yard(LIMPET, { x: 8, z: 13 }); const f = r.foe(8, 6, { hp: 200, hp_max: 200 }), g = r.foe(9, 5.4, { hp: 200, hp_max: 200 }); r.face(8, 6, 1.0); r.tick(['fire']); r.run(30); const t = r.s.things.find(t => t.on && t.kind === 18); assert.equal(t.state, 2, 'in a body'); assert.ok(alive(f)); r.run(60); assert.ok(alive(f), 'it waits'); r.tick(['aim']); r.run(8); assert.ok(!alive(f) && !alive(g))
  r = yard(LIMPET, { x: 8, z: 13 }); r.input.pitch = -.4; for (let i = 0; i < 3; i++) { r.tick(['fire']); r.run(30) } assert.equal(r.s.things.filter(t => t.on && t.kind === 18).length, 3)
  r = yard(LIMPET, { refit: 1, x: 8, z: 14 }); r.face(8, 5, 0); r.tick(['fire']); r.run(40); const h = r.s.things.find(t => t.on && t.kind === 18), far = r.foe(h.x + 3, h.z + 1, big), d = Math.hypot(far.x - h.x, far.z - h.z); r.tick(['aim']); r.run(35); assert.ok(Math.hypot(far.x - h.x, far.z - h.z) < d - 1.5, 'dragged in first')
})
test('the Shipwright holds with the third rivet, hangs the dead on the wall, and refitted leaves rivets that bite', () => {
  let r = yard(RIVETER, { x: 8, z: 12 }); const f = r.foe(8, 6, big); r.face(8, 6, 1.1); for (let i = 0; i < 26; i++) r.tick(['fire']); f.vx = 3; const x = f.x; r.tick(); assert.ok(Math.abs(f.x - x) < .02)
  r = yard(RIVETER, { x: 8, z: 6 }); const g = r.foe(8, 1.4, { hp: 10 }); r.face(8, 1.4, 1.1); const all = r.tick(['fire']); assert.equal(g.fate, 6); assert.ok(Math.abs(g.nz - .17) < .15, `on the wall, not ${g.nz}`); assert.ok(own(all, 5).some(e => e.value === 2))
  r = yard(RIVETER, { refit: 1, x: 8, z: 12 }); r.face(8, 7, 0); r.tick(['fire']); const t = r.s.things.find(t => t.on && t.kind === 19); assert.ok(t); const h = r.foe(t.x + .2, t.z, big); r.run(3); assert.ok(h.hp < big.hp); assert.ok(!r.s.things.some(t => t.on && t.kind === 19 && t.ttl > 24.9))
})
test('the ice axe lands later and wider than the boathook and goes through; ground sharp it comes back at once', () => {
  const swing = kind => { const r = yard(1, { x: 8, z: 9 }); r.me.spare[0] = kind; const list = [[6.6, 7.8], [7.3, 7.4], [8, 7.2], [8.7, 7.4], [9.4, 7.8]].map(p => r.foe(...p, { hp: 240, hp_max: 240 })); r.input.yaw = 0; let first = 0; for (let i = 0; i < 70; i++) { const e = r.tick(i ? [] : ['gaff']); if (!first && e.some(e => e.tag === 30)) first = i } return [list.filter(f => !alive(f)).length, first, r.me.gaff_cool] }
  const hook = swing(0), axe = swing(1), sharp = swing(2); assert.equal(hook[0], 0); assert.ok(axe[0] >= 5, `${axe}`); assert.ok(axe[1] > hook[1] + 7); assert.ok(sharp[0] >= 5)
})
test('blasting sticks: the fuse burns in the hand, the throw keeps what is left, and too long is too long', () => {
  let r = yard(1, { x: 8, z: 14 }); Object.assign(r.me, { belts: 4, belt: 3 }); r.me.spare[1] = 4; const f = r.foe(8, 6.5, { hp: 200, hp_max: 200 }); r.face(8, 6, .8); r.run(90, ['belt']); assert.equal(r.me.act, 6); assert.equal(r.me.spare[1], 3); const e = r.run(8); const t = r.s.things.find(t => t.on && t.kind === 20); assert.ok(t.ttl < 1.3 && t.ttl > .7, `${t.ttl}`); assert.equal(own(e, 8).length, 1); r.run(80); assert.ok(!alive(f))
  r = yard(1, { x: 8, z: 14 }); Object.assign(r.me, { belts: 4, belt: 3 }); r.me.spare[1] = 4; const hp = r.me.hp; r.run(180, ['belt']); assert.ok(r.me.hp < hp - 20, 'in the hand')
  r = yard(1, { x: 8, z: 14 }); Object.assign(r.me, { belts: 7, belt: 1, tins: 3 }); r.me.spare[1] = 4; const seen = []; for (let i = 0; i < 4; i++) { r.tick(['change']); r.tick(); seen.push(r.me.belt) } assert.deepEqual(seen, [2, 3, 1, 2])
})
test('every one of them hangs somewhere, and can be bought, and bought again for more', () => {
  for (const id of [PAIR, LEVER, BALLAST, WATCHER, SISTERS, DISTRESS, LIMPET, RIVETER, AXE, STICKS]) {
    const s = spots.find(s => s.kind === 20 && s.id === id), r = yard(1, { x: s.at[0], z: s.at[1] }); r.me.salvage = 9000; r.run(3); assert.equal(r.me.use_kind, 20, guns[id].name); assert.equal(r.me.use_id, id); assert.equal(r.me.use_cost, guns[id].price); r.run(20, ['use']); assert.equal(r.me.salvage, 9000 - guns[id].price); r.run(3)
    if (id === AXE) assert.equal(r.me.spare[0], 1); else if (id === STICKS) { assert.equal(r.me.spare[1], 4); assert.equal(r.me.belt, 3) } else assert.ok(r.s.arms[1].id === id)
    assert.ok(id < AXE ? r.me.use_why === 6 : r.me.use_cost > guns[id].price, 'full, or a better one')
  }
})
test('something washes up in the yard after the second round and lies there until it is taken', () => {
  const r = yard(1, { x: -2.6, z: 13.6 }); r.world.round = 2; r.world.phase = 1; r.world.left = 0; let all = []; for (let i = 0; i < 400 && !own(all, 20).length; i++) all.push(...r.tick()); assert.equal(own(all, 20)[0]?.value, SISTERS); r.face(-2.6, 15.3, 0); r.run(3); assert.equal(r.me.use_kind, 40); assert.equal(r.me.use_id, SISTERS); r.run(20, ['use']); assert.equal(r.s.arms[1].id, SISTERS); assert.equal(r.s.arms[1].reserve, 20); assert.ok(!r.s.things[91].on)
})
