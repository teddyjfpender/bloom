import assert from 'node:assert/strict'
import test from 'node:test'
import { start } from './rig.js'

// Clear the rest of the wave only after the ordinary landing. Leave the
// Plater on its actual approach, with the full plate and no changes to AI.
function overTheWall(shoot) {
  const r = start(1, { weapon: 24 })
  r.s.arms[0].refit = 1
  r.ask(3, 6)
  let gate, target, shot, landing, recovered, breaks = 0
  for (let t = 1; t < 3000; t++) {
    const keys = []
    if (target) {
      const [x,y,z] = r.head(target)
      r.face(x,z,y)
      keys.push('aim')
      if (shoot && !shot && target.k > .43) {
        assert.equal(target.state, 0)
        assert.ok(target.z > 17.5, 'boots are still beyond the outer wall')
        keys.push('fire')
        shot = t
      }
    }
    for (const e of r.tick(keys)) {
      if (e.tag === 40 && r.s.foes[e.who].kind === 3) {
        assert.ok(!gate, 'the same Plater should finish the original climb')
        gate = e
        target = r.s.foes[e.who]
      }
      if (e.tag === 32 && e.value === 32) {
        assert.equal(t, shot)
        assert.equal(e.who, gate.who)
        breaks++
      }
    }
    for (const f of r.foes()) if (f !== target && f.state) f.on = 0
    if (!target) continue
    assert.ok(target.on && target.state !== 8)
    if (shot) {
      assert.equal(target.plate, 0)
      assert.ok(target.lost & 32)
      assert.ok(target.hp < target.hp_max)
    }
    if (!target.state) continue
    if (!landing) {
      landing = t
      assert.ok(Math.hypot(target.x-gate.x, target.y-gate.y, target.z-gate.z) < .01,
        'the first grounded state belongs on the announced side of the wall')
      assert.equal(target.state, shoot ? 4 : 1)
    }
    if (!recovered && target.state === 1) recovered = t
    if (Math.hypot(target.x-r.me.x, target.z-r.me.z) < 4) {
      assert.equal(breaks, Number(shoot))
      if (shoot) assert.equal(recovered-shot, 72, 'stagger time includes the rest of the climb')
      return landing
    }
  }
  assert.fail('the Plater never reached the yard')
}

test('breaking armour on the outer wall preserves the climb, stagger clock and pursuit', () => {
  assert.equal(overTheWall(true), overTheWall(false))
})

function firstHand(weapon) {
  const r = start(23, { weapon })
  Object.assign(r.me, { x:-3, z:5.4, belts:1, belt:1 })
  r.ask(3, 1)
  const f = r.s.foes[0]
  for (let t = 0; t < 120 && f.k < .43; t++) r.tick(['aim'])
  const [x,y,z] = r.head(f)
  r.face(x,z,y)
  assert.ok(f.state === 0 && f.x > 10)
  return { r, f }
}

test('a lethal hit can still stop a climb outright', () => {
  const { r, f } = firstHand(24)
  const events = r.tick(['aim','fire'])
  assert.ok(events.some(e => e.tag === 31 && e.who === 0))
  assert.equal(f.state, 8)
  assert.equal(r.me.kills, 1)
})

test('a rescue line and a leg shot cannot trip a Hand off the wall before landing', () => {
  const { r, f } = firstHand(22)
  assert.ok(r.tick(['aim','belt']).some(e => e.tag === 18 && e.kind === 2 && e.who === 0))
  assert.ok(Math.hypot(f.vx,f.vz) > 4 && f.x > 10)
  r.face(f.x,f.z,f.y+.30)
  assert.ok(r.tick(['aim','fire']).some(e => e.tag === 30 && e.kind === 2 && e.who === 0))
  assert.ok(f.hp < f.hp_max)
  assert.equal(f.state, 0)
  let t = 0
  while (!f.state && t++ < 100) r.tick()
  assert.ok(t > 40 && t < 100)
  assert.ok(f.x < 10 && f.y === 0)
  r.run(40)
  assert.ok(Math.hypot(f.x-r.me.x,f.z-r.me.z) < 4, 'the line still hauls the survivor in')
})
