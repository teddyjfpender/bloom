import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { createPlay, strikeLabel } from '../play.js'
import { clear } from '../arena.js'
import { fronts, fieldRules, gunshipAt } from '../fronts.js'
import { initialWar, planOperation, operationReport, settleWar } from '../war.js'
import { survey, surveySize } from '../survey.js'
import { playtest } from '../../tools/expedition.mjs'

const wasm = path => new WebAssembly.Module(readFileSync(new URL(path, import.meta.url)))
const code = wasm('../../afterglow/studio/studio.wasm')
const doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden')
function deploy(id = 'shoals', state = initialWar(), ship = null) {
  const map = fronts[id], deployment = planOperation(state, id, 8723, 'field', ship)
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
  function collect() {
    assert.equal(s.offer, null)
    assert.ok(s.reward)
    visit(s.reward)
    if (!s.reward.ready) tick(90)
    assert.equal(s.offer, null)
    assert.ok(p.collect())
  }
  return { p, s, f, map, tick, visit, quiet, collect }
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

test('highlights in a completed report survive a fresh deployment without carrying into it', () => {
  const { p, s, tick } = deploy()
  p.choose(0)
  assert.ok(p.signal())
  tick(90)
  s.over = 'lost'
  const report = operationReport(s)
  assert.equal(report.feats.salvos, 1)
  assert.ok(report.feats.streak <= report.kills)
  p.reset()
  assert.deepEqual(s.feats, { streak: 0, counters: 0, salvos: 0, fusions: 0 })
  assert.equal(report.feats.salvos, 1)
})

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
  const { p, f, s, tick, visit, quiet, collect } = deploy('pines')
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
  collect()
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

test('leaving a field reward behind keeps the site, card, chart pin and second pickup independent', () => {
  const { p, f, s, visit, quiet, tick } = deploy()
  p.choose(0)
  const forge = f.sites.find(o => o.id === 'forge')
  const hunt = f.sites.find(o => o.id === 'hunt')
  function clearSite(site) {
    quiet(); visit(site); quiet(); tick(4)
    assert.equal(site.status, 'cleared')
    assert.equal(p.collect(), false)
    tick(170)
    assert.equal(s.offer, null)
    return s.rewards.find(o => o.siteId === site.id)
  }
  const smith = clearSite(forge)
  assert.equal(smith.prize.name, 'High Noon')
  const pack = clearSite(hunt)
  assert.equal(s.rewards.length, 2)
  assert.equal(s.journey.cleared, 2)
  assert.ok(p.pin(smith.id))
  assert.equal(f.waypoint, smith)
  assert.equal(p.collect(), false)
  visit(smith)
  assert.ok(p.collect())
  assert.equal(p.collect(), false)
  assert.equal(s.offer[0].id, 'sundial')
  assert.ok(p.choose(0))
  assert.equal(p.pin(smith.id), false)
  assert.ok(p.pin(pack.id))
  assert.equal(s.rewards.length, 1)
  visit(pack)
  assert.ok(p.collect())
  assert.equal(s.offer[0].id, pack.prize.id)
  assert.ok(s.offer.some(card => card.id === 'solstice'))
  p.choose(0)
  assert.deepEqual(s.rewards, [])
  assert.equal(s.reward, null)
  assert.equal(s.journey.cleared, 2)
})

test('a liberated site has one weapon impact while idle and yields immediately to movement', () => {
  for (const interrupt of [false, true]) {
    const { p, s, f, quiet, tick, visit } = deploy()
    p.choose(0)
    quiet(); visit(f.sites.find(o => o.id === 'hunt')); quiet()
    tick(14)
    assert.ok(s.victory && s.victory.age < .5)
    if (interrupt) {
      const z = s.z
      tick(12, { y: 1 })
      assert.ok(s.z < z)
      assert.equal(s.victory, null)
    }
    tick(135)
    assert.equal(s.events.filter(e => e.type === 'plant').length, interrupt ? 0 : 1)
    assert.equal(s.victory, null)
    assert.equal(s.offer, null)
    assert.equal(s.reward.ready, true)
    p.reset()
    assert.equal(s.reward, null)
    assert.equal(s.victory, null)
    assert.deepEqual(s.rewards, [])
  }
})

test('the victory plant waits through the idle frame between an execution and a buffered move', () => {
  for (const next of ['slash', 'cleave', 'charge', 'parry']) {
    const { p, s, f, quiet, tick, visit } = deploy()
    p.choose(0)
    quiet(); visit(f.sites.find(o => o.id === 'hunt')); quiet()
    // Hold for a cleave or tap late in the execution's follow-through.
    Object.assign(s, { clip: 'crush', time: s.beats.crush[1], takes: 1.25 })
    if (next === 'cleave') tick(18, { slash: true })
    else {
      tick(15)
      tick(1, { [next]: true })
    }
    for (let i = 0; s.clip === 'crush' && i < 15; i++) tick()
    assert.equal(s.clip, 'idle')
    assert.equal(s.victory, null, next)
    tick()
    assert.equal(s.clip, next)
    tick(190)
    assert.equal(s.events.filter(e => e.type === 'plant').length, 1, next)
    assert.equal(s.reward.ready, true)
    assert.equal(s.offer, null)
  }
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

test('the three raiding companies change the fight on the advertised front and can be disabled at source', () => {
  const first = turn => ({ ...initialWar(), turn, control: { pines: 37, caldera: 22, shoals: 63 } })
  for (const [turn, counter] of [[3,'hunt'], [4,'forge'], [5,'choir']]) {
    const { p, s, f, quiet, tick, visit, collect } = deploy('shoals', first(turn))
    assert.equal(f.deployment.raid.site, counter)
    p.choose(0)
    quiet()
    visit(f.sites[0])
    if (counter === 'hunt') assert.ok(s.foes.filter(a => !a.out && a.kind === 'vastling').length >= 3)
    if (counter === 'forge') assert.ok(s.foes.some(a => !a.out && a.kind === 'bearer' && a.elite))
    if (counter === 'choir') {
      quiet()
      tick(230)
      assert.equal(s.journey.brand.flanks.length, 2)
      assert.ok(s.rings.includes(s.journey.brand.flanks[0]))
    }
    quiet()
    visit(f.sites.find(a => a.id === counter))
    assert.equal(f.active.id, counter)
    quiet()
    tick(50)
    assert.equal(s.journey.cleared, 1)
    collect()
    p.choose(0)
    visit(f.sites[0])
    if (counter === 'hunt') assert.ok(!s.foes.some(a => !a.out && a.kind === 'vastling'))
    if (counter === 'forge') assert.ok(!s.foes.some(a => !a.out && a.kind === 'bearer'))
    if (counter === 'choir') {
      quiet()
      tick(230)
      assert.equal(s.journey.brand, null)
    }
  }
})

test('the captain is optional, uses the same clock and cannot pay twice or attach to a reused slot', () => {
  for (const id of Object.keys(fronts)) {
    const { p, s, f, map, quiet, tick, visit } = deploy(id)
    p.choose(0)
    quiet()
    for (const site of f.sites) site.status = 'cleared'
    s.journey.path.push(...f.sites)
    f.exit.open = true
    s.journey.cleared = 5
    visit(f.exit)
    const captain = s.foes.find(a => a.mark && !a.out)
    assert.equal(captain.kind, map.captain.kind)
    assert.equal(f.exit.captain.name, map.captain.name)
    assert.ok(f.exit.captain.reward > 0)
    assert.ok(captain.size > 1.2 && captain.hp > 45)
    const score = s.score
    captain.seed += 501
    tick(2)
    assert.equal(f.exit.bounty, true)
    assert.equal(s.score, score + 900)
    for (let i = 0; i < 560; i++) { quiet(); tick() }
    assert.equal(s.over, 'won')
    assert.equal(operationReport(s).bounty, true)
    assert.equal(s.score, score + 900)
  }
})

test('a dash cut can seize an existing opening, with the same armour and contact rules as Strike', () => {
  for (const trial of ['execute','armour','pier','side','late','plain','expired','out of reach']) {
    const { p, s, map, tick, quiet } = deploy()
    p.choose(1)
    quiet()
    const [x, z] = map.stones[0], lane = x + (trial === 'pier' ? 0 : 3.4)
    Object.assign(s, { x: lane, z: z + 2.2 })
    const foe = s.foes[0]
    Object.assign(foe, { kind: 'bearer', vow: true, mark: true, hp: trial === 'armour' ? 80 : 1,
      max: 80, out: false, idle: 0, rise: 0, bound: false, gripped: false, daze: 0, wait: 9,
      x: lane, z: z - (trial === 'out of reach' ? 6.5 : 1.9), vx: 0, vz: 0, reel: trial === 'late' ? 0 : 4 })
    assert.equal(strikeLabel(foe), trial === 'armour' ? 'Break armour' : 'Execute')
    tick(1, { charge: true, slash: trial !== 'plain', x: trial === 'side' ? 1 : 0 })
    if (trial === 'expired') foe.reel = 0
    tick(26)
    const taken = trial === 'execute' || trial === 'armour'
    assert.equal(s.victim === foe, taken, trial)
    assert.equal(s.events.filter(e => e.type === 'rushfinish').length, Number(taken), trial)
    assert.equal(s.executions, Number(taken), trial)
    if (taken) {
      assert.equal(s.dashCut, false)
      assert.equal(s.rushTarget, null)
      assert.equal(s.dashes, 0)
      tick(140)
      assert.equal(foe.out, trial === 'execute')
      if (!foe.out) assert.equal(foe.hp, 80 - 80 * .24)
    }
  }
})

test('a pier stops gunfire, targeting and a finishing lunge even when the foe is in reach', () => {
  for (const cover of [true, false]) {
    const { p, s, map, tick, quiet } = deploy()
    p.choose(0)
    quiet()
    const [x, z] = map.stones[0], lane = x + (cover ? 0 : 3.4)
    Object.assign(s, { x: lane, z: z + 2.2 })
    const foe = s.foes[0]
    Object.assign(foe, { kind: 'pilgrim', hp: 90, max: 90, out: false, idle: 0, rise: 0, daze: 40,
      x: lane, z: z - 1.9, vx: 0, vz: 0, reel: 15 })
    s.boons = ['reaper', 'piercing']
    tick(1)
    assert.equal(s.prey === foe, !cover)
    tick(24, { fire: true })
    assert.equal(foe.hp < 90, !cover)
    assert.equal(s.sight === foe, !cover)
  }
})

test('a waypoint across the lift stays selected and the player can deliberately switch back to extraction', () => {
  const { p, s, f, tick, visit, quiet } = deploy('shoals')
  p.choose(1)
  quiet()
  f.exit.open = true
  for (const place of f.sites.filter(a => ['hunt','relay','choir'].includes(a.id))) {
    place.status = 'cleared'
    s.journey.path.push(place)
  }
  s.journey.cleared = 3
  assert.ok(p.pin('convoy'))
  visit(f.exit)
  tick(12)
  assert.equal(f.exit.progress, 0)
  assert.equal(f.exit.hot, false)
  assert.equal(f.waypoint.id, 'convoy')
  assert.match(s.goal.line, /standby/)
  assert.ok(p.pin('exit'))
  tick(15)
  assert.ok(f.exit.progress > 0)
  const timer = f.exit.progress
  assert.ok(p.pin('cache-2'))
  tick(8)
  assert.equal(f.exit.progress, timer)
  assert.equal(f.waypoint.label, 'C')
  assert.ok(p.pin('exit'))
  tick()
  assert.ok(f.exit.progress > timer)
  assert.equal(s.events.filter(e => e.type === 'lift').length, 1)
})

test('the fleet order changes the suggested route after three sites', () => {
  for (const chapter of [1, 2, 3]) {
    const { p, s, f, tick, visit, quiet } = deploy('shoals', { ...initialWar(), chapter })
    p.choose(0)
    quiet()
    for (const place of f.sites.filter(a => ['hunt','relay','choir'].includes(a.id))) {
      place.status = 'cleared'
      s.journey.path.push(place)
    }
    s.journey.cleared = 3
    f.exit.open = true
    visit(f.sites[3])
    if (chapter === 1) assert.equal(f.waypoint.id, 'exit')
    if (chapter === 2) {
      assert.ok(f.waypoint.label)
      visit(f.waypoint)
      tick()
      assert.ok(f.caches.some(a => a.taken))
    }
    if (chapter === 3) {
      assert.ok(f.sites.includes(f.waypoint))
      assert.equal(s.goal.progress, .6)
      assert.ok(p.pin('exit'))
      tick()
      assert.equal(f.waypoint, f.exit)
    }
  }
})

test('each starter advertises a reachable spell pairing and clearing the named site delivers it', () => {
  for (const id of Object.keys(fronts)) {
    for (const [starter, kind, spell, combo] of [[0, 'forge', 'sundial', 'Solstice'], [1, 'forge', 'dawnfire', 'Cinder Choir'], [2, 'convoy', 'undertaker', 'Storm Cage']]) {
      const { s, p, f, tick, quiet, visit, collect } = deploy(id)
      const site = f.sites.find(o => o.kind === kind)
      assert.ok(s.offer[starter].combo.includes(site.name))
      p.choose(starter)
      assert.ok(f.sites.every(o => o.prize && !s.boons.includes(o.prize.id)))
      assert.equal(site.prize.id, spell)
      assert.equal(site.prize.unlock, combo)
      assert.ok(p.pin(site.id))
      p.signal(); tick(30)
      quiet(); visit(site); quiet(); tick(60); collect()
      assert.equal(s.offer[0].id, spell)
      assert.equal(s.offer[0].unlock, combo)
      p.choose(0)
      const next = f.sites.find(o => o.kind === 'hunt')
      const promised = next.prize.id
      quiet(); visit(next); quiet(); tick(60); collect()
      const draw = s.offer.map(b => b.id)
      assert.equal(draw[0], promised)
      assert.equal(new Set(draw).size, 3)
      assert.ok(s.offer.some(b => b.name === combo))
      assert.ok(p.redraw())
      assert.ok(s.offer.every(o => !draw.includes(o.id)))
    }
  }
})

test('an equipped ship modifies actual shell impacts. An empty Kestrel shot refunds nothing', () => {
  const state = { ...initialWar(), turn: 4, victories: 3, ships:{ shoals:1, caldera:1, pines:1 } }
  for (const ship of ['shoals','caldera','pines',null]) {
    const { s, p, f, quiet, tick } = deploy('shoals', state, ship)
    p.choose(1); quiet(); tick()
    s.dashes = 0; s.ready = 7
    assert.ok(p.signal())
    const shell = f.strikes[0]
    assert.deepEqual(shell.from, gunshipAt(s.clock))
    const target = s.foes[0]
    Object.assign(target, { x:shell.x, z:shell.z, hp:300, max:300, rise:0, daze:1.35, out:false, kind:'pilgrim', vx:0, vz:0 })
    tick(63)
    assert.ok(target.hp < 300)
    assert.equal(s.dashes, Number(ship === 'shoals'))
    assert.equal(s.fires.length, Number(ship === 'caldera'))
    assert.equal(target.daze > 1.4, ship === 'pines')
    assert.equal(s.events.filter(e => e.type === 'salvo').length, Number(!!ship))
    if (ship === 'shoals') {
      quiet(); s.dashes = 0; f.signals = 1
      assert.ok(p.signal())
      tick(63)
      assert.equal(s.dashes, 0)
    }
  }
})

test('dawn orders give extra supplies or one chance to survive a real lethal hit', () => {
  for (const dawn of ['road','refuge']) {
    const { s, p, f, tick, quiet } = deploy('caldera', { ...initialWar(), dawn })
    assert.equal(f.signals, dawn === 'road' ? 3 : 1)
    assert.equal(s.journey.redraws, dawn === 'road' ? 2 : 1)
    p.choose(1); quiet()
    const [x,z] = fronts.caldera.pools[0]
    Object.assign(s,{ x, z, health:1, grace:0, furnace:0, dashes:0 })
    tick()
    if (dawn === 'refuge') {
      assert.equal(s.health, Math.ceil(s.full*.35))
      assert.equal(s.furnace, 1)
      assert.equal(s.dashes, 1)
      assert.ok(s.grace > 1.9 && !f.sanctuary)
      assert.equal(s.events.filter(e => e.type === 'sanctuary').length, 1)
      s.grace = 0; s.health = 1
      tick(58)
    }
    assert.equal(s.clip,'death')
  }
})

test('only a full final crossing comes under fire and only a timely guard returns the round', () => {
  for (const trial of ['normal', 'short', 'deflect', 'late', 'early', 'leave', 'dodge']) {
    const w = { ...initialWar(), turn: 8, chapter: trial === 'normal' ? 2 : 3 }
    const { p, s, f, tick, quiet, visit } = deploy('shoals', w)
    p.choose(1)
    quiet()
    const sites = f.sites.slice(0, trial === 'short' ? 3 : 5)
    for (const site of sites) site.status = 'cleared'
    s.journey.path.push(...sites)
    s.journey.cleared = sites.length
    f.exit.open = true
    p.pin('exit')
    visit(f.exit)
    const run = (n, press = {}) => { for (let i = 0; i < n; i++) { quiet(); tick(1, press) } }
    run(65)
    if (trial === 'normal' || trial === 'short') {
      assert.equal(f.blockade, null)
      continue
    }
    const b = f.blockade
    assert.ok(b.shot)
    if (trial === 'leave') s.x += 8
    if (trial === 'early') run(1, { parry: true })
    for (let i = 0; i < 130 && b.shot.due - s.clock > .145; i++) run(1)
    assert.ok(b.shot)
    const armour = s.health
    run(1, { parry: trial === 'deflect', charge: trial === 'dodge' })
    run(20)
    assert.equal(b.shot, null)
    if (trial === 'deflect') {
      assert.ok(b.returning)
      assert.equal(s.parries, 1)
      assert.equal(s.health, armour)
      const points = s.score
      run(75)
      assert.ok(b.hitAt > 0)
      assert.equal(s.score, points + 1200)
      assert.equal(s.furnace, 1)
      run(520)
      assert.equal(b.fired, 1)
      assert.equal(s.events.filter(e => e.type === 'blockade').length, 1)
      assert.equal(s.over, 'won')
      assert.equal(operationReport(s).blockade, true)
      assert.equal(settleWar(w, operationReport(s)).last.blockade, true)
      p.reset()
      assert.equal(s.field.blockade, null)
    } else {
      assert.equal(b.returning, null)
      assert.equal(s.health < armour, trial === 'early' || trial === 'late', trial)
      if (trial === 'leave') {
        const held = f.exit.progress
        run(160)
        assert.equal(held, f.exit.progress)
        s.x = f.exit.x
      }
      run(530)
      assert.equal(b.fired, 2)
      assert.equal(s.over, 'won')
      assert.equal(operationReport(s).blockade, false)
    }
  }
})
