import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { yard } from './yard.js'

// Keep an active round open without sending attackers or repeatedly clearing it.
function storm(round, seed) {
  const r = start(seed)
  for (const row of r.deck.tally) row.alive = 0
  r.e.boot(r.s.ptr, r.deck.ptr)
  Object.assign(r.world, { round, phase: 1, left: 1 })
  Object.assign(r.me, { x: 6, y: 0, z: 14 })
  return r
}

test('lightning stays offshore until round four and marks nearby strikes for three seconds', () => {
  for (const round of [1, 3, 4, 6]) {
    const r = storm(round, 4)
    let mark, strike
    for (let tick = 0; tick < 60 * 21 && !strike; tick++) {
      const ev = r.tick()
      if (!mark && r.world.bolt_t > .1) mark = { tick, x: r.world.bolt_x, z: r.world.bolt_z }
      const bolt = ev.find(e => e.tag === 63)
      if (bolt) strike = { tick, x: bolt.x, z: bolt.z }
    }
    assert.ok(strike)
    const distance = Math.hypot(strike.x - r.me.x, strike.z - r.me.z)
    if (round < 4) {
      assert.ok(distance > 20)
    } else {
      assert.ok(distance > 3 && distance < 20)
      assert.ok(mark && Math.abs(strike.tick - mark.tick - 180) <= 1)
      assert.deepEqual([strike.x, strike.z], [mark.x, mark.z])
    }
  }
})

function bigWater(x, z) {
  const r = yard(0, { x, z, seed: 4 })
  r.ask(3, 8)
  // Hold the pause between attackers. The sea continues to run.
  Object.assign(r.world, { phase: 2, phase_t: 90 })
  return r
}

test('Big Water warns from the correct side 2.5 seconds before each 14-second wave', () => {
  const r = bigWater(6, 14)
  const waves = []
  let warning
  for (let tick = 0; tick < 60 * 60; tick++) {
    for (const e of r.tick()) {
      if (e.tag === 61) {
        assert.equal(warning, undefined)
        warning = { tick, side: e.kind }
      }
      if (e.tag === 62) {
        assert.ok(warning && warning.side === e.kind)
        assert.ok(Math.abs(tick - warning.tick - 150) <= 1)
        if (waves.length) assert.ok(Math.abs(tick - waves.at(-1) - 840) <= 3)
        waves.push(tick)
        warning = undefined
      }
    }
  }
  assert.ok(waves.length >= 4)
})

test('a wave hits once on the open mole, spares the yard and breaks against the east hut', () => {
  const damage = (x, z) => bigWater(x, z).run(60 * 10).filter(e => e.tag === 50).map(e => e.value)
  assert.deepEqual(damage(8, 30), [30])
  assert.deepEqual(damage(6, 14), [])
  assert.deepEqual(damage(14, 28), [])
  assert.deepEqual(damage(14, 32), [30])
})

test('the storm breaks each piece of the station once on rounds 4, 7, 10 and 13', () => {
  const r = storm(1, 2), seen = []
  for (let round = 1; round <= 20; round++) {
    r.world.round = round
    for (const e of r.run(8)) if (e.tag === 67) seen.push([round, e.kind])
  }
  assert.deepEqual(seen, [[4, 1], [7, 2], [10, 3], [13, 4]])
})
