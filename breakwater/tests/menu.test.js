// What the page remembers and says: settings, records, prompts, hints, lines.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createKeep, choices } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { goalOf, offerOf } from '../loop/hud.js'
import { options } from '../loop/menu.js'
import { deeds, lines, pages, rankOf, steps } from '../data/lines.js'
import { daily, dayOf, kits, oaths, winds } from '../data/shop.js'
import { createVoice } from '../loop/voice.js'
import { guns } from '../data/guns.js'
import { start } from './rig.js'
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

test('settings, deeds and nights last from one visit to the next, and rubbish is ignored', () => {
  const s = store(), k = createKeep(s); assert.equal(k.settings.view, 0); assert.equal(k.turn('blood'), 'less'); assert.equal(k.turn('blood', -1), 'full'); k.turn('wind'); assert.ok(k.deed(3)); assert.equal(k.deed(3), null); assert.equal(k.deed(100), null); assert.ok(k.deed(23)); assert.equal(k.count, 2)
  const r = k.finish({ how: 1, round: 7, wind: 1, kills: 90, heads: 30, gaffs: 9, secs: 600, step: 1, shots: { 2: 40 } }); assert.ok(r.first && !r.better); assert.ok(k.finish({ how: 1, round: 9, wind: 1, kills: 1, heads: 0, gaffs: 0, secs: 1, step: 1 }).better)
  const n = createKeep(s); assert.equal(n.settings.wind, 2); assert.equal(n.count, 2); assert.equal(n.best[1], 9); assert.equal(n.runs.length, 2); assert.equal(n.arms[2], 40)
  s.setItem('bloom.breakwater.v1', '{"settings":{"view":9,"blood":"x"},"runs":3,"deeds":"no"}'); const bad = createKeep(s); assert.equal(bad.settings.view, 0); assert.equal(bad.settings.blood, 'full'); assert.equal(bad.count, 0); s.setItem('bloom.breakwater.v1', '{{'); assert.equal(createKeep(s).nights, 0); assert.equal(createKeep(null).nights, 0)
})
test('three nights without a step, and the log says it plainly; a step or an ending starts that again', () => {
  const k = createKeep(store()), run = (step, how = 1) => k.finish({ how, round: 4, kills: 0, heads: 0, gaffs: 0, secs: 1, step }); run(1); assert.ok(!k.plain); run(1); run(1); assert.ok(!k.plain); run(0); assert.ok(k.plain); run(2); assert.ok(!k.plain); run(7, 3); assert.equal(k.ended, 1)
})
test("the day's own night counts once, and is the same for everybody", () => {
  const k = createKeep(store()), end = round => k.finish({ how: 1, round, kills: 0, heads: 0, gaffs: 0, secs: 1, step: 0, daily: true }); end(5); end(12); assert.equal(k.dayRound, 5); assert.ok(k.dayDone); assert.deepEqual(daily(20261230), daily(20261230)); assert.notDeepEqual(daily(20261230), daily(20261231)); assert.equal(dayOf(new Date(2026, 11, 30)), 20261230)
})
test('every setting has a value to show for each choice, and looking up is up unless asked', () => {
  for (const [id, name, list, say] of options) { assert.ok(name && list.length > 1, id); for (const v of list) assert.ok(String(say(v)).length, id + v) } assert.equal(options.find(o => o[0] === 'invert')[3](false), 'Normal'); for (const k in choices) assert.ok(choices[k].length > 1)
})
test('what the use button would do is said in a few words, with a reason when it may not', () => {
  const { s } = start(3), say = (kind, id, why, cost) => { s.me.use_kind = kind; s.me.use_id = id; s.me.use_why = why; s.me.use_cost = cost; return offerOf(s) }; s.me.salvage = 300
  assert.deepEqual(say(20, 2, 1, 600).slice(0, 2), ['Boat Rifle', '300 short']); assert.deepEqual(say(21, 5, 3, 1500).slice(0, 2), ['Build The Capstan', 'needs the winch drum']); assert.equal(say(20, 1, 0, 10)[0], "Keeper's Revolver rounds"); assert.equal(say(0, 0, 0, 0), undefined)
  for (const [kind, ids] of [[3, [0]], [10, [0]], [12, [1, 5]], [20, [2, 3, 4]], [21, [5, 6, 7, 8, 9, 10]], [22, [1, 2, 3, 4, 5, 6, 7]], [23, [1]], [24, [2]], [25, [0]], [26, [0, 1, 2, 3, 4, 5]], [30, [1, 2, 3, 4, 5, 6, 7, 8, 9]], [31, [1]], [40, [2, 5, 11, 20, 21]], [50, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]]]) for (const id of ids) for (let why = 0; why < 14; why++) { const o = say(kind, id, why, 100); assert.ok(o[0] && !/undefined/.test(o[0] + (kind === 21 ? '' : '')), `${kind} ${id}`); assert.ok(`${o[0]} ${o[1] ?? ''}`.split(' ').length <= 8, o.join(' ')) }
  s.world.round = 3; assert.match(goalOf(s), /power/); s.world.boat = 1; assert.match(goalOf(s), /Leave/)
})
test('lines are short, everybody named is somebody, and there is something to say for every round to twenty', () => {
  for (const l of lines) assert.ok(l.say.split(/\s+/).filter(w => /\w/.test(w)).length <= 12, l.say); for (let r = 1; r <= 20; r++) assert.ok(lines.some(l => l.on === 'round:' + r || l.on === 'cleared:' + r), 'round ' + r)
  assert.equal(deeds.length, 24); assert.equal(pages.length, 6); assert.equal(steps.length, 7); assert.equal(oaths.length, 6); assert.equal(kits.length, 4); assert.equal(winds.length, 3); assert.equal(rankOf(1), 'Washed out'); assert.equal(rankOf(40), 'Old Keeper'); assert.equal(guns.filter(g => g.name).length, 25)
})
test('one voice at a time, what matters first, and other words on another night', () => {
  const said = [], keep = createKeep(store()), v = createVoice({ keep, sound: { speak: () => 2 }, hud: { subtitle: (n, t) => said.push(t) } }), { s } = start(4), f = (events = [], dt = .1) => v.step({ dt, state: s, events, me: s.me, foes: [] })
  s.world.round = 1; f([{ tag: 80, value: 1 }]); for (let i = 0; i < 12; i++) f(); assert.equal(said.length, 1); f([{ tag: 87, kind: 1 }, { tag: 51 }]); for (let i = 0; i < 10; i++) f(); assert.equal(said.length, 1); for (let i = 0; i < 60; i++) f(); assert.match(said[1], /No no no/)
  const first = said[0]; v.reset(); said.length = 0; f([{ tag: 80, value: 1 }]); for (let i = 0; i < 12; i++) f(); assert.notEqual(said[0], first)
})
test('a night is tallied by what did the killing, and ends with a reason to go again', () => {
  const k = createKeep(store()), n = createNight(k), { s } = start(5); assert.deepEqual(n.start(), { wind: 1, kit: 0, weapon: 1, second: false }); s.arms[0].id = 1; n.hear([{ tag: 31, kind: 1 }, { tag: 31, kind: 1 }, { tag: 31, kind: 2 }, { tag: 31, kind: 5 }, { tag: 93, kind: 2 }], s); k.deed(4); s.world.over = 1; s.world.round = 4; s.world.quest = 1
  const e = n.end(s, 'x'); assert.deepEqual(k.arms, { 0: 1, 1: 2, 12: 1 }); assert.equal(k.pages, 2); assert.deepEqual(e.fresh, [4]); assert.match(e.next, /Round 5/); s.world.spare[1] = 1; s.world.spare[2] = 1 | 4 << 8 | 5 << 16; assert.deepEqual(n.answers(s), [1, 4, 5]); assert.equal(n.start(daily(20270101)).day, 20270101)
})
