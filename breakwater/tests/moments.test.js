import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { yard } from './yard.js'
import { side, createTrace } from '../loop/trace.js'
import { brief, review } from '../loop/moments.js'

function fall(r,trace) {
  r.ask(3,1)
  for (let i=0;i<1800 && r.me.hp>0;i++) {
    r.tick()
    trace.step(r.s)
  }
  return trace.read()
}

test('the opening fall identifies the correct wall, runner, side, warning and every hit', () => {
  const t=createTrace()
  assert.equal(t.read(),null)
  const r=start(11), tape=fall(r,t), last=tape.at(-1), h=last.hit
  assert.equal(r.world.over,1)
  assert.ok(tape.length>=160 && tape.length<=192)
  assert.ok(last.tick-tape[0].tick<=480)
  assert.deepEqual(tape.filter(p=>p.hit).map(p=>Math.ceil(p.hp)),[66,32,0])
  assert.equal(h.slot,0)
  assert.equal(h.kind,0)
  assert.equal(h.entry.kind,1)
  assert.ok(Math.abs(h.entry.x-9.2)<.001)
  assert.equal(h.tick-h.began,36)
  assert.equal(h.id,last.id[h.slot])
  const info=brief(tape)
  assert.match(info.entry,/Signal Yard · east wall/)
  assert.match(info.attack,/0.60 s/)
  assert.match(info.contact,/^Front left/)
  assert.ok(Math.hypot(last.x-h.x,last.z-h.z)-h.distance<.001)
  const chart=review(tape,()=> '')
  assert.ok(!/undefined|NaN|Infinity/.test(chart))
  assert.match(chart,/trace-entry/)
  t.reset()
  assert.equal(t.read(),null)
})

test('a lifeline timeout never overwrites the attack that put the keeper down', () => {
  const r=start(2), t=createTrace()
  r.me.lifelines=1
  const at=fall(r,t).at(-1).tick
  assert.ok(r.me.down>0)
  for(let i=0;i<910;i++){ r.tick(); t.step(r.s) }
  assert.equal(r.world.over,1)
  assert.equal(t.read().at(-1).tick,at)
})

test('a rescue discards old hits and a reused slot with the same seed starts a different trail',()=>{
  const t=createTrace()
  const f={ on:1,seed:18,kind:0,state:2,x:1,z:1,act:1 }
  const s={ me:{x:0,z:0,yaw:0,hp:100}, world:{}, foes:[f] }
  function step(...events){ s.events=events; s.event_count=events.length; t.step(s) }
  const entry={tag:40,who:0,x:9,z:6,kind:1}, hit={tag:50,who:0,a:0,kind:0,x:0,z:0,b:1,nx:-1,nz:0}
  step(entry)
  s.me.hp=0
  step(hit)
  assert.ok(t.read())
  s.me.hp=100
  step({tag:52})
  assert.equal(t.read(),null)
  step({tag:33,who:0,kind:1})
  step()
  step({...entry,kind:3,x:-9,z:14})
  s.me.hp=0
  step(hit)
  const tape=t.read(), h=tape.at(-1).hit
  assert.equal(tape.filter(p=>p.hit).length,1)
  assert.notEqual(tape[0].id[0],h.id)
  assert.equal(h.began,0)
  assert.equal(h.entry.kind,3)
  assert.equal(h.side,'Left')
})

test('damage bearing agrees with the compass through a full turn',()=>{
  for(const yaw of [0, Math.PI/2, -Math.PI+.03, Math.PI*11]){
    assert.equal(side(-Math.sin(yaw),-Math.cos(yaw),yaw),'Front')
    assert.equal(side(Math.sin(yaw),Math.cos(yaw),yaw),'Behind')
    assert.equal(side(Math.cos(yaw),-Math.sin(yaw),yaw),'Right')
  }
})

test('all six traps have distinct causes, no invented attacker or fake approach',()=>{
  const spots=[[4,16], [0,-14], [-22,14], [20,18], [4,30], [8,30]]
  const causes=['Burning glass','Stator','Boat cradle','Deep freeze','Crane hook','Wave']
  for(const [id,[x,z]] of spots.entries()){
    const r=yard(0,{x,z}), t=createTrace()
    r.world.sweep=.2
    r.world.trap[id]=1
    for(let i=0;i<900 && !r.world.over;i++) {
      r.me.hp=.1
      r.tick()
      t.step(r.s)
    }
    const tape=t.read()
    assert.ok(tape,causes[id])
    const info=brief(tape)
    assert.equal(info.name,causes[id])
    assert.equal(info.entry,undefined)
    assert.equal(info.contact,'Environmental damage')
    assert.doesNotMatch(review(tape,()=>''),/undefined|NaN|Infinity|trace-entry/)
  }
})
