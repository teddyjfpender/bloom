// The night on its own, against a stand-in for the rules: bodies that stand
// where they are put and fall when told to.
import test from 'node:test'
import assert from 'node:assert/strict'
import { asides } from '../nights.js'
import { createDeeds, createNight, createPace, createVoice, deeds, defeatLine, defeats, endings, hints, lessons, missions, modifiers, rulesOf, script, secondWatch, secretLine, seedFor, speakers, steady, whyYouFell } from '../campaign.js'
const words = t => t.trim().split(/\s+/).length, boons = Array.from({ length: 14 }, (_, i) => ({ id: 'b' + i, name: 'B', line: 'l' }))
// The five places, as the map lane lays them out.
const zone = (hold, boss, gates, turn, back) => ({ hold, boss, gates, turn, ringers: [[-13, -24], [13.4, -9.4], [7.4, 19.6]], ...(back && { back }) })
const map = {
  hall: [15, -27, 22], stones: [[-10.5, 16.5], [-4.5, 17], [-11.5, -5.8], [-11.9, .8], [11.8, 1.2], [3.6, 2.6], [0, -26.6]], braziers: [[-7, -10.5], [-7, 5.5], [7, 10.1], [7, -15.1], [-7, 10.5], [7, -10.9], [0, -26.6]], sealed: [0, -28],
  props: [{ id: 'bell', kind: 'bell', x: -9.2, z: -10 }, { id: 'pillarA', kind: 'pillar' }, { id: 'pillarB', kind: 'pillar' }],
  gates: [['southDoor', 0, 21.4], ['yardWest', -7.6, 13.6], ['gardenPit', -13.4, -2.5], ['courtPit', 10.2, -3.8], ['choirGrave', 0, -23.4], ['laneWest', -13.7, -11.5]].map(([id, x, z]) => ({ id, x, z, stage: 1 })),
  zones: [zone([0, -1.5, 4.5], [0, -10.8], ['gardenPit', 'southDoor'], ['laneWest']), zone([-11.4, -2.5, 4.5], [0, 0], ['gardenPit', 'yardWest'], ['laneWest']), zone([0, 13.4, 5], [0, 13], ['southDoor', 'yardWest'], ['courtPit'], [0, -1.5, 4.5]), zone([0, -20.8, 4.8], [0, -21], ['choirGrave'], ['courtPit']), zone([-2.6, -2, 4.5], [0, 0], ['gardenPit'], ['southDoor', 'choirGrave']), zone([10.8, -3.4, 4.5], [10, -3], ['courtPit'], ['laneWest']), zone([0, -20.8, 4.8], [0, -21.6], ['choirGrave'], ['laneWest'])]
}
function world(options = {}, { seed = 3, plan = map, slots = 20, gate } = {}) {
  let q = seed, n = 0; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, heard = [], sent = []
  const s = { x: 0, z: 0, health: 100, full: 100, clock: 0, furnace: 0, ease: 0, boons: [], offer: null, over: null, gone: 0, cues: [], bolts: [], foes: Array.from({ length: slots }, (_, i) => ({ i, out: true, idle: 9 })) }
  let night; const tell = (type, more = {}) => { heard.push({ type, ...more, at: s.clock }); night?.hear(type, more) }
  const send = (kind, at) => { const f = s.foes.find(f => f.out && f.idle > .3); if (!f) return null; Object.assign(f, { kind, x: at?.x ?? s.x + 7, z: at?.z ?? s.z, hp: 10, max: 10, out: false, idle: 0, seed: ++n, mark: false, size: 1, reel: 0, wait: 0, eager: 0, stay: 0, move: null, phase: 1 }); sent.push({ kind, x: f.x, z: f.z, stage: s.stage, f, seed: n, at: s.clock }); return f }
  const fell = (f, by = 'cut') => { if (f.out) return; f.out = true; f.idle = 0; if (by !== 'quelled') s.gone++; tell('felled', { kind: f.kind, by, x: f.x, z: f.z }) }
  const healed = [], reeled = []
  night = createNight({ s, rnd, tell, send, map: plan, boons, gate, rankOf: () => 'A', stagger: (f, t) => { reeled.push(f.kind); f.reel = t }, mend: k => healed.push(k), options: () => options, quell: () => { for (const f of s.foes) fell(f, 'quelled'); s.gone = 0 } })
  const live = () => s.foes.filter(f => !f.out)
  const step = (seconds, each) => { for (let i = 0; i < seconds * 30 && !s.over && !s.offer; i++) { s.clock += 1 / 30; for (const f of s.foes) if (f.out) f.idle += 1 / 30; each?.(i); night.step(1 / 30) } }
  // Kill one body every so often, and go wherever the goal points.
  const slay = (every = 6) => i => { const g = s.goal; if (['hold', 'walk', 'lamp', 'dawn'].includes(g.type)) { s.x = g.x; s.z = g.z } if (i % every === 0) { const f = live().find(f => f.kind !== 'prior' && f.reel <= 0) ?? live()[0]; if (!f) return; if (f.kind === 'prior') { if (f.phase < 3) { f.phase++; return } } fell(f) } if (g.type === 'lamp' && i % 20 === 0) tell('swing', { clip: 'slash' }) }
  night.begin(1); return { s, night, heard, sent, live, step, slay, fell, tell, healed, reeled, of: type => heard.filter(e => e.type === type), until(test, seconds = 200, each = slay()) { for (let i = 0; i < seconds * 30 && !test() && !s.over; i++) { if (s.offer) { night.choose(0); continue } step(1 / 30, () => each(i)) } assert.ok(test(), 'it never happened: ' + test) } }
}
const whole = (options, more) => { const w = world(options, more); w.until(() => w.s.over, 900); return w }

