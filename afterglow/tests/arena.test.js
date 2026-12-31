import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Object3D,Vector3,RepeatWrapping,LinearFilter,BoxGeometry,Mesh,OrthographicCamera,BufferAttribute,
  PerspectiveCamera,DoubleSide } from 'three'
import { generate } from '../studio/generate.js'
import { unpack } from '../studio/assets.js'
import { surveyFlight,cullDeck,createGarden } from '../arena.js'

const code=readFileSync(new URL('../studio/studio.wasm',import.meta.url))

test('the FFT tide volume wraps along both axes and smoothly across the loop boundary',async()=>{
  const {tide}=unpack(await generate(code))
  const {data,width,height,depth}=tide.image
  assert.deepEqual([width,height,depth],[64,64,16])
  assert.equal(data.length,width*height*depth*4)
  assert.equal(tide.minFilter,LinearFilter)
  assert.equal(tide.magFilter,LinearFilter)
  for(const w of [tide.wrapR,tide.wrapS,tide.wrapT]) assert.equal(w,RepeatWrapping)
  const slice=width*height*4
  for(let c=0;c<4;c++) {
    let lo=255, hi=0
    const delta=[]
    for(let k=0;k<depth;k++){
      let drift=0
      for(let j=c+k*slice;j<(k+1)*slice;j+=4) {
        lo=Math.min(lo,data[j])
        hi=Math.max(hi,data[j])
        drift+=Math.abs(data[j]-data[(j+slice)%data.length])
      }
      delta.push(drift/(width*height))
    }
    // Catch static frames, an accidentally duplicated end point, missing
    // foam or a phase jump when the GPU samples the loop seam.
    assert.ok(hi-lo>120)
    assert.ok(Math.min(...delta)>2)
    assert.ok(Math.max(...delta)<Math.min(...delta)*1.4)
  }
})

test('survey flight follows its heading and keeps clear of the combat deck',()=>{
  const craft=new Object3D(), last=new Vector3(), delta=new Vector3(), nose=new Vector3()
  for(let i=0;i<=2400;i++){
    surveyFlight(i/20,craft)
    const {x,y,z}=craft.position
    assert.ok(Math.hypot(x,z)>53 && y>21)
    if (i) {
      delta.copy(craft.position).sub(last)
      assert.ok(delta.length()<.2)
      nose.set(0,0,1).applyQuaternion(craft.quaternion)
      assert.ok(nose.dot(delta.normalize())>.97)
    }
    last.copy(craft.position)
  }
})

test('deck batches reject back faces and hidden cells without cutting the shadow pass',()=>{
  const mesh=new Mesh(new BoxGeometry(1,1,1))
  const {geometry}=mesh
  const {index,attributes:{normal}}=geometry
  const camera=new PerspectiveCamera(55,1,.01,100)
  const before=index.array.slice().sort()
  cullDeck(mesh,4)
  function draw(camera) {
    camera.updateMatrixWorld()
    mesh.onBeforeRender(null,null,camera)
    return geometry.drawRange.count
  }
  for(const p of [new Vector3(0,0,4),new Vector3(-5,0,0),new Vector3(0,6,0)]) {
    camera.position.copy(p)
    camera.lookAt(0,0,0)
    assert.equal(draw(camera),6)
    for (let i=0;i<6;i++) {
      assert.ok(new Vector3().fromBufferAttribute(normal,index.getX(i)).dot(p)>0)
    }
    const version=index.version
    assert.equal(draw(camera),6)
    assert.equal(index.version,version)
    camera.rotateY(Math.PI)
    assert.equal(draw(camera),0)
    assert.equal(draw(new OrthographicCamera()),index.count)
    assert.deepEqual(index.array.slice().sort(),before)
  }
  mesh.material.side=DoubleSide
  cullDeck(mesh,4,.92)
  camera.lookAt(0,0,0)
  assert.equal(draw(camera),index.count)
})

test('a moving joint can turn a hidden plate towards the viewer',()=>{
  const mesh=new Mesh(new BoxGeometry(1,1,1)), {geometry}=mesh
  const {position,normal}=geometry.attributes
  const joint=new BufferAttribute(new Float32Array(position.count*2),2)
  for(let i=0;i<position.count;i++) if(normal.getZ(i)<-.9) joint.setY(i,-1)
  geometry.setAttribute('joint',joint)
  cullDeck(mesh,4,1)
  const camera=new PerspectiveCamera(60,1,.01,100)
  camera.position.set(0,0,5)
  camera.updateMatrixWorld()
  mesh.onBeforeRender(null,null,camera)
  assert.equal(geometry.drawRange.count,12)
})

