import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'

// Remove each actor only after its whole climb or swim. This exposes
// the fastest legal schedule, including the gaps after rapid clears.
function clear(r, expected) {
  const count = Array(8).fill(0)
  const trades = []
  let horn = 0, cleared = 0, previous = -100
  for (let t = 1; r.world.phase && t <= 120*60; t++) {
    r.me.hp = r.me.hp_max
    for (const e of r.tick()) {
      if (e.tag === 82) horn++
      if (e.tag === 81) cleared++
      if (e.tag !== 40) continue
      assert.ok(t-previous >= 18, 'overlapping warnings')
      previous = t
      const f = r.s.foes[e.who]
      count[f.kind]++
      if (!f.kind) continue
      if (f.kind !== 1) assert.equal(horn, 1)
      if (f.kind === 7) assert.equal(f.hp, 12000)
      const last = trades.at(-1)
      if (last) assert.ok(t-last.t >= (last.kind === f.kind ? 179 : 359))
      trades.push({ t, kind: f.kind })
    }
    if (t % 15 === 0) for (const f of r.foes()) if (f.state) f.on = 0
  }
  assert.equal(cleared, 1)
  assert.equal(horn, 1)
  assert.equal(r.world.remaining, 0)
  assert.equal(r.world.boss, 0)
  assert.deepEqual(count, expected)
  return trades
}

test('the twentieth tide, its oath and the next larger roster run on the same clock', () => {
  const r = start(1)
  r.world.open = 511
  r.ask(3, 20)
  clear(r, [95, 0, 1, 1, 1, 0, 0, 1])
  assert.equal(r.world.spare[1], 1)
  r.ask(1, 0)
  for (let i = 0; i < 60 && !r.world.phase; i++) r.tick(['tide'])
  assert.equal(r.world.round, 21)
  clear(r, [42, 2, 2, 2, 2, 0, 0, 0])
})

test('after twenty, quick clears can bring three of the same trade at three-second intervals', () => {
  const r = start(1)
  r.world.open = 511
  r.ask(3, 31)
  const trades = clear(r, [42, 3, 3, 3, 3, 0, 0, 0])
  assert.ok(trades.some(({ t, kind }, i) => i >= 2 && trades[i-2].kind === kind && t-trades[i-2].t < 7*60))
})

test('escorts cannot keep a late dry yard waiting for an inaccessible inlet', () => {
  const r = start(1)
  r.ask(3, 32)
  // Six extra Hands replace the six Slips behind locked doors.
  clear(r, [53, 0, 3, 0, 3, 4, 0, 0])
})
