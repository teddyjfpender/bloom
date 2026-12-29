import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { lighting } from '../daylight.js'
import { wear, impactLight } from '../wear.js'

test('burns follow wall slots through compaction, repair and reuse',()=>{
  const shared=new T.MeshStandardMaterial()
  const batch=new T.InstancedMesh(new T.BoxGeometry(),shared,12)
  const damage=wear(batch)
  assert.notEqual(batch.material,shared)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  batch.material.onBeforeCompile(shader)
  const marks=shader.uniforms.marks.value
  const contact=(wall,x,type='dent')=>damage.event({type,x,y:1,z:2,wall},3)
  damage.bind(0,1)
  damage.bind(1,3)
  contact(-1,50)
  contact(1,18)
  for(let i=1;i<=6;i++) contact(3,i,'shot')
  contact(1,18,'break')
  damage.bind(0,3)
  const offset=batch.geometry.attributes.hitRow.getX(0)*4
  assert.ok(marks.subarray(0,offset).every(x=>!x))
  assert.deepEqual([0,4,8,12].map(k=>marks[offset+k]),[6,5,4,3])
  for(const type of ['repair','build','break']){
    contact(3,3,'bump')
    contact(3,0,type)
    assert.ok(marks.every(x=>!x))
  }
  contact(11,1,'pierce')
  damage.reset()
  assert.ok(marks.every(x=>!x))
})

test('impact light favours strong contacts, suppresses weak hits, decays and respects steady mode',()=>{
  const uniforms=lighting({})
  const light=impactLight(uniforms),pos=uniforms.impact.value
  const slam={x:1,y:0,z:7,ny:1,type:'slam'}
  assert.equal(pos.w,0)
  light.event(slam)
  light.event({type:'shot',x:55,y:24,z:24,kind:1,value:1})
  assert.deepEqual(pos.toArray(),[1,.19,7,5])
  light.update(.02,false)
  assert.ok(Math.abs(pos.w-5*Math.exp(-.2))<1e-5)
  light.update(.02,true)
  assert.equal(pos.w,0)
  light.reset()
  light.event({type:'shot',kind:1,value:0,x:1,y:5,z:8})
  assert.equal(pos.w,0)
  light.event(slam)
  for(let i=0;i<60;i++) light.update(1/60,false)
  assert.equal(pos.w,0)
})
