import assert from 'node:assert/strict'
import test from 'node:test'
import { wide } from '../abi.js'
import { capacity, reserveCapacity, modern, EXTENDED, RAPID } from '../data/guns.js'
import { heightAt, spots } from '../data/map.js'
import { DEAD_LETTERS } from '../data/runs.js'
import { start } from './rig.js'

function open(weapon, intro=240) {
  const r = start(7,{ mode:DEAD_LETTERS, weapon })
  Object.assign(r.me,{ x:3, z:14, y:heightAt(3,14) })
  r.run(intro)
  return r
}

// A straight lane in Signal Yard. Shots, animation locks, streak
// expiry, impacts and deaths all use the ordinary simulation.
function hand(r,d,hp=10) {
  const f = r.s.foes.find(f => !f.on)
  f.u.fill(0,f.at,f.at+wide('Foe'))
  const x = r.me.x, z = r.me.z-d
  return Object.assign(f,{ on:1, state:1, hp, hp_max:hp, size:1, x, z, y:heightAt(x,z), seed:4 })
}

test('Dead Letters issues a single loaded modern refit without a legacy or machine parts', () => {
  for (const weapon of [1,...modern]) {
    const r = start(9,{ mode:DEAD_LETTERS, weapon, kit:3, voyage:[1,2,1,2] })
    const { mission:m, arms:[a,b] } = r.s
    assert.deepEqual([a.id,b.id,a.refit,a.mods],[weapon===1?23:weapon,0,1,EXTENDED|RAPID])
    assert.equal(a.mag,capacity(a))
    assert.equal(a.reserve,reserveCapacity(a))
    assert.deepEqual([m.mode,m.stage,m.target,m.route,m.legacy],[5,1,7200,0,0])
    assert.deepEqual([r.world.open,r.world.power,r.world.quest,r.world.boat],[511,1,0,0])
    assert.ok(!r.s.things.some(t => t.on && (t.kind===13 || t.kind===14)))
  }
  const day = { day:19, weapon:22 }
  assert.equal(start(9,{ ...day, mode:DEAD_LETTERS }).hash(),start(9,day).hash())
})

test('three bells keep existing bodies, openings, pressure caps and unfinished reloads', () => {
  const r = start(141,{ mode:DEAD_LETTERS, weapon:23 })
  const { me, world:w, s } = r, a = s.arms[0], m = s.mission
  const signals = [], kinds = [], peak = [0,0,0]
  let entry = 0, attacked = false
  for (let tick=1;tick<=7440;tick++) {
    me.hp = me.hp_max
    const reload = tick === 2635 || tick === 5035
    if (reload) Object.assign(a,{ mag:1, reserve:2 })
    const before = w.alive
    const events = r.tick(reload ? ['reload'] : tick<240 ? ['tide'] : [])
    for (const e of events) {
      if (e.tag===50) attacked = true
      if (e.tag===80 || e.tag===97) signals.push([tick,e.tag,e.kind,e.value,m.progress,m.finish])
      if (e.tag===80 && m.stage>1) {
        assert.ok(before>0 && w.alive===before)
        assert.deepEqual([me.act,a.mag,a.reserve],[2,1,reserveCapacity(a)])
      }
      if (e.tag!==40) continue
      assert.ok(tick>240 && tick-entry>=19)
      entry = tick
      const f = s.foes[e.who], p = spots[e.value]
      assert.equal(f.state,0)
      assert.ok(Math.hypot(e.x-p.at[0],e.z-p.at[1]) < .001)
      assert.ok(Math.hypot(e.x-me.x,e.z-me.z) >= 8)
      if (f.kind) kinds.push(10*m.stage+f.kind)
      else assert.equal(f.hp_max,[190,240,285][m.stage-1])
    }
    peak[m.stage-1] = Math.max(peak[m.stage-1],w.alive)
    assert.equal(w.phase,tick<240?0:1)
    assert.equal(w.spare[1],0)
    assert.equal(m.progress,Math.max(0,tick-240))
  }
  assert.deepEqual(signals,[[240,80,1,1,0,0],[2640,80,1,2,2400,40],[5040,80,2,3,4800,80],[7440,97,8,3,7200,120]])
  assert.deepEqual(peak,[9,13,18])
  assert.deepEqual(kinds.sort(),[22,33,34])
  assert.ok(attacked && w.over===8 && w.alive>0)
  assert.ok(!r.run(90).some(e => [80,97,104].includes(e.tag)))
  assert.equal(m.finish,120)
})

test('emptying an entrance immediately can exhaust the stock but cannot end a stage early', () => {
  const r = start(7,{ mode:DEAD_LETTERS, wind:2, weapon:24 })
  const hands = [0,0,0]
  for (let tick=1;tick<=7440;tick++) {
    for (const e of r.tick()) {
      if (e.tag!==40) continue
      const f = r.s.foes[e.who]
      if (!f.kind) hands[r.s.mission.stage-1]++
      f.on = 0
    }
    assert.equal(r.world.over,tick<7440?0:8)
    if (tick>=240) assert.equal(r.world.phase,1)
  }
  assert.ok(hands[1]>90 && hands[2]>90)
  assert.deepEqual([...r.s.mission.scores],[0,0])
})

