import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { yard } from './yard.js'
import { createEye } from '../view/eye.js'
import { createRecall } from '../view/recall.js'
import { capacity, guns, modern, EXTENDED, RAPID } from '../data/guns.js'

const start = (gun=1) => yard(gun, { x:3.2, z:9 })
const sprint = ['sprint'], forward = [0,1], pace = r => Math.hypot(r.me.vx,r.me.vz)
const moving = gun => { const r = start(gun); r.run(12,sprint,forward); return r }

test('full tilt starts, brakes and holds a right angle in four ticks', () => {
  const r=start()
  r.tick(sprint,forward)
  assert.ok(r.me.vz < -1 && r.me.z < 9)
  r.run(3,sprint,forward); assert.ok(pace(r) >= 8.4*.95)
  const z=r.me.z
  r.input.yaw=-Math.PI/2; r.run(4,sprint,forward)
  assert.ok(r.me.vx>7.98 && Math.abs(r.me.vz)<.1)
  assert.ok(z-r.me.z < .17)
  const x=r.me.x; r.run(4)
  assert.ok(pace(r)<.01 && r.me.x-x<.16)
  const diagonal=start()
  diagonal.run(7,sprint,[1,1])
  assert.ok(Math.abs(pace(diagonal)-8.4)<.01, 'diagonal speed is capped')
})

test('a held sprint never swallows a first trigger press, including on a slide', () => {
  for (const id of [1,2,3,4,11,13,14,15,16,17,18,19,20,...modern]) {
    const r=moving(id)
    assert.ok(r.tick(['sprint','fire'],forward).some(e=>e.tag===1),guns[id].name)
    assert.equal(r.s.arms[0].mag,guns[id].mag-1)
  }
  const r=moving()
  r.tick(['slide','sprint'],forward)
  assert.equal(r.me.stance,2); assert.ok(pace(r)>9.5)
  assert.ok(r.tick(['aim','fire'],forward).some(e=>e.tag===1))
  r.run(8,['aim'],forward)
  assert.equal(r.me.aim,1); assert.notEqual(r.me.stance,2)
  const exit=moving()
  exit.tick(['slide','sprint'],forward); exit.run(32,sprint,forward)
  assert.equal(exit.me.stance,0); assert.ok(pace(exit)>8)
})

const raises = [[21,5],[22,6],[23,7],[24,10],[25,12],[26,8]]

test('each Dead Letters refit can fire straight from a sprint and keeps its stock aim timing', () => {
  assert.deepEqual(raises.map(([id])=>id),modern)
  for (const [id,ticks] of raises) {
    const run = () => {
      const r = yard(id, { x:3.2, z:9, refit:1 }), a = r.s.arms[0]
      a.mods = EXTENDED | RAPID
      a.mag = capacity(a)
      r.run(16,sprint,forward)
      assert.ok(pace(r) >= .95 * 8.4, guns[id].name)
      return r
    }
    const r = run(), a = r.s.arms[0]
    assert.ok(r.tick(['sprint','fire'],forward).some(e=>e.tag===1), guns[id].name)
    assert.equal(a.mag,capacity(a)-1)
    const sight = run(), lower = Math.max(ticks-2,5)
    sight.run(ticks-1,['sprint','aim'],forward)
    assert.ok(sight.me.aim < .999)
    sight.tick(['sprint','aim'],forward)
    assert.ok(sight.me.aim > .999)
    sight.run(lower-1)
    assert.ok(sight.me.aim > .001)
    sight.tick()
    assert.ok(sight.me.aim < .001)
  }
})

test('the eye, reticle and weapon arrive together in both views and reverse mid-raise', () => {
  for (const [id,ticks] of [[1,7],[4,6],[13,6],[14,8],[16,11],[17,11],...raises]) for (const asked of [false,true]) {
    const r=moving(id), eye=createEye(new T.PerspectiveCamera(60,1.54,.05,400)), recall=createRecall(r.s)
    const draw = (aim,keys) => {
      recall.keep(); r.tick(keys,forward)
      const m=recall.blend(.05).me
      assert.equal(m.aim,r.me.aim)
      eye.step(1/60,m,r.input,{ asked,fov:80,zoom:1+.28*m.aim })
      assert.ok(Math.abs(m.aim-aim)<.0001, guns[id].name)
    }
    for (let i=1;i<=ticks;i++) draw(i/ticks,['aim','sprint'])
    assert.ok(Math.abs(eye.wide-62.5)<.05)
    const lower=Math.max(ticks-2,5)
    for (let i=1;i<=lower;i++) draw(1-i/lower,[])
    assert.ok(eye.wide>=79.98)
    draw(1/ticks,['aim']); draw(2/ticks,['aim']); draw(2/ticks-1/lower,[]); draw(0,[])
  }
})

test('a knockdown starts at the fall even between ticks of a late attack', () => {
  const r = start(), recall = createRecall(r.s), f = r.s.foes[0]
  Object.assign(f, { on: 1, seed: 1412, state: 3, act: 1, k: 1.75, x: 4 })
  recall.keep()
  Object.assign(f, { state: 7, act: 0, k: 0, x: 4.5 })
  const hit = recall.blend(.25).foes[0]
  assert.equal(hit.k, 0)
  assert.equal(hit.x, 4.125)
  recall.keep()
  f.k = .125
  assert.equal(recall.blend(.5).foes[0].k, .0625)
})

