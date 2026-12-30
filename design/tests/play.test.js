import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve, shotsPerBurst } from '../schema.js'
import { charge, createPlay, kinds, tombs } from '../play.js'
const file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url)))
for (const name of Object.keys(file.classes)) {
const doc = resolve(file, name), { windup, strike, recover } = doc.blade, hit = contactTime(doc), test = (title, run) => nodeTest(`${name}: ${title}`, run)
const timing = () => ({ idle: 4, walk: 1 / doc.gait.cadence, fire: 1.8, slash: windup + strike + recover, hit: .7, death: 2.6, combo: 4 })
const make = seed => createPlay({ timing, contact: () => hit, seed }), still = { x: 0, y: 0, aim: 0 }
const run = (p, seconds, input) => { for (let i = 0; i < seconds * 60; i++) p.step(1 / 60, { ...still, ...input }, doc) }
const only = (p, x, z) => p.state.foes.forEach((f, i) => Object.assign(f, i ? { out: true } : { kind: 'pilgrim', out: false, rise: 0, x, z, hp: 3, dead: 0, wait: 9, wind: 0 }))
test('walking follows the aim at the speed the boots are animated for', () => {
  const p = make(); only(p, 5, 20); run(p, 2, { y: 1 })
  assert.equal(p.state.clip, 'walk'); assert.ok(Math.abs(p.state.z + 2 * doc.gait.stride * doc.gait.cadence * doc.body.height / 2.34) < .08, String(p.state.z)); assert.ok(Math.abs(p.state.x) < .01)
})
test('a cut turns to the closest foe and lands at blade contact, in front only', () => {
  const p = make(); only(p, 0, -2.4); run(p, windup, { slash: true }); assert.equal(p.state.felled, 0); run(p, strike, {}); assert.equal(p.state.felled, 1)
  const q = make(); only(q, 0, 2); run(q, windup + strike, { slash: true }); assert.equal(q.state.felled, 1); assert.ok(Math.abs(q.state.yaw) > 2.8 && Math.abs(q.state.yaw) <= Math.PI)
  // Two foes on opposite sides: the closer one falls and the one behind is untouched.
  const r = make(); only(r, 0, -1.6); Object.assign(r.state.foes[1], { out: false, rise: 0, hp: 3, x: 0, z: 2.4, wait: 9 }); run(r, windup + strike, { slash: true }); assert.equal(r.state.felled, 1); assert.equal(r.state.foes[1].hp, 3)
})
test('a burst fells a target in the line of fire in the shots its damage needs', () => {
  const need = Math.ceil(3 / doc.combat.slug), p = make(); assert.ok(need <= shotsPerBurst(doc)); only(p, -.4, -9)
  run(p, .25, { fire: true }); assert.equal(p.state.felled, 0); run(p, .05 + (need - 1) / doc.gun.rate + .05, { fire: true }); assert.equal(p.state.felled, 1)
})
test('only a shell with a blast radius hurts bystanders', () => {
  const p = make(); only(p, -.4, -9); Object.assign(p.state.foes[1], { out: false, rise: 0, x: 1.2, z: -9, hp: 9, wait: 99 }); run(p, 1.4, { fire: true }); assert.equal(p.state.foes[1].hp < 9, doc.combat.splash > 0)
})
test('foes hurt a passive Warden, who falls and then restarts', () => { const p = make(); let low = 999, fell = false; for (let i = 0; i < 7200; i++) { p.step(1 / 60, still, doc); low = Math.min(low, p.state.health); fell ||= p.state.clip === 'death' } assert.ok(fell); assert.equal(low, 0) })
test('tombs and the nave walls stop movement', () => { const p = make(); for (let i = 0; i < 40; i++) { run(p, 1, { y: 1, aim: i * .7 }); assert.ok(Math.abs(p.state.x) <= 6.001); for (const [x, z] of tombs) assert.ok(Math.hypot(p.state.x - x, p.state.z - z) > 1.74) } })
test('a foe behind a tomb finds its way round', () => { const p = make(); p.state.foes.forEach(f => Object.assign(f, { out: false, rise: 0, x: 6, z: 6.2, hp: 3, dead: 0, wait: 99 })); run(p, 9, {}); const f = p.state.foes[0]; assert.ok(Math.hypot(f.x, f.z) < 2.5, `stuck at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`) })
test('foes reach the Warden from anywhere and cutting beats standing still', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const p = make(seed * 7919), q = make(seed * 7919)
    for (let i = 0; i < 60 * 30; i++) { p.state.foes.forEach(f => { f.wait = 1e9 }); p.step(1 / 60, still, doc) }
    for (const f of p.state.foes) if (!f.out) assert.ok(Math.hypot(f.x - p.state.x, f.z - p.state.z) < 1.8, `seed ${seed}: stuck at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`)
    let felled = 0; for (let i = 0; i < 60 * 15; i++) { q.step(1 / 60, { ...still, slash: true }, doc); felled = Math.max(felled, q.state.felled) } assert.ok(felled >= 3, `seed ${seed}: felled ${felled}`)
  }
})
const lone = (p, kind, x, z, more = {}) => { only(p, x, z); Object.assign(p.state.foes[0], { kind, hp: kinds[kind].hp, wait: 0, ...more }); for (const k in p.state.due) p.state.due[k] = 0; return p.state.foes[0] }
test('holding the trigger locks the gun and a landed cut cools it', () => {
  const p = make(); lone(p, 'bearer', 0, 20, { hp: 1e6 }); let locked = false; for (let i = 0; i < 60 * 12 && !locked; i++) { p.state.foes[0].z = 20; p.step(1 / 60, { ...still, fire: true }, doc); locked = p.state.locked } assert.ok(locked)
  const shots = p.state.events.filter(e => e.type === 'shot').length; run(p, .5, { fire: true }); assert.ok(p.state.events.filter(e => e.type === 'shot').length <= shots)
  const q = make(), f = lone(q, 'bearer', 0, -2.2, { hp: 1e6, wait: 99 }); q.state.heat = .9; run(q, hit - .05, { slash: true }); const before = q.state.heat; f.wait = 99; run(q, .3, {}); assert.ok(before - q.state.heat > .2, `${before} to ${q.state.heat}`)
})
test('a bearer warns before it slams, and a charge gets clear', () => {
  const p = make(); lone(p, 'bearer', 0, -2); p.step(1 / 60, still, doc); assert.ok(p.state.foes[0].wind > 0); run(p, kinds.bearer.windup - .1, {}); assert.equal(p.state.health, p.state.full); run(p, .3, {}); assert.ok(p.state.health < p.state.full)
  const q = make(); lone(q, 'bearer', 0, -2); run(q, .4, {}); q.step(1 / 60, { ...still, y: -1, charge: true }, doc); assert.equal(q.state.clip, 'charge'); run(q, 1.2, {}); assert.equal(q.state.health, q.state.full); assert.ok(q.state.z > 2)
  q.step(1 / 60, { ...still, charge: true }, doc); assert.notEqual(q.state.clip, 'charge'); assert.ok(charge.wait > charge.time)
})
test('the furnace opens only when full and clears the ring around the Warden', () => {
  const p = make(); lone(p, 'pilgrim', 2, 2, { wait: 9 }); run(p, .1, { burst: true }); assert.notEqual(p.state.clip, 'burst'); p.state.furnace = 1; run(p, .7, { burst: true }); assert.equal(p.state.clip, 'burst'); assert.equal(p.state.felled, 1); assert.ok(p.state.furnace < .2)
})
test('a wick shot in a crowd takes its neighbours with it', () => {
  const p = make(); lone(p, 'wick', -.4, -8, { rise: 1 }); Object.assign(p.state.foes[1], { kind: 'pilgrim', out: false, rise: 1, hp: 3, dead: 0, x: .9, z: -8.4, wait: 9, wind: 0 }); run(p, .6, { fire: true }); assert.equal(p.state.felled, 2)
})
test('clearing a vesper mends armour and calls a larger one', () => {
  const p = make(); p.state.health = Math.round(p.state.full / 2); lone(p, 'pilgrim', 0, -2, { wait: 9 }); run(p, hit + .1, { slash: true }); run(p, .3, {}); assert.ok(p.state.health > p.state.full * .7); run(p, 4, {}); assert.equal(p.state.vesper, 2); assert.ok(p.state.foes.filter(f => !f.out).length > 5)
})
}
nodeTest('the classes play differently and none is strictly best', () => {
  const of = f => Object.keys(file.classes).map(n => f(resolve(file, n))), [w, s, v] = of(d => d)
  const speed = d => d.gait.stride * d.gait.cadence * d.body.height / 2.34
  assert.ok(speed(v) > speed(w) && speed(w) > speed(s)); assert.ok(s.combat.health > w.combat.health && w.combat.health > v.combat.health)
  assert.ok(contactTime(v) < contactTime(w) && contactTime(w) < contactTime(s)); assert.equal(new Set(of(d => Object.values(d.kit).join())).size, Object.keys(file.classes).length)
})
