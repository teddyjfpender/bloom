import test from 'node:test'
import assert from 'node:assert/strict'
import { blocks, edges } from '../data/map.js'
import { checkPushes, patrol, pictures, pushed } from '../tools/patrol.mjs'
import { start } from './rig.js'

test('actual castings cover player contact points with doors and shutters shut and open, before and after storm damage', t => {
  const grids = pictures(), checks = checkPushes(grids, .33)
  assert.equal(checks.surfaces, blocks.length + edges.length)
  assert.ok(checks.checked > 12000)
  assert.deepEqual(checks.misses.slice(0, 10), [])
  for (const view of [0, 1]) {
    const stats = patrol(grids, view)
    t.diagnostic(JSON.stringify(stats))
    assert.equal(stats.elapsed, 60 * 600)
    assert.equal(stats.visited, checks.surfaces)
    assert.ok(stats.metres > 3000)
    assert.ok(stats.longestBlind <= 15)
    assert.deepEqual(stats.hidden, [])
  }
})

test('boots clear a 34 cm lip, stop at a 40 cm edge, and slide round a corner without jumping', () => {
  const r = start(), b = r.deck.blocks[0], m = r.me
  b.top = .34
  r.e.boot(r.s.ptr, r.deck.ptr)
  r.world.phase_t = 999
  assert.ok(Math.abs(r.e.stand(r.s.ptr, 0, 7, 0, 2) - b.top) < .001)
  assert.deepEqual(pushed(r, 0, 7), [0, 7])
  m.x = 0; m.z = 5.4; m.y = 0
  r.input.yaw = Math.PI
  r.run(26, ['sprint'], [0, 1])
  assert.ok(m.z > b.z0 && m.y >= .32 && !m.mantle && !m.air)
  b.top = .4
  r.e.boot(r.s.ptr, r.deck.ptr)
  r.world.phase_t = 999
  assert.ok(pushed(r, 0, 6.45)[1] < 6.2)
  m.x = 2.34; m.z = 8; m.y = m.vx = m.vz = 0
  r.input.yaw = .12
  r.run(28, ['sprint'], [0, 1])
  assert.ok(m.z < 6.1 && m.x < 2.31 && !m.mantle)
})
