import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { createPlay } from '../play.js'
import { resolve } from '../schema.js'
import { createArmFx } from '../armfx.js'
import { createCinders } from '../cinders.js'
import { createRelicEffects, fusions, relics } from '../powers.js'

const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
const file = JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url)))
const still = { x: 0, y: 0, aim: 0 }

// Use an actual room and the regular attack timings. Freeze the formation
// until impact so the result measures the weapon, independent of AI tactics.
function fight(boons, line, suit = 'warden') {
  const p = createPlay({ code, night: () => ({ pilgrimage: true, trial: 'blade' }) })
  const s = p.state, doc = resolve(file, suit), log = []
  s.boons = boons
  if (boons.includes('secondwind')) s.dashes = 2
  for (const f of s.foes) {
    const row = line[f.i]
    if (!row) { f.out = true; continue }
    const [x, ahead, hp = 30, more] = row
    Object.assign(f, { kind: 'pilgrim', x: s.x + x, z: s.z - ahead, hp, max: hp, spent: true, wait: 99, daze: 99, mark: false, guard: null, ...more })
  }
  const tick = (n, input = {}) => {
    for (let i = 0; i < n; i++) {
      p.step(1 / 60, { ...still, ...input }, doc)
      log.push(...s.events.splice(0))
    }
  }
  const events = type => log.filter(e => e.type === type)
  const firstShot = () => { for (let i = 0; i < 120 && !events('shot').length; i++) tick(1, { fire: true }); assert.equal(events('shot').length, 1) }
  return { p, s, tick, events, firstShot }
}

test('each starter has two distinct evolutions and a short attack description', () => {
  assert.equal(new Set(relics.map(b => b.id)).size, relics.length)
  for (const family of ['dash', 'blade', 'gun']) {
    const list = relics.filter(b => b.family === family)
    assert.equal(list.filter(b => b.starter).length, 1)
    assert.equal(list.filter(b => !b.starter).length, 2)
    assert.ok(list.every(b => b.name && b.line.length < 70))
  }
})

test('Bellfall draws a flank into the rush, then a wider blast hits the same spot after the suit leaves', () => {
  const { s, tick, events } = fight(['bellfall', 'aftershock', 'secondwind'], [[2.4, 3.5], [0, 11]])
  tick(1, { charge: true, y: 1 })
  assert.equal(events('undertow').length, 1)
  assert.ok(s.foes[0].vx < 0)
  tick(28, { y: 1 })
  const [first] = events('bellfall')
  assert.equal(events('bellfall').length, 1)
  assert.ok(first.z < 18 && s.foes[0].hp < 30)
  tick(1, { charge: true, y: 1 })
  tick(40)
  const echo = events('bellfall').find(e => e.echo)
  assert.ok(echo.radius > first.radius)
  assert.deepEqual([echo.x, echo.z], [first.x, first.z])
  assert.ok(Math.abs(s.z - echo.z) > 1.2)
})

test('a Bellfall kill restores both Second Wind charges and the next dash is fresh', () => {
  const { s, tick, events } = fight(['bellfall', 'secondwind', 'bloodrush'], [[2.6, 3.3, 4], [0, 10]])
  tick(1, { charge: true, y: 1 }); tick(35)
  assert.ok(s.foes[0].out)
  assert.equal(events('bloodrush').length, 1)
  assert.deepEqual([s.dashes, s.ready], [2, 0])
  tick(1, { charge: true, y: 1 })
  assert.equal(s.stale, 0)
})

test('Battering Ram kills from a body collision also refund the dash', () => {
  const { s, tick, events } = fight(['bellfall', 'ram', 'bloodrush'], [[0, 2, 30], [0, 4.2, 30]])
  tick(1, { charge: true, y: 1 }); tick(35)
  assert.ok(events('felled').some(e => e.by === 'stone'))
  assert.equal(events('bloodrush').length, 1)
  assert.equal(s.ready, 0)
})

