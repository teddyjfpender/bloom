import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { createKeep } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { createVoice } from '../loop/voice.js'
import { decision, routeBook } from '../loop/runs.js'
import { stationCard } from '../loop/station.js'
import { orderOf } from '../loop/orders.js'
import { capacity, reserveCapacity, modern, EXTENDED } from '../data/guns.js'
import { daily } from '../data/shop.js'
import { map, heightAt } from '../data/map.js'
import { posts, LAST_BOAT, DEAD_AIR, BELL_HUNT } from '../data/runs.js'
import { field, gridOf } from '../tools/bot.mjs'

// Exercise the real schedule, doors, tides and Use prompts. Clear enemies
// only after their arrival. Combat and movement are exercised separately.
function step(r,keys) {
  for (const f of r.foes()) if (f.state) { f.on = 0; f.state = 8 }
  return r.tick(keys)
}
function until(r,ready,ticks = 60*55) {
  for (let i=0; i<ticks && !ready(); i++) step(r)
  const w = r.world
  assert.ok(ready(),`stalled at wave ${w.round}, phase ${w.phase}, ${w.remaining} left, post ${r.s.mission.post}`)
}
function visit(r,post,offset = 0) {
  const { x,z } = posts[post]
  Object.assign(r.me,{ x, z:z+offset, y:heightAt(x,z+offset), vx:0, vy:0, vz:0 })
  r.face(x,z)
  step(r)
}
function use(r,id) {
  assert.deepEqual([r.me.use_kind,r.me.use_id,r.me.use_why],[50,id,0])
  const events = []
  for (let n=0;n<60;n++) events.push(...step(r,['use']))
  step(r)
  return events
}
function choose(r,reply) {
  until(r,()=>r.world.spare[1]===3)
  assert.equal(r.world.round,1)
  const before = r.world.phase_t
  r.ask(1,2)
  step(r)
  assert.equal(r.world.spare[1],3)
  assert.equal(r.world.phase_t,before)
  r.ask(1,reply)
  r.ask(1,1-reply)
  assert.equal(r.world.spare[1],0)
  assert.equal(r.s.mission.route,reply+1)
}
const indexAt = (x,z) => Math.floor((z+24)*2)*144 + Math.floor((x+36)*2)
function checkPath(r,post,water) {
  const { x,z } = posts[post], g = gridOf(r.world.open,water)
  assert.ok(g[indexAt(x,z)],`post ${post} is on navigable ground`)
  assert.ok(field(g,x,z)[indexAt(r.me.x,r.me.z)] < 100,`no free route to post ${post}`)
}

test('dates always use the original hands, gun and Long Call schedule',()=>{
  for (const mode of [1,2,3,-1,4,5,NaN,'1']) {
    const day = daily(20261004)
    const r = start(17,{ ...day,mode,weapon:25 })
    assert.equal(r.s.mission.mode,0)
    assert.equal(r.hash(),start(17,day).hash())
  }
  for (const mode of [-1,6,'3',{},null,Infinity]) assert.equal(start(9,{ mode }).hash(),start(9).hash())
})

