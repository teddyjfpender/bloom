import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { DEAD_AIR, SIX_NAMES } from '../data/runs.js'
import { orderOf } from '../loop/orders.js'

// The first pulse actually charges the hook. The yard and contact checks
// use the same Watch ticks as a player. Place the patrol after the pulse
// so the automatic stagger cannot do the work of the next swing.
function radio() {
  const r = start(13,{mode:DEAD_AIR,weapon:23})
  r.ask(5,1|256)
  Object.assign(r.me,{x:-3.1,y:0,z:5.55,act:0})
  Object.assign(r.input,{yaw:0,pitch:0})
  r.s.mission.progress=359
  r.tick()
  assert.equal(r.s.mission.charge,1)
  assert.equal(orderOf(r.s,'Y','R3').detail,'Charged hook · R3')
  Object.assign(r.world,{left:0,phase:1})
  const add=(i,dx,dz,kind=0)=>Object.assign(r.s.foes[i],{
    on:1,state:1,size:1,kind,x:r.me.x+dx,y:0,z:r.me.z+dz,hp:500,hp_max:500,seed:i+1
  })
  const swing=(keys=['gaff'])=>{
    const events=r.tick(keys)
    for(let i=1;i<23;i++) events.push(...r.tick())
    return events.filter(e=>e.tag===102 && e.kind===7)
  }
  return {r,add,swing}
}

test('a charged boathook drops an extra runner without bonus damage or a second hit on the target',()=>{
  const {r,add,swing}=radio()
  const front=add(0,0,-1.3), side=add(1,1.9,.35)
  const plater=add(2,-2.1,.6,3), distant=add(3,1.1,6)
  assert.deepEqual(swing().map(e=>e.value),[1])
  assert.deepEqual([front.state,front.hp,side.state,side.hp],[7,370,7,500])
  for(const f of [plater,distant]) {
    assert.notEqual(f.state,7)
    assert.equal(f.hp,500)
  }
  assert.equal(r.s.mission.charge,0)
  assert.doesNotMatch(orderOf(r.s).detail,/Charged/)
  r.s.mission.progress=719
  r.tick()
  assert.equal(r.s.mission.charge,1)
})

test('a low sweep saves the charge until another Hand is within the signal',()=>{
  for(const extra of [false,true]) {
    const {r,add,swing}=radio()
    const front=add(0,0,-1.3), side=extra && add(1,1.9,.35)
    const pulses=swing(['slide','gaff'])
    assert.deepEqual([front.state,front.hp],[7,370])
    assert.deepEqual(pulses.map(e=>e.value),extra?[1]:[])
    assert.equal(r.s.mission.charge,extra?0:1)
    if(extra) assert.deepEqual([side.state,side.hp],[7,500])
  }
})

test('a missed swing, a lone target and a hit outside the circle keep the charge',()=>{
  for (const mode of ['miss','lone','outside']) {
    const {r,add,swing}=radio()
    if(mode==='outside') r.me.x=4
    const front=mode==='miss'?null:add(0,0,-1.3)
    const side=mode==='lone'?null:add(1,1.9,.35)
    assert.equal(swing().length,0)
    if(front) assert.equal(front.hp,370)
    if(side) assert.notEqual(side.state,7)
    assert.equal(r.s.mission.charge,1)
    if(mode==='outside') assert.doesNotMatch(orderOf(r.s).detail,/Charged/)
  }
})

test('the last charge covers the retreat after sending, but never travels to the next station',()=>{
  const {r,add,swing}=radio()
  add(0,0,-1.3)
  add(1,1.9,.35)
  r.s.mission.progress=r.s.mission.target-1
  r.tick()
  assert.equal(r.s.mission.secured,1)
  assert.equal(swing().length,1)
  const {r:next}=radio()
  next.s.mission.progress=next.s.mission.target-1
  for (let n=0;n<180 && !next.world.spare[1];n++) next.tick()
  assert.equal(next.world.spare[1],3)
  next.ask(1,0)
  assert.equal(next.s.mission.post,5)
  assert.equal(next.s.mission.charge,0)
})

test('only the linked finale on Squall and Gale brings a larger last patrol with a Crier',()=>{
  for (const wind of [0,1,2]) {
    const small=start(15,{mode:SIX_NAMES,wind})
    const full=start(15,{mode:SIX_NAMES,wind,voyage:[1,2,1]})
    const old=small.deck.tally[2], last=full.deck.tally[2]
    assert.equal(old.crier,0)
    assert.equal(last.crier,wind?1:0)
    assert.equal(last.hp,old.hp)
    assert.equal(last.count>old.count,wind!==0)
    assert.equal(last.gap<old.gap,wind!==0)
  }
})
