// Run with node tools/rigs.mjs [checkout]. The optional checkout lets
// this identical harness measure the earlier JS-only rig on the same host.
import assert from 'node:assert/strict'
import { existsSync,readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const root=process.argv[2] ? pathToFileURL(resolve(process.argv[2])+'/') : new URL('../',import.meta.url)
const source=file=>new URL('afterglow/'+file,root)
const { createHero,createEnemy }=await import(source('actors.js'))
const kernel=source('studio/motion.js')
const motion=existsSync(kernel)
  ? await (await import(kernel)).createMotion(readFileSync(source('studio/studio.wasm')))
  : undefined

function streamSize(geometries) {
  const data=new Set()
  let triangles=0
  for(const mesh of new Set(geometries)) {
    const {index,attributes}=mesh
    assert.ok(index && index.count>0)
    triangles+=index.count/3
    for(const attr of [index,...Object.values(attributes)]) data.add(attr.array)
  }
  let bytes=0
  for(const array of data) bytes+=array.byteLength
  return {bytes,triangles}
}

// Count indexed geometry for all playable costume LODs and equipment
// variants. Depth-only casters, dynamic bone texture and axe are separate.
const hero=createHero(motion)
const costumes=[hero,...[0,1,2].map(k=>createEnemy(k,motion))]
const poses=costumes.flatMap(rig=>[false,true].map(fast=>{
  rig.update({fast,distance:fast?40:2},1/60)
  return rig.root.geometry
}))
const all=streamSize([...poses,...hero.guns])
const buffers={costumes:streamSize(poses),equipment:streamSize(hero.guns),all}
const crowd=Array.from({length:15},(_,i)=>createEnemy(i%3,motion))
const run={side:1,weapon:0,forward:5,vz:-5,yaw:0}
const move={speed:3,attack:0,distance:3}
function measure(far){
  const timings=new Float64Array(120)
  // Twenty frames per sample, 600 warm-up frames. Include world matrices
  // and skeleton assembly but no renderer or GPU uploads.
  for(let i=-30;i<timings.length;i++) {
    const start=performance.now()
    for(let j=0;j<20;j++){
      hero.root.position.z-=5/60
      hero.update(run,1/60)
      hero.root.updateMatrixWorld()
      hero.root.skeleton.update()
      for(let k=0;k<crowd.length;k++) {
        const rig=crowd[k]
        move.distance=far&&k>=3?27:3
        rig.root.position.z+=.05
        rig.update(move,1/60)
        rig.root.updateMatrixWorld()
        rig.root.skeleton.update()
      }
    }
    if(i>=0) timings[i]=(performance.now()-start)*1000/20
  }
  timings.sort()
  return {p50:+timings[59].toFixed(2),p95:+timings[113].toFixed(2)}
}
console.log(JSON.stringify({node:process.version,buffers,
  frameMicroseconds:{allClose:measure(false),twelveDistant:measure(true)}}))
