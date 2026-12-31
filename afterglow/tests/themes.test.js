import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generateEra, eraMeshes } from '../studio/generate.js'
import { unpackMeshes } from '../studio/assets.js'
import { themes, themeFor } from '../themes.js'

const code = new WebAssembly.Module(readFileSync(new URL('../studio/studio.wasm',import.meta.url)))

test('Bloodshot worlds have distinct prints, valid mesh indices and cover that fits the sim',async()=>{
  const prints=new Set()
  for(const theme of themes.slice(1)){
    const packet=await generateEra(code,theme.era)
    const kit=unpackMeshes(packet,eraMeshes)
    for(const name of eraMeshes){
      const {geometry:g}=kit[name]
      const {position,normal,color}=g.attributes
      assert.ok(g.index.count>200 && g.index.count%3===0,name)
      assert.ok(g.index.array.every(i=>i<position.count))
      assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite))
      for(let i=0;i<normal.count;i++)
        assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.002,name)
      g.computeBoundingBox()
    }
    for(const [name,w,h] of [['fort',10,5.5],['chest',3,1.35],['barrier',1,1]]){
      const {min,max}=kit[name].geometry.boundingBox
      assert.ok(Math.abs(min.y)<.02 && Math.abs(max.y-h)<.02,theme.name+' '+name)
      for(const v of [min.x,min.z,max.x,max.z]) assert.ok(Math.abs(Math.abs(v)-w/2)<.12,theme.name+' '+name)
    }
    assert.equal(packet.grade.length,32**3*4)
    prints.add(packet.grade.slice(8*1057*4,8*1057*4+3).join(','))
    assert.equal(themeFor(theme.id),theme)
  }
  assert.equal(prints.size,3)
  assert.equal(themeFor('invalid'),themes[0])
  await assert.rejects(generateEra(code,4),/Invalid era/)
})
