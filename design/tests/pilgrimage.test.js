import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPlay } from '../play.js'
import { resolve } from '../schema.js'
import { createPilgrimage, legacies, register, trials } from '../pilgrimage.js'
import { relics, fusions } from '../powers.js'
import { rooms } from '../rooms.js'
import { boons, rankOf, toNextRank } from '../run.js'
import { createDeeds, rulesOf } from '../campaign.js'

const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
const doc = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), 'warden')
const fullRegister = Object.keys(register)
const byId = Object.fromEntries([...relics, ...fusions, ...boons].map(b => [b.id, b]))
const night = (options = {}) => createPlay({ code, night: () => ({ seed: 12345, pilgrimage: true, ...options }) })
function tick(p, n = 1, input = {}) {
  for (let i = 0; i < n; i++) p.step(1 / 60, { x: 0, y: 0, aim: 0, ...input }, doc)
}

// The rules can be exercised at every fork without playing out thousands
// of duels. The tests below also drive the real simulation across thresholds.
function chapel(options = {}) {
  const s = { boons: [], laws: rulesOf(options), tale: {}, health: 61, full: 100, furnace: 0, rings: [], blasts: [], clip: 'idle', dashes: 1 }
  const log = []
  const tell = (type, data) => log.push({ type, ...data })
  const bring = (kind, point) => {
    const f = { ...point, kind, out: false, bare: false, wait: 2, hp: 15, reel: 0 }
    s.foes.push(f)
    return f
  }
  const game = createPilgrimage({ s, boons, options, seed: options.seed ?? 123, tell, bring,
    mend(n) { s.health += n }, stagger(f) { f.reel = 2 }, strikeBrand(o) { tell('smite', o) } })
  const go = n => {
    s.stage = n; s.foes = []; s.stageClock = 0
    s.goal = game.plan(n)
    game.form()
  }
  go(1)
  const choose = i => game.choose(i, go, o => tell('fate', o))
  const step = dt => { s.stageClock += dt; s.rings = []; return game.step(dt, s.foes.filter(f => !f.out)) }
  return { s, j: s.journey, game, log, go, step, choose }
}

test('the first choice freezes the whole fight, including held input and the clock', () => {
  const p = night(), s = p.state
  assert.deepEqual(s.offer.map(o => o.id), ['bellfall', 'requiem', 'stormglass'])
  const places = s.foes.map(f => [f.x, f.z])
  tick(p, 300, { fire: true, y: 1, charge: true, slash: true })
  assert.equal(s.clock, 0)
  assert.equal(s.shots, 0)
  assert.deepEqual(s.foes.map(f => [f.x, f.z]), places)
  assert.equal(p.choose(3), false)
  assert.ok(p.choose(0))
  assert.equal(p.choose(2), false)
  tick(p, 12)
  assert.deepEqual(s.boons, ['bellfall'])
  assert.ok(s.clock > 0)
})