test('every word on screen is short, plain and ours', () => {
  const said = [...Object.values(script).flatMap(o => Object.values(o)), ...Object.values(asides)]; for (const [who, text] of said) { assert.ok(speakers[who]); assert.ok(words(text) <= 8, text); assert.match(text, /[.!?]$/) }
  for (const o of Object.values(script)) assert.deepEqual(Object.keys(o), Object.keys(script.first)); assert.equal(new Set(said.map(l => l[1])).size, said.length, 'nothing is said twice')
  for (const m of missions) { assert.ok(words(m.line) <= 8, m.line); if (m.go) assert.ok(words(m.go) <= 8, m.go) } for (const t of [...defeats, ...Object.values(hints), secretLine]) assert.ok(words(t) <= 8, t)
  const k = { move: 'WASD', strike: 'E', parry: 'R', dash: 'Space', special: 'Q' }; for (const l of lessons) for (const pad of [true, false]) assert.ok(words(l.say({ ...k, pad })) <= 9, l.id)
  const every = JSON.stringify([script, missions, defeats, modifiers, secondWatch, steady, endings, Object.values(deeds).flat().map(d => d.line), lessons.map(l => l.say(k)), ['rake', 'x'].map(whyYouFell)]); assert.doesNotMatch(every, /marine|emperor|chaos|doom|slayer|imp\b|zombie|heretic|codex|evenstar|undefined/i)
})
test('a night is seven stages, six offers and six walks, and the player lights the last lamp', () => {
  const w = whole(), of = t => w.of(t); assert.equal(w.s.over, 'won'); assert.deepEqual(of('vesper').map(e => e.n), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(of('walk').map(e => e.n), [2, 3, 4, 5, 6, 7]); assert.equal(of('offer').length, 6); assert.equal(w.s.boons.length, 6); assert.equal(w.s.rank, 'A')
  assert.deepEqual(of('lamp').map(e => e.n), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(of('climb').map(e => e.n), [1, 2, 3, 4, 5, 6, 7], 'climb'); const order = ['laid', 'lamp', 'slab', 'daybreak'].map(t => of(t).at(-1).at); assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.equal(of('won').length, 1)
})
test('the last lamp waits for as long as it takes', () => { const w = world(); w.night.begin(7); w.until(() => w.s.goal.type === 'lamp'); w.step(300); assert.equal(w.s.over, null); w.s.x = 5; w.s.z = 5; w.tell('swing', { clip: 'slash' }); assert.equal(w.s.tale.phase, 'last', 'too far away'); w.s.x = 0; w.s.z = -24.5; w.tell('swing', { clip: 'slash' }); w.step(.1); assert.equal(w.s.tale.phase, 'dawn') })
test('the knocks always match the lamps, and nobody explains it', () => {
  const w = whole(), runs = []; for (const e of w.of('knock')) { if (e.i === 1) runs.push([]); runs.at(-1).push(e) } assert.deepEqual(runs.map(r => r.length), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(runs.map(r => r[0].how), ['soft', 'soft', 'soft', 'soft', 'clear', 'clear', 'under'])
  assert.ok(!Object.values(script).flatMap(o => Object.entries(o)).some(([id, l]) => !['after', 'end'].includes(id) && /knock|count/i.test(l[1])))
})
test('nobody comes on a walk, and it ends on arrival or when time runs out', () => {
  const start = () => { const w = world(); w.until(() => w.s.offer); w.night.choose(0); assert.equal(w.s.tale.phase, 'walk'); assert.equal(w.s.goal.type, 'walk'); return w }
  const idle = start(), n = idle.sent.length, at = idle.s.clock; Object.assign(idle.s, { x: 13, z: 20 }); idle.step(13.5); assert.equal(idle.sent.length, n); assert.equal(idle.s.tale.phase, 'walk'); idle.step(1); assert.equal(idle.s.stage, 2); assert.ok(idle.s.clock - at < 15.1)
  const lamp = start(); Object.assign(lamp.s, { x: -7, z: -10.5 }); lamp.step(19); assert.equal(lamp.s.tale.phase, 'walk', 'more time beside a lamp'); lamp.step(2); assert.equal(lamp.s.stage, 2)
  const quick = start(); Object.assign(quick.s, { x: -11.4, z: -2.5 }); quick.step(4.5); assert.equal(quick.s.stage, 1, 'the line is heard out first'); quick.step(2.5); assert.equal(quick.s.stage, 2)
})
test('halfway there is a breath, then a sound, then the biggest group from behind', () => {
  const w = world(); w.until(() => w.of('turned').length); const at = w.s.clock, before = w.sent.at(-1).at; assert.ok(at - before >= 4, `${at - before}`); const n = w.sent.length; w.step(1.4); assert.equal(w.sent.length, n, 'the sound comes first'); w.step(1.2); assert.ok(w.sent.length > n)
  assert.equal(w.s.tale.half, 1); w.until(() => w.s.stage === 2); assert.equal(w.s.tale.half, 0)
})
test('stage 2 counts singers and nothing else', () => {
  const w = world(); w.night.begin(2); w.until(() => w.of('silence').length); const singers = w.sent.filter(o => o.kind === 'cantor' && o.f.seed); assert.equal(w.sent.filter(o => o.kind === 'cantor').length, 6); assert.equal(w.sent[0].kind, 'cantor', 'one singer before any pilgrims'); assert.ok(singers.length)
  const lazy = world(); lazy.night.begin(2); lazy.step(60, i => { if (i % 5 === 0) { const f = lazy.live().find(f => f.kind !== 'cantor'); if (f) lazy.fell(f) } }); assert.equal(lazy.s.goal.progress, 0); assert.equal(lazy.night.left(), 6)
})
test('the great door closes with you, slowly without you, and the line can break once', () => {
  const at = (x, z) => { const w = world(); w.night.begin(3); w.step(10, () => { w.s.x = x; w.s.z = z }); return w.s.goal.progress }; assert.ok(at(0, 13.4) > 4 * at(10, -20)); assert.ok(at(10, -20) > 0)
  const w = world(); w.night.begin(3); w.step(8, () => Object.assign(w.s, { x: 0, z: 13.4 })); w.step(12, () => { Object.assign(w.s, { x: 10, z: -20 }); for (const f of w.live()) Object.assign(f, { x: 0, z: 13 }) }); assert.equal(w.of('retreat').length, 1); assert.equal(w.s.goal.z, -1.5); assert.ok(w.s.goal.progress > .1, 'progress is kept')
  w.step(40, () => { for (const f of w.live()) Object.assign(f, { x: 0, z: -1.5 }) }); assert.equal(w.of('retreat').length, 1); w.until(() => w.of('doorshut').length); assert.equal(w.s.tale.door, 1)
})
test('nothing enters by the great door once it is shut', () => { const w = whole(); assert.ok(w.sent.some(o => o.stage < 4 && Math.hypot(o.x, o.z - 21.4) < 1.7)); assert.ok(!w.sent.some(o => o.stage > 3 && o.stage !== 7 && Math.hypot(o.x, o.z - 21.4) < 1.3)); let n = 0; const g = world({}, { gate: () => map.gates[n++ % 2] }); g.night.begin(4); g.step(20, g.slay()); assert.ok(g.sent.every(o => Math.hypot(o.x, o.z - 21.4) > 1.7), 'even when the arena offers it') })
test('the burial party is three pairs, never too many brutes at once', () => { const w = world(); w.night.begin(4); let most = 0, early = 0; w.until(() => w.of('silence').length, 200, i => { w.slay(14)(i); const n = w.live().filter(f => f.kind === 'bearer').length; most = Math.max(most, n); if (!w.of('turned').length) early = Math.max(early, n) }); assert.equal(w.sent.filter(o => o.kind === 'bearer').length, 3); assert.ok(early <= 1 && most <= 2, `${early} ${most}`) })
test('each ringer calls its own kind, and killing it stops them', () => {
  const w = world(); w.night.begin(5); const bells = w.live().filter(f => f.vow); assert.equal(bells.length, 3); assert.ok(bells.every(f => f.mark)); w.step(4); w.fell(bells.find(f => f.kind === 'cantor'), 'execute'); w.step(.1); const n = w.sent.length; assert.equal(w.s.tale.layers, 2)
  w.step(70, i => { if (i % 6 === 0) { const f = w.live().find(f => !f.vow); if (f) w.fell(f) } }); const after = w.sent.slice(n).map(o => o.kind); assert.ok(!after.includes('cantor')); assert.ok(after.includes('warder') && after.includes('wick')); for (const f of bells) if (!f.out) w.fell(f, 'execute'); w.step(.1); assert.equal(w.of('silence').length, 1); assert.equal(w.s.tale.hush, true)
})
test('when the pack mother falls they scatter, then come back as one', () => {
  const w = world(); w.night.begin(6); w.until(() => w.live().some(f => f.mother)); const m = w.live().find(f => f.mother); assert.ok(m.mark && m.stout && m.size > 1.3); w.step(1); w.fell(m); w.step(.1); assert.equal(w.of('scatter').length, 1); assert.ok(w.live().filter(f => f.kind === 'vastling').every(f => f.flee > 0)); w.step(3); assert.ok(w.live().length >= 6); assert.equal(w.of('silence').length, 0); w.until(() => w.of('silence').length); assert.ok(!w.sent.some(o => o.kind === 'cantor'))
})
test('a slot used again does not keep its old orders', () => { const w = world({}, { slots: 6 }); w.night.begin(5); w.until(() => w.s.stage === 6); const flagged = w.live().filter(f => f.vow); assert.equal(flagged.length, 0) })
test('the Prior puts out a lamp for each new phase, and falling back lights it again', () => { const w = world(); w.night.begin(7); const f = w.s.boss; w.step(3); f.phase = 2; w.step(3); assert.equal(w.s.tale.snuffed.length, 1); f.phase = 3; w.step(.1); assert.equal(w.s.tale.snuffed.length, 0); w.step(3); assert.equal(w.s.tale.snuffed.length, 1); w.fell(f, 'execute'); w.step(.1); assert.equal(w.s.tale.snuffed.length, 0); assert.equal(w.of('relight').length, 2) })
test('answer every knock and those below help once', () => {
  const answering = w => { let done = 0; return i => { const n = w.s.stage; if (w.s.tale.phase === 'walk' && done < n) { const [x, z] = map.braziers[n - 1]; Object.assign(w.s, { x, z }); if (i % 9 === 0) { w.tally = (w.tally ?? 0) + 1; w.tell('swing', { clip: 'slash' }); if (w.tally === n) { done = n; w.tally = 0; w.rest = w.s.clock + 1.5 } } } else if (w.s.tale.phase === 'walk' && w.s.clock < w.rest) return; else w.slay()(i) } }
  const w = world(); w.until(() => w.s.stage === 7, 900, answering(w)); assert.equal(w.s.tale.answered, 6); w.step(1); w.s.boss.phase = 2; w.step(1); w.s.boss.phase = 3; w.step(12); assert.equal(w.of('pound').length, 1); assert.deepEqual(w.reeled, ['prior'])
  const wrong = world(); wrong.until(() => wrong.s.tale.phase === 'walk'); const [x, z] = map.braziers[0]; Object.assign(wrong.s, { x, z }); wrong.tell('swing', { clip: 'slash' }); wrong.tell('swing', { clip: 'return' }); wrong.step(2); assert.equal(wrong.s.tale.answered, 0); wrong.tell('swing', { clip: 'slash' }); wrong.step(2); assert.equal(wrong.s.tale.answered, 1, 'try again')
})
test('ringing the bell on a walk brings trouble now and a fourth card later, once a night', () => {
  const w = world(); w.until(() => w.s.tale.phase === 'walk'); w.step(.1); assert.ok(w.s.tale.risk); Object.assign(w.s, { x: -9, z: -8 }); w.step(.1); assert.equal(w.s.tale.hint, hints.bell); w.tell('toll', { by: 'player', x: -9.2, z: -10 }); w.step(.2); assert.equal(w.s.stage, 2); const f = w.live().find(f => f.elite); assert.ok(f?.mark && f.stout); w.fell(f); w.step(.1); assert.equal(w.of('prize').length, 1)
  w.until(() => w.s.offer && w.s.stage === 2); assert.equal(w.s.offer.length, 4); w.night.choose(3); w.step(.1); assert.equal(w.s.tale.risk, false); w.until(() => w.s.offer); assert.equal(w.s.offer.length, 3)
})
test('a body thrown into the hollow tomb mends and fills the furnace, once', () => { const w = world(), [x, z] = map.stones[w.s.tale.tomb]; assert.notDeepEqual([x, z], [0, -26.6], 'never the altar'); Object.assign(w.s, { x: x + 2, z }); w.tell('swing', { clip: 'slash' }); assert.equal(w.of('hollow').length, 1); w.tell('wallhit', { x: x + 1.5, z }); assert.equal(w.healed.length, 0, 'a brute is not a throw'); for (let i = 0; i < 2; i++) w.tell('wallhit', { x: x + 1.5, z, thrown: true }); assert.deepEqual(w.healed, [30]); assert.equal(w.s.furnace, 1); const found = new Set(Array.from({ length: 30 }, (_, i) => world({ seed: i + 1 }).s.tale.tomb)); assert.ok(found.size > 3) })
test('nobody speaks over a warning', () => { const heard = [], v = createVoice({ a: ['prior', 'One.'], b: ['prior', 'Two.'] }, (t, e) => heard.push(e.text)); v.say('a'); v.say('b'); for (let i = 0; i < 60; i++) assert.equal(v.step(.05, true), null); assert.equal(heard.length, 0); let now; for (let i = 0; i < 20; i++) now = v.step(.05, false); assert.equal(now.text, 'One.'); assert.equal(v.step(.05, true), null); for (let i = 0; i < 120; i++) v.step(.05, false); assert.deepEqual(heard, ['One.', 'Two.']) })
test('pressure builds, peaks, ebbs and builds again', () => { const p = createPace(() => .5), seen = [p.state], run = (n, near, health) => { for (let i = 0; i < n * 30; i++) { p.step(1 / 30, near, health); if (p.state !== seen.at(-1)) seen.push(p.state) } }; p.hurt(.4); for (let i = 0; i < 5; i++) p.kill(); run(5.5, 8, .4); assert.equal(p.open, false); run(9, 2, .5); assert.deepEqual(seen, ['build', 'peak', 'ebb', 'build']); assert.ok(p.value >= 0 && p.value <= 1) })
test('the view is shown what each stage changed, and never during a fight', () => {
  const w = world(); w.step(1); assert.equal(w.s.tale.look ?? null, null); w.until(() => w.s.tale.phase === 'rest'); assert.equal(w.s.tale.look.length, 2); assert.ok(w.s.tale.look.every(Number.isFinite)); const said = w.of('silence').at(-1); assert.ok(said.title && said.title !== 'Stage cleared')
  w.until(() => w.s.offer); w.night.choose(0); w.until(() => w.s.stage === 2 && w.s.tale.phase === 'fight'); assert.equal(w.s.tale.look ?? null, null)
})
test('it gives way at the edge', () => {
  const w = world(); w.step(1); assert.equal(w.night.mercy(), .06); w.s.health = 25; w.step(.1); assert.equal(w.night.mercy(), 1); assert.equal(w.night.mercy(), .30); w.s.health = 60; w.step(.1); assert.equal(w.night.mercy(), .06)
  const b = world(); b.night.begin(4); b.step(.1); b.s.health = 20; const from = b.s.clock; b.step(9, b.slay(4)); assert.ok(!b.sent.some(o => ['bearer', 'warder'].includes(o.kind) && o.at > from + .1 && o.at < from + 7.9), 'no heavy for eight seconds')
})
test('the first night of all lets one attack at a time, for ninety seconds', () => { const w = world({ nights: 0 }); w.step(1); assert.equal(w.s.turn.cap, 1); w.s.clock = 91; w.step(.1); assert.ok(w.s.turn.cap > 3); const o = world({ nights: 1 }); o.step(1); assert.ok(o.s.turn.cap > 3) })
test('counters are at most one enemy in four', () => { const w = world(); w.s.lesson = { kind: 'gun' }; w.night.begin(2); w.step(100, w.slay()); const light = w.sent.filter(o => ['pilgrim', 'warder'].includes(o.kind)), swapped = light.filter(o => o.kind === 'warder'); assert.ok(swapped.length > 0 && swapped.length <= light.length / 4 + 1) })
test('modifiers and the second watch change questions, never health', () => {
  assert.equal(modifiers.length, 5); assert.equal(rulesOf().harmIn, 1); assert.equal(rulesOf({ mods: ['coldiron'] }).gun, false); assert.deepEqual([rulesOf({ mods: ['glass'] }).harmIn, rulesOf({ mods: ['glass'] }).harmOut], [2, 2]); assert.ok(Math.abs(rulesOf({ steady: true }).harmIn - .8) < 1e-9); assert.ok(Math.abs(rulesOf({ steady: true, falls: 99 }).harmIn - .2) < 1e-9)
  const two = whole({ watch: 2 }); assert.equal(two.s.over, 'won'); assert.deepEqual(two.of('walk').map(e => e.n), [2, 3, 4, 5, 7], 'stage 6 follows stage 5 with no walk'); assert.equal(two.of('voice').at(-1).who, 'beside'); assert.ok(two.sent.some(o => o.stage === 2 && o.kind === 'warder')); assert.ok(two.sent.every(o => o.f.max < 400)); assert.equal(two.s.turn.add, 1)
  const one = world({ mods: ['prayer'] }); one.until(() => one.s.offer); assert.equal(one.s.offer.length, 14); one.until(() => one.s.over, 900); assert.equal(one.of('offer').length, 1); const pack = world({ mods: ['packnight'] }); pack.step(30, pack.slay()); assert.ok(pack.sent.filter(o => o.kind === 'vastling').length > 4)
})
test('one date is one night', () => { assert.equal(seedFor('2026-12-29'), seedFor('2026-12-29')); assert.notEqual(seedFor('2026-12-29'), seedFor('2026-12-30')); const cards = seed => { const w = world({ seed }, { seed: 9 + seed % 5 }); w.until(() => w.s.offer); return [w.s.tale.tomb, ...w.s.offer.map(o => o.id)].join() }, a = world({ seed: 77 }, { seed: 1 }), b = world({ seed: 77 }, { seed: 999 }); assert.equal(a.s.tale.tomb, b.s.tale.tomb); assert.equal(cards(77), cards(77)) })
test('a defeat says something true and something useful', () => { assert.deepEqual([1, 2, 3, 4, 5].map(defeatLine), defeats); for (let n = 6; n < 40; n++) assert.ok(defeats.includes(defeatLine(n))); assert.match(whyYouFell('slam'), /Dash/); for (const a of ['rake', 'leap', 'bash', 'swat', 'slam', 'rush', 'bolt', 'burn', 'bite', 'spring', 'sweep', 'quake', 'volley', 'wave', 'wick', undefined]) assert.ok(words(whyYouFell(a)) <= 9, a) })
test('every class goal can be met, and only by doing it', () => {
  const s = { clock: 10 }, go = (name, id, events) => { const d = createDeeds(name, { s, map }); for (const [type, e = {}] of events) d.hear(type, e); return d.list.find(o => o.id === id).done }, times = (n, e) => Array(n).fill(e)
  const yes = [['warden', 'sixfold', [['swing'], ['landed', { hits: 4 }], ['landed', { hits: 2 }]]], ['warden', 'standfast', [['held', { unbroken: true }]]], ['warden', 'coolhand', [['nightwon', { whole: true }]]], ['sexton', 'skewer', [['swing'], ['landed', { hits: 4 }]]], ['sexton', 'chain', [['setoff', { n: 3 }]]], ['sexton', 'quarry', [['crash', { id: 'pillarA' }], ['crash', { id: 'pillarB' }]]],
    ['vesper', 'metronome', times(5, ['shot', { beat: true }])], ['vesper', 'needle', [...times(5, ['struck', { by: 'shot' }]), ['shot', { lance: 1 }]]], ['vesper', 'untouched', [['vesper'], ['silence']]], ['stoker', 'tenred', times(10, ['vented', { red: true }])], ['stoker', 'masonry', [['swing'], ...times(3, ['wallhit', { thrown: true }])]], ['stoker', 'redhand', [['vented', { red: true }], ['laid', { phase: 1 }]]]]
  const no = [['warden', 'sixfold', [['swing'], ['landed', { hits: 5 }], ['swing'], ['landed', { hits: 5 }]]], ['warden', 'standfast', [['held', { unbroken: false }]]], ['warden', 'coolhand', [['locked'], ['nightwon', { whole: true }]]], ['sexton', 'quarry', times(3, ['crash', { id: 'pillarA' }])], ['vesper', 'metronome', [...times(4, ['shot', { beat: true }]), ['shot', {}], ['shot', { beat: true }]]], ['vesper', 'needle', [...times(5, ['struck', { by: 'shot' }]), ['shot', {}]]], ['vesper', 'untouched', [['vesper'], ['wounded'], ['silence']]], ['stoker', 'masonry', times(3, ['wallhit', {}])], ['stoker', 'redhand', [['laid', { phase: 1 }]]]]
  for (const [c, id, e] of yes) assert.ok(go(c, id, e), id); for (const [c, id, e] of no) assert.ok(!go(c, id, e), id); assert.equal(yes.length, Object.values(deeds).flat().length); assert.ok(createDeeds('warden', { s, map, done: ['sixfold'] }).list[0].done)
})
test('it plays on a map with no places, gates, lamps or bell', () => { const w = whole({}, { plan: { hall: [6, -27, 20], stones: [[2, 2]] } }); assert.equal(w.s.over, 'won'); assert.ok(w.sent.length > 100) })
test('a shared night deals everyone the same six hands, however they play', () => {
  const hands = (rnd, pace) => { const w = world({ seed: 77 }, { seed: rnd }), seen = []; w.until(() => { if (w.s.offer && seen.length < w.s.stage) seen.push(w.s.offer.map(o => o.id).join()); return w.s.stage === 7 }, 900, w.slay(pace)); return seen }
  const a = hands(3, 6), b = hands(99, 11); assert.equal(a.length, 6); assert.deepEqual(a, b); assert.notDeepEqual(world({ seed: 78 }).s, null)
})
test('a line is heard out before the next stage begins, and never said twice', () => {
  const w = world(); w.until(() => w.s.stage === 3); const starts = w.of('vesper').slice(1), said = w.of('voice'); for (const v of starts) { const last = said.filter(o => o.at <= v.at).at(-1); assert.ok(v.at - last.at > 4, `the stage began ${(v.at - last.at).toFixed(1)} s into a line`) }
  const known = w.s.tale.said, n = w.of('voice').length; w.night.begin(1, { said: known }); w.step(8); assert.equal(w.of('voice').length, n)
})
test('the last ringer leaves his bell and comes to you', () => { const w = world(); w.night.begin(5); const up = w.live().filter(f => f.vow); assert.equal(up.length, 3); w.fell(up[0]); w.fell(up[1]); w.step(1); assert.ok(up[2].post); w.step(6); assert.equal(up[2].post, null); assert.ok(up[2].rush) })

// ---- Nights that differ
const choosing = pick => w => i => { const { tale } = w.s; if (tale.phase === 'walk' && tale.ways) { const o = pick(tale.ways, w); Object.assign(w.s, { x: o.x, z: o.z }) } else w.slay()(i) }
test('a varied night still does every mission once, each on ground of its own', () => {
  const seen = new Set(), first = new Set()
  for (let seed = 1; seed < 40; seed++) for (const side of [0, 1]) {
    const w = world({ vary: true, nights: 5, seed }); w.until(() => w.s.over, 900, choosing(ways => ways[side])(w)); const v = w.of('vesper'), works = w.s.tale.road.order; assert.equal(w.s.over, 'won')
    assert.deepEqual([...works].sort(), [1, 2, 3, 4, 5, 6, 7]); assert.equal(works[0], 1); assert.equal(works[6], 7); assert.deepEqual([...v.map(e => e.land)].sort(), [1, 2, 3, 4, 5, 6, 7]); assert.equal(v.find((_, i) => works[i] === 3).land, 3); assert.equal(v.find((_, i) => works[i] === 5).land, 5)
    assert.ok(works.indexOf(6) > 2 && works.indexOf(5) > 1, 'nothing hard comes at the start: ' + works); assert.deepEqual(v.map(e => e.before.length), [0, 1, 2, 3, 4, 5, 6]); seen.add(v.map((e, i) => works[i] + '@' + e.land).join()); first.add(works[1])
  }
  assert.ok(seen.size > 30, `${seen.size} different nights`); assert.ok(first.size > 1)
})
test('a night that is not varied runs exactly as written', () => { const w = whole({ nights: 3 }); assert.deepEqual(w.s.tale.road.order, [1, 2, 3, 4, 5, 6, 7]); assert.ok(w.of('vesper').every(e => e.land === e.n)); for (const t of ['elite', 'thief', 'letin', 'pound']) assert.equal(w.of(t).length, 0); assert.ok(!w.heard.some(e => e.type === 'voice' && ['road'].includes(e.who))) })
test('standing in one of two ways picks it, and running through it does not', () => {
  const at = () => { const w = world({ vary: true, nights: 5, seed: 7 }); w.until(() => w.s.tale.phase === 'walk'); assert.equal(w.s.tale.ways.length, 2); assert.notEqual(w.s.tale.ways[0].deals, w.s.tale.ways[1].deals); return w }
  const w = at(), [, b] = w.s.tale.ways; w.s.speed = 0; Object.assign(w.s, { x: b.x, z: b.z }); w.step(7.5); assert.equal(w.s.stage, 2); assert.equal(w.s.work, b.work)
  const o = at(), [, c] = o.s.tale.ways; o.s.speed = 5.4; o.step(6, () => Object.assign(o.s, { x: 14, z: 21 })); Object.assign(o.s, { x: c.x, z: c.z }); o.step(1.3); Object.assign(o.s, { x: 14, z: 21 }); o.step(1); assert.equal(o.s.stage, 1); o.step(20); assert.equal(o.s.stage, 2, 'and it never waits for ever')
})
test('somebody outside: stay and they wait, step off and they are let in for good', () => {
  const night = act => { const w = world({ vary: true, nights: 1, seed: 11 }); w.until(() => w.of('voice').some(e => e.id === 'plea'), 900); assert.match(w.s.goal.line, /Step off/); act(w); return w }
  const shut = night(w => w.step(14, i => w.slay()(i))); assert.equal(shut.of('letin').length, 0); assert.ok(!shut.s.tale.guest); shut.until(() => shut.s.over, 900); assert.ok(shut.of('voice').some(e => e.id === 'after'))
  const open = night(w => { const k = w.s.goal.progress; w.step(3, () => { w.s.x = 0; w.s.z = -5 }); assert.equal(w.of('letin').length, 1); assert.ok(w.s.goal.progress < k); assert.equal(w.of('retreat').length, 0) }), n = open.healed.length
  open.until(() => open.s.over, 900); assert.ok(open.s.tale.guest); assert.ok(open.healed.length > n, 'their lamp mends'); assert.ok(open.of('voice').some(e => e.id === 'eight')); assert.equal(open.of('voice').filter(e => e.id === 'plea').length, 1)
})
test('a thief caught is worth a second upgrade, and one that gets away is worth none', () => {
  const night = caught => { for (let seed = 1; seed < 200; seed++) { const w = world({ vary: true, nights: 5, seed }); if (w.s.tale.event?.kind !== 'thief') continue; w.until(() => w.of('thief').length || w.s.stage === 7, 900); if (!w.of('thief').length) continue; const f = w.s.foes.find(f => f.thief), had = w.s.boons.length; assert.ok(f.mark); if (!caught) f.stolen = true; w.fell(f); w.step(.1); assert.equal(w.of('caught').length, +caught); w.until(() => w.s.stage === 7, 900); return w.s.boons.length } }
  assert.equal(night(true), 7); assert.equal(night(false), 6)
})
test('the bargain puts a lamp out by hand, halves the next stage and makes the Prior stronger', () => {
  let w; for (let seed = 1; !w; seed++) { const o = world({ vary: true, nights: 5, seed }); if (o.s.tale.event?.kind === 'bargain') { o.until(() => o.s.tale.bargain, 900); w = o } }
  const n = w.s.stage, k = w.s.land, [x, z] = map.braziers[k - 1]; Object.assign(w.s, { x, z }); w.step(.1); assert.equal(w.s.tale.hint, hints.bargain); assert.ok(w.s.tale.heavy); w.tell('swing', { clip: 'slash' }); assert.ok(w.s.tale.burning.includes(k)); w.tell('swing', { clip: 'cleave' }); assert.ok(!w.s.tale.burning.includes(k)); assert.ok(w.s.tale.debt); assert.equal(w.healed.at(-1), 35)
  w.until(() => w.s.stage > n && w.of('knock').at(-1).at > w.of('snuff')[0].at, 900); assert.equal(w.of('knock').at(-1).n, n, 'they notice that one is missing'); w.until(() => w.s.stage === 7, 900); assert.ok(w.s.boss.max > 11); w.until(() => w.s.over, 900); assert.equal(w.s.tale.burning.length, 7, 'every lamp burns in the morning')
})
test('those below help whoever keeps falling, and only against the Prior', () => {
  const pushes = owed => { const w = world({ owed }); w.night.begin(7); for (let p = 1; p < 4; p++) { w.s.boss.phase = p; w.step(24, () => { w.s.boss.reel = 0 }) } return w.of('pound').length }
  assert.deepEqual([0, 1, 2, 5, 99].map(pushes), [0, 1, 2, 5, 5]); const w = world({ owed: 3 }); w.until(() => w.of('lamp').length); assert.ok(Math.abs(w.healed[0] - 21) < 1e-6); assert.equal(world().healed.length, 0)
})
test('an earned way to start gives its upgrade first and one card fewer', () => {
  const w = world({ gift: 'b3' }); assert.deepEqual(w.s.boons, ['b3']); w.until(() => w.s.stage === 2); assert.equal(w.of('offer').length, 0); w.until(() => w.s.over, 900); assert.equal(w.s.boons.length, 6); assert.equal(world({ gift: 'nothing' }).s.boons.length, 0)
})
