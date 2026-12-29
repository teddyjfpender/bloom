import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { obstruction, shoulderCamera } from '../render.js'
import { createSim } from '../sim/sim.js'
import { readFileSync } from 'node:fs'
import { cover } from '../arena.js'

const code=new WebAssembly.Module(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))
const player={x:0,y:0,z:0,crouch:0,slide:0,recoil:0,sprint:0,dash:0}

test('camera arm sweeps against walls, clears low cover and handles parallel rays',()=>{
  const eye=new Vector3(0,1.75,0), arm=new Vector3(0,0,3)
  assert.equal(obstruction(eye,arm,0,2,3,1,1),1)
  assert.equal(obstruction(eye,arm,4,2,3,1,3),1)
  assert.equal(obstruction(eye,arm,0,-2,3,1,3),1)
  assert.ok(obstruction(eye,arm,0,2,3,1,3)<.5)
  const camera=new PerspectiveCamera()
  const control=shoulderCamera(camera,[],code)
  const k={yaw:0,pitch:0,side:1}
  control.follow(player,k,[{active:true,x:0,z:2,width:4,depth:1,height:3}],1/60)
  assert.ok(camera.position.z<1.4)
  control.follow(player,k,[],1/60)
  assert.ok(camera.position.z>1.4 && camera.position.z<2.4)
})

test('aim is centered after switching shoulders, crouching and pitching down',()=>{
  const camera=new PerspectiveCamera()
  const control=shoulderCamera(camera,[],code)
  const k={yaw:Math.PI/3,pitch:.85,side:-1,aim:true}
  control.follow({...player,crouch:1},k,[],1)
  assert.ok(camera.position.y>=.1399)
  assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(k.direction)<1e-6)
  assert.ok(camera.fov<41)
})

test('initial shoulder view can land a shot exactly at the reticle',async()=>{
  const sim=await createSim(cover,readFileSync(new URL('../sim/sim.wasm',import.meta.url)))
  const cam=new PerspectiveCamera(57,16/9)
  const k={yaw:0,pitch:-.045,side:1,fire:true}
  shoulderCamera(cam,cover,code).follow(sim.player,k,[],1/60)
  sim.step(k)
  assert.ok(sim.events.some(e=>e.type==='hit'||e.type==='crit'))
})

test('shoulder remains on the aim axis throughout a moving vault and landing',()=>{
  const camera=new PerspectiveCamera(57,16/9)
  const boom=shoulderCamera(camera,[],code)
  const k={yaw:0,pitch:-.18,side:1}
  for(let i=0;i<70;i++){
    const mantle=Math.min(1,i/35)
    const p={...player,y:Math.min(1.4,Math.max(0,(50-i)*.09),i*.09),
      vy:i<17?5:i>34&&i<50?-5:0,landedSpeed:i===50?6:0,mantle}
    boom.follow(p,k,[],1/60)
    const y=camera.position.y
    boom.follow(p,k,[],0)
    assert.equal(camera.position.y,y)
    assert.ok(y>=.14 && Number.isFinite(y))
    assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(k.direction)<1e-6)
  }
})

test('shoulder retracts sideways at a door without forcing the ranger out of view',()=>{
  const camera=new PerspectiveCamera(57,16/9)
  const boom=shoulderCamera(camera,[[1,1,1.14,3,3]],code)
  const k={yaw:0,pitch:0,side:1}
  for(let i=0;i<90;i++) {
    assert.ok(boom.follow(player,k,[],1/60))
    assert.ok(camera.position.x<.291 && camera.position.x>.19)
    assert.ok(camera.position.z>2.4)
  }
  const x=camera.position.x
  boom.follow({...player,x:-2},k,[],1/60)
  assert.ok(camera.position.x+2 > x && camera.position.x+2 < .45)
})

test('a sprung hit is causal, bounded and resettable, with the reticle on the ballistic ray',()=>{
  const cam=new PerspectiveCamera(57,16/9), boom=shoulderCamera(cam,[],code)
  const k={yaw:0,pitch:0,side:1}, dt=1/60
  const sample=()=>{
    boom.follow(player,k,[],dt)
    return cam.position.clone()
  }
  const rest=sample()
  boom.event({type:'slam'},player,0,1)
  boom.follow(player,k,[],0)
  assert.ok(cam.position.equals(rest))
  const low=sample()
  assert.ok(low.y<rest.y-.05 && low.z>rest.z+.05)
  assert.ok(cam.getWorldDirection(new Vector3()).distanceTo(k.direction)<1e-6)
  const half=.5*(rest.y+low.y)
  boom.follow(player,k,[],0,.5)
  assert.ok(Math.abs(cam.position.y-half)<.001)
  for(let i=0;i<120;i++) {
    if(i%3===0) boom.event({type:'shot',kind:1},player,0,1)
    sample()
    assert.ok(Math.abs(cam.rotation.z)<.053)
  }
  boom.reset()
  assert.ok(sample().equals(rest))
})

test('steady mode suppresses motion impulses and banking without affecting shoulder or aim',()=>{
  const cam=new PerspectiveCamera(), boom=shoulderCamera(cam,[],code)
  const k={yaw:0,pitch:0,side:1}
  boom.amount=0
  for(let i=0;i<40;i++) {
    boom.event({type:'slam'},player,0,1)
    boom.follow({...player,vx:6,dash:.5},k,[],1/60)
    assert.equal(boom.shutter,0)
    assert.equal(Math.abs(cam.rotation.z),0)
    assert.equal(cam.fov,57)
  }
  k.side=-1
  k.aim=true
  for(let i=0;i<15;i++) boom.follow(player,k,[],1/60)
  assert.ok(cam.position.x<-.4)
  assert.equal(boom.aim,1)
  assert.equal(cam.fov,40)
})

test('a diving strike keeps the contact patch above the HUD without changing aim',()=>{
  const camera=new PerspectiveCamera(57,16/9)
  const control=shoulderCamera(camera,[],code)
  const k={yaw:0,pitch:-.045,side:1}
  const down=new Vector3(0,Math.sin(k.pitch),-Math.cos(k.pitch))
  for(let i=0;i<=12;i++){
    control.follow({...player,dive:Math.min(1,i/10),vy:-11},k,[],1/60)
  }
  control.follow({...player,slam:1},k,[],1/60)
  camera.updateMatrixWorld()
  const contact=new Vector3().project(camera)
  assert.ok(contact.y>-.82 && contact.y<-.45)
  assert.ok(down.distanceTo(k.direction)<1e-6)
  for(let i=0;i<30;i++) control.follow(player,k,[],1/60)
  assert.ok(Math.abs(camera.position.z-2.45)<.03)
})

test('narrow portrait keeps the head in shot without offsetting the centre ray',()=>{
  for(const side of [-1,1]) {
    const camera=new PerspectiveCamera(57,390/844)
    const boom=shoulderCamera(camera,[],code)
    const keys={side,pitch:-.045,yaw:0}
    for(let i=0;i<120;i++) boom.follow(player,keys,[],1/60)
    camera.updateMatrixWorld()
    const head=new Vector3(0,1.59,0).project(camera)
    assert.ok(Math.abs(head.x)<.61 && head.x*side<-.23)
    const sight=camera.position.clone().addScaledVector(keys.direction,20).project(camera)
    assert.ok(Math.abs(sight.x)+Math.abs(sight.y)<1e-6)
  }
})
