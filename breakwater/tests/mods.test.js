import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptsMod, capacity, EXTENDED, RAPID, guns, modDeck, modRows, modPrices, QUICKDRAW, MATCH, STOCK, BRAKE, RELOAD, PENETRATOR, HOLLOW } from '../data/guns.js'
import { spots } from '../data/map.js'
import { yard } from './yard.js'

const primary = r => r.s.arms[r.me.slot]
const at = (r, name) => {
  const [x,z] = spots.find(p => p.name === name).at
  const east = x > 8
  Object.assign(r.me,{x:x-(east?1.1:0),y:0,z:z+(east?0:1.1),vx:0,vz:0})
  r.input.yaw=east?-Math.PI/2:0
  r.run(3)
}
const trigger = (r, steps) => {
  const hits = []
  for(let i=0;i<steps;i++) if (r.tick(['fire','aim']).some(e=>e.tag===1&&!e.a)) hits.push(i)
  return hits
}

test('the Picket and both work surfaces are reachable without opening a door or powering the station', () => {
  const r=yard(1)
  r.me.salvage=2000
  assert.equal(r.world.open,0)
  assert.equal(r.world.power,0)
  at(r,'gun picket')
  assert.equal(r.me.use_cost,750)
  r.run(32,['use']); r.run(24)
  assert.equal(primary(r).id,20)
  assert.equal(primary(r).mag,30)
  const reserve=primary(r).reserve
  primary(r).mag=6
  for(const [name,mod,cost] of [['mod extended',EXTENDED,500],['mod rapid',RAPID,750]]) {
    at(r,name)
    assert.deepEqual([r.me.use_kind,r.me.use_id,r.me.use_cost,r.me.use_why],[28,mod,cost,0])
    const cash=r.me.salvage
    r.run(9,['use']);r.run(2)
    assert.equal(r.me.salvage,cash,'release cancels')
    const paid=r.run(75,['use']).filter(e=>e.tag===99)
    assert.deepEqual(paid.map(e=>[e.kind,e.value]),[[mod,20]])
    assert.equal(r.me.salvage,cash-cost)
    assert.equal(r.me.use_why,6)
    r.run(2);r.run(30,['use'])
    assert.equal(r.me.salvage,cash-cost)
  }
  assert.equal(r.me.salvage,0)
  assert.equal(primary(r).mag,45)
  assert.equal(primary(r).reserve,reserve)
  r.tick(['swap']);r.run(30)
  assert.deepEqual([primary(r).id,primary(r).mods],[1,0])
  r.tick(['swap']);r.run(30)
  assert.deepEqual([primary(r).id,primary(r).mods],[20,3])
})

test('standing between the two fittings, the reticle selects which to buy', () => {
  const r=yard(20)
  Object.assign(r.me,{x:8.15,y:0,z:9.38,salvage:750})
  for(const [z,mod] of [[8.64,EXTENDED],[10.36,RAPID],[8.64,EXTENDED]]) {
    r.input.yaw=Math.atan2(r.me.x-9.2,r.me.z-z)
    r.run(3)
    assert.deepEqual([r.me.use_kind,r.me.use_id],[28,mod])
  }
})

test('the Picket commits a tight three-round burst and rapid fire chains bursts while held', () => {
  const r=yard(20)
  assert.deepEqual(trigger(r,60),[0,4,8])
  r.run(30)
  primary(r).mods=RAPID
  const fast=trigger(r,60)
  assert.equal(fast.length,12)
  assert.deepEqual(fast.slice(0,3),[0,4,7])
  assert.ok(fast[3]-fast[2]>fast[2]-fast[1])
  r.run(20)
  primary(r).mag=2
  assert.equal(trigger(r,30).length,2)
  assert.equal(primary(r).mag,0)
  r.run(120)
  assert.equal(primary(r).mag,30)
})

test('one unmodified burst takes a fifth-round Hand at 8 m with body hits alone', () => {
  for(let seed=1;seed<=12;seed++) {
    const r=yard(20,{x:3,z:15,seed})
    const f=r.foe(3,7,{hp:212,hp_max:212,seed})
    r.input.pitch=Math.atan2(1.18-r.me.eye,8)
    r.run(12,['aim'])
    const hits=[...r.tick(['aim','fire']),...r.run(8,['aim'])].filter(e=>e.tag===30)
    assert.deepEqual(hits.map(e=>[e.kind,e.value]),[[0,76],[0,76],[0,76]])
    assert.equal(f.hp,0)
  }
})

