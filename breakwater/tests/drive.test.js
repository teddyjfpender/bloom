import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { yard } from './yard.js'
import { kin } from '../data/kin.js'

test('equal footing builds force, heavy bodies accelerate later and braking cannot pull a foot backwards', () => {
  const { e, s } = start(11), out = e.blood_alloc(600 * 4,16)
  const before = s.u.slice(), traces = []
  for (const mass of [kin[0].mass,kin[3].mass,kin[7].mass]) {
    e.drive_sample(s.ptr,out,120,mass,7,29,4,60)
    const v = new Float32Array(e.memory.buffer,out,120).slice()
    assert.equal(v[3],0)
    assert.ok(v[4] > 0 && v[5]-v[4] > v[4])
    assert.ok(v[59] > 6.99 && v[60] < v[59])
    for (let i = 1; i < v.length; i++) {
      assert.ok(v[i] >= 0 && v[i] <= 7)
      assert.ok(i < 60 ? v[i] >= v[i-1] : v[i] <= v[i-1])
    }
    assert.equal(v.at(-1),0)
    for (const light of traces) {
      assert.ok(v[14] < light[14])
      assert.ok(v[72] > light[72])
    }
    traces.push(v)
  }
  assert.deepEqual(s.u,before,'preview must not alter a live Watch')
})

test('the live Hand leans into a quarter turn and is at running speed within a third of a second', () => {
  const r = yard(0,{x:8,z:13})
  r.world.left = 0
  const f = r.foe(8,1,{ yaw:-1.55 }), omega = [], speed = []
  for (let i=0; i<25; i++) {
    const yaw = f.yaw
    r.tick()
    omega.push((f.yaw-yaw)*60)
    speed.push(Math.hypot(f.vx,f.vz))
  }
  assert.ok(omega[0] > 0 && omega[0] < omega[1] && omega[1] < omega[3])
  assert.ok(Math.max(...omega) <= kin[0].turn + .001 && Math.abs(omega.at(-1)) < .3)
  assert.ok(speed[0] > 0 && speed[0] < .35)
  assert.ok(speed[19] > kin[0].run * .97)
})

test('contacts move the lighter body farther, regardless of which actor was drawn first', () => {
  for (const [i,j] of [[0,3],[3,0],[0,0]]) {
    const r = yard(0,{x:3,z:13})
    const a = r.foe(3,4,{kind:i}), b = r.foe(3.4,4,{kind:j})
    r.tick()
    assert.ok(b.x-a.x >= kin[i].girth+kin[j].girth)
    assert.ok(Math.abs((3-a.x)*kin[i].mass - (b.x-3.4)*kin[j].mass) < .001)
  }
})

test('a Lantern in lure range does not strand the wave when the keeper waits', () => {
  // Lure mode and walk speed are initialised on entry, in private memory.
  const r = start(5)
  r.world.open = 511
  r.ask(3,5)
  let f
  for (let i=0; !f && i<1500; i++) {
    r.me.hp = 100
    r.tick()
    f = r.s.foes.find(a => a.on && a.kind===6 && a.act===9 && a.state===1)
  }
  assert.ok(f)
  for (const other of r.s.foes) if (other !== f) other.on = 0
  r.world.left = 0
  Object.assign(f,{x:3,y:0,z:3})
  Object.assign(r.me,{x:3,y:0,z:12})
  r.run(90)
  assert.equal(f.act,9)
  assert.ok(f.z < 3.1)
  const events = r.run(240)
  assert.ok(events.some(e => e.tag === 39 && e.value < 6.5))
  assert.notEqual(f.act,9)
})