test('both doors change district and job, pay only after a clear and never offer an impossible build', () => {
  const seen = new Set()
  for (let i = 0; i < 768; i++) {
    const { s, j, game, choose } = chapel({ seed: 73427 * i + 11, mods: i % 7 ? [] : ['coldiron'], watch: i % 2 + 1 })
    const check = id => {
      const b = byId[id]
      assert.ok(b && !s.boons.includes(id))
      if (!s.laws.gun) assert.ok(!['stormglass','piercing','blowback','fork','coldfront'].includes(id))
      if (b.needs) assert.ok(b.needs.every(k => s.boons.includes(k)))
      if (relics.includes(b) && !b.starter) assert.ok(j.loadout.some(r => r.starter && r.family === b.family))
      seen.add(id)
    }
    s.offer.forEach(o => check(o.id))
    choose(i % 3)
    for (let n = 1; n <= 6; n++) {
      const room = j.path.at(-1)
      assert.equal(s.stage, n)
      assert.equal(j.path.length, n)
      s.health = 50; s.furnace = .05
      game.cleared()
      assert.equal(j.cleared, n)
      if (room.boon) assert.ok(!s.boons.includes(room.boon), 'the room upgrade waits on the medallion')
      game.draw()
      if (room.boon) {
        assert.ok(s.boons.includes(room.boon))
        assert.equal(s.health, room.risk ? 50 : 70)
        assert.equal(s.furnace, room.risk ? 1 : .05)
      }
      if (n === 3 || n === 6) {
        assert.equal(j.prompt, 'reward')
        assert.equal(new Set(s.offer.map(o => o.id)).size, 3)
        s.offer.forEach(o => check(o.id))
        choose(i % 3)
      }
      if (n === 6) break
      assert.equal(j.prompt, 'route')
      const [a,b] = s.offer
      assert.equal(a.risk, false)
      assert.equal(b.risk, true)
      assert.notEqual(a.task, b.task)
      assert.notEqual(a.roomId, b.roomId)
      assert.notEqual(a.boon, b.boon)
      for (const o of [a,b]) {
        assert.notEqual(o.roomId, room.roomId)
        assert.notEqual(o.task, room.task)
        assert.equal(o.prize, byId[o.boon].name)
        check(o.boon)
      }
      choose((i >> (n - 1)) & 1)
      assert.equal(s.offer, null)
      assert.ok(!s.boons.includes(j.path.at(-1).boon))
    }
    assert.equal(j.path[6].roomId, 'altar')
    assert.equal(s.stage, 7)
    assert.equal(s.boons.length, 8)
    assert.equal(new Set(s.boons).size, s.boons.length)
    assert.equal(j.skipped.length, 5)
    assert.deepEqual([1,2,3].flatMap(phase => game.call(phase).slice(0, phase < 3 ? 2 : 1)), j.skipped)
  }
  assert.deepEqual([...seen].sort(), Object.keys(byId).sort())
})

test('hybrids are offered as soon as both parents have been earned', () => {
  for (const index of [0,1,2]) {
    const { s, game, choose } = chapel()
    choose(index); game.cleared(); game.draw()
    assert.ok(byId[s.offer[0].boon].starter)
    assert.equal(byId[s.offer[1].boon].family, s.boons.map(k => byId[k].family)[0])
    choose(0); game.cleared(); game.draw()
    assert.ok(byId[s.offer[1].boon].needs.every(k => s.boons.includes(k)))
  }
})

test('returning to the room after a loss keeps the door, loadout and price, without a new draft', () => {
  const p = night({ names: ['yard'], keepsake: 'yard' }), s = p.state
  p.choose(2)
  for (const f of s.foes) f.out = true
  tick(p, 100)
  assert.equal(s.offer, null)
  Object.assign(s, { x: s.reward.x, z: s.reward.z })
  assert.ok(p.collect())
  assert.equal(s.journey.prompt, 'route')
  const o = s.offer[1]
  Object.assign(s, { bolts: [{}], marks: [], fires: [{}], heat: .8, ready: 1 })
  p.choose(1)
  assert.equal(s.stage, 2)
  assert.equal(s.arena.roomId, o.roomId)
  assert.deepEqual([s.x, s.z], rooms[o.roomId].start)
  assert.deepEqual([s.bolts, s.fires, s.heat, s.ready], [[], [], 0, 0])
  const expected = s.foes.filter(f => !f.out).map(f => [f.kind, f.hp, f.x, f.z])
  Object.assign(s, { health: 0, clip: 'death', time: 0 })
  tick(p, 250)
  assert.equal(s.over, 'lost')
  assert.equal(p.retry(), true)
  assert.equal(s.offer, null)
  assert.equal(s.journey.prompt, null)
  assert.deepEqual(s.boons, ['secondwind','stormglass'])
  assert.equal(s.dashes, 2)
  assert.equal(s.furnace, .5)
  assert.equal(s.journey.path.at(-1), o)
  assert.equal(s.journey.skipped.length, 1)
  assert.deepEqual(s.foes.filter(f => !f.out).map(f => [f.kind, f.hp, f.x, f.z]), expected)
  assert.equal(p.retry(), false)
  tick(p, 12)
  assert.ok(s.stageClock > 0)
})


