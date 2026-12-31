import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { maps } from '../../afterglow/maps.js'
import { clear, createArena, layout, toBox } from '../arena.js'
import { createLookout } from '../lookout.js'
import { rooms } from '../rooms.js'
import { createSolids } from '../solids.js'
import { createVaults } from '../vaults.js'

const map = maps.necropolis, all = Object.values(rooms)
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm',import.meta.url)))
const free = (s,[x,z]) => s.stones.every(([a,b]) => Math.hypot(x-a,z-b) >= 2.09) && s.walls.every(w => toBox(x,z,w)>=.99)
const distance = ([x,z],[a,b]) => Math.hypot(x-a,z-b)

test('each district has a clear opening shot, a front rank and a straight dash between objectives', () => {
  for (const room of all) {
    const a = createArena(), { id,start,spawns,sites } = room
    a.stage(2,id)
    const { state } = a, [x,z] = start
    const pose = createLookout(map).seat(state,{ body:start, pivot:[x+1.6,2.7,z], eye:[x+1.6,4.03,z+6.26], snap:true })
    assert.ok(pose.eye[2]-z>5.9,id+' obstructs the shoulder camera')
    assert.ok(spawns.length>=10)
    const range = spawns.map(p=>distance(start,p))
    assert.ok(range[0]>4.4,id)
    assert.deepEqual(range,range.slice().sort((a,b)=>a-b))
    for (const [i,p] of spawns.entries()) {
      if (i<3) assert.ok(clear(state,...start,...p,1.2),id+' front rank '+i)
      assert.ok(p[1]<z && spawns.every(q=>q===p || distance(p,q)>1.75),id+' formation '+i)
    }
    assert.ok(spawns.slice(-2).some(p=>clear(state,...start,...p,1)),id+' screens both singers')
    assert.ok(distance(...sites)>6.5 && distance(...sites)<8)
    for (const fallen of [false,true]) {
      if (fallen) {
        for (const p of map.props) if (p.kind==='pillar') a.strike(p.x,p.z,.02,6)
        for (let i=0;i<180;i++) a.step(1/60)
      }
      assert.ok(clear(state,...sites[0],...sites[1],1.9),id+' dash lane')
      for (const p of [start,...spawns,...sites]) assert.ok(free(state,p),id+' at '+p)
      for (const wall of room.walls) assert.ok(state.walls.includes(wall))
      assert.ok(state.walls.length<=16 && state.stones.length<=32)
    }
  }
})

test('the Blood solver keeps a charging body inside every district', () => {
  const press = createSolids(code,map)
  for (const { id,bounds:[l,r,n,s],start,spawns } of all) {
    const a = createArena()
    a.stage(3,id)
    press.lay(a.state)
    for (const [x,z] of [start,...spawns]) for (let i=0;i<16;i++) {
      const body = { x,z, room:.7, girth:1.75, mass:1, slip:0, solid:1 }
      for (let step=0;step<48;step++) {
        body.x += .6*Math.cos(i*Math.PI/8)
        body.z += .6*Math.sin(i*Math.PI/8)
        press([body],true,0)
        assert.ok(body.x>=l+.69 && body.x<=r-.69 && body.z>=n+.69 && body.z<=s-.69,id)
      }
    }
  }
})

test('routes keep reinforcements inside, preserve dawn and can yield to the original night', () => {
  const arena = createArena(), s = arena.state
  for (const room of all) {
    const [x,z] = room.start
    arena.stage(room.id==='altar'?7:3,room.id)
    assert.deepEqual(s.light,room.light)
    for (let i=0;i<80;i++) {
      const events = arena.step(.05,{x,z,progress:1,foes:[]})
      assert.ok(events.every(e=>e.type!=='turned'))
      assert.ok(room.gates.includes(arena.gate()))
    }
  }
  assert.ok(free(s,[0,-21.6]) && clear(s,0,-21.6,0,-24,1.8))
  arena.stage(8)
  assert.equal(s.roomId,'altar')
  arena.reset()
  arena.stage(1)
  assert.deepEqual(s.walls,layout(map).walls)
  assert.equal(s.roomId,null)
})

test('fire, the keystone and broken screens follow the chosen district at any depth', () => {
  const a = createArena(), { state } = a
  const prop = id => state.props.find(p=>p.id===id)
  a.reset({cracked:true})
  const events = a.stage(1,'crossing')
  assert.ok(events.some(e=>e.type==='topple' && e.id==='keystone'))
  assert.equal(prop('channelCourt').state,'asleep')
  for (let i=0;i<180;i++) a.step(1/60)
  assert.equal(prop('keystone').state,'fallen')
  a.stage(2,'court')
  assert.equal(prop('keystone').state,'held')
  assert.equal(prop('pillarEast').state,'cracked')
  assert.equal(prop('channelCourt').state,'quiet')
  a.stage(6,'garden')
  assert.ok(state.props.filter(p=>p.kind==='channel').every(p=>p.state==='asleep'))
  assert.equal(prop('screens').state,'standing')
  a.stage(7,'altar')
  assert.equal(prop('screens').state,'broken')
})

test('room scenery batches the visible stone, grille and lamps, and leaves no partitions in the free hall', () => {
  const root = new T.Group(), vaults = createVaults(root)
  for (const { id } of all) {
    const room = vaults.update(id,'fight',1,1)
    assert.ok(room.banners.length<=4)
    let calls=0, triangles=0
    root.traverseVisible(o=>{
      if (!o.isMesh) return
      o.geometry.computeBoundingSphere()
      assert.ok(Number.isFinite(o.geometry.boundingSphere.radius))
      calls++
      triangles+=o.geometry.index.count/3
    })
    assert.ok(calls>=3 && calls<=9 && triangles<30000,id+' '+calls+' calls, '+triangles+' triangles')
    if (room.grille.children.length) {
      const box = new T.Box3().setFromObject(room.grille)
      const [x,z] = rooms[id].gate
      assert.ok(box.min.x>=x-2.8 && box.max.x<=x+2.8 && box.min.z>=z-1 && box.max.z<=z,
        id+' lifts more than the portcullis')
      vaults.update(id,'rest',1,2)
      assert.ok(room.grille.position.y>2)
    }
  }
  vaults.update(null,'fight',1,3)
  assert.ok(root.children.every(o=>!o.visible))
  vaults.dispose()
})
