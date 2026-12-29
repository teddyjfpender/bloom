import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Object3D, Vector3 } from 'three'
import { createMotion } from '../studio/motion.js'

const bytes = readFileSync(new URL('../studio/studio.wasm',import.meta.url))
const motion = await createMotion(await WebAssembly.compile(bytes))
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`)

test('every motion packet offset agrees with the Blood ABI',()=>{
  const src=readFileSync(new URL('../studio/motion.blood',import.meta.url),'utf8')
  const words={f32:1}
  for(const [,type,fields] of src.matchAll(/@repr\(C\)[^{]*?pub struct (\w+) \{([^}]*)\}/g)){
    words[type]=0
    for(const [,child,n=1] of fields.matchAll(/\w+: \[?(\w+)(?:; (\d+))?/g)){
      assert.ok(words[child],child)
      words[type]+=words[child]*n
    }
  }
  assert.deepEqual(words,{f32:1, MotionInput:32, MotionPose:48, MotionBoot:6, MotionHinge:8,
    ClothPoint:3, MotionPlant:4, MotionDrive:66, MotionPacket:208})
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