test('a blade kill sends a sword, Choir launches another from its victim and Knell overrides execution spacing', () => {
  const { s, tick, events } = fight(['requiem', 'choir', 'knell'], [[0, 1.9, 1], [0, 5.4, 5], [0, 8.6, 15], [2, 11]])
  s.killed = s.clock
  tick(1, { slash: true }); tick(110)
  const swords = events('requiem')
  assert.deepEqual(swords.map(e => e.target), [1, 2])
  assert.equal(swords[1].z, swords[0].to.z)
  assert.ok(s.foes[1].out && s.foes[2].reel > 0)
  assert.ok(events('staggered').some(e => e.why === 'knell'))
  assert.equal(events('felled').filter(e => e.by === 'requiem').length, 1)
})

test('an execution fans three swords out to different targets, preserving a hand-only kill', () => {
  const { s, tick, events } = fight(['requiem'], [[0, 2, 1, { reel: 2 }], [-2, 6], [0, 7, 2, { vow: true }], [2, 6]])
  tick(1, { slash: true }); tick(180)
  const swords = events('requiem')
  assert.equal(swords.length, 3)
  assert.equal(new Set(swords.map(e => e.target)).size, 3)
  assert.equal(events('swordhit').length, 3)
  assert.ok(!s.foes[2].out && s.foes[2].hp === 1 && s.foes[2].reel > 0)
})

test('piercing a line still pays out just one split bolt and two jumps, never to the same body', () => {
  const { firstShot, tick, events } = fight(['stormglass', 'fork', 'piercing'], [[-.4, 5], [-.4, 7], [2, 6], [2, 8], [-2, 8], [3, 10]])
  firstShot(); tick(20)
  assert.equal(events('struck').filter(e => e.by === 'shot').length, 2)
  const bolts = events('stormglass')
  assert.equal(bolts.length, 4)
  assert.deepEqual(bolts.map(o => o.sky), [true, false, false, false])
  assert.equal(bolts.filter(e => e.jump).length, 2)
  assert.equal(new Set(bolts.map(e => e.to.x + ',' + e.to.z)).size, 4)
})

test('Cold Front vents a hot gun and interrupts nearby attacks when lightning kills', () => {
  const { s, firstShot, tick, events } = fight(['stormglass', 'coldfront'], [[-.4, 5], [1.6, 5, .3], [2.8, 6, 12, { daze: 0 }]])
  s.heat = .72; firstShot(); tick(6)
  assert.ok(s.foes[1].out)
  assert.equal(events('coldfront').length, 1)
  assert.ok(s.foes[2].daze > .7)
  assert.equal(s.heat, 0)
  assert.equal(s.arms.heat, 0)
})

test('a mortar shell calls lightning once on detonation, not once per splash victim', () => {
  const { firstShot, tick, events } = fight(['stormglass'], [[-.4, 8], [1.1, 8], [2.8, 8]], 'sexton')
  firstShot()
  assert.equal(events('stormglass').length, 0)
  tick(140)
  assert.ok(events('struck').filter(e => e.by === 'shot').length >= 2)
  assert.equal(events('stormglass').length, 1)
})

test('pending relics stop at cover, skip protected bodies, and cannot hit a reused enemy slot or another room', () => {
  const foe = x => ({ x, z: 0, kind: 'pilgrim', size: 1, seed: 1, rise: 0 })
  const a = foe(0), b = foe(4), bound = { ...foe(1), bound: true }, held = { ...foe(-1), gripped: true }
  const s = { journey: {}, boons: ['requiem', 'stormglass'], foes: [a, b, bound, held], clock: 0 }
  const solid = { stones: [[2, 0]] }, log = []
  const effects = createRelicEffects({ s, solid, tell: type => log.push(type), hurt: () => assert.fail('delayed hit'), shove: () => assert.fail('delayed shove') })
  const advance = dt => { s.clock += dt; effects.step() }
  effects.swords(a); advance(.1)
  assert.deepEqual(log, [])
  solid.stones.length = 0
  effects.swords(a); advance(.1); b.seed++; advance(.5)
  assert.deepEqual(log, ['requiem'])
  effects.shot(a, 2); effects.reset(); advance(1)
  s.journey = null; effects.shot(a, 2); effects.swords(a); advance(1)
  assert.deepEqual(log, ['requiem'])
})