for (const reply of [0,1]) {
  const cargo = reply+1, relay = reply+5
  test(`Last Boat • ${posts[cargo].name} is required once, then hold and board`,()=>{
    const r = start(11,{ mode:LAST_BOAT,weapon:23 }), w = r.world, m = r.s.mission
    assert.equal(m.mode,LAST_BOAT)
    choose(r,reply)
    assert.equal(m.post,cargo)
    checkPath(r,cargo,map.tide.flood)
    until(r,()=>w.round===2 && w.remaining===0)
    for (let i=0;i<150;i++) step(r)
    assert.equal(w.round,2)
    assert.equal(w.phase,1)
    const lives = r.me.lifelines
    visit(r,cargo,.8)
    const card = stationCard(r.s,{use:'E'})
    assert.ok(card?.card.includes(reply ? '45 seconds' : '30 seconds'))
    const events = use(r,13+cargo)
    assert.equal(events.filter(e=>e.tag===102 && e.kind===1).length,1)
    assert.equal(m.secured,1)
    assert.equal(r.me.lifelines,lives+reply)
    assert.equal(m.post,0)
    assert.ok(w.open&256)
    checkPath(r,3,map.tide.half)
    until(r,()=>w.boat===2)
    const secs = reply ? 45 : 30
    assert.equal(m.target,secs*60)
    for (let i=0;i<90;i++) step(r)
    assert.equal(w.boat_t,secs)
    visit(r,3,.8)
    assert.equal(m.inside,1)
    until(r,()=>w.boat===3,secs*60+2)
    // The boat docks after the shop offers update. A held button should
    // start boarding on the very next tick without needing a fresh press.
    step(r,['use'])
    use(r,10)
    assert.equal(w.over,2)
    assert.ok(m.finish>0 && m.finish<w.clock)
  })

  test(`Dead Air • ${posts[relay].name} has a traversable route to the final transmission`,()=>{
    const r = start(29,{ mode:DEAD_AIR,weapon:24 }), w = r.world, m = r.s.mission
    assert.equal(m.post,4)
    r.run(120)
    assert.equal(m.progress,0)
    choose(r,reply)
    assert.equal(m.secured,1)
    assert.equal(m.post,relay)
    assert.equal(m.target,(reply?20:30)*60)
    checkPath(r,relay,map.tide.flood)
    visit(r,relay)
    until(r,()=>m.progress>=180)
    visit(r,4)
    const at = m.progress
    for (let i=0;i<650;i++) step(r)
    assert.equal(m.progress,at)
    assert.equal(m.inside,0)
    visit(r,relay)
    until(r,()=>m.post===7)
    assert.equal(m.secured,2)
    checkPath(r,7,map.tide.half)
    visit(r,7)
    until(r,()=>w.over)
    assert.equal(m.progress,36*60)
    assert.equal(m.secured,3)
    assert.equal(w.over,5)
  })

  test(`Bell Hunt • ${reply?'shallows':'rocks'} includes the promised fittings and the Diver`,()=>{
    const r = start(13,{ mode:BELL_HUNT,weapon:22 }), w = r.world, a = r.s.arms[0]
    assert.equal(a.refit,1)
    assert.equal(w.open,511)
    assert.equal(w.power,1)
    const before = a.mag
    choose(r,reply)
    assert.equal(a.mods,reply?10:5)
    assert.equal(a.mag>before,!reply)
    until(r,()=>w.boss>0,60*100)
    assert.equal(w.round,3)
    assert.equal(w.tide,reply?2:0)
    const diver = r.s.foes[w.boss-1]
    assert.equal(diver.kind,7)
    assert.equal(diver.hp_max,5200)
    until(r,()=>w.over)
    assert.equal(w.over,6)
    assert.equal(w.boss,0)
    assert.equal(w.quest,0)
  })
}
test('the revolver receives a bandolier in place of an incompatible magazine',()=>{
  const r = start(29,{mode:BELL_HUNT})
  choose(r,0)
  assert.equal(r.s.arms[0].mods,4|16)
})

test('walk to each waypoint with the displayed arrow and a limited turning speed',()=>{
  const pathways = [
    [1,1,2],[1,2,2],[1,1,4,1],[1,2,4,2],
    [2,1,2],[2,2,2],[2,1,3,5],[2,2,3,6]
  ]
  for (const [mode,route,wave,prior] of pathways) {
    const r=start(44,{mode,weapon:23}), m=r.s.mission
    r.ask(5,wave|route<<8)
    if (prior) visit(r,prior)
    const p=posts[m.post]
    let yaw=r.me.yaw
    for (let i=0;i<840;i++) {
      const order=orderOf(r.s)
      if (!order.track || r.me.use_kind===50 && r.me.use_id===13+route) break
      for(const f of r.foes()) if(f.state) f.on=0
      let angle=0
      if(m.distance>0 || m.inside) {
        const x=m.inside ? p.x : m.guide_x, z=m.inside ? p.z : m.guide_z
        r.face(x,z)
        const delta=r.input.yaw-yaw
        angle=Math.atan2(Math.sin(delta),Math.cos(delta))
        yaw+=Math.max(-.085,Math.min(.085,angle))
      }
      r.input.yaw=yaw
      r.tick(['sprint'],[0,(m.distance>0 || m.inside) && Math.abs(angle)<.75 ? 1 : 0])
    }
    if (mode===LAST_BOAT && wave===2) assert.equal(r.me.use_id,13+route,p.name)
    else assert.equal(m.inside,1,p.name)
  }
})

