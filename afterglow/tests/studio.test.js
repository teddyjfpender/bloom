import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate, names } from '../studio/generate.js'
import { unpack } from '../studio/assets.js'

const code = readFileSync(new URL('../studio/studio.wasm', import.meta.url))

test('Bloodshot produces deterministic, self-contained indexed assets and four noise channels', async () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(code)), [])
  const data = await generate(code)
  assert.deepEqual(data, await generate(code))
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
  const {sky}=await generate(code)
  assert.equal(sky.length,768*384*4)
  // Bloodshot longitude increases from +Z towards -X.
  const yaw = Math.atan2(-.49,-1)
  const cx = Math.floor((.5-yaw/(Math.PI*2))*768)
  const cy = Math.floor(Math.atan2(Math.hypot(.49,1),.46)/Math.PI*384)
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
  const data = await gather(code,triangles)
  const at = (x,z)=>data.slice(((z+128)*256+x+128)*4,((z+128)*256+x+128)*4+4)
  assert.deepEqual([...at(-90,-90)],[0,0,0,255])
  const [red,green,blue,sky] = at(20,-7)
  assert.ok(red>30 && green===0 && blue===0 && sky<200)
  const stream = new Float32Array(65530+120)
  stream.set(triangles,65530)
  assert.deepEqual(await gather(code,stream),data)
  await assert.rejects(gather(code,new Float32Array(9)),/Invalid light/)
})