test('Blood keeps player and infected pressure trails separate from the elevated flowers',()=>{
  const garden=createGarden(new WebAssembly.Module(code))
  const {map,angles,roots}=garden
  roots.set([-7,1.35,5, 7,1.35,-5, -8,1.35,-14, 7,1.35,13])
  const pose={x:-7.42,y:0,z:5,slide:1}
  const crowd=[{x:-14,z:-8,active:true,kind:1},{x:6,z:9,active:false}]
  const depth=(x,z)=>map.image.data[4*(Math.floor(x*1.28+32)+64*Math.floor(z*1.28+32))+2]
  let t=0
  function advance(n) {
    for(let i=0;i<n;i++) garden.step(1/60,t+=1/60,0,pose,crowd)
  }
  advance(24)
  assert.ok(depth(-7.42,5)>200 && depth(-14,-8)>100)
  assert.equal(depth(6,9),0)
  assert.equal(angles[1],0)
  const version=map.version
  garden.step(0,t,0,pose,crowd)
  assert.equal(map.version,version)
  pose.y=1.35
  advance(8)
  assert.ok(angles[0]>.6 && angles[1]>.65)
  assert.ok(depth(-7.42,5)>50 && depth(-7.42,5)<210)
  pose.y=3.5
  advance(120)
  assert.ok(Math.abs(angles[1])<.001)
  assert.equal(depth(-7.42,5),0)
  assert.ok(depth(-14,-8)>100)
})

test('flower springs withstand long frames, landing impulses and a full wave at deck edges',()=>{
  const garden=createGarden(new WebAssembly.Module(code))
  const crowd=Array.from({length:32},(_,i)=>({active:true,x:i%2 ? 25 : -25,z:i*1.5-24,kind:i%3}))
  garden.roots.set([1,1.35,0,5,1.35,0,8,1.35,1,3,1.35,14])
  const pose={x:0,y:0,z:0,slam:1}
  let peak=0
  for(let i=0;i<90;i++) {
    pose.slam=Math.max(0,1-i/16)
    garden.step(i<16 ? 1/60 : .7,i/60,1,pose,crowd)
    assert.ok(garden.angles.every(v=>Number.isFinite(v) && Math.abs(v)<3))
    peak=Math.max(peak,garden.angles[0])
  }
  assert.ok(peak>.49)
  assert.equal(garden.map.image.data.length,64*64*4)
})

test('neutral contact field skips idle uploads and retires overlapping footfalls',()=>{
  const garden=createGarden(new WebAssembly.Module(code))
  const {map}=garden, initial=map.image.data.slice()
  const crowd=Array.from({length:32},()=>({x:0,z:0,active:true,kind:2}))
  const version=map.version
  garden.step(1/60,0,0,null,[])
  assert.equal(map.version,version)
  for(let i=0;i<120;i++) garden.step(1/60,i/60,0,{x:0,y:0,z:0},crowd)
  assert.notDeepEqual(map.image.data,initial)
  for(let i=0;i<120;i++) garden.step(1/60,2+i/60,0,null,[])
  assert.deepEqual(map.image.data,initial)
})

test('incremental deck index uploads match freshly culled views through an orbit and a rebake',()=>{
  const original=new BoxGeometry(18,8,16,7,3,6)
  const camera=new PerspectiveCamera(45,1,.01,100)
  const make=()=>{
    const mesh=new Mesh(original.clone())
    cullDeck(mesh,4)
    return mesh
  }
  const mesh=make()
  const {geometry}=mesh
  const uploaded=geometry.index.array.slice()
  let partial=false
  for(let i=0;i<=36;i++) {
    const angle=i*Math.PI/18
    const view=i===21?new OrthographicCamera():camera
    view.position.set(15*Math.sin(angle),5+2*Math.cos(3*angle),16*Math.cos(angle))
    view.lookAt(6*Math.cos(angle),0,0)
    view.updateMatrixWorld()
    const fresh=make()
    fresh.onBeforeRender(null,null,view)
    mesh.onBeforeRender(null,null,view)
    for(const {start,count} of geometry.index.updateRanges) {
      partial ||= start>0
      uploaded.set(geometry.index.array.subarray(start,start+count),start)
    }
    geometry.index.clearUpdateRanges()
    const count=geometry.drawRange.count
    assert.equal(count,fresh.geometry.drawRange.count)
    assert.deepEqual(uploaded.subarray(0,count),fresh.geometry.index.array.subarray(0,count))
  }
  assert.ok(partial)
})
