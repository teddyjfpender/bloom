import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Object3D, Vector3 } from 'three'
import { createMotion } from '../studio/motion.js'

const bytes = readFileSync(new URL('../studio/studio.wasm',import.meta.url))
const motion = await createMotion(await WebAssembly.compile(bytes))
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`)

test('pose and costume packet sizes agree with the Blood ABI',()=>{
  const src=readFileSync(new URL('../studio/motion.blood',import.meta.url),'utf8')
  const words={f32:1,u32:1}
  for(const [,type,fields] of src.matchAll(/@repr\(C\)[^{]*?pub struct (\w+) \{([^}]*)\}/g)){
    words[type]=0
    for(const [,child,n=1] of fields.matchAll(/\w+: \[?(\w+)(?:; (\d+))?/g)){
      assert.ok(words[child],child)
      words[type]+=words[child]*n
    }
  }
  assert.deepEqual(words,{f32:1, u32:1, MotionInput:34, MotionPose:50, MotionBoot:6, MotionHinge:8,
    ClothPoint:3, MotionPlant:4, MotionDrive:66, MotionPacket:212, SuitPacket:215040})
})

test('Bloodshot two-bone solver softens extension and preserves both link lengths',()=>{
  const rig=motion.allocate(0)
  for(const d of [0,.02,.36,.775,.839,.858,.897,1.33]){
    const h=rig.solve(d,.437,.422,.028)
    near(Math.hypot(h[4],h[5]),.437)
    near(Math.hypot(h[6]-h[4],h[5]),.422)
    if(d>.015 && d<.831) near(h[6],d)
    if(d>.831) assert.ok(h[6]<d && h[6]<=.859001)
    assert.ok(h[5]>-1e-7)
  }
  assert.throws(()=>rig.solve(.1,NaN,.2,.03),/Invalid limb/)
})

test('stance holds a fixed world anchor through forward, diagonal and lateral strides',()=>{
  for(const fps of [30,60,144]) for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI]) {
    const rig=motion.allocate(0), root=new Object3D()
    const forward=5.65*Math.cos(angle), strafe=5.65*Math.sin(angle)
    const last=[null,null]
    root.rotation.y=.68
    let contacts=0
    for(let frame=0;frame<fps*3;frame++) {
      root.translateX(strafe/fps).translateZ(-forward/fps)
      rig.step({forward,strafe},root,1/fps)
      if(frame<fps) continue
      for(const [i,b] of rig.boots.entries()) {
        const point = new Vector3(b.x,b.y,b.z).applyQuaternion(root.quaternion).add(root.position)
        if(b.support && last[i]) {
          assert.ok(point.distanceTo(last[i])<.00005)
          contacts++
        }
        last[i]=b.support ? point : null
      }
    }
    assert.ok(contacts>=6)
  }
})

test('the scarf keeps all twelve link lengths through turns, stalls and cuts',()=>{
  const root=new Object3D(), rig=motion.allocate(0)
  let lastTip
  for(let frame=0;frame<240;frame++){
    const cut=frame===160
    const dt=frame===80 ? .1 : 1/60
    root.rotation.y+=cut ? 2.6 : Math.sin(frame*.037)*.095
    rig.step({sprint:1,forward:8,strafe:3},root,dt)
    const {cloth}=rig
    for(const base of [0,21]){
      let previous
      for(let j=base;j<base+18;j+=3){
        const link=new Vector3().fromArray(cloth,j+3).sub(new Vector3().fromArray(cloth,j))
        near(link.length(),(base===0 ? .68 : .458)/6)
        link.normalize()
        if(previous) assert.ok(link.dot(previous)>.35,'folded through the previous link')
        previous=link
      }
    }
    const tip=new Vector3().fromArray(cloth,18)
    if(lastTip && !cut) assert.ok(tip.distanceTo(lastTip)<dt*5)
    lastTip=tip
  }
  rig.reset()
  const fresh=motion.allocate(0)
  for(const r of [rig,fresh]) r.step({},root,0)
  assert.deepEqual(rig.cloth,fresh.cloth)
})

test('weapon exchange, recoil, magazine seating and ground strikes follow the action clock',()=>{
  const rig=motion.allocate(0), root=new Object3D()
  const step=k=>rig.step(k,root,1/60)
  step({})
  assert.equal(step({weapon:1}).weapon,0)
  assert.ok(step({weapon:1}).draw>.9)
  assert.equal(step({weapon:1}).weapon,1)
  const shot=step({weapon:2,recoil:1})
  assert.equal(shot.weapon,2)
  assert.ok(shot.recoil>1)
  near(shot.draw,0)
  for(let i=0;i<15;i++) step({weapon:2})
  near(step({weapon:2}).recoil,0)
  const belt=step({weapon:2,reload:.35})
  assert.ok(belt.grab>.99 && belt.handoff>.99)
  const insert=step({weapon:2,reload:.66})
  assert.ok(insert.seat>.99 && insert.grab<.01)
  near(step({weapon:2,reload:.9}).handoff,0)
  const fall=y=>step({dive:1,air:true,vy:-14,floor:1.5,y:y+1.5}).strike
  near(fall(2),0)
  assert.ok(fall(.65)>.5)
  assert.ok(fall(.14)>.98)
  const land=step({slam:1,landedSpeed:14})
  near(land.strike,1)
  for(let i=0;i<4;i++) step({slam:.8})
  assert.ok(land.land>.96)
})

test('Bloodshot bakes crevice shade only between panels sharing a rigid attachment',()=>{
  const pos=[0,0,0, .01,0,0, 0,.01,0, -.1,-.1,.003, .1,-.1,.003, 0,.1,.003]
  const indices=[0,1,2,3,4,5]
  const rgb=new Float32Array(pos.length).fill(1)
  const normals=motion.finish(pos,indices,[0,1,3,1],rgb)
  assert.ok(rgb[0]<.72 && rgb[0]>.6)
  assert.equal(normals[2],32767)
  rgb.fill(1)
  motion.finish(pos,indices,[0,1,3,2],rgb)
  assert.ok(rgb.every(x=>x===1))
  assert.throws(()=>motion.finish(pos,indices,[0,1,7,2],rgb),/boundary/)
  assert.throws(()=>motion.finish(new Float32Array(49155),indices,[0,1],rgb),/budget/)
})