test('the sight previews all six signatures and clears as soon as the target leaves', () => {
  for (const weapon of modern) for (const yes of [false,true]) {
    const r = open(weapon)
    const aim = weapon!==23 || yes ? ['aim'] : []
    const stick = weapon===22 && yes ? [1,0] : [0,0]
    r.tick(weapon===25 && yes ? ['slide'] : aim,stick)
    r.run(16,aim,stick)
    const d = weapon===24 ? (yes?10.2:9.8) : weapon===26 ? (yes?3.9:4.1) : 3
    const f = hand(r,d)
    const [x,y,z] = weapon===21 && yes ? r.head(f) : [f.x,f.y+1.1,f.z]
    r.face(x,z,y)
    r.tick(aim,stick)
    assert.equal(r.me.target_foe,r.s.foes.indexOf(f))
    assert.equal(r.s.mission.inside,+yes,'gun '+weapon)
    f.on=0
    r.tick(aim,stick)
    assert.equal(r.s.mission.inside,0)
    assert.equal(r.s.mission.secured,0)
  }
})

test('each signature uses the actual shot and doubles only its own qualifying kill', () => {
  for (const weapon of modern) for (const yes of [false,true]) {
    const r = open(weapon)
    const aim = weapon!==23 || yes ? ['aim'] : []
    const stick = weapon===22 && yes ? [1,0] : [0,0]
    r.tick(weapon===25 && yes ? ['slide'] : aim,stick)
    r.run(16,aim,stick)
    const d = weapon===24 ? (yes?10:9.9) : weapon===26 ? (yes?4:4.1) : 3
    const f = hand(r,d)
    const [x,y,z] = weapon===21 && yes ? r.head(f) : [f.x,f.y+1.1,f.z]
    r.face(x,z,y)
    // Both Vectorline cases hold the same stick on the firing tick.
    // A fresh movement input does not confer the required velocity.
    const events = r.tick([...aim,'fire'],weapon===22 ? [1,0] : stick)
    if (weapon===22) assert.equal(Math.hypot(r.me.vx,r.me.vz)>=2,yes)
    const kill = events.find(e => e.tag===31)
    assert.ok(kill && kill.kind===1 && kill.b===weapon)
    const notes = events.filter(e => e.tag===104)
    assert.equal(notes.length,1)
    const n = notes[0]
    assert.deepEqual([n.who,n.x,n.y,n.z],[kill.who,kill.x,kill.y,kill.z])
    assert.deepEqual([n.kind,n.value,n.a,n.b],[yes?weapon:0,yes?20:10,1,+yes])
    assert.deepEqual([...r.s.mission.scores,r.s.mission.secured],[n.value,1,+yes])
  }
})

test('one piercing shot builds a capped chain and the existing streak timer releases it', () => {
  const r = open(24)
  r.run(18,['aim'])
  for (const d of [5,6,8,10,11,12]) hand(r,d)
  r.face(3,9,1.12)
  const notes = r.tick(['aim','fire']).filter(e => e.tag===104)
  assert.deepEqual(notes.map(e => e.a),[1,2,3,4,4,4])
  assert.deepEqual(notes.map(e => e.value),[10,20,30,80,80,80])
  assert.deepEqual([...r.s.mission.scores,r.s.mission.secured],[300,4,3])
  r.run(193,['aim'])
  assert.equal(r.me.streak,0)
  hand(r,5)
  r.face(3,9,1.12)
  assert.deepEqual(r.tick(['aim','fire']).filter(e => e.tag===104).map(e => e.value),[10])
  assert.deepEqual([...r.s.mission.scores],[310,4])
})

test('4× returns one reserve round per signature, up to capacity, without reloading', () => {
  for (const empty of [0,1,4]) {
    const r = open(24), a=r.s.arms[0], cap=reserveCapacity(a)
    a.reserve=cap-empty
    r.run(18,['aim'])
    for (const d of [5,6,8,10,11,12]) hand(r,d)
    r.face(3,9,1.12)
    const before=a.mag
    const notes = r.tick(['aim','fire']).filter(e => e.tag===104)
    assert.equal(notes.filter(e=>e.b && e.a===4).length,3)
    assert.equal(a.mag,before-1)
    assert.equal(a.reserve,Math.min(cap,cap-empty+3))
  }
  for (const [d,chain,earn] of [[3,2,0],[6,3,0],[3,3,1]]) {
    const r=open(26), a=r.s.arms[0]
    r.run(18,['aim'])
    a.reserve=0
    Object.assign(r.me,{streak:chain,streak_t:2})
    hand(r,d)
    r.face(3,14-d,1.15)
    const notes=r.tick(['aim','fire']).filter(e=>e.tag===104)
    assert.equal(notes.length,1)
    assert.equal(a.reserve,earn)
  }
})

