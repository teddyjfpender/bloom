import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Bone, Mesh, BoxGeometry, MeshBasicMaterial, AdditiveBlending, CustomBlending, OneFactor, ZeroFactor} from 'three'
import { JointPalette, preserveMotion, rigidMotion, shutterFraction } from '../shutter.js'

test('a single bone sampler carries the prior rendered pose across skipped simulation ticks',()=>{
  const bones=Array.from({length:23},()=>new Bone())
  const palette=new JointPalette(bones)
  const translate=x=>{
    for(let i=0;i<bones.length;i++) bones[i].matrixWorld.makeTranslation(x,i,0)
  }
  translate(2)
  palette.update()
  palette.computeBoneTexture()
  const {image}=palette.boneTexture
  assert.equal(image.height,2*image.width)
  const previous=image.height*image.width*2
  const x=(i,offset=0)=>image.data[offset+i*16+12]
  assert.equal(x(22,previous),2)
  translate(3)
  translate(4)
  palette.update()
  assert.equal(x(0),4)
  assert.equal(x(22,previous),2)
  translate(75)
  palette.cut()
  palette.update()
  assert.equal(x(22,previous),75)
  assert.equal(palette.boneTexture.image.data,image.data)
  assert.ok(image.data.every(Number.isFinite))
})

test('exposure is zero for stops and cuts, and capped at nine milliseconds during play',()=>{
  for(const dt of [0,-1,NaN,.06,.4]) assert.equal(shutterFraction(dt,.5),0)
  for(const rate of [24,30,60,90,120,144,240]) {
    const gain=shutterFraction(1/rate,.55)
    assert.ok(gain>0 && gain<=.55)
    assert.ok(gain/rate<.00901)
    assert.equal(shutterFraction(1/rate,0),0)
  }
})

test('transparent sparks and alpha fades preserve opaque motion codes',()=>{
  for(const additive of [false,true]) {
    const m=new MeshBasicMaterial({transparent:true})
    if(additive) m.blending=AdditiveBlending
    preserveMotion(m)
    assert.equal(m.blending,CustomBlending)
    assert.equal(m.blendSrcAlpha,ZeroFactor)
    assert.equal(m.blendDstAlpha,OneFactor)
    if(additive) assert.equal(m.blendDst,OneFactor)
  }
})

test('a rigid item follows its preceding rendered transform and cuts on an equipment swap',()=>{
  const mesh=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  rigidMotion(mesh)
  const last=mesh.material.userData.lastObject
  mesh.matrixWorld.makeTranslation(1,2,3)
  mesh.onBeforeRender()
  assert.ok(last.equals(mesh.matrixWorld))
  mesh.onAfterRender()
  mesh.matrixWorld.makeTranslation(4,5,6)
  mesh.onBeforeRender()
  assert.equal(last.elements[12],1)
  mesh.onAfterRender()
  assert.equal(last.elements[12],4)
  mesh.geometry=new BoxGeometry(3,2,1)
  mesh.matrixWorld.makeTranslation(-6,0,2)
  mesh.onBeforeRender()
  assert.ok(last.equals(mesh.matrixWorld))
})
