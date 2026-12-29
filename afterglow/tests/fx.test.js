import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color, InstancedMesh, Matrix4 } from 'three'
import { uploadInstances } from '../fx.js'
import { squall } from '../daylight.js'

test('particle uploads shrink with the live prefix and skip empty batches',()=>{
  const pool=new InstancedMesh(undefined,undefined,384)
  pool.setMatrixAt(0,new Matrix4())
  pool.count=1
  uploadInstances(pool)
  assert.equal(pool.instanceColor,null)
  assert.deepEqual(pool.instanceMatrix.updateRanges,[{start:0,count:16}])
  pool.setColorAt(0,new Color())
  for(const n of [384,6,0,10]){
    pool.count=n
    const attributes=[pool.instanceColor,pool.instanceMatrix]
    const versions=attributes.map(a=>a.version)
    uploadInstances(pool)
    assert.equal(pool.visible,n!==0)
    attributes.forEach((a,i)=>{
      assert.equal(a.version,versions[i]+Number(n!==0))
      if(n) assert.deepEqual(a.updateRanges,[{start:0,count:n*a.itemSize}])
    })
  }
})

test('both ends of every rain streak share a single deterministic seed',()=>{
  const data=Uint8Array.from({length:256*256*4},(_,i)=>i%251)
  const rain=squall({weather:{image:{data}}},{})
  const position=rain.geometry.attributes.position
  assert.ok(!rain.visible && !rain.material.depthWrite)
  assert.equal(position.count,5600)
  assert.ok(position.array.every(v=>v>=0 && v<=1))
  for(let i=0;i<position.count;i+=2){
    assert.equal(position.getX(i),position.getX(i+1))
    assert.equal(position.getY(i),position.getY(i+1))
    assert.equal(position.getZ(i),position.getZ(i+1))
  }
})