test('the hook earns an ordinary kill even inside the Barrage bonus radius', () => {
  const r = open(26)
  hand(r,1.4)
  r.face(3,12.6,1.1)
  const events = r.run(30,['gaff'])
  assert.ok(events.some(e => e.tag===31 && e.kind===2))
  assert.deepEqual(events.filter(e => e.tag===104).map(e => [e.kind,e.value,e.a,e.b]),[[0,10,1,0]])
  assert.equal(r.s.mission.secured,0)
})

test('the first bell starts a fresh chain and death freezes the earned score and time', () => {
  const r = open(23,200), m = r.s.mission
  r.run(15,['aim'])
  hand(r,4)
  r.face(3,10,1.1)
  const early = r.tick(['aim','fire'])
  assert.ok(early.some(e => e.tag===31))
  assert.ok(!early.some(e => e.tag===104))
  assert.deepEqual([m.progress,m.finish,...m.scores],[0,0,0,0])
  r.run(24,['aim'])
  hand(r,4)
  r.face(3,10,1.1)
  const first = r.tick(['aim','fire']).find(e => e.tag===104)
  assert.equal(first?.value,20)
  assert.deepEqual([m.progress,m.finish],[1,Math.fround(1/60)])
  // No lifeline. Leave the keeper still until the island takes them.
  for (let t=2;t<=1800 && !r.world.over;t++) {
    r.tick()
    assert.equal(m.progress,t)
  }
  assert.equal(r.world.over,1)
  const record = [m.progress,Math.fround(m.progress/60),20,1,1]
  r.run(180,['fire'])
  assert.deepEqual([m.progress,m.finish,...m.scores,m.secured],record)
})

test('a last-tick kill scores, but a rescue after the bell cannot extend the chain', () => {
  for (const end of ['upright','rescue','bleed']) {
    const r = open(23), { me, world:w } = r, m = r.s.mission
    r.run(15,['aim'])
    Object.assign(m,{ stage:3, progress:7199, secured:1 })
    m.scores.set([20,1])
    w.round = 3
    if (end==='upright') {
      hand(r,4)
      r.face(3,10,1.1)
      const events = r.tick(['aim','fire'])
      assert.ok(events.some(e => e.tag===104 && e.value===20))
      assert.equal(w.over,8)
      assert.deepEqual([...m.scores,m.secured],[40,1,2])
    } else {
      Object.assign(me,{ hp:0, down:1, lifelines:1 })
      r.tick()
      assert.equal(w.over,0)
      if (end==='rescue') {
        hand(r,3)
        r.face(3,11,1.1)
        const events = r.tick(['fire'])
        assert.ok(events.some(e => e.tag===52))
        assert.ok(!events.some(e => e.tag===104))
        assert.equal(w.over,8)
      } else {
        r.run(80)
        assert.equal(w.over,1)
      }
      assert.deepEqual([...m.scores,m.secured],[20,1,1])
    }
    assert.deepEqual([m.progress,m.finish],[7200,120])
  }
})

test('a burning target gives ordinary credit even to a crouched Bastion user', () => {
  const r = open(25)
  r.tick(['slide'])
  r.run(20,['aim'])
  r.s.arms[0].heat = .8
  const f = hand(r,4,1000)
  r.face(3,10,1.1)
  assert.ok(r.tick(['aim','fire']).some(e => e.tag===101))
  f.hp = 1
  const events = r.run(14)
  assert.equal(r.me.stance,1)
  assert.ok(events.some(e => e.tag===31 && e.kind===3))
  assert.deepEqual(events.filter(e => e.tag===104).map(e => [e.kind,e.b,e.value]),[[0,0,10]])
})

test('the issue lock permits supplies and traps but refuses a gun trade', () => {
  const r = open(23,25), { me, deck, s } = r
  const use = (kind,id,why) => {
    const p = deck.spots.find(p => p.kind===kind && p.id===id)
    Object.assign(me,{ x:p.x, z:p.z+.9, y:heightAt(p.x,p.z+.9), vx:0, vy:0, vz:0 })
    r.face(p.x,p.z)
    r.tick()
    assert.deepEqual([me.use_kind,me.use_id,me.use_why],[kind,id,why])
    r.run(60,['use'])
    r.tick()
  }
  me.salvage = 30000
  use(20,21,24)
  assert.deepEqual(s.arms.map(a => a.id),[23,0])
  assert.equal(me.salvage,30000)
  s.arms[0].reserve = 0
  use(20,23,0)
  assert.equal(s.arms[0].reserve,reserveCapacity(s.arms[0]))
  use(26,0,0)
  assert.equal(r.world.trap[0],1)
})
