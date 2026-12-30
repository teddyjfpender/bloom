import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'
import { blocks, edges, floorAt } from '../data/map.js'
const CAPSTAN = 5, alive = f => f.on && f.state !== 8
// Run a ring round a point with the line trailing.
function circle(r, cx, cz, radius, from, turn, keys = ['sprint']) { const n = Math.ceil(Math.abs(turn) * radius / (5 / 60)); for (let i = 0; i < n; i++) { const a = from + turn * i / n + Math.sign(turn) * .25, x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius; r.face(x, z); r.tick(keys, [0, 1]) } }

test('run round them and pull: a closed loop cuts everybody in it, twice as hard', () => {
  const r = yard(CAPSTAN, { x: 7, z: 9 }); r.me.x = 9; r.me.z = 9; const list = [[6, 6.4], [6.6, 5.4], [5.4, 5.6], [6, 7.2]].map(p => r.foe(...p, { hp: 1000, hp_max: 1000 })), away = r.foe(-6, 14); r.face(9.9, 9, 1); r.run(2); assert.ok(r.tick(['fire']).some(e => e.tag === 6), 'the anchor is out'); r.run(25)
  circle(r, 6, 6.2, 3, .75, -Math.PI * 2.0); const c = r.s.cables[0]; assert.ok(c.count > 12, `${c.count} points of cable`); assert.ok(r.s.arms[0].c >= 4, `${r.s.arms[0].c} in the loop`); r.run(8); const all = [...r.tick(['fire']), ...r.run(60)], cut = all.find(e => e.tag === 7); assert.ok(cut, 'it pulled'); assert.equal(cut.a, 1, 'and it was closed'); assert.ok(cut.value >= 4); assert.equal(list.filter(alive).length, 0); assert.ok(list.every(f => f.fate === 2), 'cut in two'); assert.ok(alive(away)); assert.equal(r.s.arms[0].mag, 5, 'one pin'); assert.equal(c.on, 0)
})
test('the line lies on the floor, goes round what is solid, is never longer than it is, and trips a runner', () => {
  const r = yard(CAPSTAN, { x: 3, z: 14 }); r.face(9.9, 14, 1); r.tick(['fire']); r.run(24); const go = (x, z) => { for (let i = 0; i < 400 && Math.hypot(r.me.x - x, r.me.z - z) > .5; i++) { r.face(x, z); r.tick([], [0, 1]) } }; go(3, 5); go(-4, 5.2); go(-4, 14); go(3, 14); go(3, 5)
  const c = r.s.cables[0]; assert.ok(c.on && c.count <= 32); for (let i = 1; i < c.count; i++) { const [ax, , az] = c.node.subarray(i * 3 - 3, i * 3), [x, y, z] = c.node.subarray(i * 3, i * 3 + 3); assert.ok(Math.hypot(x - ax, z - az) < 1.9, `link ${i} is ${Math.hypot(x - ax, z - az).toFixed(2)}`); assert.ok(floorAt(x, z) >= 0); for (const b of blocks) if (!b.round && b.id !== 'mast' && b.top - b.base > .4) assert.ok(!(x > b.box[0] + .1 && x < b.box[2] - .1 && z > b.box[1] + .1 && z < b.box[3] - .1), `inside ${b.id}`) }
  const mid = c.node.subarray(8 * 3, 8 * 3 + 3), f = r.foe(mid[0] - .1, mid[2] - .1); f.vx = 4.5; f.vz = 1; r.tick(); r.tick(); assert.equal(f.state, 4, 'down it goes'); r.tick(['aim']); assert.equal(c.on, 0, 'aim lets go')
})
test('Keelhaul: an anchor in the sea wall takes them over the edge', () => {
  const r = yard(CAPSTAN, { x: 6, z: 28.5, refit: 1 }); r.input.yaw = Math.PI; r.input.pitch = -.25; const list = [[4, 30], [5, 29.6]].map(p => r.foe(...p, { hp: 5000, hp_max: 5000 })); r.run(2); r.tick(['fire']); r.run(24); const go = (x, z) => { for (let i = 0; i < 300 && Math.hypot(r.me.x - x, r.me.z - z) > .5; i++) { r.face(x, z); r.tick([], [0, 1]) } }; go(3, 28); go(2, 31); go(5.4, 31.6); r.run(8); r.tick(['fire']); r.run(80); assert.ok(list.some(f => f.fate === 5 || !f.on), 'the sea has them')
})
test('the rescue line carries you to a ring, or brings one of them to you', () => {
  const r = yard(1, { x: 8, z: 14 }); Object.assign(r.me, { belts: 1, belt: 1 }); r.face(-9, 4, 5); r.run(2); const e = r.tick(['belt']); assert.ok(e.some(e => e.tag === 18 && e.kind === 1) || e.some(e => e.tag === 2), 'an answer either way')
  const q = yard(1, { x: 0, z: 13 }); Object.assign(q.me, { belts: 1, belt: 1 }); q.me.x = -8.5; q.me.z = 14; q.face(-9, 4, 5); q.run(2); assert.ok(q.tick(['belt']).some(e => e.tag === 18 && e.kind === 1)); let n = 0; while (q.me.stance === 3 && n < 90) { q.tick(); n++ } assert.ok(n > 20 && n < 60, `${n} ticks in the air`); assert.ok(Math.hypot(q.me.x + 9, q.me.z - 4) < 1.2); assert.ok(q.me.line_cool > 4)
  const p = yard(1, { x: 8, z: 14 }); Object.assign(p.me, { belts: 1, belt: 1 }); const f = p.foe(8, 5); p.face(8, 5, 1.1); p.run(2); assert.ok(p.tick(['belt']).some(e => e.tag === 18 && e.kind === 2)); p.run(55); assert.ok(Math.hypot(f.x - p.me.x, f.z - p.me.z) < 1.8, 'at your feet'); f.hp = f.hp_max = 250; p.tick(['gaff']); p.run(20); assert.ok(!alive(f), 'and the gaff finishes it')
})
