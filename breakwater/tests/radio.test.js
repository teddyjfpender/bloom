import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { createKeep } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { createVoice } from '../loop/voice.js'
import { createLog } from '../loop/log.js'
import { lines, fourthTap } from '../data/lines.js'
import { modern } from '../data/guns.js'
import { crewOf, SIX_NAMES, LAST_BOAT } from '../data/runs.js'

function listen(mode=0,weapon=21) {
  const r=start(77,{mode,weapon}), root={}, memory=new Map()
  const storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
  const keep=createKeep(storage)
  const voice=createVoice({keep})
  const page=createLog(root,{keep,radio:()=>voice.messages})
  const frame=(events=[],dt=3)=>voice.step({dt,state:r.s,events,me:r.me,foes:[]})
  const calls=()=>voice.messages.map(m=>lines[m.i].on)
  const read=()=>{
    page.open(r.s)
    if (!page.tab) page.key({code:'ArrowLeft'})
    return root.innerHTML
  }
  return {r,voice,keep,page,frame,calls,read,storage}
}

test('each gun brings its own tag to the radio only after the actual final mark',()=>{
  for (const id of modern) {
    const {r,frame,calls,keep,read}=listen(SIX_NAMES,id)
    r.ask(5,1|1<<8)
    Object.assign(r.me,{x:3,z:14})
    Object.assign(r.world,{phase:0,phase_t:120})
    r.run(32,['aim','slide'])
    const f=r.s.foes[0]
    Object.assign(f,{on:1,state:1,hp:10,hp_max:10,x:3,z:10,y:0,seed:4,size:1,yaw:0})
    r.face(f.x,f.z,f.y+1.14)
    r.s.mission.progress=r.s.mission.scores[0]=r.s.mission.target-1
    frame([{tag:103,kind:id,b:0}])
    assert.deepEqual(calls(),[])
    assert.ok(!read().includes(crewOf(id).name))
    const events=r.tick(['aim','fire'])
    assert.ok(events.some(e=>e.tag===103 && e.b && e.kind===id))
    createNight(keep).hear(events,r.s)
    frame(events)
    frame(events)
    assert.deepEqual(calls().filter(on=>on.startsWith('tag:')),['tag:'+id])
    assert.ok(read().includes(crewOf(id).name))
  }
})

test('queueing a tag does not reveal it after the ending preempts it',()=>{
  const {r,frame,calls}=listen(SIX_NAMES)
  r.world.round=3
  r.s.mission.route=1
  frame([{tag:103,kind:26,b:1}],.1)
  r.world.over=7
  frame()
  assert.deepEqual(calls(),['watch:4:end:1'])
})

test('the late survival thread goes in the saved log one heard call at a time',()=>{
  const {r,frame,calls,voice,read,page,storage}=listen()
  assert.equal(fourthTap.length,12)
  assert.equal(fourthTap[0].round,30)
  assert.equal(fourthTap.at(-1).round,60)
  assert.ok(read().includes('Clear round 30'))
  const expected=[]
  for (const {i,round} of fourthTap) {
    const l=lines[i]
    assert.ok(!read().includes(l.say))
    r.world.round=round
    frame([{tag:l.on.startsWith('round:')?80:81,value:round}])
    expected.push(l.on)
    assert.deepEqual(calls(),expected)
    assert.ok(read().includes(l.say))
  }
  page.close()
  voice.reset()
  assert.deepEqual(voice.messages,[])
  const root={}, saved=createLog(root,{keep:createKeep(storage)})
  saved.open(r.s)
  saved.press(1<<4)
  assert.equal(saved.tab,4)
  assert.match(root.innerHTML,/12 \/ 12/)
  assert.match(root.innerHTML,/He made it home/)
  assert.match(root.innerHTML,/Standing by/)
  saved.press(1<<5)
  assert.equal(saved.tab,0)
})

test('other missions cannot play Long Call pages or Six Names tags',()=>{
  const {frame,calls}=listen(LAST_BOAT)
  frame([{tag:103,kind:21,b:1},{tag:81,value:60}])
  frame()
  assert.deepEqual(calls(),['watch:1'])
})

test('the radio keeps the last 24 actual calls by Watch time, most recent first',()=>{
  const {r,frame,voice,read}=listen()
  r.world.round=8
  const keys=[...new Set(lines.map(l=>l.on))].filter(k=>k.startsWith('watch:')).slice(0,28)
  assert.equal(keys.length,28)
  for (const [n,key] of keys.entries()) {
    voice.ask(key)
    r.world.clock=n*10+.2
    frame()
  }
  assert.equal(voice.messages.length,24)
  assert.equal(voice.messages[0].elapsed,40)
  assert.equal(voice.messages.at(-1).elapsed,270)
  const html=read()
  assert.ok(html.includes('Round 8 · 4:30'))
  assert.ok(html.indexOf('4:30')<html.indexOf('0:40'))
  assert.equal(voice.messages[0].elapsed,40)
})
