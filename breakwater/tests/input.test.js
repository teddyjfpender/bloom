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

test('a resumed game suppresses the menu button alone and preserves a one-frame trigger tap', () => {
  live=false; press(0,1); run(1); c.clear(); live=true
  press(7,1)
  const trigger=c.sample(1/144)
  assert.ok(trigger.bits & held.fire)
  assert.ok(trigger.taps & held.fire)
  assert.ok(!(trigger.bits & held.jump))
  press(7,0); press(0,0); run(1)
  press(0,1); assert.ok(run(1).taps & held.jump); press(0,0); run(1)
})

test('the turn at the rim breaks free from assist in a quarter second', () => {
  pad.axes[2]=1; c.look.yaw=0
  for(let i=0;i<15;i++) c.sample(1/60,{on:true,slip:12},2)
  assert.ok(c.look.yaw <= -Math.PI/2 && c.look.yaw >= -1.7)
  pad.axes[2]=.1
  const still=c.look.yaw; run(20)
  assert.equal(c.look.yaw,still); pad.axes[2]=0
})

test('number keys select the requested slot and the first unlocked mouse press fires', () => {
  const key=code=>{ on.keydown({code,preventDefault(){}}); on.keyup({code}) }
  key('Digit1'); assert.equal(c.sample(.01,{slot:0}).taps,0)
  key('Digit2'); assert.equal(c.sample(.01,{slot:0}).taps,held.swap)
  key('Digit2'); assert.equal(c.sample(.01,{slot:1}).taps,0)
  on.mousedown({button:0}); on.mouseup({button:0})
  assert.equal(c.sample(.01).taps,held.fire)
  on.keydown({code:'ShiftRight',preventDefault(){}})
  assert.ok(c.sample(.01).bits & held.sprint)
  on.keyup({code:'ShiftRight'})
})

test('button hints follow physical remapping and a short tide hold never swaps too', () => {
  s.pad[4]=5; s.pad[5]=4; c.clear()
  press(4,1); assert.ok(run(1).all & held.use)
  assert.equal(c.labels().use,'L1'); press(4,0); run(1)
  press(3,1); assert.ok(run(13,true).all & held.tide)
  press(3,0); assert.equal(run(1,true).taps & held.swap,0)
  press(8,1); assert.ok(run(1).all & held.inspect); press(8,0); run(1)
  s.pad[4]=4; s.pad[5]=5; c.clear()
})

test('a sprint click survives the stick ramp for 120 ms, at display rates above and below the tick rate', () => {
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const sample = (forward, click = false) => {
      pad.axes[1] = -forward
      press(10, click)
      return !!(c.sample(1 / hz).bits & held.sprint)
    }
    c.clear()
    sample(0)
    // Press as the thumb starts pushing, then ramp to full over 100 ms.
    const dead = s.deadzone / 100 + .04
    for (let i = 0; i <= Math.ceil(.1 * hz); i++) {
      const forward = Math.min(1, i / (.1 * hz))
      assert.equal(sample(forward, !i), forward >= dead + .4 * (.96 - dead), hz + ' Hz')
    }
    assert.ok(sample(1))
    assert.ok(!sample(1, true), 'a second click toggles sprint off')
    sample(0)
    sample(0, true)
    for (let i = 0; i < Math.ceil(.12 * hz); i++) sample(0)
    assert.ok(!sample(1), 'an old click expired')
    sample(0, true)
    sample(-1)
    assert.ok(!sample(1), 'backing up cancels the request')
    sample(0, true)
    c.clear()
    assert.ok(!sample(1), 'a menu clears the request')
    sample(0)
  }
})

test('a horizontal turn can always leave a crossing target without losing follow in the other direction', () => {
  c.clear()
  press(6, 1)
  const turn = (x, slip, help, hz, y = 0, move = 1) => {
    pad.axes = [move, 0, x, y]
    c.look.yaw = c.look.pitch = 0
    c.sample(1 / hz, { on: true, slip }, help)
    return -c.look.yaw * hz
  }
  for (const hz of [30, 60, 90, 120, 144, 240]) for (const side of [-1, 1]) {
    for (const help of [0, .5, 1, 1.5, 2]) {
      const slip = side * .6, x = side * .3
      const slowed = turn(x, 0, help, hz)
      assert.ok(Math.abs(slowed - turn(x, 0, 0, hz) * (1 - .34 * help)) < 1e-8)
      assert.ok(Math.abs(turn(0, slip, help, hz) + side * .21 * help) < 1e-8)
      assert.ok(Math.abs(turn(-x, slip, help, hz) + slowed + side * .21 * help) < 1e-8)
      assert.ok(Math.abs(turn(.1, slip, help, hz, 0, 0)) < 1e-8)
      let last = 0
      for (let i = 15; i <= 96; i++) {
        const rate = side * turn(side * i / 100, slip, help, hz)
        assert.ok(rate > last, 'reversed or stalled at ' + i + '%')
        last = rate
      }
      // Tiny horizontal stick noise while looking up must not switch
      // the full follow speed on and off.
      const noise = turn(.005, slip, help, hz, -.6) - turn(-.005, slip, help, hz, -.6)
      assert.ok(Math.abs(noise) < .02)
    }
  }
  press(6, 0)
  pad.axes.fill(0)
  c.look.yaw = c.look.pitch = 0
  run(1)
})
