// The shape of a run, the director and the upgrades.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contactTime, resolve } from '../schema.js'
import { rankOf, toNextRank } from '../run.js'
import { attacks, boons, createPlay, kinds, places, stages } from '../play.js'
import { acts, builds, fates, statures } from '../horde.js'
import { bots, duel } from '../../tools/duel.mjs'
import { createWays } from '../arena.js'
import { maps } from '../../afterglow/maps.js'
const around = createWays(maps.necropolis)
// Which way to walk to reach f, round whatever stands between.
const way = (s, f) => { const [x, z] = around(s.arena, s.x, s.z, f.x, f.z, 1.75); return Math.atan2(s.x - x, s.z - z) }
import { kinds as inkings } from '../impact.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden'), still = { x: 0, y: 0, aim: 0 }
const make = (seed = 5) => createPlay({ code, contact: clip => contactTime(doc, clip), seed })
const run = (p, seconds, input = {}, each) => { const told = []; for (let i = 0; i < seconds * 60; i++) { p.state.health = p.state.full; p.step(1 / 60, { ...still, ...(typeof input === 'function' ? input(i, p.state) : input) }, doc); told.push(...p.state.events.splice(0)); each?.(p.state) } return told }
const slay = s => { for (const f of s.foes) if (!f.out) f.hp = 0.01 }
test('a run is seven stages with an offer after each of the first six, and it ends', () => {
  const p = make(), s = p.state, seen = [], met = []; assert.equal(stages.length, 7); let guard = 0
  while (!s.over && guard++ < 200) { met.push(...run(p, 5, (i, s) => { if (s.stage !== 7) slay(s); else if (s.boss && !s.boss.out) s.boss.hp = Math.min(s.boss.hp, s.boss.max * (3 - s.boss.phase) / 3 + 1); const f = s.foes.filter(f => !f.out && (f.mark || s.stage !== 5)).sort((a, b) => (b.mark ? 99 : 0) - (a.mark ? 99 : 0) + Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0], w = f ? way(s, f) : 0, g = s.goal, far = f && Math.hypot(f.x - s.x, f.z - s.z) > 2.6; if (g.type === 'lamp') return { aim: Math.atan2(s.x - g.x, s.z - g.z), y: Math.hypot(s.x - g.x, s.z - g.z) > 3 ? 1 : 0, slash: i % 10 < 3 }; return { aim: w, y: far && g.type !== 'hold' ? 1 : 0, slash: s.stage === 4 ? i % 60 < 40 : i % 10 < 3 } }))
    if (s.reward?.ready) {
      assert.equal(s.offer, null)
      Object.assign(s, { x: s.reward.x, z: s.reward.z })
      assert.ok(p.collect())
    }
    if (s.offer) { assert.equal(s.offer.length, 3); assert.equal(new Set(s.offer.map(o => o.id)).size, 3); for (const o of s.offer) assert.ok(o.name && o.line && !s.boons.includes(o.id)); seen.push(s.stage); const at = s.clock; run(p, 1); assert.equal(s.clock, at, 'time ran on under the offer'); assert.equal(p.choose(9), false); p.choose(1); assert.equal(s.offer, null) } }
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6]); assert.equal(s.over, 'won'); assert.match(s.rank, /^[SABC]$/); assert.equal(s.boons.length, 6)
  assert.equal(met.filter(e => e.type === 'won').length, 1); assert.deepEqual(met.filter(e => e.type === 'vesper').map(e => e.n), [1, 2, 3, 4, 5, 6, 7]); assert.ok(met.some(e => e.type === 'howl' && e.kind === 'prior'))
})
test('the rules and the horde agree on kinds, heights, acts and how many can stand', () => { assert.deepEqual(Object.keys(kinds).sort(), [...builds].sort()); for (const k of builds) assert.equal(kinds[k].tall, statures[k]); for (const a of Object.values(attacks)) assert.ok(acts.includes(a.act)); for (const f of ['fall', 'part', 'burst', 'behead']) assert.ok(fates.includes(f)) })
test('every goal names itself and says where to go', () => { for (let n = 1; n <= 7; n++) { const p = make(n); p.begin(n); run(p, 2); const g = p.state.goal; assert.ok(g.title && g.line); assert.ok(g.progress >= 0 && g.progress <= 1); assert.equal(g.type, ['slay', 'slay', 'hold', 'slay', 'ringers', 'slay', 'boss'][n - 1]); if (g.type !== 'slay') assert.ok(g.type === 'boss' || g.r > 0); assert.equal(!!p.state.boss, n === 7); assert.equal(p.state.foes.filter(f => f.mark && !f.out).length, n === 5 ? 3 : n === 2 ? 1 : 0) } })
test('the circle fills while you stand in it', () => { const p = make(); p.begin(3); run(p, 8, {}, s => { s.x = s.goal.x; s.z = s.goal.z }); const inside = p.state.goal.progress, q = make(); q.begin(3); run(q, 8, {}, s => { s.x = 0; s.z = -20 }); assert.ok(inside > q.state.goal.progress * 2) })
test('a ringer falls only to an execution', () => { const p = make(); p.begin(5); run(p, 1.2); const f = p.state.foes.find(f => f.mark); f.hp = 1; Object.assign(p.state, { x: f.x, z: f.z + 2.2 }); run(p, .8, i => ({ fire: true })); assert.ok(!f.out) })
test('attacks take turns, and every blow is warned of', () => {
  for (const stage of [1, 2, 4, 6]) { const p = make(stage * 31), limit = stage < 3 ? 2 : stage < 6 ? 3 : 5; let most = 0; const cued = new Map(), landed = []; p.begin(stage)
    run(p, 40, (i, s) => ({ x: Math.sin(i / 40), y: Math.cos(i / 60), aim: i / 80 }), s => { let n = 0; for (const f of s.foes) if (!f.out && f.move && !f.landed && !f.move.far && f.kind !== 'wick') { n += kinds[f.kind].cost } most = Math.max(most, n); for (const c of s.cues) { assert.ok(c.k >= 0 && c.k <= 1); assert.equal(c.red, !!s.foes[c.i].move.red); cued.set(c.i, s.clock) } })
    assert.ok(most <= limit, `stage ${stage}: ${most} at once`); assert.ok(cued.size > 1) }
})
test('some of them come from behind the camera, and most do not', () => { let behind = 0, frames = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { const p = make(seed * 7919); p.begin(4); run(p, 30, {}, s => { const near = s.foes.filter(f => !f.out && !f.rise && Math.hypot(f.x - s.x, f.z - s.z) < 6); if (near.length > 2) { frames++; if (near.some(f => f.z > s.z + 1)) behind++ } }) } assert.ok(behind > frames * .3 && behind < frames * .8, `${behind} of ${frames}`) })
// Alone it stands its ground, so that nobody has to be hunted: give it company.
test('a cantor keeps its distance and moves off when you close in', () => { const p = make(8), s = p.state; p.begin(2); run(p, 2); const f = s.foes.find(f => !f.out && f.kind === 'cantor'); for (const [i, o] of s.foes.filter(o => o.out).slice(0, 2).entries()) Object.assign(o, { kind: 'pilgrim', out: false, idle: 0, rise: 0, x: 12, z: 18 - 3 * i, daze: 99, move: null, reel: 0, flung: 0, vx: 0, vz: 0, mx: 0, mz: 0 }); f.move = null; f.wait = 99; Object.assign(s, { x: f.x, z: f.z > 0 ? f.z - 2.5 : f.z + 2.5 }); const x = s.x, z = s.z; run(p, 5, {}, s => { for (const o of s.foes) o.wait = 99; s.x = x; s.z = z }); assert.ok(Math.hypot(f.x - x, f.z - z) > 5) })
test('vastlings slip off the sight line', () => { const p = make(4), s = p.state; p.begin(6); run(p, 2); const f = s.foes.find(f => !f.out && f.kind === 'vastling'); for (const o of s.foes) if (o !== f) Object.assign(o, { out: true, idle: -1e9 }); const told = run(p, 4, () => ({ fire: true, aim: Math.atan2(s.x - f.x, s.z - f.z) }), () => { f.hp = 9; f.reel = 0; f.wait = 9 }); assert.ok(told.some(e => e.type === 'scatter')) })
test('the director learns the gun, the blade, standing still and early dashes, and says so', () => {
  const learn = (habit, stage = 2) => { const p = make(); p.begin(stage); Object.assign(p.state.habits, habit); const told = run(p, 1.2, { y: .3 }); return [p.state.lesson, told] }
  for (const [kind, habit] of [['gun', { gun: 60, blade: 5 }], ['blade', { gun: 0, blade: 60 }], ['still', { still: 12, time: 14 }], ['dash', { early: 5, late: 1 }]]) { const [lesson, told] = learn(habit); assert.equal(lesson?.kind, kind); assert.ok(lesson.text.length < 70); assert.ok(told.some(e => e.type === 'lesson' && e.kind === kind)) }
  assert.equal(learn({ gun: 30, blade: 30 })[0], null)
  // And acts on it: shields for the gun, fire and brutes for the blade.
  // Shares, not counts: how many come at all depends on how fast they fall.
  const sent = (habit, seed) => { const p = make(seed), seen = {}; p.begin(4); const known = new Set(); run(p, 45, (i, s) => { Object.assign(s.habits, habit); if (i % 200 === 199) slay(s); return { y: .3, x: Math.sin(i / 30), slash: i % 12 < 3 } }, s => { for (const f of s.foes) if (!f.out && !known.has(f.seed)) { known.add(f.seed); seen[f.kind] = (seen[f.kind] ?? 0) + 1 } }); return seen }
  const share = (kind, habit) => { let n = 0, all = 0; for (const seed of [12, 13, 14, 15]) for (const [k, v] of Object.entries(sent(habit, seed))) { all += v; if (k === kind) n += v } return n / all }, plain = { gun: 40, blade: 40 }
  for (const [kind, habit] of [['warder', { gun: 90, blade: 1 }], ['cantor', { gun: 0, blade: 90 }]]) { const was = share(kind, plain), now = share(kind, habit); assert.ok(now > was * 1.3, `${kind} ${was.toFixed(2)} to ${now.toFixed(2)}`) }
})
test('the Prior fights in three phases, each ended by an execution', () => {
  const p = make(6), s = p.state; p.begin(7); run(p, 3); const f = s.boss, acts = new Set(); f.hp = f.max * .5; let wave = false; assert.equal(f.phase, 1)
  run(p, 45, (i, s) => { if (f.phase === 1) { f.hp = f.max * .9; f.reel = 0; f.poise = 0 } return { y: Math.sin(i / 60), x: Math.cos(i / 90), aim: i / 100 } }, s => { if (f.move) acts.add(f.name); wave ||= s.rings.some(r => r.wave) }); assert.ok(['sweep', 'quake', 'volley', 'advent'].filter(a => acts.has(a)).length >= 3, [...acts].join()); assert.ok(wave)
  for (const phase of [1, 2, 3]) { assert.equal(f.phase, phase); f.hp = f.max * (3 - phase) / 3 + 1; f.move = null; f.daze = 0; for (const o of s.foes) if (o !== f) Object.assign(o, { out: true }); const told = []; for (let i = 0; i < 900 && f.phase === phase && !f.out; i++) told.push(...run(p, 1 / 60, { aim: way(s, f), y: Math.hypot(f.x - s.x, f.z - s.z) > 3 ? 1 : 0, slash: i % 10 < 3 })); assert.ok(told.some(e => e.type === 'execute' && e.kind === 'prior')); assert.ok(told.some(e => e.type === 'impact' && e.kind === 'boss')) }
  assert.ok(f.out); assert.equal(f.fell?.fate ?? 'part', 'part'); assert.equal(s.goal.type, 'boss'); run(p, 40, () => ({ aim: way(s, s.goal), y: s.goal.type === 'lamp' && Math.hypot(s.x - s.goal.x, s.z - s.goal.z) > 3 ? 1 : 0, slash: Math.hypot(s.x - s.goal.x, s.z - s.goal.z) < 4 && s.clock * 6 % 1 < .3 })); assert.equal(s.over, 'won')
})
test('impact frames are kept for major moments, far apart', () => { const at = []; let end = 0; duel('warden', bots.skilled, { seed: 3, limit: 240, log: (e, s) => { end = s.clock; if (e.type === 'impact') { if (e.size !== 'small') at.push([s.clock, e.size, e.kind]); assert.ok(e.power > 0 && e.power <= 1); assert.ok(inkings.includes(e.kind)); assert.equal(!!e.hold, e.size !== 'small'); assert.ok([e.x, e.y, e.z, ...[e.dir].flat()].every(Number.isFinite)) } } }); assert.ok(at.length >= 3, `${at.length}`); assert.ok(at.length < end / 14, `${at.length} in ${end} s`); for (let i = 1; i < at.length; i++) assert.ok(at[i][0] - at[i - 1][0] >= (at[i][2] === 'boss' ? at[i][1] === 'final' ? 0 : 4 : 14)); assert.ok(at.every(a => a[1] !== 'medium')) })
test('each upgrade changes how a fight goes', () => {
  assert.equal(boons.length, 14); assert.equal(new Set(boons.map(b => b.id)).size, 14)
  const arena = (...ids) => { const p = make(), s = p.state; run(p, .1); s.foes.forEach(f => Object.assign(f, { out: true, idle: -1e9 })); s.boons.push(...ids); const add = (i, kind, x, z, more) => Object.assign(s.foes[i], { kind, out: false, idle: 0, rise: 0, x, z, yaw: 0, hp: kinds[kind].hp, max: kinds[kind].hp, daze: 60, move: null, reel: 0, poise: 0, flung: 0, spent: true, blow: [0, 0, 0], vx: 0, vz: 0, mx: 0, mz: 0, fuse: 0, bare: false, mark: false, fell: null, gripped: false, ...more }); return { p, s, add, go: (t, input, each) => { const told = []; for (let i = 0; i < t * 60; i++) { p.step(1 / 60, { ...still, ...input }, doc); told.push(...s.events.splice(0)); for (const f of s.foes) if (f.out) f.idle = -1e9 } return told } } }
  const both = (id, act) => [act(arena()), act(arena(id))], differs = (id, act, better) => { const [a, b] = both(id, act); assert.ok(better(a, b), `${id}: ${a} then ${b}`) }, more = (a, b) => b > a
  differs('cinderstep', ({ s, go }) => { go(.4, { y: 1, charge: true }); return s.fires.length }, more)
  differs('secondwind', ({ go }) => { const t = go(.02, { y: 1, charge: true }); t.push(...go(1, { y: 1 }), ...go(.02, { charge: true }), ...go(.4, {}), ...go(.02, { charge: true }), ...go(.2, {})); return t.filter(e => e.type === 'charge').length }, more)
  differs('fullcircle', ({ s, add, go }) => { s.combo = 2; s.link = 9; add(0, 'pilgrim', 0, -2, { hp: 40 }); add(1, 'pilgrim', 0, 2.2, { hp: 40 }); go(.04, { slash: true }); go(1.3, {}); return s.felled }, more)
  const parry = ({ s, add, go }, after) => { add(0, 'pilgrim', 0, -2.2, { daze: 0, move: attacks.rake, name: 'rake', t: .5, pace: 1, landed: false, feint: false }); add(1, 'pilgrim', 2, 1.5); go(.02, { parry: true }); go(.3, {}); return s.foes[1].hp }
  differs('riposte', parry, (a, b) => b < a)
  const bolt = ({ s, add, go }) => { add(0, 'pilgrim', 0, -6); add(1, 'pilgrim', 1.6, -6); s.bolts.push({ x: 0, y: 1.3, z: -2.4, vx: 0, vz: 10, mine: false, hit: 5, from: s.foes[0] }); go(.02, { parry: true }); go(1, {}); return s.foes[1].hp }
  differs('backdraft', bolt, (a, b) => b < a)
  differs('piercing', ({ s, add, go }) => { add(0, 'pilgrim', -.4, -6, { hp: 99 }); add(1, 'pilgrim', -.4, -8, { hp: 99 }); go(1, { fire: true }); return s.foes[1].hp }, (a, b) => b < a)
  const kill = ({ s, add, go }) => { add(0, 'pilgrim', 0, -2.4, { reel: 5, daze: 0 }); add(1, 'pilgrim', 2, -3); go(.04, { slash: true }); go(1.05, {}); return s }
  differs('stokehold', a => kill(a).furnace, more); differs('pyre', a => kill(a).foes[1].hp, (a, b) => b < a); differs('trance', a => kill(a).calm, more)
  differs('ram', ({ s, add, go }) => { add(0, 'pilgrim', -13.6, -2.6, { hp: 60 }); s.x = -11.6; s.z = -2.6; go(.02, { x: -1, charge: true }); go(.6, {}); return s.felled }, more)
  differs('blowback', ({ s, add, go }) => { add(0, 'pilgrim', 2, 1, { hp: 99 }); s.heat = .97; go(.7, { fire: true }); return s.foes[0].hp }, (a, b) => b < a)
  differs('lastrites', ({ s, add, go }) => { add(0, 'pilgrim', 0, -2.2, { hp: 1 }); s.health = 20; go(.04, { slash: true }); go(.6, {}); return s.health }, more)
  differs('wake', ({ s, add, go }) => { add(0, 'pilgrim', 0, -9, { hp: 99 }); go(.4, { slash: true }); go(1.3, {}); return s.foes[0].hp }, (a, b) => b < a)
  differs('reaper', ({ s, add, go }) => { add(0, 'pilgrim', 0, -6, { reel: 5, daze: 0 }); go(.04, {}); return s.prey ? 1 : 0 }, more)
})
test('there is always a way in and always an end: bots of every kind and class', () => {
  for (const name of ['warden', 'sexton', 'vesper', 'stoker']) {
    for (const seed of [1, 2]) { const r = duel(name, bots.still, { seed }); assert.equal(r.s.over, 'lost'); assert.ok(r.stage <= 2) }
    const m = duel(name, bots.mash, { seed: 5 }); assert.equal(m.s.over, 'lost'); assert.ok(m.stage <= 5, `mashing got to ${m.stage}`)
    // Stop at the first win; the full table comes from tools/duel.mjs.
    let won = false; for (let seed = 41; seed < 53 && !won; seed++) { const r = duel(name, bots.skilled, { seed }); assert.ok(r.s.over); assert.ok(r.times.every(t => t < 135), 'a stage dragged'); won = r.won; if (won) assert.ok(r.clock > 360 && r.clock < 780, `${r.clock | 0} seconds`) } assert.ok(won, `${name} never won`)
  }
})
test('no more bodies than the horde can draw, and a slot rests before it is used again', () => { assert.ok(places <= 24); const p = make(2), gone = new Map(); p.begin(6); let t = 0; run(p, 50, (i, s) => { if (i % 150 === 149) slay(s); return { slash: i % 12 < 3, y: .5, aim: i / 90 } }, s => { t += 1 / 60; s.foes.forEach(f => { if (f.out && !gone.has(f.i)) gone.set(f.i, t); else if (!f.out && gone.has(f.i)) { assert.ok(gone.get(f.i) < .1 || t - gone.get(f.i) > .24, 'too soon'); gone.delete(f.i) } }) }) })
test('one step is quick', () => { const p = make(); p.begin(6); run(p, 5); const t = performance.now(); run(p, 20, i => ({ y: Math.cos(i / 70), x: Math.sin(i / 50), slash: i % 20 < 4, fire: i % 300 > 200 })); assert.ok((performance.now() - t) / 1200 < .3) })
test('habits count the harm each weapon really does, and an execution counts for neither', () => {
  const learn = act => { const told = []; duel('warden', act, { seed: 5, limit: 200, log: (e, s) => { s.health = s.full; if (e.type === 'lesson') told.push(e.kind) } }); return new Set(told) }
  const shooter = learn(() => (s, n) => s.prey ? { slash: Math.floor(s.clock * 8) % 2 === 0, y: 1 } : { fire: true, x: Math.sin(s.clock), y: n?.f.reel > 0 ? 1 : 0 }); assert.ok(shooter.has('gun') && !shooter.has('blade'), [...shooter].join())
  const blade = learn(() => (s, n, t) => ({ slash: t % 11 < 3, y: n && n.d > 3 ? 1 : 0 })); assert.ok(blade.has('blade') && !blade.has('gun'), [...blade].join())
})
test('a new player is left alone until they have moved and struck, and the first of them come from ahead', () => {
  const p = make(9); p.begin(1); const s = p.state; let hit = 0; run(p, .5)
  for (const f of s.foes) if (!f.out) assert.ok((s.x - f.x) * Math.sin(s.aim) + (s.z - f.z) * Math.cos(s.aim) > 0, `${f.kind} came from behind`)
  run(p, 4.5, {}, s => { if (s.foes.some(f => !f.out && f.move)) hit++ }); assert.equal(hit, 0)
  let swung = 0; run(p, 8, i => ({ y: i % 90 < 30 ? .5 : 0, slash: i % 20 < 3 }), s => { if (s.foes.some(f => !f.out && f.move)) swung++ }); assert.ok(swung, 'and then they fight')
})
test('a suit that falls as the circle fills clears nothing and executes nobody', () => {
  const p = make(); p.begin(3); const s = p.state; run(p, 2); Object.assign(s, { x: s.goal.x, z: s.goal.z }); s.goal.progress = .996; s.health = 0; s.grace = 0; s.clip = 'death'; s.time = 0; const told = []
  for (let i = 0; i < 300; i++) { for (const f of s.foes) if (!f.out) f.reel = 2; p.step(1 / 60, { ...still, slash: i % 9 < 2 }, doc); told.push(...s.events.splice(0)); assert.equal(s.prey, null); assert.equal(s.offer, null) } assert.equal(s.over, 'lost'); assert.equal(s.stage, 3); assert.ok(!told.some(e => ['silence', 'offer', 'execute'].includes(e.type)))
})
test('a lost stage can be fought again with every upgrade kept, for a lower rank', () => {
  const p = make(); p.begin(4); const s = p.state; assert.equal(p.retry(), false, 'only after a defeat'); s.boons.push('ram', 'pyre'); s.felled = 40; s.tale.answered = 2; run(p, 2); s.score += 500; const had = s.entry; s.over = 'lost'; assert.equal(p.retry(), true)
  assert.deepEqual([s.stage, s.over, s.boons.join(), s.felled, s.retries, s.score], [4, null, 'ram,pyre', 40, 1, had]); assert.equal(s.health, s.full); assert.deepEqual([s.tale.answered, s.tale.lamps, s.tale.door], [2, 3, 1], 'the night stands as it did'); run(p, 3); assert.ok(s.foes.some(f => !f.out)); assert.ok(s.ease > 0)
  const good = { clock: 400, wounds: 5, executions: 40, parries: 30 }, order = 'SABCD'; assert.ok(order.indexOf(rankOf({ ...good, retries: 2 })) > order.indexOf(rankOf(good)))
})
test('every event has a name the game knows', () => {
  const known = new Set(['play', 'campaign', 'arena', 'foes', 'rewards', 'react', 'squad', 'arsenal'].flatMap(n => [...readFileSync(new URL(`../${n}.js`, import.meta.url), 'utf8').matchAll(/(?:tell\(|type: )'(\w+)'/g)].map(m => m[1]))), odd = new Set(); for (const seed of [1, 2]) duel(['warden', 'vesper'][seed - 1], bots.skilled, { seed, log: e => { if (!known.has(e.type)) odd.add(e.type) } }); assert.deepEqual([...odd], [])
})
test('someone who answers blows and still takes a beating is given room; someone who only mashes is not', () => {
  const eased = act => { let sum = 0, n = 0; for (const seed of [1, 2, 3]) duel('warden', act, { seed, stage: 7, limit: 60, log: (e, s) => { if (e.type === 'struck') { sum += s.ease; n++ } } }); return sum / n }
  const learner = rnd => { const k = bots.skilled(rnd); return (...a) => { const b = k(...a); if (b.parry && rnd() < .6) b.parry = false; if (b.charge && rnd() < .5) b.charge = false; return b } }
  const slow = eased(learner), mash = eased(bots.mash); assert.ok(slow > .08, `learner ${slow}`); assert.ok(mash < .02, `mash ${mash}`)
})
test('the result says the shortest way to the next rank, and it is true', () => {
  assert.equal(toNextRank({ clock: 480, wounds: 20, executions: 50, parries: 60 }), '')
  for (const s of [{ clock: 640, wounds: 44, executions: 30, parries: 30 }, { clock: 560, wounds: 40, executions: 50, parries: 50 }, { clock: 600, wounds: 40, executions: 50, parries: 30, retries: 1 }]) assert.match(toNextRank(s), /^For an? [SAB]: .+\.$/)
  const s = { clock: 560, wounds: 40, executions: 50, parries: 50 }, sooner = +toNextRank(s).match(/win (\d+) seconds/)[1]; assert.equal(rankOf(s), 'A'); assert.equal(rankOf({ ...s, clock: s.clock - sooner }), 'S')
})