test('reload takes during a burst pause, a new pull interrupts it and the cooldown stays in force', () => {
  const r=yard(20)
  const a=primary(r)
  r.tick(['fire']);r.run(8)
  assert.equal(a.mag,27)
  r.tick(['reload'])
  assert.equal(r.me.act,2)
  r.run(3)
  assert.equal(r.tick(['fire']).some(e=>e.tag===1),false)
  assert.equal(r.run(6).filter(e=>e.tag===1).length,1)
  assert.equal(a.mag,26)
  assert.equal(a.reserve,180)
  r.run(10);r.tick(['reload']);r.run(100)
  assert.deepEqual([a.mag,a.reserve],[30,174])
})

test('no purchase leaks onto a weapon drawn partway through a hold, or onto its replacement', () => {
  const r=yard(20)
  Object.assign(r.s.arms[1],{id:13,mag:8,reserve:64})
  r.me.salvage=1500
  at(r,'mod extended')
  r.run(11,['use'])
  r.tick(['use','swap']);r.run(75,['use']);r.run(2)
  assert.equal(primary(r).id,13)
  assert.equal(r.me.salvage,1500)
  assert.ok(r.s.arms.every(a=>!a.mods))
  r.run(24,['use'])
  assert.equal(primary(r).mag,12)
  assert.equal(primary(r).mods,EXTENDED)
  at(r,'gun rifle');r.run(25,['use']);r.run(25)
  assert.deepEqual([primary(r).id,primary(r).mods,primary(r).mag],[2,0,8])
})

test('fit, price and capacity agree with the Blood rules on every weapon and refit', () => {
  for(const g of guns) {
    if(!g?.name) continue
    const id=guns.indexOf(g), r=yard(id)
    for(const [mod,name] of [[EXTENDED,'mod extended'],[RAPID,'mod rapid']]) {
      at(r,name)
      const arm=primary(r)
      r.me.salvage=0;r.run(2)
      const fits=acceptsMod(id,mod)
      assert.equal(r.me.use_why,fits?1:23,g.name)
      assert.ok(r.run(18,['use']).every(e=>e.tag!==99))
      r.me.salvage=3000;r.run(2)
      assert.equal(r.me.use_why,fits?0:23,g.name)
      const gained=r.run(20,['use']).some(e=>e.tag===99)
      assert.equal(gained,fits,g.name)
      assert.equal(!!(arm.mods&mod),fits,g.name)
      if(fits && mod===EXTENDED) assert.equal(arm.mag,capacity(arm),g.name)
    }
    if(!acceptsMod(id,EXTENDED)) continue
    const arm=primary(r)
    arm.refit=1; arm.mag=capacity(arm)-2; arm.reserve=2
    r.run(2);r.tick(['reload']);r.run(230)
    assert.equal(arm.mag,g.refit_mag+g.extra,g.name)
    assert.equal(arm.reserve,0,g.name)
  }
})

test('rapid fire gives a sustained Stitcher a quarter more shots in four seconds', () => {
  const fired=mods=>{
    const r=yard(4,{refit:1})
    primary(r).mods=mods|EXTENDED
    primary(r).mag=capacity(primary(r))
    return trigger(r,240).length
  }
  assert.equal(fired(0),44)
  assert.equal(fired(RAPID),55)
})

