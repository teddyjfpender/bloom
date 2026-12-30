import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptsMod, guns, EXTENDED, RAPID, BANDOLIER, modRows, modStation, reserveCapacity } from '../data/guns.js'
import { heightAt, spots } from '../data/map.js'
import { mods, modEffect, prices } from '../data/shop.js'
import { uses, alternatives, ways, useOf, createKnown, leverState, signLine, READY, SHORT, DARK, LACKS, OPEN, DONE, OFF } from '../data/uses.js'
import { createVitals, fittedBadge, offerOf } from '../loop/hud.js'
import { start } from './rig.js'
import { createLog } from '../loop/log.js'
import { createVoice } from '../loop/voice.js'
import { createBacking } from '../place/backing.js'
import { packs } from '../place/castings.js'
import { displayGun, mountGun, restsFor } from '../place/racks.js'
import { keyOf } from '../view/foundry.js'
import { unpack } from '../../design/casts.js'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const by = (r, u) => {
  const [x, z] = u.at
  for (const [dx, dz] of [[0, 0], [u.nx, u.nz], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) {
    const y = heightAt(x + dx, z + dz)
    if (!Number.isFinite(y)) continue
    Object.assign(r.me, { x: x + dx, y, z: z + dz, vx: 0, vy: 0, vz: 0 })
    r.face(u.x, u.z)
    r.tick()
    if (useOf(r.s) === u) return
  }
  assert.fail('No matching prompt at ' + u.key + ', got ' + r.me.use_kind + '/' + r.me.use_id)
}
const make = money => {
  const r = start(3)
  r.world.phase_t = 100
  r.world.water = r.world.water_to = -2.4
  r.world.boards = 0
  r.me.salvage = money
  return r
}
test('each purchase, window and both faces of every door match the offer made by the watch', () => {
  assert.equal(new Set(uses.map(u => u.key)).size, uses.length)
  assert.equal(ways.length, 18)
  for (const s of spots) if ([3, 10, 12, 14, 20, 21, 22, 23, 24, 25, 26, 28].includes(s.kind)) assert.ok(uses.some(u => u.key === s.name), s.name)
  for (const u of uses) {
    if (u.kind === 50 || u.kind === 14) continue
    const r = make(0), { me, s, world } = r
    world.open = u.kind === 30 ? 0 : 511
    world.power = u.kind === 10 ? 0 : 1
    world.tank = 1
    me.parts = 63
    if (u.kind === 28) {
      s.arms[me.slot].id = 20
      r.run(30) // Finish drawing the weapon before offering a fitting.
    }
    by(r, u)
    const info = u.now(s)
    assert.equal(info.look, u.price ? SHORT : READY, u.key)
    assert.equal(me.use_cost, u.price, u.key)
    assert.equal(me.use_why, u.price ? 1 : 0, u.key)
    if (u.price) assert.equal(signLine(info), me.use_cost + ' SHORT', u.key)
    me.salvage = u.price
    by(r, u)
    assert.equal(u.now(s).look, READY, u.key)
    assert.equal(me.use_why, 0, u.key)
    const [what, reason, cost] = offerOf(s)
    assert.ok(what && !what.includes('undefined') && !reason, u.key)
    assert.equal(cost, me.use_cost, u.key)
    if (u.kind === 30) assert.equal(what, 'Open ' + u.name)
  }
})
test('the yard gunsmith and the log follow the gun in hand, with power and gates off', () => {
  const r = make(2000), { s, me, world } = r
  const root = {}, log = createLog(root)
  const gun = uses.find(u => u.key === 'gun picket')
  const [mag, rate] = uses.filter(u => u.kind === 28)
  assert.deepEqual([gun.price, mag.price, rate.price], [750, 500, 750])
  assert.deepEqual([mag.id, rate.id], [EXTENDED, RAPID])
  log.open(s)
  assert.match(root.innerHTML, /Extended mags 500/)
  assert.match(root.innerHTML, /Rapid fire 750/)
  by(r, mag)
  assert.equal(me.use_why, 23)
  assert.equal(mag.now(s).look, LACKS)
  assert.equal(offerOf(s)[3], guns[1].name)
  by(r, gun)
  r.run(45, ['use'])
  r.tick()
  const arm = s.arms[me.slot]
  assert.equal(arm.id, 20)
  assert.equal(modEffect(arm, EXTENDED), '30 → 45 rounds')
  assert.match(modEffect(arm, RAPID), /25%.*chain bursts/)
  for (const bench of [mag, rate]) {
    by(r, bench)
    assert.equal(bench.now(s).look, READY)
    assert.deepEqual(offerOf(s), [bench.name, null, bench.price, 'Picket'])
    const paid = r.run(30, ['use']).filter(e => e.tag === 99)
    assert.equal(paid.length, 1)
    assert.equal(paid[0].kind, bench.id)
    r.tick()
    assert.equal(bench.now(s).look, DONE)
    assert.equal(offerOf(s)[1], 'Fitted')
  }
  assert.equal(me.salvage, 0)
  assert.equal(world.power | world.open, 0)
  log.open(s, { use: 'R1' })
  assert.match(root.innerHTML, /Extended mags ✓/)
  assert.match(root.innerHTML, /Rapid fire ✓/)
  log.turn(2)
  assert.match(root.innerHTML, /45 \/ 45 loaded/)
  assert.match(root.innerHTML, /✓ Rapid fire/)
  assert.match(root.innerHTML, /<kbd>R1<\/kbd>/)
  r.tick(['swap'])
  r.run(30)
  assert.equal(s.arms[me.slot].id, 1)
  assert.equal(mag.now(s).look, LACKS)
  assert.equal(rate.now(s).look, SHORT)
  assert.deepEqual(offerOf(s), [rate.name, '750 short', 750, guns[1].name])
})
test('each upgrade plate matches the rules on every base gun and refit', () => {
  const r = make(2000)
  for (const u of uses.filter(u => u.kind === 28)) for (const [id, g] of guns.entries()) {
    if (!g?.name) continue
    for (const refit of [0, 1]) {
      Object.assign(r.s.arms[r.me.slot], { id, refit, mods: 0 })
      by(r, u)
      assert.equal(r.me.use_why, acceptsMod(id, u.id) ? 0 : 23, u.key + ' ' + g.name)
      assert.equal(u.now(r.s).look, r.me.use_why ? LACKS : READY)
    }
  }
})
test('cycling keeps the prompt, plate and log on the same station and fitting', () => {
  const r = make(10000), { me, s } = r, arm = s.arms[me.slot]
  const root = {}, log = createLog(root)
  arm.id = 20
  r.run(30)
  for (const u of uses.filter(u => u.kind === 28)) {
    by(r, u)
    const row = modRows[u.id - 1]
    for (const bit of row) {
      assert.equal(modStation(bit), u.id)
      assert.equal(me.use_id, bit)
      assert.equal(useOf(s), u)
      assert.deepEqual(u.now(s), { mod: bit, look: READY, price: prices.mod[bit] })
      assert.deepEqual(offerOf(s), [mods[bit].name, null, prices.mod[bit], 'Picket'])
      assert.ok(modEffect(arm, bit))
      arm.mods |= bit
      assert.equal(u.now(s).look, DONE)
      assert.equal(offerOf(s)[1], 'Fitted')
      r.tick(['change'])
      r.tick()
    }
    assert.equal(me.use_id, row[0])
    r.tick(['change'])
    assert.equal(u.now(s).mod, row[1])
  }
  assert.equal(fittedBadge(EXTENDED | RAPID), 'MAG / FAST')
  assert.equal(fittedBadge(arm.mods), '10 FITTED')
  me.use_kind = 0
  for (const u of uses.filter(u => u.kind === 28)) assert.equal(u.now(s).mod, modRows[u.id - 1][1])
  log.open(s, { change: '→', use: 'R1' })
  log.turn(2)
  assert.match(root.innerHTML, /<kbd>→<\/kbd>Cycle/)
  for (const mod of Object.values(mods)) assert.ok(root.innerHTML.includes('✓ ' + mod.name))
})
test('health follows damage immediately, trails briefly and resets on recovery and max changes', () => {
  const vitals = createVitals()
  const hp = (hp, time = 1 / 60, steady = false) => vitals({ hp, hp_max: 100 }, time, steady)
  assert.equal(hp(100).value, 1)
  assert.equal(hp(99.8).note, '')
  assert.equal(hp(100).mode, '')
  assert.deepEqual(hp(66), { hp: 66, max: 100, value: .66, trail: 1, mode: 'hit', note: '−34' })
  assert.equal(hp(66, 1).trail, .66)
  assert.equal(hp(30).mode, 'critical')
  assert.equal(hp(30, 1).note, 'Low')
  assert.equal(hp(75).trail, .75)
  assert.equal(hp(45, 1 / 60, true).trail, .45)
  assert.equal(vitals({ hp: 0, hp_max: 100, down: 12 }, .01).mode, 'down')
  assert.deepEqual(vitals({ hp: 160, hp_max: 160 }, .01), { hp: 160, max: 160, value: 1, trail: 1, mode: '', note: '' })
})
test('the keeper only calls out a shortfall when short of salvage', () => {
  const r = make(0), voice = createVoice()
  const offer = value => voice.step({ dt: 1 / 60, state: r.s, me: r.me, foes: [], events: [{ tag: 85, kind: 28, value }] })
  offer(23)
  offer(6)
  assert.equal(voice.waiting, 0)
  offer(1)
  assert.equal(voice.waiting, 1)
})
test('refusals, cooldowns, repeat purchases and opened passages have distinct, current signs', () => {
  const r = make(5000), { s, world, me } = r, known = createKnown()
  const sign = name => uses.find(u => u.key === name)
  const trap = sign('trap glass'), rifle = sign('gun rifle'), bench = sign('bench capstan'), tattoo = sign('ink pig')
  assert.equal(trap.now(s).look, DARK)
  assert.equal(bench.now(s).look, LACKS)
  assert.equal(bench.now(s).word, 'WINCH DRUM')
  world.power = 1
  world.trap[0] = 2
  world.trap_t[0] = 6.2
  assert.equal(signLine(trap.now(s)), 'COOLING 7S')
  by(r, trap)
  assert.equal(offerOf(s)[1], 'cooling 7s')
  world.trap[0] = 0
  me.ink[0] = 7
  assert.equal(trap.now(s).price, prices.trap[0] / 2)
  s.arms[1].id = 2
  s.arms[1].reserve = guns[2].reserve
  assert.equal(rifle.now(s).look, DONE)
  s.arms[1].mods = BANDOLIER
  assert.equal(rifle.now(s).look, READY)
  s.arms[1].reserve = reserveCapacity(s.arms[1])
  assert.equal(rifle.now(s).look, DONE)
  s.arms[1].reserve = 0
  assert.equal(rifle.now(s).price, guns[2].price / 2)
  s.arms[1].refit = 1
  assert.equal(rifle.now(s).price, 4500)
  s.arms[1].id = 5
  me.lifelines = 1
  known.watch(s)
  s.arms[1].id = 0
  assert.equal(bench.now(s, known).price, 250)
  assert.equal(tattoo.now(s, known).price, tattoo.price * 3)
  world.phase = 1
  world.open = 1
  assert.equal(ways[0].now(s).look, DONE)
  assert.equal(leverState(s, ways[0], known).price, prices.bulkhead)
  world.shut = 1; world.shut_t = 8
  assert.equal(ways[0].now(s).look, OPEN)
  assert.equal(leverState(s, ways[0], known).look, OFF)
})
test('quest steps, the boat, haul choices and loose parts all have a physical anchor and a prompt', () => {
  const { s, world, me } = make(500)
  for (const u of uses.filter(u => u.kind === 50)) {
    Object.assign(me, { use_kind: 50, use_id: u.id, x: u.at[0], z: u.at[1] })
    assert.equal(useOf(s), u)
    assert.ok(offerOf(s)[0])
  }
  for (const id of [6, 7, 9, 10]) {
    me.use_id = id
    assert.ok(useOf(s) && offerOf(s)[0])
  }
  world.haul_a = 2
  for (const [id, slot, kind] of [[3, 84, 14], [11, 80, 13], [12, 87, 13], [13, 70, 13], [2, 88, 13]]) {
    Object.assign(s.things[slot], { on: 1, x: 0, z: 0, kind })
    Object.assign(me, { use_kind: slot === 88 ? 40 : 50, use_id: id, x: 0, z: .3 })
    assert.equal(useOf(s)?.slot, slot)
    assert.ok(offerOf(s)[0])
  }
})
test('the map marks both sides, exact fares and the temporary bulkhead timer', () => {
  const { s, world, me } = make(749), root = {}, log = createLog(root)
  log.open(s)
  assert.equal(root.innerHTML.match(/class="fare locked"/g)?.length, 9)
  me.salvage = 750
  log.open(s)
  assert.equal(root.innerHTML.match(/class="fare">750/g)?.length, 3)
  world.open = 1
  log.open(s)
  assert.equal(root.innerHTML.match(/class="fare">750/g)?.length, 2)
  world.shut = 1; world.shut_t = 5.4
  log.open(s)
  assert.match(root.innerHTML, /class="fare locked">6s/)
})

test('pending or missing packs retain visible walls and working door leaves, then leave no extra draws', () => {
  const backing = createBacking(), world = { open: 0, shut: 0 }
  backing.step(world)
  const walls = backing.root.children.find(o => o.isInstancedMesh), closed = walls.count
  assert.ok(closed > 100)
  world.open = 511
  backing.step(world)
  assert.equal(walls.count, closed - ways.length)
  world.shut = 1
  backing.step(world)
  assert.equal(walls.count, closed - ways.length + 2)
  for (const p of packs) if (p !== 'west') backing.ready(p)
  backing.step(world)
  assert.ok(backing.root.visible && walls.count > 0)
  backing.ready('west')
  backing.step(world)
  assert.equal(backing.root.visible, false)
})

test('every gun on sale has a three-dimensional casting that fits its lit rack', () => {
  const made = new Map(['hands', 'arms'].flatMap(pack => unpack(gunzipSync(readFileSync(new URL('../casts/' + pack + '.bin', import.meta.url)))).casts))
  for (const u of [...uses.filter(u => u.kind === 20), ...alternatives.values()]) {
    const mesh = displayGun(u.id, (...a) => made.get(keyOf(...a)))
    assert.ok(mesh?.index.count > 500, u.name)
    const extent = mesh.boundingBox.max
    assert.ok(extent.x <= .63 && extent.y <= .30 && extent.z > .005, u.name)
    for (const { x, y, front } of restsFor(mesh)) {
      assert.ok(Math.abs(x) < extent.x && Math.abs(y) <= extent.y && Math.abs(front) <= extent.z, u.name)
    }
    const rack = mountGun(mesh, u.post), { near, start, far } = rack.userData.ranges
    rack.computeBoundingBox()
    assert.ok(rack.boundingBox.min.z > 0 && rack.boundingBox.max.z < .36, u.name)
    assert.ok(rack.attributes.normal.array.every(Number.isFinite), u.name)
    assert.equal(start, mesh.index.count)
    assert.ok(start < near && far < near && far > near - start, u.name)
    assert.equal(start + far, rack.index.count)
    assert.ok(rack.index.array.every(i => i < rack.attributes.position.count), u.name)
  }
})
