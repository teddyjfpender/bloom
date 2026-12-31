import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { patrol } from '../tools/patrols.mjs'
import { createNight } from '../loop/night.js'
import { createKeep } from '../loop/keep.js'
import { routeBook } from '../loop/runs.js'
import { orderOf, journal } from '../loop/orders.js'
import { modern, capacity, reserveCapacity, EXTENDED, PENETRATOR } from '../data/guns.js'
import { crew, openingPair, SIX_NAMES } from '../data/runs.js'

test('every opening weapon rotates through all six loans exactly once, refitted and loaded',()=>{
  for (const weapon of [1,...modern]) {
    const ids=[]
    for (const wave of [1,2,3]) {
      const r=start(11,{mode:SIX_NAMES,weapon,kit:3})
      r.ask(5,wave|1<<8)
      const m=r.s.mission, pair=r.s.arms.map(a=>a.id)
      assert.deepEqual(pair,openingPair(weapon,wave))
      ids.push(...pair)
      assert.equal(m.secured,2*(wave-1))
      assert.equal(m.target,2*wave+2)
      for (const a of r.s.arms) {
        assert.equal(a.mods,EXTENDED)
        assert.equal(a.refit,1)
        assert.equal(a.mag,capacity(a))
        assert.equal(a.reserve,reserveCapacity(a))
      }
      assert.match(journal(r.s),/Unread tag/)
    }
    assert.deepEqual(ids.sort(),modern)
  }
})

test('a carried fitting waits out an incompatible pair, and no pending action survives the handoff',()=>{
  const r=start(33,{mode:SIX_NAMES,weapon:25})
  r.s.arms[0].mods=PENETRATOR
  r.ask(5,2|1<<8)
  assert.equal(r.s.arms[0].id,26)
  assert.equal(r.s.arms[0].mods,0)
  Object.assign(r.me,{slot:1,act:2,act_len:1.5})
  r.world.left=0
  for (const f of r.s.foes) f.on=0
  r.s.mission.progress=12
  r.s.mission.scores.set([6,6])
  r.s.mission.secured=4
  // The one remaining armoured escort enters and clears normally.
  for(let i=0;i<1200 && r.s.mission.stage===2;i++){
    for(const f of r.foes()) if(f.state) f.on=0
    r.tick()
  }
  assert.equal(r.s.mission.stage,3)
  assert.equal(r.me.slot,0)
  assert.equal(r.s.arms[0].id,21)
  assert.equal(r.s.arms[0].mods,PENETRATOR)
  assert.deepEqual([...r.s.mission.scores],[0,0])
  assert.equal(r.me.act,3)
  r.run(21)
  assert.equal(r.me.act,0)
})

// Quiet yard with an actual issue from a wave. Shoot a Hand through
// Watch, keeping all other enemies out until the next round.
function target(weapon, wave, route, d=4) {
  const r=start(25,{mode:SIX_NAMES,weapon})
  r.ask(5,wave|route<<8)
  Object.assign(r.me,{x:3,z:14})
  r.world.phase=0
  r.world.phase_t=120
  r.run(32,['aim','slide'])
  const f=r.s.foes[0]
  Object.assign(f,{on:1,state:1,hp:10,hp_max:10,x:3,z:14-d,y:0,seed:4,size:1,yaw:0})
  return {r,f}
}

test('precision and close kills earn the correct bonus on each route, capped at the last mark',()=>{
  for(const [route,head,d,n] of [[1,true,5,2],[1,false,3,1],[2,true,5,1],[2,false,4,2],[2,false,4.05,1]]) {
    for (const before of [0,5,6]) {
      const {r,f}=target(26,2,route,d), m=r.s.mission
      m.scores[0]=m.progress=before
      if (head) {
        const [x,y,z]=r.head(f)
        r.face(x,z,y)
      }
      else r.face(f.x,f.z,f.y+1.14)
      const scoring=r.tick(['aim','fire']).filter(e=>e.tag===103)
      assert.equal(f.hp,0)
      assert.equal(scoring.length,before<6?1:0)
      if (before<6) {
        assert.equal(scoring[0].a,n)
        assert.equal(scoring[0].kind,21)
        assert.equal(scoring[0].b,before===5?1:0)
      }
      assert.deepEqual([...m.scores],[Math.min(6,before+n),0])
      if (m.scores[0]===6) assert.match(orderOf(r.s,'Y').action,/Switch · Y/)
    }
  }
})

test('the Cinder Belt gets credit for its own burn after a weapon switch',()=>{
  const {r,f}=target(25,1,1)
  f.hp=f.hp_max=5000
  let hot=false
  for (let i=0;i<65 && !hot;i++) {
    r.face(f.x,f.z,f.y+1.14)
    r.input.pitch-=r.me.kick_y
    r.input.yaw-=r.me.kick_x
    hot=r.tick(['aim','slide','fire']).some(e=>e.tag===101)
  }
  assert.ok(hot)
  f.hp=188 // two more ticks of the burning coal
  r.tick(['swap'])
  const events=r.run(25)
  assert.equal(r.me.slot,1)
  assert.deepEqual(events.filter(e=>e.tag===103).map(e=>e.kind),[25])
  assert.deepEqual([...r.s.mission.scores],[1,0])
})

test('a dry, unfinished gun gets a spare magazine and still has to reload',()=>{
  const {r}=target(23,1,1), [a]=r.s.arms
  a.mag=a.reserve=0
  assert.ok(r.tick().some(e=>e.tag===102 && e.kind===6 && e.value===23))
  assert.ok(a.reserve>0)
  assert.equal(a.mag,0)
  assert.ok(!r.tick().some(e=>e.tag===102))
})

test('only completed tags reach local records, survive a defeat and stay in their original order',()=>{
  let data
  const storage={getItem:()=>data,setItem:(_,v)=>{data=v}}
  const keep=createKeep(storage), night=createNight(keep)
  night.start(null,26,SIX_NAMES)
  const {r,f}=target(26,2,1),m=r.s.mission
  m.scores[0]=5
  r.face(f.x,f.z,1.14)
  night.hear(r.tick(['aim','fire']),r.s)
  assert.equal(keep.tags,1)
  r.world.over=1
  night.end(r.s,'')
  const saved=createKeep(storage), book=routeBook(saved)
  assert.equal(saved.tags,1)
  assert.match(book,new RegExp(crew[0].name))
  for (const s of crew.slice(1)) assert.ok(!book.includes(s.name))
  assert.ok(!saved.routes.some(r=>r.wins))
})

for(const route of [1,2]) test('complete the relay with actual shots and three swaps on route '+route,()=>{
  const r=patrol(33,SIX_NAMES,23,0,route)
  assert.ok(r.win)
  assert.equal(r.over,7)
  assert.equal(r.tags,6)
  assert.ok(r.shots>0)
  assert.ok(r.bonus>0)
  assert.ok(r.switches>=3)
  assert.equal(r.remaining,0)
})
