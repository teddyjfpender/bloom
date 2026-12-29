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

const side={x:0,y:6,z:0,nx:1}
const panel=[.25,0,.001,30,12]

function volley(boxes,dir,frames=1) {
  const pool=createSparks(code,boxes)
  pool.spray(dir,384,0xff7722,48)
  for(let i=0;i<frames;i++) assert.equal(pool.step(.1/frames),384)
  assert.equal(pool.gpu.length,384*8)
  return pool.gpu
}

test('swept sparks strike the nearest millimetre panel from either side of both axes',()=>{
  for(const axis of [0,2]) for(const sign of [1,-1]) {
    const dir={...side,nx:axis===0?sign:0,nz:axis===2?sign:0}
    const wall=d=>axis===0?[sign*d,0,.001,30,12]:[0,sign*d,30,.001,12]
    const free=volley([],dir)
    const gpu=volley([wall(.35),wall(.25)],dir)
    const split=volley([wall(.25),wall(.35)],dir,5)
    for(let j=0;j<gpu.length;j++) assert.ok(Math.abs(gpu[j]-split[j])<.00003)
    for(let j=0;j<gpu.length;j+=8) {
      assert.ok(sign*free[j+axis]>.35)
      assert.ok(sign*gpu[j+axis]+gpu[j+7]<.2495)
      // Restitution varies per seed. Linear drag commutes with the
      // reflection and the tangential velocity retains exactly 68%.
      const bounce=-gpu[j+4+axis]/free[j+4+axis]
      assert.ok(bounce>.289 && bounce<.531)
      assert.ok(Math.abs(gpu[j+6-axis]-.68*free[j+6-axis])<.00002)
    }
  }
})

test('falling embers rebound on the roof and use the remainder of the same frame',()=>{
  const down={...side,y:4,nx:0,ny:-1}
  const stack=[[0,0,30,30,3.75]]
  const gpu=volley(stack,down), split=volley(stack,down,5)
  for(let j=0;j<gpu.length;j++) assert.ok(Math.abs(gpu[j]-split[j])<.0002)
  for(let j=0;j<gpu.length;j+=8) {
    assert.ok(gpu[j+1]>3.75+gpu[j+7] && gpu[j+5]>0)
  }
  // A shot travelling over short cover must remain ballistic.
  const over={...side,y:10}
  assert.deepEqual(volley([[.25,0,.001,30,1.35]],over),volley([],over))
})

test('a curved trajectory can clear a lip intersected by its straight chord',()=>{
  const launch=boxes=>{
    const pool=createSparks(code,boxes)
    pool.spray(side,1,0xff7722,15)
    pool.step(0)
    const start=pool.gpu.slice(0,8)
    pool.step(.1)
    return {start,end:pool.gpu.slice(0,8)}
  }
  const {start,end}=launch([])
  const x=(start[0]+end[0])/2+start[7]+.0005
  const chord=(start[1]+end[1])/2-start[7]
  // The first spark is rising. At the midpoint, its arc is 15 mm
  // above the chord. Raise only the lip to turn a clear shot into a hit.
  assert.deepEqual(launch([[x,0,.001,8,chord+.008]]).end,end)
  assert.ok(launch([[x,0,.001,8,chord+.025]]).end[4]<0)
})

test('birth inside a new wall pushes outward without reversing outgoing velocity',()=>{
  const born=volley([[0,0,.1,30,12]],side), free=volley([],side)
  for(let j=0;j<born.length;j+=8) {
    assert.ok(born[j]>free[j]+.034)
    assert.equal(born[j+4],free[j+4])
  }
})

test('a fast volley cannot escape a narrow slot after repeated ricochets',()=>{
  const pool=createSparks(code,[[.05,0,.01,40,40],[-.05,0,.01,40,40]])
  pool.spray({...side,y:20},384,0x2266ff,190)
  assert.equal(pool.step(.1),384)
  for(let j=0;j<pool.gpu.length;j+=8){
    assert.ok(Math.abs(pool.gpu[j])+pool.gpu[j+7]<.045)
    assert.ok(Number.isFinite(pool.gpu[j+4]))
  }
})

test('live defenses can appear, disappear and reuse a slot without changing the GPU upload',()=>{
  const scene=new Scene()
  const walls=Array.from({length:12},()=>({active:false}))
  const wall=walls[11]
  Object.assign(wall,{x:.25,z:0,width:.001,depth:30,height:12})
  const far=Array(64).fill([80,80,4,4,2])
  const pool=sparkBatch(scene,code,far,walls)
  const stream=scene.children[0].geometry.attributes.spark.data
  function fire(active,x) {
    pool.reset()
    wall.active=!active
    pool.spray(side,32,0xffcc00,48)
    pool.update(.001)
    Object.assign(wall,{active,x})
    pool.update(.099)
    assert.equal(stream.array.length,384*8)
    assert.deepEqual(stream.updateRanges,[{start:0,count:32*8}])
    for(let i=0;i<32;i++) assert.equal(stream.array[i*8+4]<0,active && x===.25)
  }
  fire(true,.25)
  fire(false,.25)
  fire(true,20)
  assert.throws(()=>createSparks(code,[...far,panel]),RangeError)
  assert.throws(()=>createSparks(code,[],[...walls,wall]),RangeError)
  assert.throws(()=>createSparks(code,[[0,0,1,NaN,1]]),RangeError)
})
