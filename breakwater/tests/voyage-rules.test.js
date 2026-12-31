import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { orderOf } from '../loop/orders.js'
import { daily } from '../data/shop.js'
import { heightAt } from '../data/map.js'
import { posts, openingPair, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES } from '../data/runs.js'
import { modern, acceptsMod, capacity, reserveCapacity, EXTENDED, RELOAD, RAPID, BRAKE, BANDOLIER, PENETRATOR } from '../data/guns.js'

test('a voyage needs exactly the preceding chapters, none of them daily or malformed', () => {
  const day = daily(20261231)
  for (const mode of [0, LAST_BOAT, DEAD_AIR, BELL_HUNT, SIX_NAMES]) {
    const plain = start(11, { mode }).hash()
    const voyage = [2, 1, 2].slice(0, Math.max(0, mode - 1))
    const r = start(11, { mode, voyage })
    assert.equal(r.s.mission.legacy, voyage.at(-1) ?? 0)
    assert.equal(start(11, { ...day, mode, voyage }).hash(), start(11, day).hash())
    for (const bad of [null, '1', new Uint8Array(voyage), voyage.slice(1), [...voyage, 1],
      new Array(voyage.length), ...[0, 3, 1.5, true, '2', 2**32 + 1].map(v => [v, ...voyage.slice(1)])]) {
      assert.equal(start(11, { mode, voyage: bad }).hash(), plain)
    }
  }
  // Bypass the JS packer to verify Watch also rejects a broken prefix,
  // a future route or a route presented under the daily flag.
  const r = start(11, { mode: BELL_HUNT })
  for (const path of [[0, 2, 0], [1, 3, 0], [2, 1, 1], [1, 2, 0]]) {
    r.s.u.fill(0)
    r.deck.voyage.set(path)
    if (path[0] === 1 && path[1] === 2) r.deck.doors[10] |= 4
    r.e.boot(r.s.ptr, r.deck.ptr)
    assert.equal(r.s.mission.legacy, 0)
  }
})

test('fuel doubles only a qualifying headshot kill inside a live signal and caps the clock', () => {
  for (const [legacy, x, head, hp, seconds] of [
    [0, -5, true, 10, 1], [1, -5, true, 10, 2], [2, -5, true, 10, 1],
    [1, 3, true, 10, 0], [1, -5, false, 10, 0], [1, -5, true, 5000, 0],
    [1, -5, true, 10, .25]
  ]) {
    const r = start(9, { mode: DEAD_AIR, weapon: 24, voyage: legacy ? [legacy] : [] })
    r.run(40)
    r.ask(3, 1)
    const m = r.s.mission, f = r.s.foes[0]
    Object.assign(r.me, { x, z: 6, y: 0 })
    Object.assign(f, { x, z: 2, y: 0, state: 1, on: 1, size: 1, hp, hp_max: hp, seed: 11 })
    r.tick()
    const [px, y, z] = r.head(f)
    r.face(px, z, head ? y : 1)
    if (seconds === .25) m.progress = m.target - 15
    const at = m.progress, events = r.tick(['fire'])
    assert.equal(r.me.heads, +(head && hp === 10))
    assert.equal(m.progress - at, Math.min(m.target - at, seconds * 60 + m.inside))
    if (m.progress === m.target) assert.equal(m.secured, 1)
    else assert.equal(events.find(e => e.tag === 102 && e.kind === 3)?.value ?? 0, seconds)
  }
})

test('dressings heal once per signal pulse and never overfill or revive', () => {
  for (const [wave, route] of [[1, 1], [2, 1], [2, 2], [3, 2]]) {
    const watches = [[], [2]].map(voyage => {
      const r = start(13, { mode: DEAD_AIR, voyage })
      r.ask(5, wave | (route << 8))
      const { x, z } = posts[r.s.mission.post]
      Object.assign(r.me, { x, z, y: heightAt(x, z), hp: 25 })
      return r
    })
    const [plain, linked] = watches
    for (const third of [1, 2]) {
      for (const r of watches) {
        const m = r.s.mission
        m.progress = m.target * third / 3 - 1
        assert.equal(r.tick().filter(e => e.tag === 102 && e.kind === 5).length, 1)
        r.tick()
      }
      // Both keepers also receive the same passive regeneration.
      assert.equal(linked.me.hp - plain.me.hp, 25 * third)
    }
  }
  for (const down of [0, 5]) {
    const r = start(13, { mode: DEAD_AIR, voyage: [2] })
    r.ask(5, 1 | 256)
    Object.assign(r.me, { hp: down ? 0 : 89, hp_max: 95, down })
    r.s.mission.progress = 359
    r.tick()
    assert.equal(r.me.hp, down ? 0 : 95)
    assert.equal(r.s.mission.progress, down ? 359 : 360)
  }
})

