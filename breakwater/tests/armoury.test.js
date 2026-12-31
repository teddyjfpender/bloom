import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { guns, modern, modernNight, capacity, acceptsMod, RAPID, EXTENDED } from '../data/guns.js'
import { uses, usesFor } from '../data/uses.js'
import { daily } from '../data/shop.js'
import { armoury } from '../loop/armoury.js'
import { createKeep } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { start } from './rig.js'
import { yard } from './yard.js'

test('the armoury remembers the choice, honours classic saves and keeps the daily loadout fixed', () => {
  let data = '{"settings":{"kit":1,"weapon":999}}'
  const storage = { getItem: () => data, setItem: (_,s) => { data = s } }
  const k = createKeep(storage)
  assert.equal(k.settings.weapon, 1)
  for (const id of [1,...modern]) {
    k.settings.weapon = id
    k.save()
    const night = createNight(createKeep(storage))
    assert.equal(night.start().weapon, id)
    assert.equal(night.set.kit, 1)
    const page = armoury(id)
    assert.match(page, new RegExp('id="equip-' + id + '" aria-pressed="true"'))
    assert.equal(page.match(/aria-pressed="true"/g).length, 1)
    const still = readFileSync(new URL('../stills/gun-' + id + '.webp', import.meta.url))
    assert.equal(still.toString('ascii', 8, 12),'WEBP')
    const day = daily()
    assert.equal(night.start(day).weapon, undefined)
    const r = start(13, { ...day, weapon:id })
    assert.equal(r.s.arms[0].id,1)
    assert.equal(usesFor(r.world),uses)
    assert.ok(!modernNight(r.world))
  }
})

test('all six starting weapons are usable, distinct and faster with rapid fire', () => {
  for (const [i,weapon] of modern.entries()) {
    const g = guns[weapon]
    const burst = mods => {
      const r = start(12,{ weapon }), a = r.s.arms[0]
      assert.equal(a.id,weapon)
      assert.equal(a.mag,g.mag)
      assert.equal(a.reserve,weapon === 21 ? g.reserve : g.mag)
      assert.ok(modernNight(r.world))
      assert.ok(acceptsMod(weapon,EXTENDED) && acceptsMod(weapon,RAPID))
      r.world.phase_t = 500
      r.run(30)
      a.mods = mods
      a.mag = capacity(a)
      assert.equal(a.mag, g.mag + (mods ? g.extra : 0))
      const draw = [5,6,7,10,12,8][i]
      r.run(draw-1,['aim'])
      assert.ok(r.me.aim < 1, g.name)
      r.tick(['aim'])
      assert.equal(r.me.aim,1,g.name)
      const before = a.mag
      for (let t=0;t<59;t++) r.tick(g.auto || t%2===0 ? ['aim','fire'] : ['aim'])
      r.run(26) // Allow the last queued semi-auto press to fire.
      const shots = before-a.mag
      assert.ok(shots >= Math.floor(g.rate),g.name)
      const reserve = a.reserve
      r.tick(['reload'])
      r.run(180)
      assert.equal(a.mag, before, g.name)
      assert.equal(a.reserve, reserve-shots, g.name)
      return shots
    }
    assert.ok(burst(EXTENDED|RAPID) > burst(0),g.name)
  }
})

test('a settled Meridian resets its first shot, Barrage narrows and Bastion braces', () => {
  for (const weapon of [23,25,26]) {
    const r = start(4,{ weapon })
    r.world.phase_t = 500
    r.run(36)
    const hip = r.me.spread
    r.run(16,['aim'])
    const aimed = r.me.spread
    if (weapon === 23) {
      assert.equal(aimed,0)
      r.tick(['aim','fire'])
      r.tick(['aim'])
      assert.ok(r.me.spread > 0)
      r.run(18,['aim'])
      assert.equal(r.me.spread,0)
    }
    if (weapon === 26) assert.ok(aimed < hip*.5)
    if (weapon === 25) {
      r.run(24,['aim','slide'])
      assert.ok(r.me.spread < aimed*.5)
    }
  }
})

test('Hush and Zenith stagger on the advertised round with either magazine', () => {
  for (const [id, every] of [[22,6], [23,3]]) for (const mods of [0,EXTENDED]) {
    for (const shot of [1, every-1, every, every+1, every*2]) {
      const r = yard(id, { x:3, z:14, refit:1 }), a = r.s.arms[0]
      a.mods = mods
      a.mag = capacity(a) + 1 - shot
      const target = r.foe(3,10,{ hp:5000, hp_max:5000 })
      r.face(3,10,1.12)
      r.tick(['fire'])
      assert.ok(target.hp < 5000)
      assert.equal(target.reel > .3, shot % every === 0, guns[id].name + ' shot ' + shot)
    }
  }
})

test('Double Take draws from reserve on a head hit and Sightline needs full aim to pierce a row', () => {
  const r = yard(21, { x:3, z:14, refit:1 }), a = r.s.arms[0]
  const [x,y,z] = r.head(r.foe(3,10))
  r.face(x,z,y)
  r.tick(['fire'])
  assert.equal(a.mag, capacity(a))
  assert.equal(a.reserve, guns[21].reserve - 1)
  for (const refit of [0,1]) for (const aim of [false,true]) {
    const s = yard(24, { x:3, z:14, refit })
    if (aim) s.run(12,['aim'])
    for (const z of [11,9.5,8,6.5,5,3.5]) s.foe(3,z,{ hp:5000, hp_max:5000 })
    s.face(3,5,1.2)
    const hits = s.tick(aim ? ['aim','fire'] : ['fire']).filter(e => e.tag === 30)
    assert.equal(new Set(hits.map(e => e.who)).size, refit && aim ? 6 : 3)
  }
})

test('a supply collected mid-reload leaves one full magazine without overflowing a cartridge counter', () => {
  for (const weapon of [1,23,26]) {
    const r = start(2,{ weapon }), a = r.s.arms[0]
    r.world.phase_t = 300
    r.run(41)
    a.mag = 1
    r.tick(['reload'])
    r.run(6)
    assert.equal(r.me.act,2)
    Object.assign(r.s.things[92], { on:1,kind:13,state:1,ttl:10,x:r.me.x,y:r.me.y,z:r.me.z })
    assert.ok(r.run(180).some(e => e.tag===86 && e.kind===60))
    assert.equal(a.mag,guns[weapon].mag)
    assert.equal(a.reserve,guns[weapon].reserve)
    assert.equal(r.me.act,0)
  }
})
