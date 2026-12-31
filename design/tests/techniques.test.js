import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { createPlay } from '../play.js'
import { grave, sun } from '../techniques.js'
import { createWardenMotion, attackPose } from '../motion.js'

const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
const file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url)))
const sample = await createWardenMotion(code)
function match(points, suit = 'warden') {
  const doc = resolve(file, suit), log = []
  const play = createPlay({ code, night: () => ({ pilgrimage: true, class: suit, trial: 'blade' }) })
  const s = play.state
  s.boons = []
  // Isolate contacts in a clear lane of the actual Gate Yard.
  for (const f of s.foes) {
    const point = points[f.i]
    if (!point) { f.out = true; continue }
    const [right, ahead, other] = point
    Object.assign(f, { x: s.x + right, z: s.z - ahead, out: false, rise: 0, size: 1, hp: 80, max: 80,
      kind: 'pilgrim', mark: false, guard: null, move: null, daze: 60, spent: true, wait: 99, ...other })
  }
  function tick(n = 1, input = {}) {
    for (let i = 0; i < n; i++) {
      play.step(1 / 60, { aim: 0, x: 0, y: 0, ...input }, doc)
      log.push(...s.events.splice(0))
    }
  }
  const events = type => log.filter(e => e.type === type)
  return { s, play, doc, tick, events }
}

