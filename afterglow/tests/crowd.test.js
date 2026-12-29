import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene, PerspectiveCamera, ShaderLib } from 'three'
import { createCrowd } from '../crowd.js'
import { createEnemy } from '../actors.js'
import { createMotion } from '../studio/motion.js'

const motion=await createMotion(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))
const camera=new PerspectiveCamera(58,16/9,.05,120)
camera.position.set(0,1.35,8)
function palette(material) {
  const shader={...ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader.uniforms.poses.value.image
}

test('the pose texture uses stable slots through reordering, damage, culling and reuse',()=>{
  const a=createEnemy(0,motion), b=createEnemy(0,motion)
  const scene=new Scene(), n=a.root.skeleton.bones.length
  const crowd=createCrowd(scene,32,n)
  crowd.prepare(a)
  crowd.prepare(b)
  const [mesh,shadow]=scene.children
  assert.equal(scene.children.length,2)
  const {data,width,height}=palette(mesh.material)
  assert.equal(width,n*8)
  assert.equal(height,32)
  const current=slot=>data.slice(slot*32*n,(slot*32+16)*n)
  const previous=slot=>data.slice((slot*32+16)*n,(slot+1)*32*n)
  const add=(slot,rig,x,hit=0)=>{
    rig.root.position.x=x
    rig.update({distance:6,hit},1/60)
    crowd.add(slot,rig)
  }
  crowd.begin(camera)
  add(31,a,-2)
  add(0,b,2,1)
  crowd.finish()
  assert.equal(mesh.geometry.instanceCount,2)
  assert.equal(shadow.geometry.instanceCount,2)
  const stream=mesh.geometry.attributes.rowTint
  assert.equal(stream.getX(0),31)
  assert.equal(stream.getY(0),0)
  assert.ok(stream.getY(1)>.5)
  const before=current(31)
  assert.deepEqual(before,previous(31))
  assert.notDeepEqual(before,current(0))
  crowd.begin(camera)
  add(0,b,1)
  add(31,a,-1)
  crowd.finish()
  assert.equal(stream.getX(0),0)
  assert.deepEqual(previous(31),before)
  assert.notDeepEqual(current(31),before)
  a.root.skeleton.update()
  assert.deepEqual(current(31),a.root.skeleton.boneMatrices)
  crowd.begin(camera)
  add(31,a,27)
  crowd.finish()
  assert.equal(mesh.visible,false)
  assert.equal(shadow.visible,true)
  crowd.begin(camera)
  add(31,a,-3)
  crowd.finish()
  assert.deepEqual(previous(31),current(31))
  crowd.begin(camera)
  add(31,b,1)
  crowd.finish()
  assert.deepEqual(previous(31),current(31))
  crowd.clear()
  assert.equal(scene.children.length,0)
})

test('both levels of all themed strains share a hull and the same joint layout',()=>{
  const scene=new Scene()
  const rigs=[0,1,2].map(kind=>createEnemy(kind,motion))
  const n=rigs[0].root.skeleton.bones.length
  const crowd=createCrowd(scene,32,n)
  for(let era=0;era<4;era++){
    crowd.clear()
    crowd.begin(camera)
    for(const [slot,rig] of rigs.entries()){
      rig.equip(era)
      assert.equal(rig.root.skeleton.bones.length,n)
      rig.update({distance:5},1/60)
      crowd.add(slot,rig)
      rig.update({distance:42},1/60)
      crowd.add(slot+3,rig)
    }
    crowd.finish()
    assert.equal(scene.children.length,9)
    assert.equal(scene.children.filter(m=>m.visible && m.castShadow).length,3)
    assert.equal(scene.children.filter(m=>m.visible && !m.castShadow).length,6)
  }
})