test('the seal trial supports both holding ground and dashing, and the campaign has a chained keeper', () => {
  for (const easy of [false, true]) {
    const { s, j, game, step, log, go } = chapel(easy ? { trial: 'dash' } : {})
    if (!easy) go(2)
    const keeper = s.foes.find(f => f.bound)
    assert.equal(!!keeper, !easy)
    assert.equal(game.left(), easy ? 2 : 3)
    const [a,b] = j.seals
    Object.assign(s, { x: a.x, z: a.z, clip: 'charge', time: .12, dashes: 0, ready: 1 })
    assert.equal(step(.03), false)
    assert.equal(a.progress, 1)
    assert.equal(s.dashes, easy ? 2 : 1)
    assert.equal(s.ready, 0)
    assert.ok(s.foes.every(f => !f.guard))
    Object.assign(s, { x: b.x, z: b.z, clip: 'idle' })
    assert.equal(step(.8), false)
    assert.ok(b.progress < 1)
    assert.equal(step(.8), easy)
    assert.equal(log.find(e => e.type === 'seals').dashed, false)
    if (keeper) {
      assert.ok(keeper.mark && !keeper.bound)
      assert.equal(game.left(), 1)
      keeper.out = true
      assert.ok(step(.01))
    }
  }
})

test('two broken shields release the giant and the pack turns when the mother is hurt', () => {
  const { s, go, step, game } = chapel()
  go(5)
  const giant = s.foes.find(f => f.bound), guards = s.foes.filter(f => f.mark)
  assert.equal(guards.length, 2)
  guards[0].out = true
  assert.equal(step(.01), false)
  assert.equal(giant.bound, true)
  guards[1].bare = true
  assert.equal(step(.01), false)
  assert.equal(game.left(), 1)
  assert.ok(!giant.bound && giant.mark)
  giant.out = true
  assert.ok(step(.01))
  const hunt = chapel({ legacy: 'refuge' })
  hunt.choose(1)
  const mother = hunt.s.foes.find(f => f.mother)
  assert.equal(hunt.s.foes.filter(f => f.guard).length, 2)
  mother.hp *= .5
  hunt.step(.01)
  assert.ok(hunt.s.foes.every(f => !f.guard))
  mother.out = true
  assert.ok(hunt.step(.01))
})

test('a mark stays in place when baited, can be interrupted, and the last singer relocates', () => {
  const { s, j, go, step, log } = chapel()
  go(4); s.stageClock = 2.8
  // At a normal frame rate the warning is visible for more than a second.
  const count = () => log.filter(e => e.type === 'smite').length
  step(.1)
  const old = s.x
  assert.equal(j.brand.x, old)
  s.x += 3
  step(1.1)
  assert.equal(j.brand.x, old)
  step(.5)
  assert.equal(log.filter(e => e.type === 'smite').at(-1).x, old)
  const singers = s.foes.filter(f => f.mark)
  s.stageClock += 4
  step(.1)
  const hits = count()
  for (const f of singers) f.reel = 3
  step(.1)
  assert.equal(j.brand, null)
  assert.equal(count(), hits)
  const spot = singers[1].spot
  singers[0].out = true
  assert.equal(step(.1), false)
  assert.notDeepEqual(singers[1].spot, spot)
  assert.equal(s.tale.duet, false)
  singers[1].out = true
  assert.ok(step(.1))
})

