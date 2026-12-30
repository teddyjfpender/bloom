import test from 'node:test'
import assert from 'node:assert/strict'
import { guns } from '../data/guns.js'
import { yard } from './yard.js'
const REVOLVER = 1, RIFLE = 2, SLAM = 3, STITCHER = 4, LODESTONE = 6, LAMP = 7, JAR = 8, HORN = 9, FATHOM = 10, WRECK = 11
const alive = f => f.on && f.state !== 8, shoot = (r, n = 1, wait = 30) => { const all = []; for (let i = 0; i < n; i++) { all.push(...r.tick(['fire']), ...r.run(wait)) } return all }

test('the four guns kill as the table says, and a refit is worth 2.6 of them', () => {
  for (const [id, body] of [[REVOLVER, 55], [RIFLE, 230], [STITCHER, 36]]) for (const refit of [0, 1]) {
    const r = yard(id, { refit }), f = r.foe(8, 4, { hp: 9999, hp_max: 9999 }); r.me.x = 8; r.me.z = 9; r.face(8, 4, 1.1); r.run(5); const hit = shoot(r, 1, 1).find(e => e.tag === 30)
    assert.ok(hit, guns[id].name); assert.ok(Math.abs(hit.value - body * (refit ? 2.6 : 1)) < 1, `${guns[id].name} ${hit.value}`)
  }
})
test('the rifle loads faster for whoever presses on the click, and not for whoever hammers', () => {
  const time = presses => { const r = yard(RIFLE); r.tick(['fire']); for (let n = 1; n < 90; n++) { if (r.tick(presses(n) ? ['fire'] : []).some(e => e.tag === 1)) return n } return 99 }
  assert.ok(time(n => n === 20 || n >= 26) < 32, 'on the click'); assert.ok(time(n => n % 2 === 0) > 50, 'hammering')
})
test('refits: a flare, a line of light, a jump and a pinned foot', () => {
  let r = yard(REVOLVER, { refit: 1, x: 8, z: 9 }); r.face(8, 1, 0); shoot(r, 5, 20); assert.ok(!r.s.things.some(t => t.on && t.kind === 7)); shoot(r, 1, 1); assert.ok(r.s.things.some(t => t.on && t.kind === 7), 'the sixth is a flare')
  r = yard(RIFLE, { refit: 1, x: 8, z: 9 }); const row = [6, 5, 4, 3, 2].map(z => r.foe(8, z)); r.face(8, 1, 1.1); shoot(r, 1, 3); assert.equal(row.filter(alive).length, 0, 'through everybody'); assert.ok(r.s.things.some(t => t.on && t.kind === 16))
  r = yard(SLAM, { refit: 1, x: 8, z: 9 }); r.input.pitch = -1.2; r.tick(['fire']); let top = 0; for (let i = 0; i < 60; i++) { r.tick(); top = Math.max(top, r.me.y) } assert.ok(top > .9, `flew ${top.toFixed(2)} m`)
  r = yard(STITCHER, { refit: 1, x: 8, z: 12 }); const f = r.foe(8, 5, { hp: 9999, hp_max: 9999 }); r.face(8, 5, 1.1); for (let i = 0; i < 40; i++) r.tick(['fire']); f.vx = 3; const x = f.x; r.tick(); assert.ok(Math.abs(f.x - x) < .02, 'held by the foot')
})
test('the Lamplighter holds three, burns one, drinks at the mast, and brims into a line', () => {
  const r = yard(LAMP, { x: 8, z: 12 }), list = [7.6, 8, 8.4].map((x, i) => r.foe(x, 6 - i * .8, { hp: 400, hp_max: 400 })); r.s.arms[0].charge = .9; r.face(8, 5, 1.1); for (let i = 0; i < 60; i++) r.tick(['fire'])
  assert.equal(list.filter(f => f.state === 4).length, 3, 'three stand dazzled'); assert.equal(list.filter(f => f.hp < 399).length, 1, 'one burns'); const d = 400 - Math.min(...list.map(f => f.hp)); assert.ok(d > 150 && d < 240, `${d} in a second`); assert.ok(r.s.arms[0].charge < .8)
  r.s.arms[0].charge = 1; for (const f of list) f.hp = 400; r.tick([]); const e = r.tick(['fire']); assert.ok(e.some(e => e.tag === 10 && e.kind === 1), 'one white line'); assert.ok(list.some(f => !alive(f)))
  const near = yard(LAMP, { x: 3, z: 12 }); near.world.power = 1; near.s.arms[0].charge = 0; near.run(120); const far = yard(LAMP, { x: -9, z: 15 }); far.world.power = 1; far.s.arms[0].charge = 0; far.run(120); assert.ok(near.s.arms[0].charge > far.s.arms[0].charge * 2, 'a lamp fills it')
  far.run(740); assert.ok(far.events.length >= 0 && far.s.arms[0].charge > .99, 'and so does the sweep')
})
test('the Foghorn: a tap throws them into the sea, a held note breaks bone, a thrown one leads them off', () => {
  let r = yard(HORN, { x: 8, z: 30 }); const f = r.foe(8, 31.4); r.input.yaw = Math.PI; r.tick(['fire']); const all = r.run(50); assert.ok(all.some(e => e.tag === 13 && e.kind === 0)); assert.equal(f.fate, 5, 'over the rail'); assert.equal(r.s.arms[0].mag >= 4, true)
  r = yard(HORN, { x: 8, z: 12 }); const g = r.foe(8, 8, { hp: 900, hp_max: 900 }); r.input.yaw = 0; const held = []; for (let i = 0; i < 80; i++) held.push(...r.tick(['fire'])); assert.ok(held.some(e => e.tag === 13 && e.kind === 1)); assert.ok(g.hp < 700); assert.ok(g.lost, 'something came off')
  r = yard(HORN, { x: 8, z: 12 }); const h = r.foe(2, 13); r.s.arms[0].a = 0; r.face(8.5, 1, 1); r.run(12, ['aim']); r.tick(['aim', 'fire']); const t = r.s.things.find(t => t.on && t.kind === 10); assert.ok(t); const d0 = Math.hypot(h.x - t.x, h.z - t.z); r.run(200); assert.ok(Math.hypot(h.x - t.x, h.z - t.z) < d0 - 5, 'it went to the echo')
  r.s.arms[0].mag = 0; const w = yard(HORN, { x: 8, z: 30 }); w.s.arms[0].mag = 0; w.run(200); r.run(200); assert.ok(w.s.arms[0].mag > r.s.arms[0].mag, 'the wind on the mole fills it')
})
test('the Fathom gathers and shuts, comes back for kills, is free in water, and lifts its owner', () => {
  let r = yard(FATHOM, { x: 8, z: 14 }); const list = [[6.4, 6], [9.4, 6], [8, 4.6], [9.4, 7.4], [7, 8]].map(p => r.foe(...p, { hp: 300, hp_max: 300 })); r.face(8, 6, 1.1); r.tick(['fire']); const all = r.run(260); assert.ok(all.some(e => e.tag === 14)); const shut = all.find(e => e.tag === 15); assert.ok(shut.value >= 4, `${shut.value} in it`); assert.ok(list.filter(alive).length <= 1); assert.equal(r.s.arms[0].mag, 4)
  r.foe(0, 3); r.me.kills += 2; r.run(2); assert.equal(r.s.arms[0].mag, 5, 'one back for six')
  r = yard(FATHOM, { x: -20, z: 13 }); r.world.water = -.9; r.world.water_to = -.9; r.run(3); r.tick(['fire']); assert.equal(r.s.arms[0].mag, 5, 'free in the wet')
  r = yard(FATHOM, { x: 8, z: 12 }); r.input.pitch = -.9; r.tick(['fire']); r.run(20); let top = 0; for (let i = 0; i < 70; i++) { r.tick([], [0, 1]); top = Math.max(top, r.me.y) } assert.ok(top > 1.5, `thrown up ${top.toFixed(2)} m`)
})
test('the Storm Jar: a line between two stakes, live water for everybody, and the stakes come home', () => {
  let r = yard(JAR, { x: 8, z: 14 }); r.face(5.5, 5, 0); r.run(3); r.tick(['fire']); r.run(24); r.face(9.6, 5, 0); r.run(2); r.tick(['fire']); r.run(30); const s = r.s.things.filter(t => t.on && t.kind === 2); assert.equal(s.length, 2); const gap = Math.hypot(s[0].x - s[1].x, s[0].z - s[1].z); assert.ok(gap > 3 && gap < 10, `${gap}`); assert.equal(r.s.arms[0].b, 1)
  const f = r.foe((s[0].x + s[1].x) / 2, (s[0].z + s[1].z) / 2, { hp: 400, hp_max: 400 }); r.run(60); assert.ok(f.hp < 150 && f.hp >= 0, `${f.hp}`); assert.ok(r.s.arms[0].charge < .95)
  r.tick(['aim']); r.run(60); assert.equal(r.s.things.filter(t => t.on && t.kind === 2).length, 0); assert.equal(r.s.arms[0].mag, 2)
  r = yard(JAR, { x: -17, z: 13, yaw: 0 }); r.world.water = r.world.water_to = -.8; r.face(-17.5, 4.5, -1.2); r.run(2); r.tick(['fire']); r.run(24); r.face(-17.5, 9.5, -1.2); r.run(2); r.tick(['fire']); r.run(20); const hp = r.me.hp; r.run(40); assert.ok(r.me.hp < hp, 'you are standing in it too')
})
test('the Lodestone lives on what lies about: pulls, throws, shields, and gets most of it back', () => {
  const r = yard(LODESTONE, { x: 8, z: 12 }); r.s.arms[0].mag = 0; const f = r.foe(8, 5); f.hp = 1; r.hold(REVOLVER); r.face(8, 5, 1.1); shoot(r, 6, 20); r.hold(LODESTONE); r.s.arms[0].mag = 0; assert.ok(r.s.things.filter(t => t.on && t.kind === 11).reduce((n, t) => n + t.a, 0) >= 7, 'six cases and a dead man’s buckles')
  r.run(80, ['aim']); const got = r.s.arms[0].mag; assert.ok(got >= 7, `${got} pieces`); const g = r.foe(8, 8, { hp: 9000, hp_max: 9000 }); r.face(8, 8, 1.1); r.s.arms[0].mag = 30; r.run(90, ['fire']); assert.ok(g.hp < 9000 - 45 * 12, `${9000 - g.hp} done`)
  r.s.arms[0].mag = 20; const hp = r.me.hp; Object.assign(g, { state: 2, k: .9, x: r.me.x, z: r.me.z - 1.1, yaw: 0, vx: 0, vz: 0 }); const e = r.run(20); assert.ok(e.some(e => e.tag === 8 && e.kind === 2), 'the metal took it'); assert.equal(r.me.hp, hp); assert.equal(r.s.arms[0].mag, 14)
  const p = r.foe(8, 5, { kind: 3, plate: 1, hp: 900, hp_max: 900 }); r.deck; g.on = 0; r.face(8, 5, 1.1); r.run(200, ['aim']); assert.equal(p.plate, 0, 'stripped'); assert.equal(r.s.arms[0].b, 1, 'and his plate hangs with the rest')
})
test('tins bang on dry ground, and in water make gas that any shot lights', () => {
  let r = yard(REVOLVER, { x: 8, z: 14 }); Object.assign(r.me, { belts: 2, belt: 2, tins: 3 }); r.face(8, 7, .4); r.run(2); const list = [r.foe(7.4, 7.4), r.foe(8.6, 7)]; let all = [...r.tick(['belt']), ...r.run(110)]; assert.ok(all.some(e => e.tag === 16 && e.kind === 0)); assert.equal(r.me.tins, 2); assert.equal(list.filter(alive).length, 0)
  r = yard(REVOLVER, { x: -20, z: 4 }); r.world.water = r.world.water_to = -.9; Object.assign(r.me, { belts: 2, belt: 2, tins: 1 }); r.face(-16, 10, -1); r.run(2); all = [...r.tick(['belt']), ...r.run(120)]; assert.ok(all.some(e => e.tag === 16 && e.kind === 1), 'it fizzes'); const gas = r.s.things.find(t => t.on && t.kind === 6); assert.ok(gas); const f = r.foe(gas.x + .5, gas.z, { hp: 300, hp_max: 300 }); r.face(gas.x, gas.z, gas.y); r.run(2); all = [...r.tick(['fire']), ...r.run(10)]; assert.ok(all.some(e => e.tag === 17)); assert.ok(!alive(f))
})
test('the wreck gun is gone when its belt is', () => { const r = yard(WRECK, { x: 8, z: 14 }); r.s.arms[1].id = REVOLVER; r.s.arms[0].mag = 3; r.run(40, ['fire']); assert.equal(r.s.arms[0].id, 0); r.run(40); assert.equal(r.me.slot, 1) })
