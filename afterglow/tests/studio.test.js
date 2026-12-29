import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate, names, traceProbes } from '../studio/generate.js'
import { unpack, weaponFaces, joinProbes } from '../studio/assets.js'

const code = readFileSync(new URL('../studio/studio.wasm', import.meta.url))

test('Bloodshot produces deterministic, self-contained indexed assets and four noise channels', async () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(code)), [])
  const data = await generate(code)
  assert.deepEqual(data, await generate(await WebAssembly.compile(code)))
  const kit = unpack(data)
  for (const name of names) {
    const { geometry: g } = kit[name]
    const { position, normal, color } = g.attributes
    assert.ok(g.index.count > 200 && g.index.count % 3 === 0)
    assert.ok(g.index.array.every(i => i < position.count))
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(color.array.every(Number.isFinite))
    for (let i = 0; i < normal.count; i++) {
      const len = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
      assert.ok(Math.abs(len - 1) < 0.002, name + ' normal ' + i)
    }
  }
  for (let k = 0; k < 4; k++) {
    const band = data.weather.filter((_, i) => i % 4 === k)
    assert.ok(Math.max(...band) - Math.min(...band) > 120)
  }
})

test('AgX lookup covers the neutral ramp without clipping middle grey', async () => {
  const { grade } = await generate(code)
  assert.equal(grade.byteLength, 32**3*4)
  let last = -1
  for (let i=0; i<32; i++) {
    const k = i*(1+32+1024)*4
    assert.ok(grade[k]>=last)
    assert.ok(Math.abs(grade[k]-grade[k+1])<=1)
    assert.ok(Math.abs(grade[k]-grade[k+2])<=1)
    assert.equal(grade[k+3],255)
    last=grade[k]
  }
  assert.ok(grade[6*1057*4]>110 && grade[6*1057*4]<150)
  assert.ok(last>245)
})

import { BoxGeometry, Mesh, MeshLambertMaterial, Group } from 'three'
import { collectTriangles } from '../studio/assets.js'
import { gather } from '../studio/generate.js'

test('sky is HDR, with a bright lobe towards the same key as the shadow pass',async()=>{
  const {sky,sun}=await generate(code)
  assert.equal(sky.length,768*384*4)
  assert.ok(Math.abs(Math.hypot(...sun)-1)<1e-6)
  assert.ok(sky.some((c,i)=>(i%4===3)&&c>200))
  assert.ok(sky.some((c,i)=>(i%4===3)&&c===0))
  // Bloodshot longitude increases from +Z towards -X.
  const yaw = Math.atan2(sun[0],sun[2])
  const cx = Math.floor((.5-yaw/(Math.PI*2))*768)
  const cy = Math.floor(Math.acos(sun[1])/Math.PI*384)
  const at = x => sky[(cy*768+x)*4]
  assert.ok(at(cx)>at((cx+384)%768))
  const peak = Math.max(...Array.from({length:33},(_,i)=>at(cx+i-16)))
  assert.ok(8*(peak/255)**2>1)
})

test('station transfer tracks parent transforms, exposure, color and packet boundaries',async()=>{
  const parent = new Group()
  const box = new Mesh(new BoxGeometry(3,2,3), new MeshLambertMaterial())
  parent.add(box)
  assert.equal(collectTriangles(parent).length,0)
  parent.position.x = 5
  box.position.y = 1
  box.castShadow = true
  const triangles = collectTriangles(parent)
  assert.equal(triangles.length,120)
  for (let i=9;i<triangles.length;i+=10) triangles[i]=255
  const result = await gather(code,triangles)
  const data=result.transfer
  const at = (x,z)=>data.slice(((z+128)*256+x+128)*4,((z+128)*256+x+128)*4+4)
  assert.deepEqual([...at(-90,-90)],[0,0,0,255])
  const [red,green,blue,sky] = at(20,-7)
  assert.ok(red>30 && green===0 && blue===0 && sky<200)
  const stream = new Float32Array(65530+120)
  stream.set(triangles,65530)
  assert.deepEqual(await gather(code,stream),result)
  await assert.rejects(gather(code,new Float32Array(9)),/Invalid light/)
})

test('BVH rays resolve both sides of a suspended red canopy, including the shaded floor',async()=>{
  const shade = new Float32Array([-6,2,-6,6,2,-6,6,2,6,255, -6,2,-6,-6,2,6,6,2,6,255])
  const canopy = await traceProbes(code, shade)
  for(const parts of [2,3]) {
    const pieces=await Promise.all(Array.from({length:parts},(_,i)=>traceProbes(code,shade,i,parts)))
    assert.deepEqual(joinProbes(pieces),canopy)
  }
  await assert.rejects(traceProbes(code,shade,1,1),/partition/)
  const clear = await traceProbes(code, new Float32Array(0))
  const i = (x,y,z) => 4*(x+z*40+y*1600)
  const below=i(20,1,20), above=i(20,2,20)
  assert.equal(canopy.light.length,40*40*8*4)
  assert.equal(clear.light[below+3],255)
  assert.ok(canopy.light[below+3]<48)
  assert.ok(canopy.light[below+1]<clear.light[below+1]/3)
  assert.ok(canopy.direction[below+2]<20)
  assert.equal(canopy.light[above+3],255)
  assert.ok(canopy.light[above]>200 && canopy.light[above+1]<18)
  assert.ok(canopy.direction[above+3]<100) // Bounce comes from below.
  // Force internal nodes and coplanar triangles. A degenerate face must be ignored.
  const repeated=new Float32Array(8*shade.length+10)
  for(let n=0;n<8;n++) repeated.set(shade,n*shade.length)
  assert.deepEqual(await traceProbes(code,repeated),canopy)
  await assert.rejects(traceProbes(code,new Float32Array(10*131073)),/Invalid probe/)
  await assert.rejects(traceProbes(code,new Float32Array(10).fill(NaN)),/Invalid probe/)
})

import { createHero } from '../actors.js'
import { createMotion } from '../studio/motion.js'

test('radar and equipment are rasterized from the playable meshes',async()=>{
  const {guns}=createHero(await createMotion(code))
  const crate=new Mesh(new BoxGeometry(4,3,4),new MeshLambertMaterial())
  crate.castShadow=true
  const {cards,map}=await gather(code,collectTriangles(crate),weaponFaces(guns))
  assert.equal(map[4*(128*256+128)+3],255)
  assert.equal(map[4*(50*256+50)+3],0)
  assert.equal(cards.length,12)
  for (let i=0;i<cards.length;i++) {
    const card=cards[i]
    const n=card.filter((v,k)=>k%4===3 && v>0).length
    assert.ok(n>2500 && n<24000)
    for(let j=0;j<i;j++) assert.ok(!Buffer.from(card).equals(Buffer.from(cards[j])))
  }
})

test('off-screen reflections see a sunlit reflector, block the sky and preserve the horizon',async()=>{
  const red = new Float32Array([-5,0,-4,5,0,-4,5,5,-4,255, -5,0,-4,5,5,-4,-5,5,-4,255])
  const {mirror}=await traceProbes(code,red)
  assert.equal(mirror.length,15*128*64*4)
  const at = (x,y)=>[...mirror.slice(4*((7*64+y)*128+x),4*((7*64+y)*128+x+1))]
  const [r,g,b,a]=at(0,30)
  assert.ok(r>70 && g===0 && b===0 && a===255)
  assert.deepEqual(at(64,30),[0,0,0,0])
  assert.deepEqual(at(0,1),[0,0,0,0])
  assert.equal(at(0,62)[3],255)
})