test('only a full register offers a choice at dawn, and the choice changes the next opening', () => {
  assert.equal(chapel({ names: ['yard', 'yard', 'bad'] }).game.fate(), false)
  for (const [i, legacy] of legacies.entries()) {
    const { s, j, game, choose, log } = chapel({ names: fullRegister })
    choose(1)
    game.cleared()
    assert.ok(!log.some(e => e.type === 'found'))
    assert.ok(game.fate())
    assert.equal(j.prompt, 'fate')
    assert.equal(s.offer[i].id, legacy.id)
    choose(i)
    assert.equal(j.fate, legacy.id)
    assert.equal(log.at(-1).type, 'fate')
    const next = night({ names: fullRegister, legacy: j.fate, keepsake: 'yard' }).state
    assert.equal(next.journey.path[0].task, legacy.task)
    assert.equal(next.arena.roomId, legacy.roomId)
    assert.equal(next.furnace, 1)
    assert.equal(next.dashes, 2)
    assert.deepEqual(next.boons, ['secondwind'])
  }
})

test('shared nights draw from the seed and trials cannot change the campaign', () => {
  const meta = { legacy: 'refuge', keepsake: 'court', names: fullRegister }
  const a = chapel({ ...meta, dated: true }), b = chapel({ dated: true })
  for (const { s, game, choose } of [a,b]) {
    assert.deepEqual(s.boons, [])
    choose(2); game.cleared(); game.draw()
    assert.equal(s.journey.path[0].roomId, 'yard')
  }
  assert.deepEqual(a.s.offer.map(o => [o.id, o.task, o.boon]), b.s.offer.map(o => [o.id, o.task, o.boon]))
  for (const [trial, data] of Object.entries(trials)) {
    const { s, game, log } = chapel({ ...meta, trial })
    assert.deepEqual(s.boons, data.kit)
    assert.equal(s.journey.path[0].roomId, data.roomId)
    game.cleared()
    assert.equal(game.fate(), false)
    assert.deepEqual(s.journey.names, [])
    assert.ok(!log.some(e => e.type === 'found'))
  }
  const iron = night({ ...meta, mods: ['coldiron'] }).state
  assert.deepEqual(iron.boons, [])
  assert.deepEqual(iron.offer.map(o => o.id), ['bellfall','requiem','backdraft'])
})

test('class goals can be met inside rooms and fast clean runs have their own rank scale', () => {
  const w = createDeeds('warden', { pilgrimage: true })
  w.hear('seals', { dashed: true })
  assert.ok(w.list.find(d => d.id === 'standfast').done)
  const s = createDeeds('sexton', { pilgrimage: true })
  s.hear('vesper', {}); s.hear('crash', { id: 'pillarEast' })
  s.hear('vesper', {}); s.hear('crash', { id: 'pillarChoirEast' })
  assert.equal(s.list.find(d => d.id === 'quarry').done, false)
  s.hear('crash', { id: 'pillarChoirWest' })
  assert.ok(s.list.find(d => d.id === 'quarry').done)
  const result = { clock: 100, wounds: 2, executions: 8, parries: 6, journey: {} }
  assert.equal(rankOf(result), 'S')
  assert.equal(rankOf({ ...result, retries: 1 }), 'A')
  assert.match(toNextRank({ ...result, retries: 1 }), /an S/)
})


test('the Prior calls skipped enemies and rescued people offer one counter per phase', () => {
  const { s, j, game, go, log } = chapel({ names: fullRegister })
  go(7)
  const f = s.boss = { kind: 'prior', x: 0, z: -23, phase: 1 }
  s.foes.push(f)
  j.skipped.push('cantor','wick','warder','vastling','bearer')
  assert.deepEqual(game.call(1).slice(0, 2), ['cantor','wick'])
  assert.equal(j.seals[0].name, register.yard.name)
  const { x,z } = j.seals[0]
  Object.assign(s, { x, z, dashes: 0, clip: 'charge', time: .08 })
  game.answer(.01)
  assert.ok(f.reel > 0)
  assert.equal(s.dashes, 1)
  assert.equal(j.seals.length, 0)
  game.answer(.1)
  assert.equal(log.filter(e => e.type === 'pound').length, 1)
  f.phase = 2
  game.call(2)
  assert.equal(j.seals[0].name, register.garden.name)
  assert.ok(j.seals[0].x * x < 0)
  f.phase = 3
  game.answer(.01)
  assert.equal(j.seals.length, 0)
})


