// The pad as the page reads it: a tap and a hold on △, and nothing turned upside down.
import assert from 'node:assert/strict'
import test from 'node:test'
import { held } from '../abi.js'
const on = {}, pad = { id: 'DualSense', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }
globalThis.addEventListener = (n, f) => { on[n] = f }; globalThis.document = { addEventListener() {}, body: { dataset: { view: 'play' } }, pointerLockElement: null }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true })
const { takeControls } = await import('../loop/input.js'), { preferences } = await import('../../afterglow/preferences.js')
const s = preferences({}, false), pages = []; let live = true; const c = takeControls({ addEventListener() {}, requestPointerLock() {} }, { live: () => live, settings: () => s, onPage: n => pages.push(n), onLost() {} })
const press = (i, v) => { pad.buttons[i] = { pressed: !!v, value: +!!v } }, run = (n, slack = false) => { let all = 0, taps = 0; for (let i = 0; i < n; i++) { const r = c.sample(1 / 60, { slack }); all |= r.bits; taps |= r.taps ?? 0 } return { all, taps } }
test('△ changes weapon at once in a fight', () => { run(2); press(3, 1); assert.ok(run(1).all & held.swap); press(3, 0); run(2) })
test('in slack water a tap changes weapon, a hold calls the tide, and neither does both', () => {
  press(3, 1); let r = run(6, true); assert.equal(r.all & (held.swap | held.tide), 0); press(3, 0); r = run(2, true); assert.ok(r.taps & held.swap); assert.ok(!(r.all & held.tide)); press(3, 1); r = run(40, true); assert.ok(r.all & held.tide); press(3, 0); r = run(3, true); assert.equal(r.taps & held.swap, 0)
})
test('a grip begun in a fight does not call the tide by itself when the round ends', () => { press(3, 1); run(30); press(3, 0); const r = run(3, true); assert.equal((r.all | r.taps) & (held.tide | held.swap), 0) })
test('stick up looks up, stick right looks right, unless the player turns it round', () => {
  c.look.pitch = c.look.yaw = 0; pad.axes[3] = -1; run(10); assert.ok(c.look.pitch > .05); pad.axes[3] = 0; s.invert = true; c.look.pitch = 0; pad.axes[3] = -1; run(10); assert.ok(c.look.pitch < -.05); s.invert = false; pad.axes[3] = 0; pad.axes[2] = 1; run(10); assert.ok(c.look.yaw < -.05); pad.axes[2] = 0
})
test('the log, the pause and the camera are one press each', () => { for (const [b, name] of [[13, 'log'], [9, 'pause'], [12, 'view'], [17, 'log']]) { press(b, 1); run(3); press(b, 0); run(2); assert.equal(pages.pop(), name); assert.equal(pages.length, 0) } })
test('in a menu the stick is a D-pad, and the press that opened it is not a press in it', () => { live = true; press(9, 1); run(1); live = false; assert.equal(c.sample(1 / 60).edge & 1 << 9, 0); press(9, 0); c.sample(1 / 60); pad.axes[1] = 1; assert.ok(c.sample(1 / 60).edge & 1 << 13); pad.axes[1] = 0; c.sample(1 / 60); live = true })
test('d-pad down opens the log and shuts it, the stick only moves the page, and the press that opened it does not shut it', async () => {
  globalThis.document.getElementById = () => null; const { createLog } = await import('../loop/log.js'); const box = { scrollTop: 0 }, log = createLog({ querySelector: q => q === 'section' ? box : null, addEventListener() {}, set innerHTML(v) {}, hidden: true }, { keep: { deeds: 0 }, sound: null })
  live = true; press(13, 1); run(1); live = false; assert.ok(!log.press(c.sample(1 / 60).edge)); press(13, 0); c.sample(1 / 60)
  pad.axes[1] = 1; assert.ok(!log.press(c.sample(1 / 60).edge)); assert.equal(box.scrollTop, 160); pad.axes[1] = 0; c.sample(1 / 60); press(13, 1); assert.ok(log.press(c.sample(1 / 60).edge)); press(13, 0); c.sample(1 / 60); live = true
})
