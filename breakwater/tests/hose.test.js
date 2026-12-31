import test from 'node:test'
import assert from 'node:assert/strict'
import { diverOrder, orderOf } from '../loop/orders.js'
import { start } from './rig.js'

// Use the actual boss entrance. Isolate a length of hose on the yard
// floor while the suit walks across the player's field of view.
function crossing() {
  const r = start(1, { weapon: 23 })
  r.world.open = 511
  r.ask(3, 10)
  for (let i = 0; i < 2400; i++) {
    r.me.hp = 100
    r.tick()
    for (const f of r.foes()) if (f.kind !== 7 && f.state) f.on = 0
    if (r.s.foes[r.world.boss - 1]?.state) break
  }
  const slot = r.world.boss - 1, boss = r.s.foes[slot], hose = r.s.cables[1]
  assert.ok(boss?.state && hose.on)
  r.world.phase = 0
  r.world.phase_t = 1e6
  for (const f of r.foes()) if (f !== boss) f.on = 0
  const { me, input } = r
  Object.assign(me, { x: 3.5, y: 0, z: 8, vx: 0, vz: 0 })
  Object.assign(boss, { x: 7, y: 0, z: 8, vx: 0, vz: 0, yaw: -Math.PI / 2 })
  function sight(keys = ['aim'], z = 4) {
    // The crosshair is halfway between two nodes.
    for (let i = 0; i < hose.count; i++) hose.node.set([me.x + (i - 16.5) * .8, .06, z], i * 3)
    if (input.view) {
      const x = me.x + .45, y = me.y + me.eye + .16, back = me.z + 2
      Object.assign(input, { cam_x: x, cam_y: y, cam_z: back,
        yaw: Math.atan2(x - me.x, back - z), pitch: Math.atan2(.06 - y, Math.hypot(x - me.x, back - z)) })
    } else r.face(me.x, z, .06)
    return r.tick(keys)
  }
  return { r, slot, boss, hose, sight }
}

test('a static hose reports its own sight contact while the Diver crosses, in both views', () => {
  for (const view of [0, 1]) {
    const { r, slot, boss, hose, sight } = crossing()
    r.input.view = view
    const hp = boss.hp
    for (let i = 0; i < 17; i++) {
      sight()
      assert.equal(r.me.target, 4)
      assert.equal(r.me.target_foe, slot)
      assert.ok(Math.abs(r.me.target_far - 4.196) < .005)
    }
    assert.ok(boss.vx < -1.5 && boss.x < 6.8, 'the suit is moving sideways')
    const hits = sight(['aim', 'fire']).filter(e => e.tag === 30)
    assert.deepEqual(hits.map(e => [e.who, e.kind, e.value]), [[slot, 4, 73]])
    assert.equal(boss.hp, hp)
    assert.ok(Math.abs(hose.tension - 827 / 900) < .001)
  }
})

test('the sight respects intervening cover, nearer bodies, the helmet and a cut line', () => {
  const { r, slot, boss, hose, sight } = crossing()
  const { me } = r
  Object.assign(me, { x: 5.5, z: 9 })
  sight(['aim'], 13)
  assert.equal(me.target, 1, 'the yard stores block the hose')
  Object.assign(me, { x: 3.5, z: 8 })
  const i = r.s.foes.findIndex(f => !f.on)
  const hand = r.s.foes[i]
  Object.assign(hand, { on: 1, state: 1, hp: 1000, hp_max: 1000, size: 1, kind: 0,
    x: 3.5, y: 0, z: 6, vx: 0, vz: 0, yaw: 0 })
  sight()
  assert.deepEqual([me.target, me.target_foe], [2, i])
  hand.on = 0
  r.face(boss.x, boss.z, 1.5)
  r.tick(['aim'])
  assert.deepEqual([me.target, me.target_foe], [2, slot])
  const [x, y, z] = r.head(boss)
  r.face(x, z, y)
  r.tick(['aim'])
  assert.deepEqual([me.target, me.target_foe], [3, slot])
  sight()
  assert.equal(me.target, 4)
  hose.state = 1
  sight()
  assert.equal(me.target, 1, 'only the deck remains')
})
test('survival and Bell Hunt wait for land, then agree on hose damage and exposure', () => {
  const { r, boss, hose } = crossing()
  r.s.mission.mode=3
  for (const act of [0,1]) {
    boss.state=0
    boss.act=act
    assert.match(diverOrder(r.s).action,/Wait/)
    assert.equal(orderOf(r.s).progress,undefined)
  }
  r.world.round=20
  boss.state=1
  hose.tension=.5
  assert.match(diverOrder(r.s).detail,/Reinforced hose · 50%/)
  assert.equal(orderOf(r.s).progress,.5)
  boss.act=14
  boss.state=2
  boss.k=.8
  assert.equal(orderOf(r.s).action,'Aim for the helmet')
  assert.match(diverOrder(r.s).detail,/4 s/)
  r.s.mission.legacy=1
  assert.match(orderOf(r.s).detail,/5 s/)
  r.world.boss=0
  assert.equal(diverOrder(r.s),null)
})
