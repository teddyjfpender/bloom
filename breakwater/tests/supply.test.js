import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { heightAt } from '../data/map.js'
import { guns, BANDOLIER, reserveCapacity } from '../data/guns.js'
import { supplyOrder } from '../loop/orders.js'

function clearYard(weapon, x=-8, z=5.4) {
  const r=start(7,{weapon})
  r.world.open=511
  r.world.phase_t=100
  Object.assign(r.me,{x,y:heightAt(x,z),z})
  for(let i=0;i<125;i++) r.tick()
  return r
}

test('ammo preview shows the live classic and modern prices and never spends salvage',()=>{
  for (const weapon of [1,23]) {
    const r=clearYard(weapon), s=r.s.supply
    const money=r.me.salvage, tick=r.world.clock
    for (const p of r.deck.spots) if (p.kind===20) {
      for (const refit of [0,1]) {
        Object.assign(r.s.arms[0],{id:p.id,reserve:0,refit})
        r.ask(6,0)
        assert.deepEqual([s.tracking,s.gun,s.source,s.cost],[0,p.id,2,refit?4500:guns[p.id].price/2])
        assert.ok(s.distance>0,guns[p.id].name)
        assert.ok(supplyOrder(r.s).detail.includes(String(s.cost)))
      }
    }
    assert.equal(r.world.clock,tick)
    assert.equal(r.me.salvage,money)
  }
})
test('a sealed room has no arrow. Opening and resealing the passage update the same pin',()=>{
  const r=start(3,{weapon:22}), b=r.s.supply
  r.ask(6,1)
  assert.equal(b.tracking,1)
  assert.equal(b.distance,0)
  assert.equal(supplyOrder(r.s).action,'Lighthouse Court')
  assert.match(supplyOrder(r.s).detail,/Open a path/)
  r.world.open=511
  for (let n=0;n<80;n++) r.tick()
  assert.ok(b.distance>20)
  r.world.open=0
  for (let n=0;n<80;n++) r.tick()
  assert.equal(b.distance,0)
  r.ask(6,1)
  assert.equal(b.tracking,0)
})

test('only reachable cartridges with time left divert a pin, and touching them completes it',()=>{
  const r=start(2,{weapon:23}), b=r.s.supply, t=r.s.things[93]
  const a=r.s.arms[0], cash=r.me.salvage
  a.mods=BANDOLIER
  r.ask(6,1)
  Object.assign(t,{on:1,kind:13,state:1,x:20,z:4,y:1.2,ttl:22})
  r.ask(6,0)
  assert.equal(b.source,2,'behind a door')
  Object.assign(t,{x:-4,z:5.4,y:0,ttl:1.6})
  r.ask(6,0)
  assert.equal(b.source,2,'too late')
  t.ttl=19
  for(let i=0;i<8;i++) r.tick()
  assert.equal(b.source,1)
  assert.equal(b.cost,0)
  assert.ok(b.expires>18)
  assert.match(supplyOrder(r.s).detail,/Free cartridges/)
  t.on=0
  for(let i=0;i<8;i++) r.tick()
  assert.equal(b.source,2)
  Object.assign(t,{on:1,x:r.me.x,z:r.me.z})
  r.tick()
  assert.equal(a.reserve,reserveCapacity(a))
  assert.equal(b.tracking,0)
  assert.equal(r.me.salvage,cash)
})

test('tracking follows the plated gun while firing the other one and clears on replacement',()=>{
  const r=clearYard(23), b=r.s.supply
  Object.assign(r.s.arms[1],{id:25,mag:20,reserve:10})
  r.s.arms[0].refit=1
  r.ask(6,1)
  r.tick(['swap'])
  for(let n=0;n<45;n++) r.tick()
  assert.equal(r.me.slot,1)
  r.tick(['fire'])
  r.ask(6,0)
  assert.deepEqual([b.gun,b.cost,b.tracking],[23,4500,1])
  r.s.arms[0].id=21
  r.tick()
  assert.equal(b.tracking,0)
  assert.equal(b.gun,0)
})

test('the marker survives tight corners and a low plinth leads to a vault with a real rack purchase',()=>{
  // The last seven starts come from live runs where the marker
  // disappeared near a crate, wreck, stair, wall or turbine corner.
  for(const [x,z,id] of [
    [-33.68,27.32,22],[34.68,-3.68,26],[-29.68,14.68,22],[-1.71,10.82,26],
    [16,31.32,23],[-27.5,19.8,24],[23.5,22.84,26],[12.11,28.68,22],
    [15.5,1.54,23],[-4.82,-17.82,25],[-27.32,19.72,26]
  ]) {
    const r=clearYard(id,x,z), b=r.s.supply, a=r.s.arms[0]
    r.me.salvage=5000
    Object.assign(a,{refit:1,mag:1,reserve:0})
    r.ask(6,1)
    assert.ok(b.distance>0,[x,z,id].join('/'))
    let yaw=r.me.yaw, vaulted=false
    for (let i=0;i<1320 && b.tracking;i++) {
      const near=Math.hypot(b.x-r.me.x,b.z-r.me.z)<1.65
      r.face(near?b.x:b.guide_x,near?b.z:b.guide_z)
      const delta=r.input.yaw-yaw, turn=Math.atan2(Math.sin(delta),Math.cos(delta))
      yaw+=Math.max(-.096,Math.min(.096,turn))
      r.input.yaw=yaw
      const at=r.me.use_kind===20 && r.me.use_id===id
      const jump=b.climb && Math.abs(turn)<.5 && i%4===0
      r.tick(at?['use']:jump?['sprint','jump']:['sprint'],[0,!at && b.distance>0 && Math.abs(turn)<.7 ? 1:0])
      if (r.me.mantle>0) vaulted=true
    }
    if (x===-1.71) assert.ok(vaulted)
    assert.equal(b.tracking,0)
    assert.equal(r.me.salvage,500)
    assert.equal(a.reserve,reserveCapacity(a))
  }
})

test('a corner by the court steps gives no shortcut through a sealed door',()=>{
  const r=clearYard(23,15.5,1.54), b=r.s.supply
  r.s.arms[0].reserve=0
  r.world.open=0
  r.run(90)
  r.ask(6,1)
  assert.equal(b.distance,0)
  r.world.open=1<<4 // D5, the steps from the court to the yard
  r.run(90)
  assert.ok(b.distance>0)
  assert.ok(Math.hypot(b.guide_x-r.me.x,b.guide_z-r.me.z)>.15)
  r.world.open=0
  r.run(90)
  assert.equal(b.distance,0)
})

test('the chart leaves other missions, full guns and non-ammunition machines alone',()=>{
  for (const mode of [0,1,2,3,4]) {
    const r=start(17,{weapon:21,mode})
    if (mode) r.s.arms[0].reserve=0
    r.ask(6,1)
    assert.equal(supplyOrder(r.s),null)
    assert.equal(r.s.supply.tracking,0)
  }
  const r=start(13)
  Object.assign(r.s.arms[0],{id:1,reserve:0})
  r.ask(6,1)
  assert.match(supplyOrder(r.s).detail,/cartridges/)
  r.s.arms[0].id=8
  r.tick()
  r.ask(6,1)
  assert.equal(supplyOrder(r.s),null)
})
