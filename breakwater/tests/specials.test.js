import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { yard } from './yard.js'

test('the Diver keeps taking real turns at close range, even through her cooldowns', () => {
  const r = yard(0, { x: 5, z: 9 })
  const boss = r.foe(5, 7.5, { kind: 7 })
  r.world.boss = 1
  const moves = new Set()
  let release = 0, damage = 0
  for (let tick = 1; tick <= 60 * 24; tick++) {
    r.me.hp = 100
    for (const e of r.tick()) {
      if (e.tag === 33) {
        assert.ok(e.kind >= 10 && e.kind <= 12, 'a Hand swipe has no impact on the Diver')
        assert.ok(e.value >= .89 && !release)
        moves.add(e.kind)
        release = tick + Math.round(60 * e.value)
      }
      if (e.tag === 50) {
        assert.ok(release && Math.abs(release - tick) <= 1)
        damage++
      }
    }
    if (boss.state === 3) release = 0
  }
  assert.ok(moves.size >= 2 && damage >= 4, 'she must keep pressing a stationary keeper')
})

test('a Buoy gives the burst warning at the edge of its trigger radius', () => {
  const r = yard(0, { x: 5, z: 9 })
  const buoy = r.foe(5, 6.47, { kind: 5, look: .55 })
  let warning = 0, burst = 0
  for (let tick = 1; tick <= 120 && !burst; tick++) {
    for (const e of r.tick()) {
      if (e.tag === 33) {
        assert.equal(e.kind, 8)
        assert.ok(e.value >= .79 && !warning)
        warning = tick
      }
      if (e.tag === 38) burst = tick
    }
  }
  assert.ok(warning && burst - warning >= 48)
  assert.equal(buoy.state, 8)
  assert.ok(r.me.hp < 100)
})

test('a Slip enters the chase before turning back towards the water', () => {
  const r = start(14)
  r.world.open = 511
  r.ask(3, 8)
  let slip
  for (let i = 0; !slip && i < 1800; i++) {
    r.me.hp = 100
    r.tick()
    slip = r.foes().find(f => f.kind === 1 && f.state === 1)
  }
  assert.ok(slip)
  for (const other of r.foes()) if (other !== slip) other.on = 0
  Object.assign(slip, { x: 5, y: 0, z: 2, yaw: 0 })
  Object.assign(r.me, { x: 5, y: 0, z: 9 })
  r.run(30)
  assert.ok(slip.z > 2.5, 'the untouched Slip turned its back on the keeper')
})

test('the boathook can catch the hose far from the Diver, once per swing and only in a clear arc', () => {
  const r = start(1)
  r.world.open = 511
  r.ask(3, 10)
  let boss
  for (let i = 0; !boss && i < 60 * 40; i++) {
    r.me.hp = 100
    r.tick()
    for (const f of r.foes()) {
      if (f.state === 0) continue
      if (f.kind === 7) boss = f
      else f.on = 0
    }
  }
  assert.ok(boss)
  // Keep this a long-distance test whichever entrance the director
  // chose. Leave her free to walk towards the four attempts.
  Object.assign(boss, { x: -7, y: 0, z: 8, vx: 0, vz: 0, yaw: Math.PI / 2 })
  r.world.phase = 0
  r.world.phase_t = 1e6
  for (const f of r.foes()) if (f !== boss) f.on = 0
  const c = r.s.cables[1]
  // Lay a length of the live line by the yard stores. Keep it there
  // while she walks. Test the swing, not her choice of route.
  for (const [x, z, direction, range, hit] of [
    [3.5, 9, -1, 1.0, false], [3.5, 9, 1, 2.0, false],
    [5.5, 9.7, 1, 1.4, false], [3.5, 9, 1, 1.0, true]
  ]) {
    Object.assign(r.me, { x, z, y: 0, vx: 0, vz: 0 })
    r.face(x, z + direction)
    const contact = []
    for (let tick = 0; tick < 45; tick++) {
      for (let i = 0; i < 32; i++) c.node.set([x + (i - 16.5) * .8, .06, z + range], i * 3)
      const ev = r.tick(tick ? [] : ['gaff'])
      contact.push(...ev.filter(e => e.tag === 30 && e.kind === 4))
    }
    assert.ok(Math.hypot(boss.x - x, boss.z - z) > 2.25)
    assert.equal(contact.length, +hit)
    if (hit) {
      assert.equal(contact[0].value, 130)
      assert.ok(Math.abs(contact[0].z - z - range) < .001)
      assert.ok(Math.abs(c.tension - 770 / 900) < .001)
    }
  }
})
