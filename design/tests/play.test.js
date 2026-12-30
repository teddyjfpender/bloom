import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve, shotsPerBurst } from '../schema.js'
import { attacks, beatsOf, charge, createPlay, kinds, sprint, suitRadius } from '../play.js'
import { executions, strideFor } from '../motion.js'
import { maps } from '../../afterglow/maps.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), tombs = maps.necropolis.stones
const file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url)))
for (const name of Object.keys(file.classes)) {
const doc = resolve(file, name), { windup, strike, recover } = doc.blade, tempo = doc.combat.tempo, hit = contactTime(doc) / tempo, style = doc.kit.weapon, room = suitRadius(doc), test = (title, run) => nodeTest(`${name}: ${title}`, run)
const timing = () => ({ idle: 4, walk: 1 / doc.gait.cadence, fire: 1.8, slash: windup + strike + recover, hit: .7, death: 2.6, combo: 4 })
const make = seed => createPlay({ code, timing, contact: clip => contactTime(doc, clip), seed }), still = { x: 0, y: 0, aim: 0 }
const run = (p, seconds, input) => { const told = []; for (let i = 0; i < Math.round(seconds * 60); i++) { p.step(1 / 60, { ...still, ...input }, doc); told.push(...p.state.events.splice(0)); if (p.bare) for (const f of p.state.foes) if (f.out) f.idle = -1e9 } return told }
// An empty nave with whoever the test needs in it, standing idle unless told.
const place = (p, i, kind, x, z, more = {}) => Object.assign(p.state.foes[i], { kind, out: false, idle: 0, rise: 0, x, z, yaw: Math.atan2(p.state.x - x, p.state.z - z), hp: kinds[kind].hp, max: kinds[kind].hp, size: 1, blow: [0, 0, 0], fell: null, vx: 0, vz: 0, mx: 0, mz: 0, fwd: 0, side: 0, reel: 0, daze: 0, poise: 0, spent: true, wait: 99, eager: 0, move: null, landed: false, gripped: false, flung: 0, fuse: 0, bare: false, mark: false, post: null, phase: 1, calls: 0, echo: 0, dodge: 0, spry: 99, turn: 9, way: 1, stay: 99, spot: [x, z], pace: 1, glow: 0, faked: true, feint: false, flank: false, burnt: 0, ...more })
const only = (kind, x, z, more, seed) => { const p = make(seed); p.step(1 / 60, still, doc); p.state.foes.forEach(f => Object.assign(f, { out: true, idle: -1e9 })); p.state.events.length = 0; p.bare = true; place(p, 0, kind, x, z, more); return p }
const begin = (p, i, act) => { const f = p.state.foes[i]; Object.assign(f, { move: attacks[act], name: act, t: 0, landed: false, feint: false, pace: 1 }) }

test('a full stick runs at the set speed, half a stick is slower and sprinting is faster', () => {
  const after = input => { const p = only('pilgrim', 5, 20, { daze: 99 }); p.state.z = 18; run(p, .5, input); const z = p.state.z; run(p, 1, input); assert.ok(Math.abs(p.state.x) < .01); return z - p.state.z }
  const v = doc.gait.run; assert.ok(Math.abs(after({ y: 1 }) - v) < .1); assert.ok(Math.abs(after({ y: .5 }) - v / 2) < .1); assert.ok(Math.abs(after({ y: 1, sprint: true }) - v * sprint) < .15)
  const p = only('pilgrim', 5, 20, { daze: 99 }); run(p, .35, { y: 1 }); assert.ok(p.state.speed > v * .9, 'slow off the mark'); assert.equal(p.state.clip, 'run'); run(p, .3, {}); assert.ok(p.state.speed < .4, 'slow to stop')
})
test('the run takes long, heavy strides for the size of the body', () => { const k = doc.body.height / 2.34, m = strideFor(doc, doc.gait.run) / k; assert.ok(m > 2.8 && m < 3.9, m.toFixed(2)); const steps = 2 * doc.gait.run / strideFor(doc, doc.gait.run); assert.ok(steps < 3.9, `${steps.toFixed(1)} steps a second`) })
test('it fires on the move, facing the aim while it runs sideways', () => {
  const p = only('bearer', 0, -20, { hp: 1e6, daze: 99 }), told = run(p, .8, { x: 1, fire: true }); assert.equal(p.state.clip, 'fire'); assert.ok(p.state.x > 1); assert.ok(Math.abs(p.state.yaw) < .5); assert.ok(told.some(e => e.type === 'shot'))
})
test('nobody ever stands inside anybody else', () => {
  for (const stage of [2, 4, 6, 7]) { const p = make(stage * 101), s = p.state; let worst = 0, crowd = 0; p.begin(stage)
    for (let i = 0; i < 60 * 25; i++) { s.health = s.full; if (s.offer) break; p.step(1 / 60, { x: Math.sin(i / 50), y: Math.cos(i / 70), aim: i / 90, sprint: i % 200 < 60, slash: i % 90 < 30, charge: i % 120 === 0, fire: i % 300 > 240 }, doc); s.events.length = 0
      for (const f of s.foes) if (!f.out && f.rise < .7) { worst = Math.max(worst, room + kinds[f.kind].body - Math.hypot(f.x - s.x, f.z - s.z)); if (!f.gripped) for (const o of s.foes) if (o.i > f.i && !o.out && !o.gripped && o.rise < .7) crowd = Math.max(crowd, kinds[f.kind].body + kinds[o.kind].body - Math.hypot(f.x - o.x, f.z - o.z)) } }
    assert.ok(worst < .08, `stage ${stage}: ${worst.toFixed(2)} m into the suit`); assert.ok(crowd < .22, `stage ${stage}: ${crowd.toFixed(2)} m into each other`) }
})
test('a cut turns to the closest foe and lands at blade contact, in front only', () => {
  const p = only('pilgrim', 0, -2.4, { hp: 1 }); run(p, .03, { slash: true }); run(p, hit * .75, {}); assert.equal(p.state.felled, 0); run(p, hit * .5 + .1, {}); assert.equal(p.state.felled, 1)
  const q = only('pilgrim', 0, 2, { hp: 1 }); run(q, .05, { slash: true }); run(q, hit + .15, {}); assert.equal(q.state.felled, 1); assert.ok(Math.abs(q.state.yaw) > 2.8 && Math.abs(q.state.yaw) <= Math.PI)
  const r = only('pilgrim', 0, -1.6, { hp: 1 }); place(r, 1, 'pilgrim', 0, 2.4, { daze: 9 }); run(r, .05, { slash: true }); run(r, hit + .15, {}); assert.equal(r.state.felled, 1); assert.equal(r.state.foes[1].hp, kinds.pilgrim.hp)
})
test('taps chain slash, return and whirl, and the whirl reaches all round', () => {
  const p = only('bearer', 0, -2.2, { hp: 1e6, daze: 99 }); place(p, 1, 'bearer', 0, 2.4, { hp: 1e6, daze: 99 }); const swings = []
  for (let i = 0; i < 60 * 5 && swings.length < 4; i++) { for (const [f, z] of [[p.state.foes[0], -2], [p.state.foes[1], 2]]) { f.poise = 0; f.x = p.state.x; f.z = p.state.z + z } p.step(1 / 60, { ...still, slash: i % 10 < 3 }, doc); swings.push(...p.state.events.splice(0).filter(e => e.type === 'swing').map(e => e.clip)); if (swings.length === 3 && p.state.clip === 'whirl') p.state.whirled = true; if (swings.length < 3) p.state.foes[1].hp = 1e6 }
  assert.deepEqual(swings, ['slash', 'return', 'whirl', 'slash']); assert.ok(p.state.foes[1].hp < 1e6, 'missed the one behind')
})
test('holding strike turns the swing into a cleave, which splits a shield', () => {
  const p = only('warder', 0, -2.4, { daze: 99 }); const light = run(p, .05, { slash: true }).concat(run(p, hit + .2, {})); assert.ok(light.some(e => e.type === 'blocked')); assert.equal(p.state.foes[0].hp, kinds.warder.hp)
  const q = only('warder', 0, -2.4, { daze: 99 }), told = run(q, .4, { slash: true }).concat(run(q, 1.1, {})); assert.deepEqual(told.filter(e => e.type === 'swing').map(e => e.clip), ['slash', 'cleave']); assert.ok(told.some(e => e.type === 'guard')); assert.ok(q.state.foes[0].bare); assert.ok(q.state.foes[0].daze > 0, 'the bearer of it is helpless for a moment')
})
test('a parry at the right moment staggers the attacker, and a late one does not', () => {
  const land = attacks.rake.wind; for (const [early, good] of [[.16, true], [.62, false]]) { const p = only('pilgrim', 0, -2.2); begin(p, 0, 'rake'); run(p, land - early, {}); const told = run(p, .02, { parry: true }).concat(run(p, early + .2, {})); assert.equal(told.some(e => e.type === 'parried'), good); assert.equal(p.state.health === p.state.full, good); assert.equal(p.state.foes[0].reel > 0, good) }
})
test('executions are kept apart, unless the suit is nearly finished', () => {
  const parry = (health, since) => { const p = only('pilgrim', 0, -2.2); place(p, 1, 'pilgrim', 0, 9, { daze: 99 }); p.state.health = p.state.full * health; p.state.killed = p.state.clock - since; begin(p, 0, 'rake'); run(p, attacks.rake.wind - .16, {}); run(p, .02, { parry: true }); run(p, .16, {}); return p.state.foes[0] }
  assert.ok(parry(1, 99).reel > 0); const soon = parry(1, 1); assert.ok(!(soon.reel > 0)); assert.ok(soon.daze > 0, 'thrown clear and open to the blade'); assert.ok(parry(.2, 1).reel > 0)
})
test('a red blow cannot be parried', () => { const p = only('bearer', 0, -2.4); begin(p, 0, 'slam'); run(p, attacks.slam.wind - .12, {}); const told = run(p, .02, { parry: true }).concat(run(p, .4, {})); assert.ok(told.some(e => e.type === 'wounded')); assert.ok(!told.some(e => e.type === 'parried')) })
test('a parried bolt flies home and hurts whoever threw it; tombs stop bolts', () => {
  const p = only('cantor', 0, -8); p.state.bolts.push({ x: 0, y: 1.3, z: -5, vx: 0, vz: 10, mine: false, hit: 9, from: p.state.foes[0] }); run(p, (5 - room - 1.4) / 10, {}); const told = run(p, .02, { parry: true }).concat(run(p, 1, {})); assert.ok(told.some(e => e.type === 'returned')); assert.equal(p.state.health, p.state.full); assert.ok(p.state.foes[0].out)
  const q = only('cantor', 5, -20), [x, z] = tombs[0]; q.state.x = x; q.state.z = z + 4; q.state.bolts.push({ x, y: 1.3, z: z - 4, vx: 0, vz: 10, mine: false, hit: 9 }); assert.ok(run(q, 1.2, {}).some(e => e.type === 'boltHit')); assert.equal(q.state.health, q.state.full)
})
test('the dash throws light enemies, staggers a brute and hurts bodies thrown together or into stone', () => {
  const p = only('pilgrim', 0, -2, { hp: 50 }), told = run(p, .02, { y: 1, charge: true }).concat(run(p, .5, {})); assert.ok(told.some(e => e.type === 'rammed')); assert.ok(Math.hypot(p.state.foes[0].x - p.state.x, p.state.foes[0].z - p.state.z) > room + 1.8, 'barely moved'); assert.ok(p.state.foes[0].z < -5)
  const q = only('pilgrim', 0, -2, { hp: 50 }); place(q, 1, 'pilgrim', 0, -4.2, { hp: 50, daze: 9 }); run(q, .02, { y: 1, charge: true }); run(q, .6, {}); assert.ok(q.state.foes[1].hp < 50, 'the one behind felt nothing')
  const r = only('pilgrim', -13.4, -2.6, { hp: 50 }); Object.assign(r.state, { x: -11.4, z: -2.6 }); const hits = run(r, .02, { x: -1, charge: true }).concat(run(r, .6, {})); assert.ok(hits.some(e => e.type === 'wallhit')); assert.ok(r.state.foes[0].hp <= 44); assert.ok(r.state.foes[0].reel > 0)
  const b = only('bearer', 0, -2.4); run(b, .02, { y: 1, charge: true }); run(b, .12, {}); assert.ok(b.state.foes[0].daze > 0)
})
test('dashing at the last instant slows time; dashing early does not', () => {
  for (const [left, slow] of [[.16, true], [.6, false]]) { const p = only('pilgrim', 0, -2.2); begin(p, 0, 'rake'); run(p, attacks.rake.wind - left, {}); const told = run(p, .02, { y: -1, charge: true }).concat(run(p, .2, {})); assert.equal(told.some(e => e.type === 'evaded'), slow); assert.equal(p.state.slow < .5, slow); assert.equal(p.state.health, p.state.full); run(p, 1.5, { y: -1 }); assert.equal(p.state.slow, 1) }
})
test('striking a glowing enemy executes it, untouchable, and mends armour', () => {
  const p = only('pilgrim', 0, -2.6, { reel: 3 }), s = p.state; place(p, 1, 'bearer', 2.2, 1); s.health = Math.round(s.full / 2); const was = s.health; run(p, .02, {}); assert.equal(s.prey, s.foes[0]); begin(p, 1, 'slam')
  const told = run(p, .02, { slash: true }); assert.ok(told.some(e => e.type === 'execute')); assert.ok(executions.includes(s.clip)); told.push(...run(p, 1.2, {})); assert.ok(s.foes[0].out); assert.ok(s.health > was); assert.ok(!told.some(e => e.type === 'wounded')); assert.equal(told.filter(e => e.type === 'impact').length, 1)
})
test('the same execution never comes twice running, and great ones get a heavy one', () => {
  let last = ''; const seen = new Set(), p = only('pilgrim', 0, -2.6, { reel: 3 }), s = p.state; for (let i = 0; i < 14; i++) { const f = i % 4 === 3 ? 'bearer' : 'pilgrim', turn = i * .9; place(p, 0, f, s.x - Math.sin(s.yaw + turn) * 2.5, s.z - Math.cos(s.yaw + turn) * 2.5, { reel: 3 }); run(p, .02, {}); run(p, .02, { slash: true }); assert.ok(executions.includes(s.clip), s.clip); if (f === 'bearer') assert.ok(['rend', 'crush'].includes(s.clip)); else assert.notEqual(s.clip, last); last = s.clip; seen.add(last); run(p, 1.6, {}) }
  assert.ok(seen.size >= 3, [...seen].join())
})
test('dash and parry answer on the next tick out of anything but a dash, an empty parry, the furnace and a kill', () => {
  const into = { slash: { slash: true }, fire: { fire: true }, run: { y: 1 }, idle: {} }
  for (const [clip, input] of Object.entries(into)) for (const [ask, want] of [['charge', 'charge'], ['parry', 'parry']]) { const p = only('pilgrim', 0, -9, { daze: 99 }); run(p, .06, input); run(p, .1, clip === 'slash' ? {} : input); assert.equal(p.state.clip, clip); run(p, 1 / 60, { [ask]: true }); assert.equal(p.state.clip, want, `${ask} out of ${clip}`) }
  const c = only('pilgrim', 0, -9, { daze: 99 }); run(c, .6, { slash: true }); assert.equal(c.state.clip, 'cleave'); run(c, 1 / 60, { slash: true, parry: true }); assert.equal(c.state.clip, 'parry')
})
test('a blow landing does not hold up the dash', () => {
  const p = only('bearer', 0, -2.2, { hp: 1e6, daze: 99 }); run(p, .03, { slash: true }); let n = 0; while (!p.state.freeze && n++ < 90) run(p, 1 / 60, {}); assert.ok(p.state.freeze > 0, 'no hitstop'); run(p, 1 / 60, { charge: true, x: 1 }); assert.equal(p.state.clip, 'charge'); run(p, .05, {}); assert.ok(p.state.freeze < 1e-6)
})
test('a dash or parry drops the strike that was waiting, but not one pressed after it', () => {
  for (const ask of ['charge', 'parry']) { const seen = later => { const p = only('pilgrim', 0, -9, { daze: 99 }), clips = new Set(); run(p, .03, { slash: true }); run(p, .05, {}); run(p, 1 / 60, { slash: true }); run(p, 1 / 60, { [ask]: true }); const wait = later ? ask === 'charge' ? .16 : .4 : 0; run(p, wait, {}); if (later) run(p, 1 / 60, { slash: true }); for (let i = 0; i < 30; i++) { run(p, 1 / 60, {}); clips.add(p.state.clip) } return [...clips].some(c => ['slash', 'return', 'whirl'].includes(c)) }; assert.equal(seen(false), false, `${ask}: old strike came out`); assert.equal(seen(true), true, `${ask}: new strike was lost`) }
})
test('a dash that beats a blow comes back quickly, and one after another at nothing comes back slower and guards less', () => {
  const p = only('pilgrim', 5, 20, { daze: 99 }), s = p.state; run(p, .02, { charge: true }); const first = s.ready; assert.ok(first > .8); run(p, 1.2, {}); run(p, .02, { charge: true }); assert.ok(s.ready > first + .2); assert.equal(s.stale, 1)
  const q = only('pilgrim', 0, -2, {}); begin(q, 0, 'rake'); const m = attacks.rake; let ready = 9; for (let i = 0; i < 120 && !q.state.evades; i++) { const f = q.state.foes[0]; run(q, 1 / 60, { x: 1, charge: f.move && m.wind - f.t < .06 }); ready = q.state.ready } assert.equal(q.state.evades, 1); assert.ok(ready <= charge.quick)
})
test('armour never comes back for free', () => { const p = only('pilgrim', 5, 20, { daze: 99 }); p.state.health = 40; run(p, 10, {}); assert.equal(p.state.health, 40) })
test('a kill is told with the fate the weapon deals', () => {
  const kill = (press, wait) => { const seen = new Set(); let plane; for (let i = 0; i < 14; i++) { const p = only('pilgrim', 0, -2.2, { hp: 1, daze: 99 }, 900 + i * 7919); run(p, press, { slash: true }); run(p, wait, {}); const f = p.state.foes[0]; assert.ok(f.fell, 'still standing'); seen.add(f.fell.fate); plane = f.fell.plane ?? plane; assert.equal(f.fell.blow.length, 3) } return { seen, plane } }
  const light = kill(.05, hit + .2), heavy = kill(.4, 1)
  if (style === 'fist') { assert.ok(![...light.seen].includes('part')); assert.deepEqual([...heavy.seen], ['burst']) }
  else { assert.ok(light.seen.has('part')); assert.deepEqual([...heavy.seen], ['part']); const [x, y, z, h] = light.plane; assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-6); assert.ok(y > .8, 'a sweep cuts across'); assert.ok(h > .9 && h < 1.6)
    // Facing down -Z, a cleave's plane stands up and holds the line of sight.
    assert.ok(Math.abs(heavy.plane[0]) > .95 && Math.abs(heavy.plane[1]) < .2, `cleave plane ${heavy.plane}`) }
})
test('a burst of fire fells a target in about the time its damage needs', () => {
  const p = only('pilgrim', -.4, -9, { daze: 99 }); run(p, .1, { fire: true }); assert.equal(p.state.felled, 0); let t = .1; while (!p.state.felled && t < 5) { run(p, .1, { fire: true }); t += .1 } assert.ok(t < 4, `took ${t.toFixed(1)} s`)
})
test('only a shell with a blast radius hurts bystanders', () => {
  const p = only('pilgrim', -.4, -9, { daze: 99 }); place(p, 1, 'pilgrim', 1.2, -9, { hp: 90, daze: 99 }); for (let i = 0; i < 300 && !p.state.felled; i++) run(p, 1 / 60, { fire: true }); assert.equal(p.state.foes[1].hp < 90, doc.combat.splash > 0)
})
test('a passive suit falls, the rules stop there, and reset starts over', () => {
  const p = make(), s = p.state, told = run(p, 60, {}); assert.equal(s.over, 'lost'); assert.equal(s.health, 0); assert.equal(s.stage, 1); assert.ok(s.clock < 60); assert.equal(told.filter(e => e.type === 'lost').length, 1); const at = s.clock; run(p, 1, { y: 1 }); assert.equal(s.clock, at); p.reset(); assert.equal(s.over, null); assert.equal(s.health, s.full)
})
test('tombs and the nave walls stop movement', () => { const p = make(); for (let i = 0; i < 40; i++) { p.state.health = p.state.full; if (p.state.offer) p.choose(0); run(p, 1, { y: 1, aim: i * .7, charge: i % 3 === 0 }); assert.ok(Math.abs(p.state.x) <= maps.necropolis.hall[0] + .001); for (const [x, z] of tombs) assert.ok(Math.hypot(p.state.x - x, p.state.z - z) > 1.74) } })
test('a foe behind a tomb finds its way round', () => { for (const [x, z] of [[6, 6.2], [-6, 8.6], [5.4, 3.2]]) { const p = only('pilgrim', x, z); run(p, 9, {}); const f = p.state.foes[0]; assert.ok(Math.hypot(p.state.x, p.state.z) < .6, 'the crowd shoved the suit'); assert.ok(Math.hypot(f.x, f.z) < room + 3.2, `stuck at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`) } })
test('foes reach the suit from anywhere', () => {
  for (let seed = 1; seed <= 12; seed++) for (const kind of ['pilgrim', 'warder', 'bearer', 'vastling', 'prior']) { const p = only(kind, 0, 0), f = p.state.foes[0], a = make(seed * 7919).state.foes[0].seed ?? seed; Object.assign(f, { x: ((seed * 37 % 11) - 5) * 1.1, z: (seed * 53 % 45) - 24, spry: 0, a }); let best = 99
    for (let i = 0; i < 60 * 22; i++) { f.wait = 99; p.step(1 / 60, still, doc); best = Math.min(best, Math.hypot(f.x - p.state.x, f.z - p.state.z)) } assert.ok(best < 5.4, `${kind} ${seed}: got to ${best.toFixed(1)} m, now ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`) }
})
test('holding the trigger locks the gun and a landed cut cools it', () => {
  const p = only('bearer', 0, 20, { hp: 1e6, daze: 1e9 }), told = []; for (let i = 0; i < 60 * 12 && !p.state.locked; i++) told.push(...run(p, 1 / 60, { fire: true })); assert.ok(p.state.locked); assert.ok(!run(p, .5, { fire: true }).some(e => e.type === 'shot'))
  const q = only('bearer', 0, -2.4, { hp: 1e6, daze: 1e9 }); q.state.heat = .9; run(q, .05, { slash: true }); run(q, hit - .1, {}); const before = q.state.heat; run(q, .25, {}); assert.ok(before - q.state.heat > .2, `${before} to ${q.state.heat}`)
})
test('a brute warns before it slams, a dash gets clear, and the dash has to rest', () => {
  const p = only('bearer', 0, -2.4); begin(p, 0, 'slam'); run(p, attacks.slam.wind - .1, {}); assert.ok(p.state.rings.some(r => r.red && r.k > .7)); assert.ok(p.state.cues.some(c => c.red)); assert.ok(p.state.foes[0].glow < 0); assert.equal(p.state.health, p.state.full); run(p, .3, {}); assert.ok(p.state.health < p.state.full)
  const q = only('bearer', 0, -2.4); begin(q, 0, 'slam'); run(q, .5, {}); run(q, .02, { y: -1, charge: true }); assert.equal(q.state.clip, 'charge'); run(q, 1.2, {}); assert.equal(q.state.health, q.state.full); assert.ok(q.state.z > 2)
  const r = only('pilgrim', 0, 20, { daze: 99 }); run(r, .02, { y: 1, charge: true }); run(r, charge.moving + .1, { y: 1 }); assert.equal(r.state.clip, 'run'); run(r, .02, { y: 1, charge: true }); assert.equal(r.state.clip, 'run', 'dashed again too soon')
})
test('a brute that charges into stone stuns itself', () => { const [x, z] = tombs[0], p = only('bearer', x, z - 6); p.state.x = x; p.state.z = z + 5; p.state.foes[0].yaw = 0; begin(p, 0, 'rush'); const told = run(p, 2, {}); assert.ok(told.some(e => e.type === 'wallhit')); assert.ok(p.state.foes[0].reel > 0) })
test('a burst needs two coals, and clears the ring it stands in', () => {
  const p = only('pilgrim', 0, -2, { daze: 9 }); run(p, .1, { ring: true }); run(p, .9); assert.ok(p.state.ring); p.state.furnace = .25; run(p, 1.2, { ring: true }); assert.notEqual(p.state.clip, 'burst'); assert.equal(p.state.felled, 0)
  p.state.furnace = 1; run(p, .1); run(p, 1.1, { ring: true }); run(p, .6); assert.equal(p.state.felled, 1); assert.ok(p.state.furnace < .7, `${p.state.furnace} left`); assert.equal(p.state.ring, null)
})
test('a wick shot in a crowd takes its neighbours with it', () => {
  const p = only('wick', -.4, -8, { daze: 9 }); place(p, 1, 'pilgrim', .9, -8.4, { hp: 6, daze: 9 }); run(p, .3 + 3 / doc.gun.rate, { fire: true }); assert.equal(p.state.felled, 2)
})
test('moments given by the animation move the blow', () => { const at = moments => { const p = createPlay({ code, timing, contact: clip => contactTime(doc, clip), moments }); p.step(1 / 60, still, doc); p.state.foes.forEach(f => Object.assign(f, { out: true, idle: -1e9 })); place(p, 0, 'bearer', 0, -2.2, { hp: 1e6, daze: 99 }); let t = 0; for (; t < 200 && p.state.foes[0].hp === 1e6; t++) p.step(1 / 60, { ...still, slash: t < 20 }, doc); return t }; const base = beatsOf(doc); assert.ok(at(() => ({ ...base, cleave: base.cleave * .7 })) < at(undefined)) })
test('a heavy strike with a coal in it lands far harder than one without', () => {
  const hit = furnace => { const p = only('bearer', 0, -2.2, { hp: 900, max: 900, daze: 99 }); p.state.furnace = furnace; run(p, 1.05, { slash: true }); run(p, .8); return 900 - p.state.foes[0].hp }
  const fed = hit(1), plain = hit(0); assert.ok(plain > 0); assert.ok(plain < fed * .7, `${plain} against ${fed}`)
})
test('the Prior gathers his ring before it runs, and whoever got clear has the dash back', () => {
  const p = only('prior', 0, -9, { hp: 4900, max: 4900 }), s = p.state; begin(p, 0, 'quake'); s.dashed = s.clock + .5; s.ready = .9; let slam = 0, ran = 0, back = 9, k
  for (let i = 0; i < 240 && !ran; i++) { p.step(1 / 60, still, doc); for (const e of s.events.splice(0)) if (e.type === 'slam') { slam = s.clock; back = s.ready } const r = s.rings.find(r => r.wave); if (r) { k ??= r.k; if (r.k > k) ran = s.clock } }
  assert.ok(slam && ran - slam > .4, `it ran ${(ran - slam).toFixed(2)} s after the slam`); assert.ok(back < .13)
})
test('standing up against the Prior keeps most of what was done to him', () => {
  const p = make(), s = p.state; p.step(1 / 60, still, doc); p.begin(7); Object.assign(s.boss, { phase: 2, hp: s.boss.max * .5 }); s.over = 'lost'; assert.ok(p.retry()); assert.equal(s.boss.phase, 2); assert.ok(Math.abs(s.boss.hp / s.boss.max - .58) < .01); assert.equal(s.health, s.full); assert.ok(s.tale.again)
})
}
nodeTest('the classes play differently and none is strictly best', () => {
  const of = f => Object.keys(file.classes).map(n => f(resolve(file, n))), [w, s, v] = of(d => d)
  assert.ok(v.gait.run > w.gait.run && w.gait.run > s.gait.run); assert.ok(s.combat.health > w.combat.health && w.combat.health > v.combat.health)
  assert.ok(contactTime(v) < contactTime(w) && contactTime(w) < contactTime(s)); assert.equal(new Set(of(d => Object.values(d.kit).join())).size, Object.keys(file.classes).length)
})
