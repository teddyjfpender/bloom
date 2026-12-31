import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'

// Advance the turn at the normal cadence. Only the escort is removed,
// after their entries. Observe her actual health and the player's cue.
function firstDive(round, wind = 1) {
  const r = start(3, { wind })
  r.world.open = 511
  r.ask(3, round)
  for (let i = 0; i < 90 * 60; i++) {
    r.me.hp = r.me.hp_max
    const events = r.tick()
    if (r.world.boss) {
      const diver = r.s.foes[r.world.boss - 1]
      assert.equal(diver.kind, 7)
      assert.equal(diver.hp, diver.hp_max)
      assert.equal(events.find(e => e.tag === 83 && e.kind === 14)?.value, diver.hp_max)
      return diver.hp_max
    }
    if (i % 20 === 0) for (const f of r.foes()) if (f.state !== 0) f.on = 0
  }
  assert.fail('missing Diver')
}

test('the first three Diver encounters retain their original health, then approach 18,000', () => {
  assert.equal(firstDive(10), 5200)
  assert.equal(firstDive(20), 12000)
  assert.equal(firstDive(30), 14400)
  assert.ok(Math.abs(firstDive(60) - 17222.4) < .1)
  assert.ok(firstDive(100) < 18000)
})
