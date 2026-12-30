import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load, rooms } from '../abi.js'
import { map } from '../data/map.js'
import { outcrop, rise } from '../place/land.js'

const sea = await load(new WebAssembly.Module(readFileSync(new URL('../wasm/sea.wasm',import.meta.url))))
const [pack] = rooms(sea,['SeaPack'])
function pilot(left,t,time,wind=1) {
  sea.pilot(pack.ptr,left,t,time,wind)
  assert.ok(pack.launch.every(Number.isFinite))
  return pack.launch
}

test('the launch clears the outer rocks and the quay on both legs at ebb', () => {
  let worst = -Infinity
  let last
  for (let i=-560;i<=270;i++) {
    const [x,z,h,yaw,pitch,roll,wake] = pilot(Math.max(0,-i*.1),Math.max(0,i/30),i/30+20)
    if (last) {
      const dist=Math.hypot(last.x-x,last.z-z)
      assert.ok(dist<.18 && Math.abs(yaw-last.yaw)<.02, 'continuous helm')
      if(dist>.003) assert.ok(((x-last.x)*Math.cos(yaw)-(z-last.z)*Math.sin(yaw))/dist>.999)
    }
    assert.ok(Math.abs(h)<.85 && Math.max(Math.abs(pitch),Math.abs(roll))<.16)
    assert.ok(wake>=0 && wake<=1)
    if (i===0) assert.equal(wake,0)
    last={x,z,yaw}
    if (i%3) continue
    for (const [at,radius] of [[-4,1.33],[-2,1.6],[0,1.62],[2,1.48],[3.5,1.05],[5,0]]) {
      for (const side of [-radius,0,radius]) {
        const px=x+at*Math.cos(yaw)+side*Math.sin(yaw), pz=z-at*Math.sin(yaw)+side*Math.cos(yaw)
        worst=Math.max(worst,outcrop(px,pz),rise(px,pz))
      }
    }
  }
  assert.ok(worst < map.tide.ebb-.45,`shallowest rock ${worst}`)
})
test('the keel heaves with the sea while moored and stays put in plan', () => {
  const x=[], y=[], z=[]
  for(let i=0;i<120;i++) {
    const p=pilot(0,0,i/12)
    x.push(p[0]); y.push(p[2]); z.push(p[1])
    assert.equal(p[6],0)
  }
  assert.equal(new Set(x).size,1)
  assert.equal(new Set(z).size,1)
  assert.ok(Math.max(...y)-Math.min(...y)>.2)
})