test('a reroll replaces every prize once per night without changing geography, risk or opponents', () => {
  for (const at of [1,3,6]) {
    const { s, j, choose, game } = chapel({ mods: ['coldiron'], names: ['garden'], keepsake: 'garden' })
    assert.equal(game.redraw(), false)
    choose(0)
    for (let i = 1; i < at; i++) {
      game.cleared(); game.draw()
      if (j.prompt === 'reward') choose(0)
      choose(1)
    }
    game.cleared(); game.draw()
    const price = () => s.offer.map(o => o.boon ?? o.id)
    const rooms = () => s.offer.map(o => [o.roomId,o.task,o.risk,o.bonus])
    const before = price(), paths = rooms(), boons = [...s.boons]
    assert.ok(game.redraw())
    assert.deepEqual(paths, rooms())
    assert.deepEqual(s.boons, boons)
    assert.equal(s.offer.length, before.length)
    assert.equal(j.redraws, 0)
    assert.ok(price().every(id => !before.includes(id)))
    assert.equal(game.redraw(), false)
    choose(0)
    assert.equal(game.redraw(), false)
  }
})


test('a partial register leads to a missing district and its one-use landmark', () => {
  const visit = names => {
    const h = chapel({ names })
    h.choose(0)
    h.s.tale.phase = 'fight'
    return h
  }
  const garden = visit(['yard'])
  const { x,z } = rooms.garden.landmark
  assert.equal(garden.j.path[0].roomId, 'garden')
  garden.game.hear('felled', { x, z, by: 'quelled' })
  garden.game.hear('felled', { x: 0, z, by: 'blade' })
  assert.equal(garden.s.furnace, 0)
  garden.game.hear('felled', { x, z, by: 'blade' })
  garden.game.hear('felled', { x, z, by: 'blade' })
  assert.equal(garden.s.furnace, 1)
  assert.equal(garden.s.health, 81)
  assert.equal(garden.j.landmark, null)
  assert.equal(garden.log.filter(e => e.type === 'tombcrack').length, 1)
  const choir = visit(['yard','garden','court'])
  assert.equal(choir.j.path[0].roomId, 'choir')
  choir.game.hear('swing', {})
  assert.ok(choir.j.landmark)
  Object.assign(choir.s, { x: 0, z: -24.3 })
  choir.game.hear('dashcut', {})
  choir.game.hear('swing', {})
  assert.equal(choir.log.filter(e => e.type === 'toll').length, 1)
  assert.ok(choir.s.foes.every(f => f.reel > 0))
  assert.equal(choir.j.landmark, null)
  const court = visit(['yard','garden'])
  assert.equal(court.j.path[0].roomId, 'court')
  assert.equal(court.j.seals.length, 2)
})

test('the last target and its instruction retire before the doors appear in every trial', () => {
  for (const trial of Object.keys(trials)) {
    const p = night({ trial }), s = p.state
    const room = s.journey.path[0]
    for (const f of s.foes) f.out = true
    if (trial === 'dash') {
      // Killing the guard alone leaves both seals active.
      tick(p)
      assert.equal(s.goal.type, 'hold')
      for (const { x, z } of s.journey.seals) {
        Object.assign(s, { x, z })
        tick(p, 92)
      }
    } else tick(p, 5)
    assert.equal(s.tale.phase, 'rest')
    assert.equal(s.goal.type, 'clear')
    assert.equal(s.goal.line, room.done + '.')
    assert.equal(s.goal.progress, 1)
    assert.equal(s.journey.prompt, null)
    tick(p, 105)
    assert.equal(s.goal.type, 'reward')
    assert.equal(s.journey.prompt, null)
    Object.assign(s, { x: s.reward.x, z: s.reward.z })
    assert.ok(p.collect())
    assert.equal(s.journey.prompt, 'route')
    p.choose(0)
    assert.equal(s.goal.line, s.journey.path[1].line)
    assert.notEqual(s.goal.type, 'clear')
  }
})

