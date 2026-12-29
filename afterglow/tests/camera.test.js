import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { obstruction, shoulderCamera } from '../render.js'
import { createSim } from '../sim/sim.js'
import { readFileSync } from 'node:fs'
import { cover } from '../arena.js'

const player={x:0,y:0,z:0,crouch:0,slide:0,recoil:0,sprint:0,dash:0}

test('camera arm sweeps against walls, clears low cover and handles parallel rays',()=>{
  const eye=new Vector3(0,1.75,0), arm=new Vector3(0,0,3)
  assert.equal(obstruction(eye,arm,0,2,3,1,1),1)
  assert.equal(obstruction(eye,arm,4,2,3,1,3),1)
  assert.equal(obstruction(eye,arm,0,-2,3,1,3),1)
  assert.ok(obstruction(eye,arm,0,2,3,1,3)<.5)
  const camera=new PerspectiveCamera()
  const control=shoulderCamera(camera,[])
  const k={yaw:0,pitch:0,side:1}
  control.follow(player,k,[{active:true,x:0,z:2,width:4,depth:1,height:3}],1/60)
  assert.ok(camera.position.z<1.4)
  control.follow(player,k,[],1/60)
  assert.ok(camera.position.z>1.4 && camera.position.z<2.4)
})

test('aim is centered after switching shoulders, crouching and pitching down',()=>{
  const camera=new PerspectiveCamera()
  const control=shoulderCamera(camera,[])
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
  shoulderCamera(cam,cover).follow(sim.player,k,[],1/60)
  sim.step(k)
  assert.ok(sim.events.some(e=>e.type==='hit'||e.type==='crit'))
})
