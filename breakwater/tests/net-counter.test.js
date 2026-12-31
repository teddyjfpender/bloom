import test from 'node:test'
import assert from 'node:assert/strict'
import { yard } from './yard.js'
import { gripHint } from '../loop/hud.js'

// Let a real throw travel from the Netter to the keeper. Nothing in
// these tests writes a grip, a projectile slot or the keeper's action.
function caught(id = 1, x = 5, z = 9) {
  const r = yard(id, { x, z, seed: 11 })
  const f = r.foe(x, z - 7.9, { kind: 4, state: 2, act: 7, seed: 12345 })
  for (let t = 0; t < 120 && !r.me.held_by; t++) r.tick()
  const net = r.s.things.find(t => t.on && t.kind === 8 && t.state === 2)
  assert.ok(net)
  assert.equal(r.me.held_by, 1)
  return { r, f, net }
}

test('the weighted net covers the keeper for the full 1.6 second grip', () => {
  const { r, net } = caught()
  let ticks = 0
  while (r.me.held_by && ticks < 120) {
    assert.equal(net.on, 1)
    assert.equal(net.state, 2)
    ticks++
    r.tick()
  }
  assert.ok(Math.abs(ticks - 96) <= 1, ticks)
  assert.equal(net.state, 1)
  assert.ok(Math.abs(net.y - r.me.y) < .1)
  r.run(30)
  assert.equal(net.on, 0)
})

test('the gaff cuts an attached net on the striking frame even facing away', () => {
  const { r, f, net } = caught()
  r.face(r.me.x, r.me.z + 3, 1)
  r.tick(['gaff'])
  r.run(10)
  assert.equal(r.me.held_by, 1, 'the hook is still coming around')
  r.run(3)
  assert.equal(r.me.held_by, 0)
  assert.equal(net.state, 1)
  assert.equal(f.hp, f.hp_max, 'cutting a rope does not damage its distant owner')
  r.run(18, [], [1, 0])
  assert.ok(Math.hypot(r.me.vx, r.me.vz) > 4, 'the grip and the drag both released')
})

test('the rescue line frees a netted keeper on a haul or a swing, never a miss', () => {
  for (const action of ['haul', 'swing', 'miss']) {
    const { r, f, net } = action === 'swing' ? caught(1, -8.5, 14) : caught()
    Object.assign(r.me, { belts: 1, belt: 1 })
    if (action === 'haul') r.face(f.x, f.z, f.y + 1.1)
    if (action === 'swing') r.face(-9, 4, 5)
    if (action === 'miss') r.face(r.me.x, r.me.z + 2, r.me.y + 12)
    const e = r.tick(['belt']).find(e => e.tag === 18)
    assert.equal(e?.kind, { swing: 1, haul: 2 }[action])
    assert.equal(r.me.held_by, action === 'miss' ? 1 : 0)
    assert.equal(net.state, action === 'miss' ? 2 : 1)
  }
})

test('the Lodestone recovers six weights and releases the grip without minting armour plates', () => {
  const { r } = caught(6)
  const gun = r.s.arms[0]
  gun.mag = 0
  const pull = r.run(14, ['aim'])
  assert.equal(r.me.held_by, 0)
  assert.ok(pull.some(e => e.tag === 8 && e.kind === 0 && e.value === 6))
  assert.equal(gun.mag, 6)
  assert.equal(gun.b, 0)
})

test('a gaff swinging away from a grabbing Hand does not cut that grip', () => {
  const r = yard(1, { x: 5, z: 9 })
  const hand = r.foe(5, 8.1, { state: 2, act: 3, k: .99 })
  r.tick()
  assert.equal(r.me.held_by, 1)
  r.face(5, 13, 1)
  r.tick(['gaff'])
  r.run(16)
  assert.equal(hand.hp, hand.hp_max)
  assert.equal(r.me.held_by, 1)
})

test('net hint follows the live binding and vanishes on the release tick', () => {
  const {r}=caught()
  assert.equal(gripHint(r.s,{gaff:'R3'}),'<kbd>R3</kbd>Cut the net')
  assert.equal(gripHint(r.s,{gaff:'M'}),'<kbd>M</kbd>Cut the net')
  r.tick(['gaff'])
  r.run(12)
  assert.equal(gripHint(r.s,{gaff:'M'}),'')
})