test('relic events draw through the weapon batch and all cards retire', () => {
  const doc = resolve(file, 'warden'), fx = createArmFx({ doc, code, map: { stones: [], hall: [20, -20, 20] } })
  const warden = { joints: { gun: new T.Group(), blade: new T.Group(), barrels: new T.Group() }, muzzle: new T.Group(), tip: new T.Group() }
  const frame = { px: 720, clock: 0, warden }, to = { x: 1, y: 1, z: 1 }
  for (const type of ['bellfall', 'requiem', 'stormglass', 'coldfront', 'bloodrush', 'undertow', 'swordhit']) {
    fx.hear([{ type, x: -1, y: 1.5, z: -1, radius: 3.2, life: .26, power: .6, to, caught: [to] }])
    fx.update(0, frame)
    assert.ok(fx.count.cards > 0, type)
    const batch = fx.root.children[0].geometry
    for (const attr of Object.values(batch.attributes)) assert.ok(attr.array.every(Number.isFinite), type)
    fx.update(2, frame)
    assert.equal(fx.count.cards, 0)
  }
  fx.dispose()
})

test('a cloud strike enters from high overhead and its horizontal fork still reaches the second body', () => {
  const doc = resolve(file, 'warden'), fx = createArmFx({ doc, code, map: { stones: [], hall: [20, -20, 20] } })
  const warden = { joints: { gun: new T.Group(), blade: new T.Group(), barrels: new T.Group() }, muzzle: new T.Group(), tip: new T.Group() }
  const from = { x: -1, y: 1.5, z: 0 }, to = { x: 3, y: 1.5, z: 0 }
  fx.hear([{ type: 'stormglass', ...from, sky: true, jump: false, power: .9, to }])
  fx.update(0, { px: 720, clock: 0, warden })
  const g = fx.root.children[0].geometry, { at, axis } = g.attributes
  const strokes = Array.from({ length: g.instanceCount }, (_, i) => ({ i, dy: axis.getY(i) }))
  const sky = strokes.filter(o => o.dy < -100)
  assert.equal(sky.length, 1)
  assert.equal(at.getY(sky[0].i) + sky[0].dy, from.y)
  assert.ok(strokes.some(({ i }) => at.getX(i) === from.x && axis.getX(i) === to.x - from.x))
  fx.dispose()
})

test('a gate removes lingering smoke, impact marks and broken paving before the next fight', () => {
  const fx = createCinders('#ff7733', code), at = { x: 0, y: 1, z: 0 }
  fx.hear([{ type: 'burst', ...at }, { type: 'charge', ...at }], at)
  fx.update(1 / 60, 1, 800)
  assert.ok(fx.root.children.some(o => o.visible) && fx.smoke.children[0].visible)
  fx.hear([{ type: 'vesper', roomId: 'crossing' }], at)
  fx.update(1 / 60, 1.02, 800)
  assert.ok(fx.root.children.every(o => !o.visible) && !fx.smoke.children[0].visible)
  fx.hear([{ type: 'struck', kind: 'pilgrim', by: 'stormglass', ...at }], at)
  fx.update(1 / 60, 1.04, 800)
  assert.equal(fx.root.children[0].geometry.instanceCount, 7)
  fx.dispose()
})

