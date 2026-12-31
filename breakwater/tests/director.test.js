import assert from 'node:assert/strict'
import test from 'node:test'
import { start } from './rig.js'
import { tally } from '../data/tally.js'

// A clear deck exposes the fastest possible schedule. Let each enemy
// finish the full entrance, then remove it on the next quarter second.
function watch(round) {
  const r = start(1)
  r.world.open = 511
  r.ask(3, round)
  const row = tally[round - 1]
  const count = Array(8).fill(0)
  let cue = -100, trade = -1000, kind = 0, pairs = 0
  for (let tick = 1; r.world.phase && tick <= 60 * 110; tick++) {
    for (const e of r.tick()) {
      if (e.tag !== 40) continue
      assert.ok(tick - cue >= 18, 'two entrance warnings overlap')
      cue = tick
      const f = r.s.foes[e.who]
      count[f.kind]++
      if (!f.kind) continue
      const gap = tick - trade
      if (gap < 359) {
        assert.ok(round >= 12 && f.kind === kind, 'different trades arrived less than six seconds apart')
        assert.ok(gap >= 179, 'a pair still needs two distinct warnings')
        pairs++
      }
      kind = f.kind
      trade = tick
    }
    if (tick % 15 === 0) for (const f of r.foes()) if (f.state !== 0) f.on = 0
  }
  assert.equal(r.world.phase, 0)
  assert.deepEqual(count, [row.count, row.slip, row.crier, row.plater, row.netter, row.buoy, row.lantern, 0])
  return pairs
}

test('arrivals leave time for their own cue, including a specialist arriving between Hands', () => {
  assert.equal(watch(8), 0)
})

test('late waves can double up a familiar trade without skipping or bunching different kinds', () => {
  assert.ok(watch(19) >= 2)
})

test('swimmers leave two places for different trades after the horn in Big Water', () => {
  const r = start(8)
  r.world.open = 511
  r.ask(3, 18)
  let horn = false
  const jobs = []
  for (let tick = 1; tick <= 60 * 60 && jobs.length < 4; tick++) {
    r.me.hp = 100
    for (const e of r.tick()) {
      if (e.tag === 82) horn = true
      if (e.tag !== 40) continue
      const kind = r.s.foes[e.who].kind
      if (kind) jobs.push([kind, horn])
    }
    // Leave the Slips alive throughout. No specialist should have to
    // die to let the next kind over the wall.
    if (tick % 15 === 0) for (const f of r.foes()) if (!f.kind && f.state) f.on = 0
  }
  assert.deepEqual(jobs.slice(0, 2), [[1, false], [1, false]])
  assert.equal(jobs.length, 4)
  assert.ok(jobs.slice(2).every(([kind, turned]) => kind !== 1 && turned))
  assert.notEqual(jobs[2][0], jobs[3][0])
})