test('inspection has a time limit and yielding it never consumes an input', () => {
  const r=start()
  r.tick(['inspect']); assert.equal(r.me.act,6)
  r.run(15); r.tick(['aim'])
  assert.equal(r.me.act,0); assert.ok(r.me.aim>0)
  r.run(6); r.tick(['inspect']); r.run(20)
  assert.ok(r.tick(['fire']).some(e=>e.tag===1))
  r.run(24); r.tick(['inspect']); r.run(108)
  assert.equal(r.me.act,0)
})

test('a long bolt cycle blocks neither sprint recovery nor a fresh sidearm', () => {
  const r=moving(2)
  r.tick(['fire','sprint'],forward)
  r.run(13,sprint,forward)
  assert.ok(pace(r)>8)
  const swap=start(2)
  Object.assign(swap.s.arms[1],{id:13,mag:8,reserve:16})
  swap.tick(['fire']); swap.tick(['swap']); swap.run(20)
  assert.equal(swap.me.slot,1)
  assert.ok(swap.tick(['fire']).some(e=>e.tag===1 && e.kind===13))
  swap.tick(['swap']); swap.run(20)
  assert.equal(swap.me.slot,0)
  assert.ok(!swap.tick(['fire']).some(e=>e.tag===1),'the rifle still needs the remainder of its bolt cycle')
})

test('a sustained trigger preserves the cyclic rate across the tick boundary', () => {
  for(const id of [4,11,17]){
    const r=start(id), count=r.run(60,['fire']).filter(e=>e.tag===1 && !e.a).length
    assert.equal(count,guns[id].rate,guns[id].name)
  }
})

test('a quick slide press can precede the run, landing or recovery by up to seven ticks', () => {
  const advance = (r, slide = false) => r.tick(slide ? ['sprint','slide'] : sprint, forward)
  const slides = events => events.filter(e => e.tag === 56).length
  for (const delayed of [0, 1, 2]) {
    const r = start()
    let count = 0
    for (let t = 0; t < 8; t++) {
      const n = slides(advance(r, t === delayed))
      if (n) assert.equal(t, 2, 'still needs the usual take-off speed')
      count += n
    }
    assert.equal(count, 1)
  }
  for (const jump of [true, false]) for (const early of [0, 1, 7, 8]) {
    // Stay on the clear path to the east of the mast.
    const r = yard(23, { x: 3.2, z: 14 })
    r.run(8, sprint, forward)
    r.tick(['sprint', jump ? 'jump' : 'slide'], forward)
    const ready = jump ? 39 : 57
    let count = 0
    for (let t = 0; t < ready + 5; t++) {
      const events = advance(r, t === ready - early)
      if (slides(events)) assert.equal(t, ready, 'must land and finish the cooldown')
      count += slides(events)
    }
    assert.equal(count, early > 7 ? 0 : 1)
  }
  const r = start()
  r.tick(['slide'])
  assert.equal(r.me.stance, 1, 'crouch immediately from a standstill')
  r.tick()
  r.tick(['slide'])
  assert.equal(r.me.stance, 0)
})

test('a head-on wall stop releases steering and keeps the original slide cooldown', () => {
  // Hit a closed door. Tap slide again on the impact tick, then turn
  // parallel to the wall. Neither tap should crouch or trigger a second slide.
  for (const ink of [0, 3]) {
    const r = yard(23, { x: 0, z: 2.2 })
    r.me.ink[0] = ink
    r.run(12, sprint, forward)
    const tap = ['sprint','slide']
    assert.ok(r.tick(tap, forward).some(e => e.tag === 56))
    r.tick(sprint, forward)
    r.tick(tap, forward)
    assert.ok(Math.abs(r.me.z - .32) < .001)
    assert.deepEqual([r.me.stance, r.me.slide], [0, 0])
    r.input.yaw = -Math.PI/2
    for (let t = 3; t <= 58; t++) {
      const press = t === 20 || t === 58
      const events = r.tick(press ? tap : sprint, forward)
      assert.equal(events.some(e => e.tag === 56), t === 58, 'slide at tick ' + t)
      if (t < 58) assert.equal(r.me.stance, 0)
      if (t === 6) assert.ok(r.me.vx > 7.98, 'lost the four-tick sprint out of the corner')
    }
  }
})

test('open, glancing and body-blocked slides retain their full duration', () => {
  for (const ink of [0, 3]) for (const where of ['open','mast','Plater']) {
    const r = yard(23, { x: where === 'mast' ? .8 : 3.3, z: 12.5, yaw: where === 'mast' ? Math.PI/6 : 0 })
    r.me.ink[0] = ink
    r.run(12, sprint, forward)
    if (where === 'Plater') r.foe(r.me.x, r.me.z - .92, { kind: 3, state: 2, act: 6 })
    r.tick(['sprint','slide'], forward)
    let ticks = 0
    while (r.me.stance === 2 && ticks < 40) {
      r.tick(sprint, forward)
      ticks++
      if (ticks === 5 && where === 'Plater') assert.ok(pace(r) < .25)
      if (ticks === 5 && where === 'mast') assert.ok(Math.abs(r.me.z - 10.82) < .001 && r.me.vx < -4)
    }
    assert.equal(ticks, ink ? 36 : 28, where)
  }
})
