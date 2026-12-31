import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { createPlay } from '../play.js'
import { clear } from '../arena.js'
import { fronts, fieldRules } from '../fronts.js'
import { initialWar, planOperation, operationReport, settleWar } from '../war.js'
import { survey, surveySize } from '../survey.js'
import { playtest } from '../../tools/expedition.mjs'

const wasm = path => new WebAssembly.Module(readFileSync(new URL(path, import.meta.url)))
const code = wasm('../../afterglow/studio/studio.wasm')
const doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden')
function deploy(id = 'shoals', state = initialWar()) {
  const map = fronts[id], deployment = planOperation(state, id, 8723)
  const p = createPlay({ code, map, night: () => ({ deployment, class: 'warden' }) })
  const s = p.state, f = s.field
  function tick(count = 1, input = {}) {
    for (let i = 0; i < count; i++) p.step(1/60, { x: 0, y: 0, aim: 0, ...input }, doc)
  }
  function visit(point) {
    Object.assign(s, { x: point.x, z: point.z, vx: 0, vz: 0 })
    tick()
  }
  function quiet() {
    for (const a of s.foes) Object.assign(a, { out: true, idle: 6 })
  }
  return { p, s, f, map, tick, visit, quiet }
}

test('the Bloodshot survey packs distinct, directional soft shadows on each field', () => {
  const module = wasm('../survey/survey.wasm')
  for (const map of Object.values(fronts)) {
    const light = { x: .72, z: .63 }
    const data = survey(module, map, light)
    assert.equal(data.length, surveySize ** 2)
    assert.deepEqual(data, survey(module, map, light))
    assert.notDeepEqual(data, survey(module, map, { x: -.72, z: -.63 }))
    const cell = n => Math.floor((n / 172 + .5) * surveySize)
    for (const [x,z] of [...map.stones, ...map.walls]) assert.ok(data[cell(z) * surveySize + cell(x)] < 158)
    assert.ok(data[cell(map.start[1]) * surveySize + cell(map.start[0])] > 236)
  }
})

for (const id of Object.keys(fronts)) {
  test(id + ' keeps the opening patrol in free space and the player in front of the first solid', () => {
    const { s, f, map, p, tick, quiet } = deploy(id)
    assert.equal(p.signal(), false)
    assert.equal(p.cycle(1), false)
    assert.equal(s.offer.length, 3)
    assert.equal(p.choose(0), true)
    const sentries = () => s.foes.filter(a => !a.out).map(a => [a.x, a.z, a.seed])
    const patrol = sentries()
    assert.equal(patrol.length, 3)
    for (const [x,z] of patrol) {
      assert.ok(Math.hypot(s.x - x, s.z - z) >= 6)
      assert.ok(clear(map, x, z, x, z, 1.5))
    }
    assert.equal(p.pin('exit'), false)
    assert.equal(p.pin(f.caches[0].id), true)
    assert.equal(f.waypoint, f.caches[0])
    assert.equal(p.cycle(-1), true)
    quiet()
    tick(47, { y: 1, sprint: true })
    assert.equal(f.active, f.sites[0])
    assert.equal(p.cycle(1), false)
    assert.equal(p.pin(f.caches[1].id), false)
    quiet()
    const [x,z] = map.stones.at(-1)
    Object.assign(s, { x, z: z + 4 })
    tick(50, { y: 1 })
    assert.ok(s.z >= z + 1.5, 'held outside the stone by the Blood solver')
    assert.equal(f.active, null)
    assert.ok(s.events.some(e => e.type === 'withdrew'))
    p.reset()
    assert.equal(p.state.field.sites[0].status, 'open')
    p.choose(0)
    assert.deepEqual(sentries(), patrol)
  })
}