test('only a headshot kill from inside the signal saves a second',()=>{
  for(const x of [-5,3]) {
    const r=start(9,{mode:DEAD_AIR,weapon:24})
    r.run(40)
    r.ask(3,1)
    const m=r.s.mission, f=r.s.foes[0]
    Object.assign(r.me,{ x,z:6,y:0 })
    Object.assign(f,{ x,z:2,y:0,state:1,on:1,size:1,hp:10,hp_max:100,seed:11 })
    r.tick()
    const [px,y,z]=r.head(f)
    r.face(px,z,y)
    const at=m.progress, ev=r.tick(['fire'])
    assert.equal(r.me.heads,1)
    assert.equal(m.progress-at,x<0?61:0)
    assert.equal(ev.some(e=>e.tag===102&&e.kind===3),x<0)
  }
})

test('preview uses the chosen route and never skips an active wave',()=>{
  const r=start(9,{mode:BELL_HUNT,weapon:22})
  for(const code of [1,0x10300,1<<8|4,3<<8|1]) r.ask(5,code)
  assert.equal(r.world.round,0)
  r.ask(5,2<<8|3)
  assert.deepEqual([r.world.round,r.s.mission.stage,r.s.mission.route,r.s.arms[0].mods],[3,3,2,10])
  r.ask(5,1<<8|1)
  assert.equal(r.world.round,3)
})

test('a machine trade sends the fittings to the remaining firearm',()=>{
  for(const id of [0,1,23]) {
    const r=start(9,{mode:BELL_HUNT,weapon:23})
    r.world.round=1
    r.world.spare[1]=3
    r.s.arms[0].id=5
    r.s.arms[1].id=id
    const {routes}=decision(r.s), money=r.me.salvage
    assert.match(routes[0].effect,!id ? /salvage/ : id===1 ? /Bandolier/ : /Extended/)
    r.ask(1,0)
    assert.equal(r.s.arms[0].mods,0)
    if (!id) assert.equal(r.me.salvage-money,1000)
    else assert.equal(r.s.arms[1].mods,id===1?20:5)
  }
})

test('the crew remembers the chosen branch without slipping into the Long Call',()=>{
  const said=[], r=start(8,{mode:LAST_BOAT})
  const voice=createVoice({ sound:{ speak:(text,who)=>{said.push([text,who]);return 2} } })
  const radio=events=>voice.step({dt:3,state:r.s,events,me:r.me,foes:[]})
  radio([])
  r.world.round=1
  r.world.spare[1]=3
  r.ask(1,1)
  radio([{tag:80,value:1}])
  r.world.over=2
  radio([{tag:97}])
  assert.ok(said.every(([,who])=>who===2))
  assert.match(said[1][0],/Green case/)
  assert.match(said[2][0],/pressure/)
})

test('an ending cuts off the previous radio call even when the last tick ran in the studio',()=>{
  const r=start(19,{mode:LAST_BOAT}), heard=[]
  const voice=createVoice({sound:{
    silence(){heard.push('stop')},
    speak(text){heard.push(text);return 5}
  }})
  const frame=()=>voice.step({state:r.s,events:[],me:r.me,foes:[],dt:.4})
  frame()
  r.s.mission.route=2
  r.world.over=2
  frame()
  frame()
  assert.equal(heard.length,4)
  assert.equal(heard[2],'stop')
  assert.match(heard[3],/pressure/)
})

