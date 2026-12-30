import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { maps } from '../maps.js'
import { themes, vigil } from '../themes.js'
import { createSim } from '../sim/sim.js'

const bytes=readFileSync(new URL('../sim/sim.wasm',import.meta.url))
const worlds=themes.map(t=>[t.name,t.map.cover])
const clear=(cover,x,z,r)=>cover.every(b=>Math.abs(x-b[0])>=b[2]/2+r || Math.abs(z-b[1])>=b[3]/2+r)

test('every world points at a map of its own',()=>{
  assert.equal(new Set([...themes,vigil].map(t=>t.map)).size,themes.length+1)
  assert.equal(new Set(worlds.map(([,c])=>JSON.stringify(c))).size,themes.length)
  assert.deepEqual(new Set([...themes,vigil].map(t=>t.map)),new Set(Object.values(maps)))
})

test('each map keeps the start and centre open, and no creature can be walled in',()=>{
  for(const [name,cover] of worlds) {
    assert.ok(clear(cover,0,12,1.5),name+' blocks the start')
    assert.ok(clear(cover,0,0,3.6),name+' blocks the centre')
    for(const [x,z] of [[.5,-.5],[-3.2,-2.5],[3,-4],[-1,-8],[6.6,1],[-5,-10]])
      assert.ok(clear(cover,x,z,.72),name+' blocks an opening position '+x+','+z)
    // Flood the half-metre grid with the largest creature's footprint.
    const n=97, open=i=>clear(cover,i%n/2-24,Math.floor(i/n)/2-24,.72)
    const start=(12+24)*2*n+48, seen=new Set([start]), queue=[start]
    for(const i of queue) for(const [next,ok] of [[i-1,i%n>0],[i+1,i%n<n-1],[i-n,i>=n],[i+n,i<n*(n-1)]])
      if(ok && !seen.has(next) && open(next)) { seen.add(next); queue.push(next) }
    for(let i=0;i<n*n;i++) if(open(i)) assert.ok(seen.has(i),name+' has a sealed pocket at '+(i%n/2-24)+','+(Math.floor(i/n)/2-24))
  }
})

test('one simulation moves between maps and matches a fresh one',async()=>{
  const moved=await createSim(worlds[0][1],bytes)
  for(const [name,cover] of worlds.slice(1).concat([worlds[0]])) {
    for(let i=0;i<40;i++) moved.step({forward:1,fire:true})
    moved.place(cover)
    const fresh=await createSim(cover,bytes)
    for(let i=0;i<400;i++) {
      const k={forward:Math.sin(i/30),strafe:Math.cos(i/50),yaw:i/60,fire:i%50<20}
      moved.step(k); fresh.step(k)
    }
    assert.deepEqual(moved.player,fresh.player,name)
    assert.deepEqual(moved.enemies,fresh.enemies,name)
  }
  assert.throws(()=>moved.place([[0,0,-1,1,1]]),RangeError)
})

test('nobody runs through anybody on any map',async()=>{
  const radius=[.35,.32,.62], height=[1.57,1.2,2.21]
  for(const [name,cover] of worlds) {
    const s=await createSim(cover,bytes)
    let worst=0, touched=false, moved=0
    for(let i=0;i<60*20 && !s.player.status;i++) {
      // Run straight at the nearest creature.
      const near=s.enemies.filter(e=>e.active && !e.death).sort((a,b)=>Math.hypot(a.x-s.player.x,a.z-s.player.z)-Math.hypot(b.x-s.player.x,b.z-s.player.z))[0]
      const yaw=near?Math.atan2(s.player.x-near.x,s.player.z-near.z):0, x=s.player.x,z=s.player.z
      s.step({forward:1,yaw})
      moved+=Math.hypot(s.player.x-x,s.player.z-z)
      for(const e of s.enemies) if(e.active && !e.death && !e.stagger && s.player.y<height[e.kind]*.8) {
        const deep=.33+radius[e.kind]-Math.hypot(e.x-s.player.x,e.z-s.player.z)
        if(deep>-.02) touched=true
        worst=Math.max(worst,deep)
      }
    }
    assert.ok(touched && moved>5,name+' never met anyone')
    assert.ok(worst<.06,name+': '+worst.toFixed(2)+' m deep')
  }
})