test('supply recovery is once per cache, and Broadside consumes one signal for three shells', () => {
  const { p, f, s, visit, tick, quiet } = deploy()
  p.choose(0)
  quiet()
  tick()
  s.health = 30
  visit(f.caches[0])
  assert.ok(f.caches[0].taken)
  assert.equal(f.signals, 2)
  assert.ok(s.health > 48 && s.furnace > .39)
  tick(20)
  assert.equal(f.signals, 2)
  assert.equal(p.pin(f.caches[0].id), false)
  s.boons.push('broadside')
  assert.ok(p.signal())
  assert.equal(f.signals, 1)
  assert.equal(p.signal(), false)
  assert.equal(f.strikes.length, 3)
  for (const shell of f.strikes) assert.ok(clear(fronts.shoals, s.x, s.z, shell.x, shell.z))
  tick(95)
  assert.equal(f.strikes.length, 0)
  assert.equal(s.events.filter(e => e.type === 'blast').length, 3)
})

test('the convoy bonus changes subsequent sites and rerolls replace the whole offer', () => {
  const { p, f, s, tick, visit, quiet } = deploy('pines')
  p.choose(1)
  tick()
  quiet()
  s.health = 45
  const [convoy, choir] = f.sites
  visit(convoy)
  const guards = s.foes.filter(a => !a.out && a.mark)
  assert.equal(guards.length, 2)
  guards[0].bare = true
  tick()
  assert.equal(f.active, convoy)
  guards[1].bare = true
  tick()
  assert.equal(f.active, null)
  assert.equal(s.journey.redraws, 2)
  assert.ok(s.health > 60)
  const before = s.health
  quiet()
  tick(52)
  const hand = s.offer.map(c => c.id)
  assert.ok(p.redraw())
  assert.ok(s.offer.every(card => !hand.includes(card.id)))
  assert.ok(p.redraw())
  assert.equal(p.redraw(), false)
  p.choose(0)
  visit(choir)
  quiet()
  tick()
  assert.ok(s.health > before + 10)
  assert.equal(s.journey.cleared, 2)
  assert.equal(f.exit.open, false)
})

test('a retreat keeps the original extraction clock while another site is active', () => {
  const { p, s, f, visit, tick, quiet } = deploy()
  p.choose(1)
  quiet()
  f.exit.open = true
  s.journey.cleared = 3
  visit(f.exit)
  tick(20)
  const first = f.exit.reinforcement, progress = f.exit.progress
  quiet()
  visit(f.sites[2])
  assert.ok(f.active)
  assert.equal(f.exit.progress, progress)
  quiet()
  visit(f.exit)
  assert.ok(f.exit.reinforcement < first)
  assert.equal(s.events.filter(e => e.type === 'lift').length, 1)
  assert.throws(() => operationReport(s))
  for (let i = 0; i < fieldRules.hold * 60 + 10; i++) { quiet(); tick() }
  assert.equal(s.over, 'won')
})

test('terrain makes a material difference to gun heat, movement and incoming damage', () => {
  for (const id of Object.keys(fronts)) {
    const { p, s, f, map, tick, quiet } = deploy(id)
    p.choose(1)
    quiet()
    tick(85)
    const [x, z] = map.pools[0]
    Object.assign(s, { x, z, vx: 0, vz: 0 })
    s.arms.heat = s.heat = .95
    tick(47)
    assert.ok(f.terrain)
    if (id === 'pines') assert.ok(f.pace > 1 && f.grip < 1)
    if (id === 'shoals') assert.ok(s.heat < .41)
    if (id === 'caldera') assert.ok(s.health < s.full)
  }
})

test('a complete unassisted run can pay its receipt and send support into a minster', () => {
  const w = initialWar()
  const result = playtest({ seed: 389, sweep: true })
  assert.equal(result.result, 'won')
  assert.equal(result.sites, 5)
  assert.ok(result.firstStrike < 7)
  assert.ok(result.sun > 0 && result.casts > 0 && result.fire > 0)
  assert.ok(result.report.seconds - result.extraction.t >= 8)
  const next = settleWar(w, result.report)
  assert.equal(next.turn, 2)
  const contract = planOperation(next, 'pines', 912, 'minster')
  const p = createPlay({ code, night: () => ({ pilgrimage: true, class: 'warden', deployment: contract, seed: contract.seed }) })
  assert.ok(p.state.boons.includes('secondwind'))
  assert.equal(p.state.dashes, 2)
  assert.equal(p.state.journey.deployment, contract)
})
