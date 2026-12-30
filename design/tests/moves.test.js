import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve } from '../schema.js'
import { attacks, charge, createPlay, kinds, sprint, suitRadius } from '../play.js'
import { coal, fills, grows, keeps, ring, slots, specials } from '../moves.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), still = { x: 0, y: 0, aim: 0 }
for (const name of Object.keys(file.classes)) {
const doc = resolve(file, name), room = suitRadius(doc), spec = specials[name], test = (title, f) => nodeTest(`${name}: ${title}`, f)
const place = (p, i, kind, x, z, more = {}) => Object.assign(p.state.foes[i], { kind, out: false, idle: 0, rise: 0, x, z, yaw: Math.atan2(p.state.x - x, p.state.z - z), hp: kinds[kind].hp, max: kinds[kind].hp, size: 1, blow: [0, 0, 0], fell: null, vx: 0, vz: 0, mx: 0, mz: 0, fwd: 0, side: 0, reel: 0, daze: 0, poise: 0, spent: true, wait: 99, eager: 0, move: null, landed: false, gripped: false, flung: 0, fuse: 0, bare: false, mark: false, post: null, phase: 1, calls: 0, echo: 0, dodge: 0, spry: 99, turn: 9, way: 1, down: 0, check: 0, lie: 0, up: 0, numb: 0, brave: 0, bleed: 0, limp: 0, lost: 0, hurled: 0, bound: 0, hit: null, shy: null, pin: 0, burnt: 0, pace: 1, ...more })
const only = (kind, x, z, more) => { const p = createPlay({ code, contact: clip => contactTime(doc, clip) }); p.step(1 / 60, still, doc); p.state.foes.forEach(f => Object.assign(f, { out: true, idle: -1e9 })); p.state.events.length = 0; if (kind) place(p, 0, kind, x, z, more); return p }
const run = (p, seconds, input = {}) => { const told = []; for (let i = 0; i < Math.round(seconds * 60); i++) { p.step(1 / 60, { ...still, ...input }, doc); told.push(...p.state.events.splice(0)); for (const f of p.state.foes) if (f.out) f.idle = -1e9 } return told }, has = (told, type) => told.some(e => e.type === type)
const quiet = { daze: 99, hp: 1e6, max: 1e6 }, ready = slot => grows + fills[slot] + .12

test('every tap acts on the press, before anybody could know it is a hold', () => {
  for (const [key, clip] of [['charge', 'charge'], ['slash', 'slash'], ['ring', 'cast'], ['special', 'special'], ['parry', 'parry']]) { const p = only('pilgrim', 0, -3, quiet); run(p, 1 / 60, { [key]: true }); assert.equal(p.state.clip, clip) }
})
test('a hold shows as charging, has one ready moment, goes when let go and burns its coals', () => {
  for (const [key, slot, clip, n] of [['slash', 'attack', 'cleave', 1], ['special', 'special', 'surge', 1], ['ring', 'ring', 'cast', 2]]) {
    const p = only('bearer', 0, -3, quiet), s = p.state; s.furnace = 1; run(p, grows + .1, { [key]: true }); assert.equal(s.winding?.slot, slot, `${key} did not grow`); assert.equal(s.clip, clip); assert.equal(s.furnace, 1, 'nothing burnt yet')
    const told = run(p, ready(slot) - grows, { [key]: true }); assert.equal(told.filter(e => e.type === 'ready').length, 1); assert.equal(s.furnace, 1); const after = run(p, .05); assert.ok(after.some(e => e.type === 'poured' && e.slot === slot)); assert.ok(Math.abs(s.furnace - 1 + n * coal) < .03); assert.equal(s.winding, null)
    const q = only('bearer', 0, -3, quiet); q.state.furnace = 1; assert.ok(has(run(q, ready(slot) + keeps + .2, { [key]: true }), 'poured'), `${key} is kept for ever`)
  }
})
test('let go early, strike is a plain heavy, the special plays its tap and the ring just stays', () => {
  const p = only('warder', 0, -2.3, { daze: 99 }); p.state.furnace = 1; let told = run(p, grows + .1, { slash: true }).concat(run(p, 1)); assert.ok(has(told, 'guard')); assert.ok(!has(told, 'poured'))
  const q = only('pilgrim', 0, -2, quiet); q.state.furnace = 1; told = run(q, grows + .04, { special: true }).concat(run(q, 1.2)); assert.ok(told.some(e => e.type === 'move' && e.slot === 'special' && e.kind === 'tap')); assert.ok(!has(told, 'poured'))
  const r = only('pilgrim', 0, -2, quiet); r.state.furnace = 1; told = run(r, grows + .1, { ring: true }).concat(run(r, 1)); assert.ok(has(told, 'ringlaid')); assert.ok(!has(told, 'burst')); assert.ok(r.state.ring)
})
test('without the coals the tap plays, and says why', () => {
  for (const [key, slot] of [['slash', 'attack'], ['special', 'special'], ['ring', 'ring']]) { const p = only('pilgrim', 0, -2.2, quiet); p.state.furnace = 0; const told = run(p, 1.2, { [key]: true }); assert.ok(told.some(e => e.type === 'dry' && e.slot === slot), slot); assert.ok(!has(told, 'poured')); assert.ok(told.some(e => e.type === 'move' && e.slot === slot || e.type === 'swing')) }
})
test('dash and parry cut a charge short at once and no coal is lost', () => {
  for (const key of ['slash', 'ring', 'special']) for (const [ask, clip] of [['charge', 'charge'], ['parry', 'parry']]) { const p = only('bearer', 0, -6, quiet); p.state.furnace = 1; run(p, grows + .15, { [key]: true }); assert.ok(p.state.winding); run(p, 1 / 60, { [key]: true, [ask]: true }); assert.equal(p.state.clip, clip); assert.equal(p.state.winding, null); assert.equal(p.state.furnace, 1) }
})
test('a press made during another blow is kept and acts when it can', () => {
  for (const key of ['ring', 'special']) { const p = only('bearer', 0, -2.4, quiet), blade = doc.blade; run(p, 1 / 60, { slash: true }); run(p, (blade.windup + blade.strike) / doc.combat.tempo - .02); run(p, 1 / 60, { [key]: true }); const seen = new Set(); for (let i = 0; i < 24; i++) { run(p, 1 / 60); seen.add(p.state.clip) } assert.ok(seen.has(key === 'ring' ? 'cast' : 'special'), [...seen].join()) }
})
test('a dash held on runs into a sprint, free of charge, until it is let go', () => {
  const p = only('pilgrim', 5, 20, quiet), s = p.state; s.z = 18; run(p, charge.moving + .5, { y: 1, charge: true }); assert.ok(s.sprinting); assert.ok(s.speed > doc.gait.run * (sprint - .06)); assert.equal(s.furnace, .5); run(p, .4, { y: 1 }); assert.ok(!s.sprinting); assert.ok(s.speed < doc.gait.run * 1.05)
})
test('a strike out of a dash lands sooner and harder', () => {
  const blow = dash => { const p = only('bearer', 0, dash ? -6.4 : -2.4, quiet), f = p.state.foes[0]; if (dash) { run(p, 1 / 60, { y: 1, charge: true }); run(p, charge.moving, { y: 1 }) } const had = f.hp; let n = 0; f.x = p.state.x; f.z = p.state.z - room - 1.4; run(p, 1 / 60, { slash: true }); while (f.hp === had && n++ < 90) run(p, 1 / 60); return [n, had - f.hp] }
  const [slow, soft] = blow(false), [quick, hard] = blow(true); assert.ok(quick < slow, `${quick} against ${slow}`); assert.ok(hard > soft * 1.3, `${hard} against ${soft}`)
})
test('the ring holds the light for seconds and a brute only briefly, and a held foe takes more from a heavy', () => {
  const near = kind => { const p = only(kind, 0, -4.4, { wait: 99, eager: -99, leaper: false }), f = p.state.foes[0]; run(p, 1 / 60, { ring: true }); run(p, .5); const { x, z } = f; assert.ok(f.bound > 0, 'not held'); p.state.x = 3; p.state.z = 4; run(p, 1); return [Math.hypot(f.x - x, f.z - z), (run(p, 1.4), Math.hypot(f.x - x, f.z - z))] }
  const [a, b] = near('pilgrim'), [c, d] = near('bearer'); assert.ok(a < .1 && b < .1, `a pilgrim walked ${b.toFixed(2)} m`); assert.ok(c < .15 && d > .3, `a brute ${c.toFixed(2)} m, then ${d.toFixed(2)} m`)
  const heavy = held => { const p = only('bearer', 0, -2.4, quiet), f = p.state.foes[0]; if (held) { run(p, 1 / 60, { ring: true }); run(p, .45) } p.state.furnace = 1; const was = f.hp; run(p, ready('attack'), { slash: true }); run(p, .8); return was - f.hp }
  assert.ok(heavy(true) > heavy(false) * 1.2)
})
test('a rush runs into the ring and stops', () => { const p = only('bearer', 0, -7, { wait: 0 }), f = p.state.foes[0]; run(p, 1 / 60, { ring: true }); run(p, .3); Object.assign(f, { move: attacks.rush, name: 'rush', t: attacks.rush.wind, landed: false, pace: 1, yaw: 0 }); const told = run(p, .8); assert.ok(has(told, 'caught')); assert.equal(p.state.health, p.state.full) })
test('the ring bursts where it lies, clears fire and costs two coals; there is one ring at a time', () => {
  const p = only('pilgrim', 0, -2.4), s = p.state; place(p, 1, 'pilgrim', .6, -9, { daze: 99 }); s.furnace = 1; run(p, 1 / 60, { ring: true }); run(p, .5); const at = s.ring; assert.ok(at); s.x = at.x; s.z = at.z + 3; s.bolts.push({ x: at.x, y: 1, z: at.z + 1, vx: 0, vz: 0, mine: false, hit: 9, life: 9 }); s.locked = true; s.heat = 1
  const told = run(p, ready('ring'), { ring: true }).concat(run(p, .5)); assert.ok(has(told, 'burst')); assert.ok(!s.ring); assert.equal(s.foes[0].out, true); assert.equal(s.foes[1].out, false); assert.equal(s.bolts.length, 0); assert.ok(!s.locked); assert.ok(Math.abs(s.furnace - .5) < .08)
  assert.ok(s.ringWait > ring.wait - 4); assert.ok(run(p, 1 / 60, { ring: true }).every(e => e.type !== 'ringlaid')); run(p, .7); assert.equal(s.ring, null)
})
test('a press is refused, not lost in silence, while the ring rests and there are no coals', () => { const p = only('pilgrim', 0, -9, quiet); p.state.ringWait = 5; p.state.furnace = 0; assert.ok(has(run(p, .05, { ring: true }), 'dry')) })
test('the special does the one thing its weapon cannot', () => {
  const tap = (p, t = 1.3) => run(p, 1 / 60, { special: true }).concat(run(p, t))
  if (name === 'warden') { const p = only('pilgrim', 0, -7.4, { hp: 99, max: 99 }), f = p.state.foes[0]; tap(p); assert.ok(Math.hypot(f.x, f.z) < room + 2, `left ${Math.hypot(f.x, f.z).toFixed(1)} m off`); assert.ok(f.hp < 99); const q = only('warder', 0, -6, { daze: 99 }), told = tap(q); assert.ok(has(told, 'blocked')); assert.ok(q.state.foes[0].z < -4.5) }
  if (name === 'sexton') { const p = only('pilgrim', 0, 2.2, { hp: 99, max: 99 }); place(p, 1, 'pilgrim', 2.4, 0, { hp: 99, max: 99, move: attacks.rake, name: 'rake', t: 0, wait: 0 }); run(p, 1 / 60, { special: true }); run(p, spec.tap.at + .1); assert.ok(p.state.foes[0].down > 0 && p.state.foes[1].down > 0); assert.equal(p.state.foes[1].move, null) }
  if (name === 'vesper') { const p = only('bearer', 0, -2, quiet); tap(p, .8); assert.ok(p.state.z > 2, `went ${p.state.z.toFixed(1)} m`); assert.ok(p.state.arms.loaded > 0); assert.ok(p.state.foes[0].hp < 1e6) }
  if (name === 'stoker') { const p = only('pilgrim', 0, -1.5, { hp: 99, max: 99 }); place(p, 1, 'pilgrim', 0, -5, { hp: 99, max: 99 }); const told = tap(p); assert.ok(has(told, 'seized') && has(told, 'hurled')); assert.ok(p.state.foes[1].hp < 99, 'the one behind felt nothing'); assert.ok(!p.state.foes[0].gripped) }
})
test('the great special reaches what the tap does not and leaves one ready to finish', () => {
  const p = only('pilgrim', 0, -4, { hp: 400, max: 400, daze: 99 }), s = p.state; place(p, 1, 'pilgrim', name === 'warden' ? 3.5 : .5, name === 'warden' ? 2 : -5, { hp: 400, max: 400, daze: 99 }); s.furnace = 1; const told = run(p, ready('special'), { special: true }).concat(run(p, 1.8)); for (const i of [0, 1]) assert.ok(s.foes[i].hp < 400, `missed ${i}`)
  const m = told.find(e => e.type === 'move' && e.slot === 'special' && e.kind === 'hold'); assert.ok(m && m.n >= 2, JSON.stringify(m)); assert.ok(has(told, 'staggered')); assert.ok(s.clip !== 'surge')
})
test('nobody is left in the fist or on the chain when the move is cut short', () => { for (const t of [spec.tap.at + .05, spec.tap.at + .15, spec.tap.at + .3]) { const p = only('pilgrim', 0, -1.6, { hp: 99, max: 99 }); run(p, 1 / 60, { special: true }); run(p, t); run(p, 1 / 60, { charge: true, x: 1 }); run(p, .5); assert.ok(!p.state.foes[0].gripped); assert.equal(p.state.grab, null); assert.equal(p.state.haul, null) } })
test('upgrades hang on named hooks and are forgotten with the run', () => {
  const p = only('pilgrim', 0, -2, quiet), heard = []; for (const s of slots) for (const k of ['tap', 'hold']) p.moves.on(`${s}.${k}`, m => heard.push(`${m.slot}.${m.kind}`)); assert.throws(() => p.moves.on('jump.tap', () => {})); assert.throws(() => p.moves.tune('ring.tap', { luck: 2 }))
  p.moves.tune('ring.tap', { size: 1.5, wait: .5 }); p.moves.tune('special.hold', { cost: 0 }); p.state.furnace = 0; run(p, 1 / 60, { slash: true }); run(p, 1); run(p, 1 / 60, { ring: true }); run(p, .8); assert.ok(p.state.ring.r > ring.r * 1.4); assert.ok(p.state.ringWait < ring.wait * .5)
  run(p, ready('special'), { special: true }); run(p, 1.6); run(p, .5, { charge: true, y: 1 }); run(p, .6, { y: 1 }); p.state.furnace = 1; Object.assign(p.state.foes[0], { x: p.state.x, z: p.state.z - 2, reel: 0, poise: 0 }); run(p, 1, { slash: true }); run(p, 1); run(p, .5, { parry: true }); run(p, .6); run(p, 1, { fire: true }); run(p, 3)
  for (const k of ['ring.tap', 'special.hold', 'attack.tap', 'attack.hold', 'dash.tap', 'dash.hold', 'parry.hold', 'gun.tap']) assert.ok(heard.includes(k), `${k} never came`)
  p.reset(); heard.length = 0; run(p, .5, { ring: true }); assert.equal(heard.length, 0); assert.equal(p.state.ring?.r ?? ring.r, ring.r)
})
}
