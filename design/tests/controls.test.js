import test from 'node:test'
import assert from 'node:assert/strict'
import { labels, readPad, steer, takeControls } from '../controls.js'
import { createTutor, guide, lessons } from '../hud.js'
import { arrange, blend, stems, threatOf } from '../sound.js'
// The stage places the camera from azimuth like this and looks at the body.
const facing = v => { const a = v.azimuth * Math.PI / 180; return { x: -Math.sin(a), z: Math.cos(a) } }
test('moving right looks right and moving down looks down, unless inverted', () => {
  const v = { azimuth: 180, elevation: 9 }; assert.ok(facing(v).z < -.99); steer(v, 20, 0); assert.ok(facing(v).x > .3, 'right must turn toward +x'); steer(v, 0, 5); assert.equal(v.elevation, 14)
  steer(v, 0, 5, true); assert.equal(v.elevation, 9); steer(v, 0, 999); assert.equal(v.elevation, 38)
})
test('a PlayStation pad reads the same however the browser sorts it, and is named in its own terms', () => {
  const press = i => Array.from({ length: 16 }, (_, n) => ({ pressed: n === i, value: +(n === i) }))
  assert.equal(readPad({ mapping: 'standard', id: 'DualSense', axes: [0, 0, 0, 0], buttons: press(2) }).buttons[2], 1)
  const raw = readPad({ mapping: '', id: '054c-0ce6-DualSense', axes: [0, 0, .5, -1, -1, .25, 0, 0, 0, 3.3], buttons: press(0) }); assert.equal(raw.buttons[2], 1); assert.deepEqual(raw.axes, [0, 0, .5, .25]); assert.equal(raw.buttons.length, 16); assert.equal(raw.buttons[12], 0)
  assert.equal(readPad({ mapping: '', id: 'unknown stick', axes: [0, 0], buttons: [] }), null)
  const k = labels(true, 'DualSense Wireless Controller (Vendor: 054c)'); assert.deepEqual([k.strike, k.parry, k.fire, k.aim, k.dash, k.special, k.pause], ['□', 'L1', 'R2', 'L2', '×', '△', 'Options'])
})
// Just enough of a browser to press buttons in.
function desk(t, more = {}) {
  const heard = {}, pad = { id: 'DualSense', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, was = ['addEventListener', 'document', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); let pads = [], live = true
  put('addEventListener', (type, f) => (heard[type] ??= []).push(f)); put('document', { addEventListener() {}, pointerLockElement: null }); put('navigator', { getGamepads: () => pads })
  t.after(() => was.forEach(([k, d]) => d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]))
  const stage = { view: { azimuth: 180, elevation: 9 }, input: { charge: false, burst: false, parry: false }, play: { state: { sight: null, clip: 'run' } } }, controls = takeControls({ addEventListener() {} }, { stage: () => stage, live: () => live, ...more })
  const key = (type, code) => heard[type].forEach(f => f({ code, target: { tagName: 'BODY' }, preventDefault() {} }))
  return { stage, controls, press: (i, on) => { pad.buttons[i] = { pressed: on, value: +on } }, stick: (...a) => { pad.axes = a }, plug: (...others) => { pads = [pad, ...others] }, pull: () => { pads = [] }, down: c => key('keydown', c), up: c => key('keyup', c), live: on => { live = on }, step() { const i = stage.input; i.charge = i.burst = i.parry = i.slash = false; const p = controls.sample(1 / 60); return { ...i, edge: p.edge } } }
}
test('each of the six jobs is on one button and one key, and no two share', t => {
  const d = desk(t); d.plug(); d.step(); const jobs = { slash: [2, 'KeyE'], charge: [0, 'Space'], ring: [1, 'KeyF'], special: [3, 'KeyQ'], parry: [4, 'KeyR'] }, on = i => Object.keys(jobs).filter(k => i[k])
  for (const [job, [button, code]] of Object.entries(jobs)) {
    d.press(button, true); for (let n = 0; n < 20; n++) assert.deepEqual(on(d.step()), [job]); d.press(button, false); assert.deepEqual(on(d.step()), [])
    d.down(code); for (let n = 0; n < 20; n++) assert.deepEqual(on(d.step()), [job]); d.up(code); assert.deepEqual(on(d.step()), [])
  }
  d.press(7, true); assert.equal(d.step().fire, true); d.press(7, false); d.press(6, true); const i = d.step(); assert.equal(i.fire, false); assert.equal(i.hold, true); d.press(6, false); d.step()
  // What used to double for something is now free.
  for (const b of [5, 10, 11]) { d.press(b, true); const i = d.step(); assert.deepEqual(on(i), []); assert.equal(i.fire, false); d.press(b, false); d.step() }
})
test('a tap between two frames still counts, once', t => {
  const d = desk(t); for (const [code, job] of [['KeyE', 'slash'], ['KeyF', 'ring'], ['KeyQ', 'special'], ['Space', 'charge'], ['KeyR', 'parry']]) { d.down(code); d.up(code); assert.equal(d.step()[job], true, job); assert.equal(d.step()[job], false, job) }
})
test('while upgrades are up the stick picks cards, and the button that takes one does not also dash', t => {
  const d = desk(t); d.plug(); d.step(); d.live(false); d.controls.clear(); d.stick(1, 0, 0, 0); assert.ok(d.step().edge & 1 << 15); d.stick(0, 0, 0, 0); d.step(); d.press(0, true); const i = d.step(); assert.ok(i.edge & 1); assert.equal(i.charge, false)
  d.live(true); d.controls.clear(); for (let n = 0; n < 5; n++) assert.equal(d.step().charge, false); d.press(0, false); d.step(); d.press(0, true); assert.equal(d.step().charge, true)
})
test('the camera is left alone during an execution unless the right stick moves it', t => {
  const d = desk(t); d.plug(); d.stage.play.state.clip = 'rend'; d.stick(1, 0, 0, 0); for (let n = 0; n < 90; n++) d.step(); assert.equal(d.stage.view.azimuth, 180); d.stick(0, 0, 1, 0); d.step(); assert.ok(d.stage.view.azimuth > 180, 'right still turns right')
})
test('lessons teach every button, its tap before its hold, each until it is done', () => {
  let finished = 0; const keys = labels(true, 'DualSense'), tutor = createTutor({ onTaught: () => finished++ }), s = { speed: 0, cues: [], foes: [], prey: null }, run = (n = 60, aim = 0) => { let say; for (let i = 0; i < n; i++) say = tutor.step(s, typeof aim === 'function' ? aim(i) : aim, keys); return say }
  assert.match(run(), /Move with Left stick/); s.speed = 5; assert.match(run(40), /right stick/); s.speed = 0; assert.match(run(200), /right stick/); assert.match(run(70, i => i * .02), /Strike with □/)
  tutor.hear({ type: 'swing', clip: 'slash' }); assert.match(run(), /Strike with/); tutor.hear({ type: 'swing', clip: 'whirl' }); assert.match(run(), /Hold □/); tutor.hear({ type: 'swing', clip: 'cleave' }); assert.match(run(), /Hold □/, 'a heavy blow that was not charged is not the lesson'); tutor.hear({ type: 'poured', slot: 'attack' }); assert.equal(run(), '', 'nobody to use the rest on yet')
  const foe = (x, z) => ({ kind: 'pilgrim', x, z, out: false }), did = (slot, kind) => tutor.hear({ type: 'move', slot, kind }); Object.assign(s, { x: 0, z: 0, form: 'warden', furnace: .9, ring: null, ringWait: 0, stageClock: 20, foes: [foe(0, -2), foe(1, -2)] })
  assert.match(run(2), /^△: Throw the cleaver/); did('special', 'tap'); run(); assert.match(run(2), /^○: a ring/); did('ring', 'tap'); s.ring = {}; run(); assert.match(run(2), /Hold ○ to burst/); did('ring', 'hold'); s.ring = null; run(); assert.match(run(2), /Hold △/); did('special', 'hold'); run(); s.foes = []; s.speed = 5; assert.match(run(2), /Keep × held/); did('dash', 'hold'); run(); s.speed = 0
  s.cues = [{ i: 0, k: .5, red: true }]; assert.match(run(2), /Red: dash with ×/); s.cues = []; assert.equal(run(200), '', 'the moment passed'); s.cues = [{ i: 0, k: .5, red: false }]; assert.match(run(2), /Gold: parry with L1/); tutor.hear({ type: 'parried' }); s.cues = []; run()
  s.prey = {}; assert.match(run(2), /execute/); tutor.hear({ type: 'execute' }); run(); s.prey = null; s.cues = [{ i: 0, k: .5, red: true }]; run(2); tutor.hear({ type: 'charge' }); run(); assert.equal(tutor.left, 0); assert.equal(finished, 1); assert.equal(createTutor({ taught: true }).step(s, 0, keys), '')
  assert.equal(lessons.filter(l => !l.late).length, 12); for (const word of ['L1', '□', '×', '○', '△', 'cleave', 'Parry', 'sprint']) assert.ok(guide(keys).includes(word))
})
test('the score rises with the enemy, falls to a pulse between stages and is hardest for the boss', () => {
  const at = (n, more = {}) => threatOf({ x: 0, z: 0, health: 100, full: 100, foes: Array.from({ length: n }, () => ({ kind: 'pilgrim', x: 9, z: 0, out: false })), ...more }), loud = m => stems.slice(2).reduce((a, k) => a + m[k], 0)
  assert.equal(at(0), 0); assert.equal(at(9, { offer: [] }), 0); assert.ok(at(3) < at(8) && at(8) < at(8, { health: 20 })); const calm = blend(0, false), walk = blend(0, false, true); assert.equal(loud(calm), 0); assert.equal(calm.hush, 0); assert.ok(calm.pulse > .5); assert.deepEqual(stems.filter(k => walk[k]), ['hush'], 'alone, only the dark is heard')
  let last = 0; for (const k of [.3, .45, .6, .8, 1]) { const now = loud(blend(k, false)); assert.ok(now > last); last = now } assert.ok(loud(blend(1, true)) > last)
  // The horns rest for some of every long fight, and every layer is heard in it somewhere.
  const full = blend(1, true), turns = [0, 8, 16, 24, 28].map(b => arrange(full, b)); assert.ok(turns.some(m => !m.call) && turns.some(m => m.call)); for (const k of stems.slice(1)) assert.ok(turns.some(m => m[k] > 0), k)
})
test('the first gold glint breaks into the basics, and the basics carry on where they were', () => {
  const keys = labels(true, 'DualSense'), tutor = createTutor(), s = { speed: 0, cues: [], foes: [], prey: null }, run = (n = 60) => { let say; for (let i = 0; i < n; i++) say = tutor.step(s, 0, keys); return say }
  assert.match(run(), /Move with/); s.cues = [{ i: 0, k: .5, red: false }]; assert.match(run(2), /Gold: parry/); tutor.hear({ type: 'parried' }); s.cues = []; run(); assert.match(run(), /Move with/); s.prey = {}; assert.match(run(2), /execute/); s.prey = null; run(200); assert.match(run(), /Move with/)
  s.prey = {}; assert.match(run(2), /Move with/, 'it breaks in once, not every time')
})
test('pulling the pad out stops the fight and goes back to the keyboard', t => {
  let lost = 0; const d = desk(t, { onLost: () => lost++ }); d.plug(); d.step(); d.press(0, true); assert.equal(d.step().charge, true); d.press(0, false); d.step(); assert.equal(lost, 0); d.pull(); d.step(); d.step(); assert.equal(lost, 1); assert.equal(d.controls.labels().strike, labels(false, '').strike)
})
test('of two pads, the one being used is listened to', t => {
  const d = desk(t), other = { id: 'Second', index: 1, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; d.plug(other); d.step(); d.step(); other.buttons[4] = { pressed: true, value: 1 }; assert.equal(d.step().parry, true); other.buttons[4] = { pressed: false, value: 0 }; d.step()
  d.press(4, true); assert.equal(d.step().parry, true, 'and back again'); d.press(4, false); d.step()
})
test('a lesson nobody follows steps aside after a while and comes back once', () => {
  const keys = labels(false, ''), tutor = createTutor(), s = { speed: 0, cues: [], foes: [], prey: null }, at = {}; for (let i = 0; i < 70 * 60; i++) at[Math.floor(i / 60)] = tutor.step(s, 0, keys, 1 / 60)
  assert.match(at[5], /Move with/); assert.equal(at[20], ''); assert.match(at[45], /Move with/); assert.equal(at[60], '')
})