test('fusions cover each starter pair once and stay dormant if either starter is missing', () => {
  const starters = new Set(relics.filter(b => b.starter).map(b => b.id))
  assert.equal(fusions.length, 3)
  assert.equal(new Set(fusions.map(b => [...b.needs].sort().join())).size, 3)
  for (const fusion of fusions) {
    assert.equal(new Set(fusion.needs).size, 2)
    assert.ok(!fusion.starter && fusion.needs.every(id => starters.has(id)))
    assert.ok(!relics.some(b => b.id === fusion.id))
    for (const one of fusion.needs) {
      const { tick, events } = fight([fusion.id, one], [[0, 2, 1], [2.5, 3.8], [0, 8]])
      tick(1, { charge: true }); tick(70)
      assert.ok(!events('stormglass').some(e => e.fusion))
      assert.ok(!events('requiem').some(e => e.fusion))
      const gun = fight([fusion.id, one], [[-.4, 5, .5], [2, 6]])
      gun.firstShot(); gun.tick(40)
      assert.ok(!gun.events('requiem').some(e => e.fusion))
    }
  }
})

test('Procession seeks the farthest enemies over both shoulders, only on a dash blast that lands', () => {
  const boons = ['bellfall', 'requiem', 'procession', 'aftershock']
  const { tick, events } = fight(boons, [[2.4, 3.3], [0, 8], [2, 10], [-1, 11]])
  tick(1, { charge: true }); tick(90)
  const swords = events('requiem')
  assert.deepEqual(swords.map(e => e.target), [3, 2])
  assert.ok(swords.every(e => e.fusion === 'procession'))
  assert.ok(Math.abs(swords[0].x - swords[1].x) > 1)
  assert.ok(events('bellfall').some(e => e.echo))
  const miss = fight(boons, [[0, 10], [1, 11]])
  miss.tick(1, { charge: true }); miss.tick(90)
  assert.equal(miss.events('requiem').length, 0)
})

test('Thunderclap sparks once even when the dash rams several enemies', () => {
  const { tick, events } = fight(['bellfall', 'stormglass', 'thunderclap'], [[-.62, 1.8], [.9, 3.8], [0, 7]])
  tick(1, { charge: true }); tick(60)
  assert.ok(events('rammed').length >= 2)
  assert.deepEqual(events('stormglass').map(e => e.fusion), ['thunderclap'])
})

test('Last Word turns a gun kill and an arc kill into swords, then Choir continues without restarting lightning', () => {
  const { firstShot, tick, events } = fight(['requiem', 'stormglass', 'lastword', 'choir'], [[-.4, 5, .5], [1.5, 5, .3], [-2, 8, 5], [2, 8, 5], [-1, 10], [1, 10]])
  firstShot(); tick(110)
  const swords = events('requiem')
  assert.equal(swords.filter(e => e.fusion === 'lastword').length, 2)
  assert.equal(swords.length, 4)
  assert.equal(events('stormglass').length, 1)
  assert.deepEqual(events('felled').map(e => e.by), ['shot', 'stormglass', 'requiem', 'requiem'])
})

test('all three fusions can follow one well-aimed dash without an unbounded damage loop', () => {
  const boons = [...relics.filter(b => b.starter), ...fusions].map(b => b.id)
  const { tick, events } = fight(boons, [[-.55, 1.85, 45], [.9, 3.9, 3], [2.6, 7.9], [1, 9], [-1, 10]])
  tick(1, { charge: true }); tick(120)
  assert.deepEqual(events('stormglass').map(e => e.fusion), ['thunderclap'])
  assert.deepEqual(events('requiem').map(e => e.fusion), ['lastword', 'procession', 'procession'])
  assert.deepEqual(events('fusion').map(e => e.id), ['thunderclap', 'lastword', 'procession'])
  assert.equal(events('swordhit').length, 3)
})

test('Forked Lightning focuses the discharge when no other target can be reached', () => {
  function single(ids) {
    const { s, firstShot, tick, events } = fight(ids, [[-.4, 5, 50]])
    firstShot()
    tick(7)
    assert.equal(events('stormglass').length, 1)
    const [bolt] = events('stormglass')
    assert.ok(bolt.sky && bolt.y - bolt.to.y >= 100)
    return s.foes[0].hp
  }
  assert.ok(single(['stormglass','fork']) < single(['stormglass']))
})
