import test from 'node:test'
import assert from 'node:assert/strict'
import { prices, traps } from '../data/shop.js'
import { yard } from './yard.js'

// Burning Glass, Stator, Cradle, Deep Freeze, Hook, Sea Valve.
const targets = [[4, 12], [0, -14], [-22, 14], [20, 18], [4, 30], [8, 30]]

test('each trap runs once, rests for 45 seconds and becomes ready again', () => {
  const r = yard(0, { x: 6, z: 3 })
  r.world.power = 1
  r.world.trap.fill(1)
  const timers = traps.map(() => ({ events: [], active: 0, cooling: 0 }))
  for (let tick = 0; tick < 60 * 76; tick++) {
    for (const e of r.tick()) {
      if (e.tag === 64 || e.tag === 65) timers[e.kind].events.push([e.tag, e.value])
    }
    for (const [id, state] of r.world.trap.entries()) {
      if (state === 1) timers[id].active++
      if (state === 2) timers[id].cooling++
    }
  }
  for (const [id, t] of timers.entries()) {
    // A directly triggered valve runs for a single wave. Purchases supply their own timer.
    const seconds = id === 5 ? 4 : 30
    assert.deepEqual(t.events, [[64, seconds], [65, 45]], traps[id])
    assert.ok(Math.abs(t.active - seconds * 60) <= 2, traps[id])
    assert.ok(Math.abs(t.cooling - 45 * 60) <= 2, traps[id])
    assert.equal(r.world.trap[id], 0)
  }
})

test('each trap kills a target in its path without harming a distant player', () => {
  for (const [id, [x, z]] of targets.entries()) {
    const r = yard(0, { x: 6, z: 3 })
    const foe = r.foe(x, z)
    r.world.trap[id] = 1
    const events = r.run(60 * 14)
    const deaths = events.filter(e => e.tag === 31).map(e => [e.who, e.kind])
    assert.deepEqual(deaths, [[r.s.foes.indexOf(foe), id === 5 ? 4 : 5]], traps[id])
    assert.ok(!events.some(e => e.tag === 50), traps[id])
  }
})

test('standing in the path of any of the six traps hurts the player too', () => {
  for (const [id, [x, z]] of targets.entries()) {
    // Aim the lamp at the edge of the yard before its first sweep.
    const r = yard(0, { x, z: id === 0 ? 16 : z })
    r.world.sweep = .2
    r.world.trap[id] = 1
    const hit = r.run(60 * 14).find(e => e.tag === 50)
    assert.ok(hit && hit.value > 0, traps[id])
  }
})

for (const [trigger, seed, rope] of [[61, 1, false], [62, 4, true]]) {
  test(`a Sea Valve bought during a Big Water ${trigger === 61 ? 'warning' : 'wave'} delivers one extra warned wave`, () => {
    const r = yard(0, { x: 6.9, z: 28, seed })
    r.ask(3, 8)
    Object.assign(r.world, { power: 1, open: 511, phase: 2, phase_t: 90 })
    if (rope) r.me.ink[0] = 7
    r.ask(4, 2000)
    r.face(6, 28)
    const cash = r.me.salvage, events = []
    let press = -1
    for (let tick = 0; tick < 60 * 15; tick++) {
      for (const e of r.tick(press >= 0 && tick < press + 45 ? ['use'] : [])) {
        if (press < 0 && e.tag === trigger) press = tick
        if ([61, 62, 64, 86].includes(e.tag)) events.push({ ...e, tick })
      }
    }
    assert.equal(cash - r.me.salvage, prices.trap[5] / (rope ? 2 : 1))
    const purchase = events.find(e => e.tag === 86 && e.kind === 26 && e.value === 5)
    const waves = events.filter(e => e.tag === 61 || e.tag === 62)
    assert.deepEqual(waves.map(e => e.tag), [61, 62, 61, 62])
    const [warning, first, valve, second] = waves
    const end = first.tick + Math.round(60 * first.value)
    assert.equal(first.kind, warning.kind)
    assert.ok(purchase && purchase.tick > press && purchase.tick < (trigger === 61 ? first.tick : end))
    assert.ok(Math.abs(valve.tick - end) <= 1)
    assert.equal(valve.kind, 0)
    assert.equal(second.kind, valve.kind)
    assert.ok(Math.abs(second.tick - valve.tick - 84) <= 1)
    assert.deepEqual(events.filter(e => e.tag === 64).map(e => [e.kind, e.value]), [[5, rope ? 45 : 30]])
    assert.equal(r.world.trap[5], 1)
  })
}
