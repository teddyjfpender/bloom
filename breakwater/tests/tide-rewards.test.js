import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'

// Keep the drop across the yard, beyond the auto-pickup radius.
function earn(seed) {
  const r = yard(23, { x: 3, z: 14, seed, refit: 1 })
  r.face(3, 9, 1.1)
  r.run(24, ['aim'])
  let events
  for (let i = 0; i < 8; i++) {
    r.foe(3, 9)
    events = r.tick(['aim', 'fire'])
    if (i < 7) r.run(17, ['aim'])
  }
  assert.equal(r.me.streak, 8)
  const drop = events.find(e => e.tag === 83 && e.kind >= 21)
  assert.ok(drop)
  const t = r.s.things.find(t => t.on && t.kind === 13 && t.state === drop.kind - 20)
  assert.ok(t)
  return { r, t }
}

test('an earned Black Bottle stays put until collected and makes the next shot lethal', () => {
  const { r, t } = earn(1)
  assert.equal(t.state, 2)
  const { x, y, z } = t
  r.run(12 * 60)
  assert.equal(t.on, 1)
  assert.deepEqual([t.x, t.y, t.z], [x, y, z])
  assert.ok(Math.abs(t.ttl - 10) < .04)
  const walk = r.run(72, [], [0, 1])
  assert.ok(walk.some(e => e.tag === 86 && e.kind === 60 && e.value === 2))
  assert.equal(t.on, 0)
  assert.equal(r.world.spare[0] & 255, 2)
  r.face(3, 5, 1.1)
  r.run(24, ['aim'])
  const target = r.foe(3, 5, { hp: 3000, hp_max: 3000 })
  assert.ok(r.tick(['aim', 'fire']).some(e => e.tag === 31))
  assert.equal(target.state, 8)
})

test('an uncollected streak reward expires after 22 seconds', () => {
  const { r, t } = earn(3)
  assert.equal(t.state, 1)
  r.run(22 * 60 - 3)
  assert.equal(t.on, 1)
  r.run(6)
  assert.equal(t.on, 0)
})

test('scrap in a shared slot neither flies nor strikes the keeper as a mooring block', () => {
  const r = yard(1, { x: 5, z: 9 })
  const t = r.s.things[94]
  Object.assign(t, { on: 1, kind: 11, state: 0, x: 5, z: 8.7, y: .05, a: 2, ttl: 50 })
  const hp = r.me.hp
  r.run(60)
  assert.equal(r.me.hp, hp)
  assert.equal(t.a, 2)
  assert.equal(t.state, 0)
  assert.ok(Math.abs(t.ttl - 49) < .01)
})