for (const suit of Object.keys(file.classes)) {
  test(suit + ' can sweep a flank once while dashing without a second strike on hold', () => {
    const p = match([[1.6, 1.1], [0, -2]], suit)
    const { s, doc, tick, events } = p
    const z = s.z
    tick(1, { charge: true, slash: true })
    assert.equal(s.clip, 'charge')
    assert.equal(s.dashCut, true)
    tick(7, { slash: true })
    const raw = sample(doc, s.clip, s.time), cut = attackPose(raw, s, doc, sample)
    for (const key of ['lx','ly','lz','lp','rx','ry','rz','rp','rootZ']) assert.equal(cut[key], raw[key])
    assert.ok(Math.abs(cut.broll - raw.broll) > .4)
    assert.ok(Object.values(cut).every(Number.isFinite))
    tick(60, { slash: true })
    assert.equal(events('dashcut').length, 1)
    assert.equal(events('cutHit').length, 1)
    assert.equal(events('swing').length, 0)
    assert.equal(s.foes[1].hp, 80)
    assert.ok(s.foes[0].hp < 80)
    assert.ok(s.z < z - 2)
    assert.equal(s.dashCut, false)
    tick(); tick(1, { slash: true })
    assert.equal(events('swing').length + events('execute').length, 1)
  })
}
test('dash cut accepts both thumb orders and a late strike, with one dash cost', () => {
  for (const offset of [-3, 0, 2, 10, 17]) {
    const { s, tick, events } = match([[0, 10]])
    for (let i = Math.min(0, offset); i < 35; i++) tick(1, { charge: !i, slash: i >= offset && i < offset + 5 })
    assert.equal(events('dashcut').length, 1, 'offset ' + offset)
    assert.equal(events('charge').length, 1)
    assert.equal(s.dashes, 0)
    assert.equal(s.big, 0)
  }
})
test('a moving cut inherits blade kills and dash refunds and does not replace Bellfall', () => {
  const { s, tick, events } = match([[1.65, 1.2, { hp: 5 }], [0, 6]])
  s.boons = ['requiem', 'bellfall', 'bloodrush']
  tick(1, { charge: true, slash: true }); tick(60)
  assert.ok(events('felled').some(e => e.by === 'cut'))
  for (const id of ['requiem', 'bloodrush', 'bellfall']) assert.equal(events(id).length, 1, id)
  assert.equal(s.dashes, 1)
})
test('throw pierces once each way and doubles only the snared return', () => {
  const { s, tick, events } = match([[0, 2.5], [0, 6], [0, 8, { bound: true }]])
  tick(1, { cast: true, special: true })
  assert.equal(s.clip, 'idle')
  assert.ok(s.gravebind && s.sunblade)
  assert.equal(s.foes[0].snared, true)
  assert.equal(s.foes[1].snared, false)
  tick(56)
  assert.equal(s.sunblade, null)
  assert.deepEqual(events('sunhit').map(e => [e.i, e.returning, e.amplified]), [[0,false,false],[1,false,false],[1,true,false],[0,true,true]])
  assert.deepEqual(s.foes.slice(0, 3).map(f => f.hp), [80 - 3 * sun.damage, 80 - 2 * sun.damage, 80])
  tick(60)
  assert.equal(s.foes[0].hp, 80 - 3 * sun.damage - grave.damage)
  assert.equal(s.foes[0].snared, false)
  assert.equal(events('gravebreak').length, 1)
  assert.equal(s.gravebind, null)
})
test('the return can follow a new lane and the field stays where it was cast', () => {
  const { s, tick, events } = match([[0, 6], [2.5, 5]])
  const x = s.x
  tick(1, { special: true, cast: true }); tick(24)
  assert.deepEqual(events('sunhit').map(e => e.i), [0])
  s.x += 4.5
  tick(34)
  assert.equal(s.gravebind.x, x)
  assert.deepEqual(events('sunhit').map(e => e.i), [0, 1])
  assert.ok(Math.abs(events('catch')[0].x - s.x) < .01)
})
test('a solid wall stops a dash cut, an outgoing blade and a binding field', () => {
  const { s, tick, events } = match([[0, 3.4]])
  s.arena.walls.push([0, s.z - 2.1, 5, .3, 0])
  tick(1, { cast: true, special: true }); tick(100)
  assert.equal(events('sunhit').length, 0)
  assert.equal(events('bound').length, 0)
  assert.equal(s.foes[0].hp, 80)
  assert.equal(events('catch').length, 1)
  // Sweep from just below the obstacle, without running into its collision box.
  s.x = -.9; s.z -= 1.05
  tick(1, { charge: true, slash: true, x: 1 }); tick(30)
  assert.equal(events('cutHit').length, 0)
})
test('the sunblade cannot cut through fresh cover to reach its owner', () => {
  const { s, tick, events } = match([[0, 2.7]])
  tick(1, { special: true }); tick(23)
  s.arena.walls.push([0, s.z - 6, 5, .25, 0])
  tick(35)
  assert.equal(events('sunhit').length, 1)
  assert.equal(events('catch')[0].blocked, true)
  assert.equal(s.sunblade, null)
})
test('both modes require fresh presses after cooldown and clear active moves on reset', () => {
  for (const pilgrimage of [false, true]) {
    const play = createPlay({ code, night: () => ({ pilgrimage, trial: pilgrimage ? 'blade' : null }) })
    const s = play.state, doc = resolve(file, 'warden')
    const events = type => s.events.filter(e => e.type === type)
    const tick = (n = 1, input = {}) => {
      for (let i = 0; i < n; i++) play.step(1 / 60, { aim: 0, x: 0, y: 0, ...input }, doc)
    }
    const first = { cast: true, special: true }
    tick(8, first); tick(); tick(270, first)
    assert.equal(events('sunblade').length, 1)
    assert.equal(events('gravebind').length, 1)
    assert.equal(s.sunWait, 0)
    assert.equal(s.bindWait, 0)
    tick(); tick(1, first)
    assert.ok(s.sunblade && s.gravebind)
    play.reset()
    assert.deepEqual([s.sunblade, s.gravebind, s.sunWait, s.bindWait], [null, null, 0, 0])
  }
})
test('both spells wait through held impact frames, and cannot leak into a new room', () => {
  const { s, play, tick, events } = match([[0, 8]])
  play.impact('slam', 'big', [0, 1, 2])
  tick(10); tick(2, { cast: true, special: true })
  assert.equal(s.gravebind, null)
  tick(50)
  assert.equal(events('sunblade').length, 1)
  assert.equal(events('gravebind').length, 1)
  for (const f of s.foes) f.out = true
  tick(110)
  assert.equal(s.offer, null)
  Object.assign(s, { x: s.reward.x, z: s.reward.z })
  assert.ok(play.collect())
  assert.equal(s.journey.prompt, 'route')
  const frozen = s.bindWait
  tick(30, { cast: true, special: true, slash: true, charge: true })
  assert.equal(s.bindWait, frozen)
  play.choose(0)
  assert.deepEqual([s.gravebind, s.sunblade, s.sunWait, s.bindWait, s.dashCut], [null, null, 0, 0, false])
})