// Run the real boss entrance, then put the live hose across a clear
// stretch of yard. Each attempt still has to hit through Watch.
function hunt(legacy) {
  const r = start(10, { mode: BELL_HUNT, weapon: 24, voyage: legacy ? [2, legacy] : [] })
  r.ask(5, 3 | 256)
  const c = r.s.cables[1]
  function ready() {
    for (let t = 0; t < 2400; t++) {
      r.tick()
      for (const f of r.foes()) if (f.state && f.kind !== 7) f.on = 0
      const boss = r.s.foes[r.world.boss - 1]
      if (!boss?.state || c.state) continue
      r.world.phase = 0
      r.world.phase_t = 1e6
      for (const f of r.foes()) if (f !== boss) f.on = 0
      return
    }
    assert.fail('Diver did not arrive')
  }
  ready()
  function strike(button) {
    const b = r.s.foes[r.world.boss - 1]
    Object.assign(b, { x: -7, y: 0, z: 8, vx: 0, vz: 0 })
    Object.assign(r.me, { x: 3.5, y: 0, z: 9, vx: 0, vz: 0 })
    r.face(3.5, 10, .06)
    for (let i = 0; i < 32; i++) c.node.set([3.5 + (i - 16.5) * .8, .06, 10], i * 3)
    return r.tick(button ? [button] : [])
  }
  return { r, c, ready, strike }
}

test('the engineer extends each helmet opening and the deckhand loads only at the cut', () => {
  for (const legacy of [0, 1, 2]) {
    const { r, c, ready, strike } = hunt(legacy)
    const [a, other] = r.s.arms
    Object.assign(other, { id: 22, mag: 3, reserve: 11 })
    a.mods |= BANDOLIER
    const cost = r.me.salvage
    for (let pass = 0; pass < 2; pass++) {
      Object.assign(a, { mag: 5, reserve: 5 })
      strike('fire')
      assert.ok(c.tension > 0 && c.tension < 1)
      assert.deepEqual([a.mag, a.reserve], [4, 5])
      for (let t = 1; t < 24; t++) strike()
      const events = strike('fire')
      assert.equal(events.find(e => e.tag === 43)?.value, legacy === 1 ? 9 : 7)
      assert.equal(r.me.act, 1)
      assert.deepEqual([a.mag, a.reserve], legacy === 2 ? [capacity(a), reserveCapacity(a)] : [3, 5])
      assert.deepEqual([other.mag, other.reserve], [3, 11])
      assert.equal(r.me.salvage, cost)
      if (pass) break
      a.mag--
      let elapsed = 0
      const duration = legacy === 1 ? 540 : 422
      while (c.state && elapsed < 600) {
        const { action, progress } = orderOf(r.s)
        assert.equal(action, 'Aim for the helmet')
        assert.ok(Math.abs(progress - (1 - elapsed / duration)) < .006, 'helmet progress at tick ' + elapsed + ' was ' + progress)
        r.tick()
        elapsed++
      }
      assert.equal(elapsed, legacy === 1 ? 540 : 422)
      assert.equal(a.mag, legacy === 2 ? capacity(a) - 1 : 2)
      ready()
    }
  }
})

test('the deckhand can load the second sling during a gaff cut without cancelling the swing', () => {
  const { r, c, strike } = hunt(2)
  strike('fire')
  const [first, held] = r.s.arms
  const snapshot = [first.mag, first.reserve, r.me.salvage]
  Object.assign(held, { id: 23, mag: 1, reserve: 3, refit: 1, mods: EXTENDED | BANDOLIER })
  r.me.slot = 1
  let severed = false
  for (let i = 0; i < 180 && !severed; i++) {
    severed = strike(i % 42 ? null : 'gaff').some(e => e.tag === 43)
    if (!severed) assert.deepEqual([held.mag, held.reserve], [1, 3])
  }
  assert.ok(severed && c.state)
  assert.equal(r.me.act, 4)
  assert.deepEqual([held.mag, held.reserve], [capacity(held), reserveCapacity(held)])
  assert.deepEqual([first.mag, first.reserve, r.me.salvage], snapshot)
  r.run(30)
  assert.equal(r.me.act, 0)
  r.tick(['reload'])
  assert.equal(r.me.act, 0)
  r.tick(['fire'])
  r.tick(['reload'])
  assert.equal(r.me.act, 2)
  r.run(100)
  assert.equal(r.me.act, 0)
  assert.deepEqual([held.mag, held.reserve], [capacity(held), reserveCapacity(held) - 1])
})

test('Six Names adds the previous fittings to both rotating slings and keeps their purchases', () => {
  for (const legacy of [1, 2]) for (const kit of [0, 3]) for (const weapon of modern) for (const wave of [1, 2, 3]) {
    const r = start(4, { mode: SIX_NAMES, voyage: [2, 1, legacy], weapon, kit })
    const purchases = [acceptsMod(weapon, PENETRATOR) ? PENETRATOR : 0, BANDOLIER]
    if (wave > 1) for (const [slot, a] of r.s.arms.entries()) a.mods |= purchases[slot]
    r.ask(5, wave | ((3 - legacy) << 8))
    assert.deepEqual(r.s.arms.map(a => a.id), openingPair(weapon, wave))
    const bonus = legacy === 1 ? EXTENDED | RELOAD : RAPID | BRAKE
    for (const [slot, a] of r.s.arms.entries()) {
      const purchase = wave > 1 && acceptsMod(a.id, purchases[slot]) ? purchases[slot] : 0
      assert.equal(a.mods, bonus | purchase | (kit === 3 ? EXTENDED : 0))
      assert.equal(a.mag, capacity(a))
      assert.equal(a.reserve, reserveCapacity(a))
    }
  }
})