test('story times and endings persist without counting the ending scene or changing survival records',()=>{
  let saved
  const storage={ getItem:()=>saved, setItem:(_,v)=>{saved=v} }
  const k=createKeep(storage), night=createNight(k)
  Object.assign(k.settings,{mode:DEAD_AIR,weapon:23})
  k.step=4
  k.stuck=1
  const r=start(2,night.start()), {s}=r
  assert.equal(s.mission.mode,DEAD_AIR)
  Object.assign(s.mission,{route:2,finish:113.3})
  Object.assign(s.world,{round:3,over:5,clock:118})
  const e=night.end(s,'')
  assert.equal(e.title,'The passenger list')
  assert.ok(e.sheet.some(([v])=>v==='1:53'))
  assert.doesNotMatch(routeBook(k),/missing word/)
  for (const [wind,route,t] of [[1,2,110],[0,2,107],[1,1,118]]) {
    k.settings.wind=wind
    night.start()
    Object.assign(s.mission,{route,finish:t})
    night.end(s,'')
  }
  const loaded=createKeep(storage)
  assert.deepEqual(loaded.best,[0,0,0])
  assert.deepEqual([loaded.step,loaded.stuck,loaded.ended,loaded.day],[4,1,0,0])
  assert.deepEqual(loaded.routes.filter(r=>r.wins).map(r=>[r.best,r.wins]),[[118,1],[107,1],[110,2]])
  assert.match(routeBook(loaded),/missing word/)
  assert.equal(loaded.settings.mode,2)
  assert.equal(loaded.runs[0].weapon,23)
  assert.equal(loaded.runs[0].secs,118)
  assert.ok(!night.start(daily(20300507)).mode)
})

test('each horn supplies at most one fitted magazine to a low reserve, without reloading',()=>{
  for (const weapon of modern) for (const route of [1,2]) {
    const r=start(11,{mode:LAST_BOAT,weapon})
    r.ask(5,4|route<<8)
    visit(r,3,.75)
    const a=r.s.arms[0], m=r.s.mission
    a.mods|=EXTENDED
    const mag=capacity(a), cap=reserveCapacity(a)
    for (const [n,initial] of [[1,0],[2,Math.min(cap,2*mag)]]) {
      m.progress=n*m.target/3-1
      a.mag=3
      a.reserve=initial
      const horn=step(r).find(e=>e.tag===102 && e.kind===4)
      const gift=n===1?Math.min(mag,cap):0
      assert.deepEqual([horn.value,horn.a,a.reserve,a.mag],[n,gift,initial+gift,3])
      step(r)
      assert.equal(a.reserve,initial+gift)
    }
    m.progress=m.target-1
    a.reserve=0
    step(r)
    assert.deepEqual([r.world.boat,a.reserve],[3,0])
  }
})

test('the horn gives two reload breaks and the last boat stops calling fresh runners at the dock',()=>{
  const r=start(11,{mode:LAST_BOAT,weapon:22})
  r.ask(5,4|1<<8)
  visit(r,3,.75)
  let horns=0, quiet=0
  while (r.s.mission.progress<1800) {
    const events=step(r)
    if(events.some(e=>e.tag===102 && e.kind===4)) {
      horns++
      quiet=160
    }
    if (quiet-- > 0) assert.ok(!events.some(e=>e.tag===40))
    assert.ok(r.seq<=1800)
  }
  assert.equal(horns,2)
  assert.equal(r.world.boat,3)
  for(let i=0;i<360;i++) assert.ok(!step(r).some(e=>e.tag===40))
  assert.equal(r.world.remaining,0)
})

test('signal pulses interrupt light enemies inside the field and preserve their health',()=>{
  const r=start(11,{mode:DEAD_AIR,weapon:25})
  r.ask(5,1|256)
  const f=r.s.foes
  r.s.mission.progress=359
  for (const [i,x,z,kind] of [[0,-4.2,5.5,0],[1,-4,6.6,3],[2,3.6,5.5,0]]) {
    Object.assign(f[i],{on:1,state:1,size:1,kind,x,y:0,z,hp:100,hp_max:100,seed:i+1})
  }
  assert.ok(r.tick().some(e=>e.tag===102 && e.kind===5))
  assert.ok(f[0].state===4 && f[0].reel>.8 && f[0].hp===100)
  assert.equal(f[1].reel,0)
  assert.equal(f[2].reel,0)
})