test('the execute prompt waits until the strike button can finish a glowing foe', () => {
  const { s, tick, events } = match([[1.95, 3, { reel: 3 }]])
  tick(1, { charge: true })
  for (let i = 0; i < 15; i++) {
    tick()
    assert.equal(s.prey, null)
  }
  tick(5)
  assert.equal(s.prey, s.foes[0])
  tick(1, { slash: true })
  assert.equal(events('execute').length, 1)
  assert.equal(events('dashcut').length, 0)
})

test('the stick directs a throw, while aiming overrides a sideways strafe', () => {
  for (const hold of [true, false]) {
    const { tick, events } = match([[0, 4]])
    tick(1, { special: true, x: 1, hold })
    const { dx, dz } = events('sunblade')[0]
    assert.ok(hold ? dz < -.99 : dx > .99)
  }
})

test('a lethal wick ends a tired dash cut while more bodies are still in its arc', () => {
  const { s, tick, events } = match([[-2.1, 3.55, { kind: 'wick', hp: 1 }], [-3, .4], [0, 12]])
  s.dashed = s.clock
  s.health = 1
  s.grace = 0
  tick(1, { charge: true, slash: true })
  tick(30)
  assert.equal(s.clip, 'death')
  assert.equal(s.last, 'wick')
  assert.equal(s.dashCut, false)
  assert.equal(events('cutHit').length, 1)
  assert.equal(events('wounded').length, 1)
  tick(140)
  assert.equal(s.over, 'lost')
})

test('missing repeated finishers never drives a vowed target below its one-point minimum', () => {
  const { s, tick } = match([[0, 6, { kind: 'bearer', hp: 1, max: 85, vow: true, daze: 0 }]])
  const f = s.foes[0]
  for (let i = 0; i < 65; i++) {
    f.reel = .001
    tick()
    assert.ok(f.max >= 1 && f.max >= f.hp)
  }
  assert.equal(f.max, 1)
  assert.equal(f.hp, 1)
})

test('Solstice rewards a dash in flight once, retargets on catch and consumes a single cooldown', () => {
  for (const enabled of [true, false]) {
    const { s, tick, events } = match([[0, 8]])
    s.boons = ['bellfall', 'sundial', ...(enabled ? ['solstice'] : [])]
    s.dashes = 2
    tick(1, { special: true })
    tick(7)
    tick(1, { charge: true })
    tick(42, { aim: .64 })
    if (enabled) {
      assert.equal(s.sunblade?.echo, true)
      assert.ok(Math.abs(s.sunblade.dx + Math.sin(.64)) < .001)
      tick(1, { charge: true })
    }
    tick(70)
    assert.equal(events('sunblade').length, enabled ? 2 : 1)
    assert.deepEqual(events('fusion').map(e => e.id), enabled ? ['solstice'] : [])
    assert.equal(s.sunWait, 0)
    assert.equal(s.sunblade, null)
  }
})
test('Storm Cage discharges once per occupied circle, even with multiple captives', () => {
  const { s, tick, events } = match([[0, 3], [1, 3], [2, 3]])
  s.boons = ['stormglass', 'undertaker', 'stormcage']
  tick(1, { cast: true }); tick(135)
  assert.equal(events('gravebreak')[0].hits, 3)
  assert.deepEqual(events('stormglass').map(e => e.fusion), ['stormcage'])
  assert.deepEqual(events('fusion').map(e => e.id), ['stormcage'])
  assert.ok(s.foes.some(f => f.hp < 80 - grave.damage))
})
test('Cinder Choir only turns kills into swords with both prerequisites', () => {
  for (const source of ['fire', 'sunblade']) for (const paired of [false, true]) {
    const { s, tick, events } = match([[0, 2, { hp: 1 }], [2, 5]])
    s.boons = ['requiem', 'cinderchoir', ...(paired ? ['dawnfire'] : [])]
    if (source === 'fire') s.fires.push({ x: s.x, z: s.z - 2, r: 1, age: 0 })
    tick(1, { special: source === 'sunblade' }); tick(45)
    assert.equal(events('felled')[0].by, source)
    assert.deepEqual(events('requiem').map(e => e.fusion), paired ? ['cinderchoir'] : [])
    assert.deepEqual(events('fusion').map(e => e.id), paired ? ['cinderchoir'] : [])
    assert.equal(s.foes[1].hp, paired ? 74 : 80)
  }
})

