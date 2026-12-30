import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, edges, floors, heightAt } from '../data/map.js'
import { tally } from '../data/tally.js'
import { kin } from '../data/kin.js'
import { daily, oaths } from '../data/shop.js'
import { start } from './rig.js'
const put = (r, x, z, yaw = 0) => { r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.me.vx = r.me.vz = r.me.vy = 0; r.input.yaw = yaw }
// Everybody up is struck off at once, so that a round can be walked through quickly.
export const sweep = r => { for (const f of r.s.foes) if (f.on && f.state !== 8 && f.state !== 0) { f.state = 8; f.hp = 0; f.fate = 1; f.on = 0 } }
const through = (r, seconds) => { const all = []; for (let i = 0; i < seconds * 60; i++) { r.me.hp = r.me.hp_max; all.push(...r.tick()); if (i % 30 === 0) sweep(r) } return all }

test('a round is slack, half, a hole, the other half from elsewhere, and slack again', () => {
  const r = start(4); r.ask(3, 6); const w = r.world, seen = []; let hole = 0; const side = [w.turn_x, w.turn_z]; for (let i = 0; i < 60 * 150 && w.phase !== 0; i++) { r.me.hp = 100; seen.push(...r.tick()); if (w.phase === 2) hole++; if (i % 30 === 0) sweep(r) }
  assert.equal(w.phase, 0, 'it ends'); assert.ok(hole >= 230 && hole <= 250, `the hole lasts ${hole} ticks`); assert.equal(seen.filter(e => e.tag === 82).length, 1); assert.ok(side[0] * w.turn_x + side[1] * w.turn_z < .6, 'from another side')
  const row = tally[5], extra = row.crier + row.plater; assert.equal(seen.filter(e => e.tag === 40).length, row.count + extra, 'all of them came, and those with a trade'); assert.equal(seen.filter(e => e.tag === 84 && e.kind === 8)[0].value, 100 + 20 * 6); assert.ok(Math.abs(w.phase_t - 24) < .2)
})
test('calling the tide early is paid by the five seconds, and only in slack water', () => {
  const r = start(2); r.ask(3, 3); for (let i = 0; i < 60 * 120 && r.world.phase !== 0; i++) { r.me.hp = 100; r.tick(); if (i % 30 === 0) sweep(r) } const had = r.me.salvage, left = Math.floor((r.world.phase_t - .6) / 5); const ev = r.run(50, ['tide']); assert.equal(r.world.round, 4); assert.equal(r.me.salvage - had, left * 40); assert.ok(ev.some(e => e.tag === 80)); const cash = r.me.salvage; r.run(60, ['tide']); assert.equal(r.world.round, 4); assert.equal(r.me.salvage, cash)
})
test('the board tells the next three tides truly, twenty rounds and on', () => {
  const r = start(9); for (const n of [1, 4, 7, 12, 19, 22]) { r.ask(3, n); const row = k => tally[k <= 20 ? k - 1 : 10 + (k - 21) % 10].tide; assert.deepEqual([...r.world.next], [n + 1, n + 2, n + 3].map(row)); assert.equal(r.world.tide, row(n)) }
})
test('the Diver comes at the turn of round ten, has 5,200 health, and leaves the key', () => {
  const r = start(3); r.world.open = 0x1ff; r.ask(3, 10); let boss = 0, seen = []; for (let i = 0; i < 60 * 140 && !boss; i++) { r.me.hp = 100; seen.push(...r.tick()); if (i % 30 === 0 && !r.world.boss) sweep(r); boss = r.world.boss }
  assert.ok(boss > 0, 'she comes'); assert.ok(seen.some(e => e.tag === 82), 'after the turn'); const f = r.s.foes[boss - 1]; assert.equal(Math.round(f.hp_max), 5200); assert.ok(r.world.phase !== 0, 'the round waits for her'); const cash = r.me.salvage; f.state = 8; f.on = 0; seen = r.run(3); assert.ok(r.me.salvage >= cash + 1000); const key = r.s.things[87]; assert.equal(key.on, 1); assert.equal(key.state, 30); assert.ok(Number.isFinite(heightAt(key.x, key.z)), 'on ground that can be walked'); assert.ok(seen.some(e => e.tag === 94 && e.kind === 3))
})
test('the boat can be called from round ten and waits for whoever holds the landing', () => {
  const r = start(5); r.world.open = 0x1ff; r.ask(3, 10); for (let i = 0; i < 60 * 200 && r.world.phase !== 0; i++) { r.me.hp = 100; r.tick(); if (i % 20 === 0) sweep(r) } assert.equal(r.world.boat, 1); put(r, -32.2, 28.5, Math.PI / 2); r.tick(); assert.equal(r.me.use_kind, 50); assert.equal(r.me.use_id, 9); r.run(60, ['use']); assert.equal(r.world.phase, 4); put(r, 20, 28); const away = r.world.boat_t; through(r, 2); assert.equal(r.world.boat_t, away, 'it waits off while the landing is empty')
  for (let i = 0; i < 60 * 80 && r.world.boat === 2; i++) { put(r, -32.2, 28.5, Math.PI / 2); r.me.hp = 100; r.tick(); if (i % 20 === 0) sweep(r) } assert.equal(r.world.boat, 3); put(r, -32.2, 28.5, Math.PI / 2); r.run(2); put(r, -32.2, 28.5, Math.PI / 2); r.run(60, ['use']); assert.equal(r.world.over, 2)
})
test('a kind that is in the game comes in its rounds, and not before the turn', () => {
  // Rows for all of them, whether or not the dead's owner has written his yet.
  const was = kin.length; while (kin.length < 8) kin.push({ ...kin[0], name: 'trial' }); try { const r = start(6); r.world.open = 0x1ff; r.ask(3, 9); const kinds = {}; let turned = false, early = 0, last = -999; for (let i = 0; i < 60 * 200 && r.world.phase !== 0; i++) { r.me.hp = 100; for (const e of r.tick()) { if (e.tag === 82) turned = true; if (e.tag === 40) { const k = r.s.foes[e.who].kind; kinds[k] = (kinds[k] ?? 0) + 1; if (k > 0) { if (!turned && k !== 1) early++; assert.ok(i - last >= 60 * 5.9, 'never two inside six seconds'); last = i } } } if (i % 30 === 0) sweep(r) }
    const row = tally[8]; assert.equal(kinds[2], row.crier); assert.equal(kinds[3], row.plater); assert.equal(kinds[4], row.netter); assert.equal(early, 0); assert.equal(kinds[0], row.count) } finally { kin.length = was }
})
test("the day's own night is the same for everybody and another tomorrow", () => {
  assert.deepEqual(daily(20261230), daily(20261230)); assert.notDeepEqual(daily(20261230).tides.concat(daily(20261230).kit), daily(20261231).tides.concat(daily(20261231).kit, 9)); const d = daily(20261230); assert.ok(oaths[Math.log2(d.oaths)]); const a = start(d.seed, d), b = start(d.seed, d); a.run(600); b.run(600); assert.equal(a.hash(), b.hash()); for (const [row, tide] of d.tides) assert.equal(a.deck.tally[row].tide, tide)
})
test('how hard: a calm night takes five blows, a squall three', () => {
  for (const [wind, blows] of [[0, 5], [1, 3], [2, 3]]) { const r = start(1, { wind }); let n = 0; for (let i = 0; i < 60 * 120 && !r.world.over; i++) for (const e of r.tick()) if (e.tag === 50) n++; assert.equal(r.world.over, 1); assert.equal(n, blows, `wind ${wind}`) }
})
test('after twenty an oath is asked, waits as long as it likes, and is sworn', () => {
  const r = start(8); r.world.open = 0x1ff; r.ask(3, 20); for (let i = 0; i < 60 * 260 && r.world.phase !== 0; i++) { r.me.hp = 100; r.tick(); if (i % 20 === 0) sweep(r); if (r.world.boss) { const f = r.s.foes[r.world.boss - 1]; if (f.state !== 0) { f.on = 0; f.state = 8 } } } assert.equal(r.world.spare[1], 1); const t = r.world.phase_t; r.run(120); assert.equal(r.world.phase_t, t); const want = r.world.spare[2] >> 8 & 255; r.ask(1, 1); assert.equal(r.world.spare[3], 1 << want); r.run(5); assert.ok(r.world.phase_t < t)
})
test('nobody is pushed through a shut door, however they lean on it', () => {
  const { s, tick } = start(21); let worst = 0, q = 5; const n = () => (q = q * 16807 % 2147483647) / 2147483647
  for (const e of edges.filter(e => e.door && !floors[e.floor].door)) for (let k = 0; k < 24; k++) {
    const m = s.me, along = k / 23, x = e.box[0] + (e.box[2] - e.box[0]) * along, z = e.box[1] + (e.box[3] - e.box[1]) * along; m.x = x + e.nx * .5; m.z = z + e.nz * .5; m.y = floors[e.floor].h0; s.world.phase_t = 20; s.world.phase = 0; m.hp = 100
    for (let i = 0; i < 70; i++) { m.vx = -e.nx * 6 + (n() - .5) * 8; m.vz = -e.nz * 6 + (n() - .5) * 8; tick(); worst = Math.min(worst, (m.x - x) * e.nx + (m.z - z) * e.nz) }
  }
  assert.ok(worst > -.05, `went ${(-worst).toFixed(2)} m through`)
})
test('no corner is safe: wherever a back is put to a wall, it is found and struck', () => {
  const safe = []; for (const fl of floors) { if (fl.h0 !== fl.h1 || fl.hole) continue; const [a, b, c, d] = fl.box; if (c - a < 3 || d - b < 3) continue; for (const [x, z] of [[a + .33, b + .33], [c - .33, b + .33], [a + .33, d - .33], [c - .33, d - .33]]) {
    const r = start(9); r.world.open = 0x1ff; r.ask(3, 5); put(r, x, z); r.run(30); if (Math.hypot(r.me.x - x, r.me.z - z) > 1.5 || blocks.some(b => x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3])) continue; const px = r.me.x, pz = r.me.z; let hit = 0; for (let i = 0; i < 60 * 45 && !hit; i++) { r.me.x = px; r.me.z = pz; r.me.vx = r.me.vz = 0; r.me.hp = 100; hit = r.tick().filter(e => e.tag === 50).length } if (!hit) safe.push(`${fl.id} ${px.toFixed(1)},${pz.toFixed(1)}`) } }
  assert.deepEqual(safe, [])
})
test('the Diver, killed as a player kills her, leaves the key; and no two owners write to one spare word', () => {
  const r = start(3); r.world.open = 0x1ff; r.ask(3, 10); for (let i = 0; i < 60 * 140 && !r.world.boss; i++) { r.me.hp = 100; r.tick(); if (i % 30 === 0 && !r.world.boss) sweep(r) } r.run(200); const her = r.s.foes[r.world.boss - 1]; assert.equal(her.kind, 7)
  let fell = false; for (let i = 0; i < 60 * 40 && !fell; i++) { r.me.hp = 100; her.hp = Math.min(her.hp, 2); const [x, y, z] = r.head(her); const d = Math.max(.1, Math.hypot(her.x - r.me.x, her.z - r.me.z)); r.me.x = her.x + (r.me.x - her.x) / d * 4; r.me.z = her.z + (r.me.z - her.z) / d * 4; r.face(x, z, y); r.s.arms[0].reserve = 48; fell = r.tick(i % 20 < 2 ? ['fire'] : []).some(e => e.tag === 31 && her.state === 8) } assert.ok(fell, 'a shot finishes her'); r.run(3); assert.equal(r.world.boss, 0); assert.equal(r.s.things[87].on, 1, 'the key lies there')
  const src = f => readFileSync(new URL('../blood/watch/' + f, import.meta.url), 'utf8'); assert.ok(!/world\.spare\[[0-6]\]/.test(src('traps.blood')), "0 to 6 are the rules' own")
})
