import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSparks, sparkBatch } from '../studio/particles.js'
import { Scene } from 'three'
const code=new WebAssembly.Module(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))
const hit={x:2,y:3,z:4,nx:-1}

test('Bloodshot emitter respects surface normals, packed colour and exact drag',()=>{
  const a=createSparks(code), b=createSparks(code)
  for(const pool of [a,b]) pool.spray(hit,64,0xeeaa22,7)
  assert.equal(a.step(.05),64)
  b.step(.025)
  b.step(.025)
  for(let i=0;i<64*8;i++){
    assert.ok(Math.abs(a.gpu[i]-b.gpu[i])<1e-5)
    if(i%8===4) assert.ok(a.gpu[i]<0)
  }
  assert.equal(a.gpu[11],0xeeaa22)
  const before=a.gpu.slice()
  a.reset()
  assert.equal(a.step(.05),0)
  a.spray(hit,64,0xeeaa22,7)
  a.step(.05)
  assert.deepEqual(a.gpu,before)
})

test('spray rebounds at floor, survives overflow and retires the GPU batch',()=>{
  const scene=new Scene(), pool=sparkBatch(scene,code)
  const mesh=scene.children[0], g=mesh.geometry
  const data=g.attributes.spark.data
  pool.spray({x:0,y:.03,z:0,ny:-1},1000,0xeeaa22,3)
  pool.update(.04)
  assert.equal(g.instanceCount,384)
  for(let i=0;i<384;i++){
    assert.ok(data.array[i*8+1]>=0)
    assert.ok(data.array[i*8+5]>0)
  }
  for(let i=0;i<6;i++) pool.update(.1)
  assert.equal(mesh.visible,false)
  pool.spray(hit,3,0x2585de,3)
  pool.update(.01)
  assert.deepEqual(data.updateRanges,[{start:0,count:24}])
  assert.equal(mesh.material.depthWrite,false)
})