test('Blood Moon gives a full warning before striking foes and the player at the corpse', () => {
  for (const moon of [true, false]) {
    const { s, tick, events } = match([[0, 1.65, { hp:1 }], [2.15, 2.4]])
    s.journey.deployment = { moon }
    tick(1, { special:true }); tick(29)
    assert.equal(s.rings.some(o => o.moon), moon)
    assert.equal(s.wounds, 0)
    assert.equal(s.foes[1].hp, 80)
    tick(84)
    assert.equal(s.wounds, Number(moon))
    assert.equal(s.foes[1].hp, moon ? 70 : 80)
    if (moon) assert.equal(s.last, 'moon')
    assert.equal(events('felled').length, 1)
    assert.ok(!s.rings.some(o => o.moon))
  }
})
test('Blood Moon execution removes the warning, refunds the dash and prevents the blast', () => {
  const { s, tick, events } = match([[0, 2.1, { hp:1 }], [2.3, 1.3, { reel:6 }]])
  s.journey.deployment = { moon: true }
  s.dashes = 0; s.ready = 10
  tick(1, { special:true }); tick(10)
  assert.ok(s.rings.some(o => o.moon))
  tick(1, { slash:true }); tick(138)
  assert.deepEqual(events('defuse').map(e => e.n), [1])
  assert.equal(s.dashes, 1)
  assert.equal(s.wounds, 0)
  assert.ok(!s.rings.some(o => o.moon))
})
test('Blood Moon chain reactions grant each new death an independent warning', () => {
  const { s, tick } = match([[0, 4, { hp:1 }], [2.8, 4, { hp: 3 }], [-5, 9]])
  s.journey.deployment = { moon: true }
  tick(1, { special:true }); tick(100)
  const second = s.rings.filter(o => o.moon)
  assert.ok(s.foes[1].out)
  assert.equal(second.length, 1)
  assert.ok(second[0].k > 0 && second[0].k < .42)
  tick(90)
  assert.ok(!s.rings.some(o => o.moon))
})

test('solid cover protects the suit and foes from a Blood Moon detonation', () => {
  const { s, tick } = match([[0, 2.9, { hp:1 }], [1.6, .1]])
  s.journey.deployment = { moon:true }
  tick(1, { special:true }); tick(20)
  assert.ok(s.rings.some(o => o.moon))
  s.arena.walls.push([0, s.z - 1.45, 5, .2, 0])
  tick(100)
  assert.equal(s.wounds, 0)
  assert.equal(s.foes[1].hp, 80)
  assert.ok(!s.rings.some(o => o.moon))
})

test('the Blood Moon countdown enables a timed dash to return a larger blast once', () => {
  const { s, tick, events } = match([[0, 1.9, { hp:1 }], [4.35, 1.9]])
  s.journey.deployment = { moon:true }
  tick(1, { special:true })
  for (let n=0; n<108 && !(s.moonWarning > 0 && s.moonWarning < .135); n++) tick()
  assert.ok(s.moonWarning > 0 && s.moonWarning < .135)
  tick(1, { charge:true }); tick(35)
  assert.equal(s.wounds, 0)
  assert.equal(s.dashes, 1)
  assert.equal(events('moonbreak').length, 1)
  assert.equal(s.moonWarning, null)
  assert.equal(s.foes[1].hp, 60)
})
