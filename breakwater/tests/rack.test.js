import assert from 'node:assert/strict'
import test from 'node:test'
import { yard } from './yard.js'
import { guns } from '../data/guns.js'
import { refits } from '../data/shop.js'
import { bank } from '../loop/sound.js'

const line = (id,refit=0) => yard(id,{ x:8,z:10,refit })
const body = (r,x=8,z=5) => r.foe(x,z,{ hp:3000,hp_max:3000 })
const shots = events => events.filter(e=>e.tag===1 && !e.a).length

test('eight different actions have distinct refits, voices and reloads', () => {
  const voices=new Set(), names=new Set()
  for(let id=13;id<=20;id++) {
    const g=guns[id], r=line(id), a=r.s.arms[0]
    names.add(refits[id]); voices.add(bank['shot'+id][0])
    assert.ok(g.price && refits[id] && g.reserve && g.refit_damage>1)
    assert.equal(shots(r.tick(['fire'])),1)
    r.run(70)
    if(a.mag>0) r.tick(['reload'])
    r.run(210)
    assert.equal(a.mag,g.mag,g.name)
    assert.equal(a.reserve,g.reserve-(id===20?3:1))
    assert.equal(r.me.act,0)
  }
  assert.equal(voices.size,8); assert.equal(names.size,8)
})
test('a Picket tap commits three rounds, swapping cancels, Roll Call chains bursts', () => {
  const r=line(20)
  assert.equal(shots(r.run(1,['fire']))+shots(r.run(45)),3)
  assert.equal(shots(r.run(60,['fire'])),3)
  const quick=line(20); quick.s.arms[1].id=1; quick.s.arms[1].mag=6
  quick.tick(['fire']); quick.tick(['swap'])
  assert.equal(shots(quick.run(30)),0)
  assert.equal(quick.s.arms[0].mag,guns[20].mag-1)
  const refit=line(20,1)
  assert.ok(shots(refit.run(55,['fire']))>=6)
})
test('limited-use rounds change how the Signal and Switchback are played', () => {
  const r=line(13,1), hit=body(r)
  r.s.arms[0].mag=2; r.face(8,5,1.1); r.tick(['fire'])
  assert.equal(hit.state,4); assert.ok(hit.reel>.6)
  const lever=line(14,1), target=body(lever)
  const [x,y,z]=lever.head(target)
  lever.face(x,z,y)
  const a=lever.s.arms[0], reserve=a.reserve, mag=a.mag
  const fire=lever.tick(['fire'])
  assert.ok(fire.some(e=>e.tag===30 && e.kind===1))
  assert.equal(a.mag,mag); assert.equal(a.reserve,reserve-1)
})
test('Twins closes its spread on aim and the scope settles to the centre', () => {
  const r=line(15,1), hip=r.me.spread
  r.run(10,['aim']); assert.ok(r.me.spread<hip*.4)
  assert.equal(r.tick(['aim','fire']).filter(e=>e.tag===1).length,12)
  const look=line(16)
  assert.ok(look.me.spread>.03); look.run(11,['aim'])
  assert.equal(look.me.spread,0)
})
test('sustained belt fire builds heat and the flare and stake can hold a lane', () => {
  const r=line(17,1)
  assert.ok(shots(r.run(60,['fire']))>=12)
  assert.ok(r.s.arms[0].heat>.75); r.run(60); assert.equal(r.s.arms[0].heat,0)
  const flare=line(18), burning=body(flare)
  flare.face(8,5,1.1); flare.tick(['fire']); flare.tick()
  assert.ok(burning.burn>0)
  assert.ok(flare.s.things.some(t=>t.on && t.kind===7))
  const stake=line(19), pinned=body(stake)
  stake.face(8,5,1.1); stake.tick(['fire']); stake.run(30)
  assert.equal(pinned.state,4); assert.ok(Math.abs(pinned.z-5)<.1)
})