test('the trial summary counts only the equipped power before the first clear', () => {
  for (const [trial, event] of [['dash','undertow'],['blade','swordhit'],['gun','stormglass']]) {
    const { game, j, s, log } = chapel({ trial })
    s.stageClock = 12.56
    game.hear('swing')
    game.hear(event)
    game.hear(event)
    game.cleared()
    game.hear(event)
    assert.equal(j.hits, 2)
    assert.match(j.echo, /12.6s/)
    assert.equal(log.filter(e => e.type === 'trialClear').length, 1)
  }
})


test('only a timed dodge in Vesper repairs armour, even if two bolts meet it together', () => {
  for (const suit of ['vesper','warden']) {
    const p = night(), s = p.state
    const plan = resolve(JSON.parse(readFileSync(new URL('../vigil.json', import.meta.url))), suit)
    const advance = input => p.step(1 / 60, { x: 0, y: 0, aim: 0, ...input }, plan)
    p.choose(1); advance()
    s.health = 40
    for (let i = 0; i < 2; i++) s.bolts.push({ x: s.x, y: 1.2, z: s.z - .1, vx: 0, vz: 7, hit: 4, life: .4 })
    advance({ charge: true })
    assert.equal(s.evades, 1)
    assert.equal(s.health, suit === 'vesper' ? 46 : 40)
    assert.ok(s.events.some(e => e.type === 'evaded'))
    for (let i = 0; i < 80; i++) advance()
    const hp = s.health
    advance({ charge: true })
    assert.equal(s.health, hp)
  }
})

test('campaign minsters advertise a spell pairing then offer its fusion before the next fork', () => {
  for (const [index, spell, fusion] of [[0, 'sundial', 'Solstice'], [1, 'dawnfire', 'Cinder Choir'], [2, 'undertaker', 'Storm Cage']]) {
    const { s, game, choose } = chapel({ deployment: { mode: 'minster', chapter: 2, threat: 2 } })
    choose(index)
    game.cleared(); game.draw()
    assert.ok(s.offer[0].prize)
    assert.match(s.offer[1].bonus, /supply on victory/)
    choose(1)
    game.cleared(); game.draw()
    assert.equal(s.offer[0].boon, spell)
    assert.equal(s.offer[0].unlock, fusion)
    choose(0)
    game.cleared(); game.draw()
    assert.equal(s.offer[0].name, fusion)
    assert.match(s.offer[0].combo, / \+ /)
    assert.ok(s.offer[0].needs.every(o => s.boons.includes(o)))
    choose(0)
    assert.ok(s.offer.every(o => !s.boons.includes(o.boon)))
  }
})

test('each campaign captain waits behind the harder sixth door or joins the Prior’s summons', () => {
  for (const [frontId, name, kind] of [['shoals','The Drowned Bell','bearer'], ['pines','Rimefang','vastling'], ['caldera','The Iron Widow','warder']]) {
    for (const hunt of [true, false]) {
      const { s, j, game, choose } = chapel({ deployment: { frontId, mode:'minster', threat:3, control:12 } })
      choose(1)
      while (s.stage < 5) {
        game.cleared(); game.draw()
        if (j.prompt === 'reward') choose(0)
        choose(0)
      }
      game.cleared(); game.draw()
      const card = s.offer[1]
      assert.equal(card.kind, 'Bounty')
      assert.ok(card.line.includes(name))
      assert.match(card.bonus, /\+8% on victory/)
      assert.equal(card.captain, kind)
      choose(Number(hunt))
      if (hunt) {
        const captain = s.foes.find(o => o.elite)
        assert.equal(captain.kind, kind)
        assert.ok(captain.mark && captain.vow)
        game.cleared()
        assert.equal(j.bounty, true)
        assert.equal(s.score, 900)
      } else {
        assert.equal(j.skipped.at(-1), kind)
        assert.ok(!j.bounty)
      }
    }
  }
})
