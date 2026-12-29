import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { trails,shockwave } from '../trails.js'
import { obstruction } from '../render.js'

test('dash streaks follow the actual joints, expire by time and cut on resets and steady mode',()=>{
  const root=new T.Group(),scene=new T.Scene()
  const bones=['foot-1','foot1','gun'].map(name=>Object.assign(new T.Bone(),{name}))
  root.add(...bones)
  root.skeleton=new T.Skeleton(bones)
  const track=trails(scene,{root})
  const mesh=scene.children[0], geo=mesh.geometry
  const p={dash:1}
  track.update(.02,p,false)
  assert.equal(mesh.visible,false)
  root.position.z=1
  track.update(.02,p,false)
  assert.equal(mesh.visible,true)
  assert.equal(geo.drawRange.count,12)
  assert.ok(Math.abs(geo.attributes.position.getZ(0)-1.037)<1e-5)
  assert.ok(Math.abs(geo.attributes.position.getZ(2)-.037)<1e-5)
  for(let i=0;i<8;i++) track.update(.02,{},false)
  assert.equal(mesh.visible,false)
  track.update(.02,p,false)
  track.update(.02,p,true)
  assert.equal(mesh.visible,false)
  track.update(.02,p,false)
  assert.equal(mesh.visible,false)
  for(let i=0;i<64;i++) track.update(.003,{dive:1},false)
  assert.ok(geo.drawRange.count<=geo.index.count)
  track.reset()
  assert.equal(mesh.visible,false)
})

test('slam wave terminates at near face of blocking walls and passes over low cover',()=>{
  const scene=new T.Scene()
  const cover=[[0,-2,2,1,1]]
  const walls=[{active:true,x:3,z:0,width:2,depth:2,height:3}]
  const wave=shockwave(scene,cover,walls,obstruction)
  const mesh=scene.children[0], stop=mesh.geometry.attributes.stop
  const e={x:0,y:0,z:0,value:4}
  wave.fire(e)
  wave.update(1/60)
  assert.equal(mesh.visible,true)
  assert.equal(stop.getX(0),.5)
  assert.equal(stop.getX(36),.375)
  assert.equal(stop.getX(72),1)
  walls[0].active=false
  wave.fire({...e,y:1})
  assert.equal(stop.getX(0),1)
  assert.equal(stop.getX(36),1)
  wave.reset()
  assert.equal(mesh.visible,false)
})
