import assert from 'node:assert/strict'
import test from 'node:test'
import { yard } from './yard.js'
import { jumpHint } from '../loop/hud.js'

function contest() {
  const r=yard(23,{x:4,z:10})
  r.world.round=35
  r.world.phase=1
  r.world.left=0
  return r
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('a boathook counter opens a real jumping lane while the Hand is down',()=>{
  for(const tick of [18,30,48,60]) {
    const r=contest(),m=r.me,f=r.foe(3.6,8.8,{hp:2600,hp_max:2600})
    const key={jump:'Q'}
    assert.equal(jumpHint(r.s,key,0),'')
    r.tick(['gaff'])
    r.run(12)
    assert.equal(f.state,7)
    assert.match(jumpHint(r.s,key,0),/Q.*Jump over/)
    r.run(tick-13)
    let crossing=0
    for(let i=0;i<47;i++){
      r.tick(i?['sprint']:['sprint','jump'],[0,1])
      if(!i)assert.equal(jumpHint(r.s,key,0),'')
      if(gap(f,m)<.48) {
        crossing++
        assert.ok(m.y>=f.y+.37*f.size)
        assert.ok(f.k>=.3 && f.k<=1.25)
      }
    }
    assert.ok(crossing>=5)
    assert.ok(f.z-m.z>2 && !m.air && m.hp===m.hp_max && f.hp===2470)
  }
})

test('jumping into a standing attacker, an early fall or a rising body never ignores its radius',()=>{
  for(const [state,k] of [[1,0],[4,0],[7,0],[7,1.4]]) {
    const r=contest(),m=r.me,f=r.foe(4,9.25,{state,k,hp:2600,hp_max:2600,nz:-1,reel:2})
    let overlap=0
    for(let i=0;i<42;i++) {
      r.tick(i?['sprint']:['sprint','jump'],[0,1])
      if(gap(f,m)<.63 && !(f.state===7 && f.k>=.30 && f.k<1.5 && m.y>=f.y+.37)) overlap++
    }
    assert.equal(overlap,0)
  }
})

test('a short landing rests on the jacket and separates smoothly even directly above the hips',()=>{
  for(const [k,dx] of [[.3,0],[.6,.04],[.9,.01],[1.10,0]]) {
    const r=contest(),m=r.me,f=r.foe(4+dx,10,{state:7,k,nz:1,hp:2600,hp_max:2600})
    Object.assign(m,{air:1,y:.65,vy:-1.25})
    let supported=0,feet=0
    for(let i=0;i<120;i++){
      const before={x:f.x,z:f.z}
      r.tick()
      if(!m.air && m.y>.35)supported++
      if(!m.air && m.y<.01)feet++
      if(f.state!==7)assert.ok(gap(m,f)>.65)
      assert.ok(gap(f,before)<.14,'abrupt sideways ejection')
    }
    assert.ok(supported>5 && feet>20)
    assert.notEqual(f.state,7)
  }
})

test('a low hook drops a Hand on the striking tick from a crouch or a slide',()=>{
  for(const running of [false,true]) {
    const r=contest(), m=r.me
    if(running) r.run(6,['sprint'],[0,1])
    const f=r.foe(m.x,m.z-(running?3.8:1.2),{hp:1050,hp_max:1050})
    for(let t=0;t<=12;t++) {
      const events=r.tick(t?[]:['slide','gaff'],running?[0,1]:[0,0])
      const hits=events.filter(e=>e.tag===30)
      assert.equal(hits.length,t===12?1:0)
      if(t<12) assert.notEqual(f.state,7)
      else {
        assert.equal(m.stance,running?2:1)
        assert.deepEqual([hits[0].a,hits[0].kind,f.hp,f.state],[2,2,920,7])
        assert.ok(Math.hypot(f.vx,f.vz)<3,'no extra shove from the sweep')
      }
    }
    assert.ok(jumpHint(r.s,{jump:'Space'},0))
    r.run(18)
    r.tick(['jump','sprint'],[0,1])
    r.run(42,['sprint'],[0,1])
    assert.ok(f.z-m.z>2 && m.hp===m.hp_max)
  }
})

test('the low sweep checks the direction at impact and cannot trip a heavy or reset a fall',()=>{
  // Turn into or out of the arc over the twelve ticks before contact.
  for(const enter of [false,true]) {
    const r=contest(), f=r.foe(4,8.8,{hp:1050,hp_max:1050})
    for(let t=0;t<=12;t++) {
      r.input.yaw=enter?1.35-.08*t:.4+.08*t
      r.tick(t?[]:['slide','gaff'])
    }
    assert.equal(f.state===7,enter)
    assert.equal(f.hp,enter?920:1050)
  }
  for(const other of [{kind:3,plate:1},{kind:4},{lost:4,state:6},
    {state:7,k:.35,nz:1},{state:7,k:1.55,nz:1}]) {
    const r=contest(), f=r.foe(4,8.8,{hp:1050,hp_max:1050,...other})
    r.tick(['slide','gaff'])
    r.run(12)
    assert.equal(f.hp,920)
    if(other.state===7) assert.ok(f.k>other.k,'a second hit restarted the fall')
    else assert.notEqual(f.state,7)
  }
})