test('the five choices at each bench wrap independently, spend once and stay with the current weapon', () => {
  const r=yard(20)
  Object.assign(r.me,{salvage:10000,belts:3,belt:1})
  for(const [index,row] of modRows.entries()) {
    at(r,index?'mod rapid':'mod extended')
    for(const bit of row) {
      const cash=r.me.salvage
      assert.deepEqual([r.me.use_kind,r.me.use_id,r.me.use_cost],[28,bit,modPrices[bit]])
      assert.deepEqual(r.run(38,['use']).filter(e=>e.tag===99).map(e=>e.kind),[bit])
      assert.equal(r.me.salvage,cash-modPrices[bit])
      assert.equal(r.me.use_why,6)
      r.tick()
      assert.equal(r.tick(['change']).find(e=>e.tag===100)?.kind,modDeck.find(m=>m.bit===bit).next)
      r.tick()
    }
    assert.equal(r.me.use_id,row[0])
  }
  assert.equal(r.me.belt,1)
  assert.equal(primary(r).mods,1023)
  assert.equal(primary(r).reserve,270)
  assert.equal(primary(r).mag,45)
  assert.equal(r.s.arms[1].mods,0)
  Object.assign(r.me,{x:0,z:14})
  r.run(3)
  r.tick(['change'])
  assert.equal(r.me.belt,2)
})

test('changing options with the buy button held never spends, and each station remembers its selection', () => {
  const r=yard(20)
  r.me.salvage=2000
  at(r,'mod extended')
  r.run(12,['use'])
  r.tick(['change','use'])
  r.run(55,['use'])
  assert.equal(r.me.use_id,RELOAD)
  assert.equal(r.me.salvage,2000)
  at(r,'mod rapid')
  r.tick(['change'])
  assert.equal(r.me.use_id,BRAKE)
  at(r,'mod extended')
  assert.equal(r.me.use_id,RELOAD)
  r.run(16,['use'])
  assert.equal(primary(r).mods,RELOAD)
  assert.equal(r.me.salvage,1500)
})

test('every fitting shown as compatible can be applied, and incompatible ones leave salvage untouched', () => {
  for(const [id,g] of guns.entries()) if (g?.name) {
    const r=yard(id)
    r.me.salvage=10000
    for(const [index,row] of modRows.entries()) {
      at(r,index?'mod rapid':'mod extended')
      for(const bit of row) {
        const fits=acceptsMod(id,bit), cash=r.me.salvage
        assert.equal(r.me.use_id,bit)
        assert.equal(r.me.use_why,fits?0:23,g.name)
        r.run(18,['use'])
        assert.equal(r.me.salvage,cash-(fits?modPrices[bit]:0))
        assert.equal(!!(primary(r).mods&bit),fits,g.name)
        r.tick(); r.tick(['change']); r.tick()
      }
    }
  }
})

test('a lighter stock, brake, match barrel, draw and loader each change their advertised quantity', () => {
  const sample=mods=>{
    const r=yard(20,{x:3,z:15})
    primary(r).mods=mods
    let ticks=0
    while(r.me.aim<1&&ticks<15) {r.tick(['aim']); ticks++}
    r.run(20,['aim'],[0,1])
    const speed=-r.me.vz, spread=r.me.spread
    r.tick(['aim','fire']); r.tick(['aim'])
    const kick=r.me.kick_y
    r.run(11);r.tick(['reload'])
    return {ticks,speed,spread,kick,reload:r.me.act_len}
  }
  const base=sample(0)
  assert.equal(sample(QUICKDRAW).ticks,base.ticks-2)
  for(const [bit,key,factor] of [[MATCH,'spread',.6],[BRAKE,'kick',.6],[STOCK,'speed',1.25],[RELOAD,'reload',.7]]) {
    const got=sample(bit)
    for(const k in got) assert.ok(Math.abs(got[k]-base[k]*(key===k?factor:1))<.00001,bit+' '+k)
  }
})

test('penetration adds one target, headshot rounds spare body damage', () => {
  const hit=(mods,head)=>{
    const r=yard(20,{x:3,z:15})
    primary(r).mods=mods
    r.run(12,['aim'])
    const f=r.foe(3,9,{hp:550,hp_max:550})
    for(const z of [7,5]) r.foe(3,z,{hp:550,hp_max:550})
    const [x,h,z]=r.head(f)
    r.face(x,z,head?h:1.18)
    return r.tick(['aim','fire']).filter(e=>e.tag===30).map(e=>e.value)
  }
  assert.deepEqual(hit(0,false),[76])
  assert.deepEqual(hit(PENETRATOR|HOLLOW,false),[76,76])
  assert.ok(Math.abs(hit(HOLLOW,true)[0]/hit(0,true)[0]-1.3)<.00001)
})
