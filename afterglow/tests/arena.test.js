import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Object3D,Vector3,RepeatWrapping,LinearFilter,BoxGeometry,Mesh,OrthographicCamera,
  PerspectiveCamera,DoubleSide } from 'three'
import { generate } from '../studio/generate.js'
import { unpack } from '../studio/assets.js'
import { surveyFlight,cullDeck } from '../arena.js'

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
