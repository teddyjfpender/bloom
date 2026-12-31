import assert from 'node:assert/strict'
import test from 'node:test'
import { map, heightAt, spots } from '../data/map.js'
import { entranceCaption, lastHeardArea } from '../loop/hud.js'
import { createVoice } from '../loop/voice.js'
import { start } from './rig.js'
import { yard } from './yard.js'

test('an entrance caption follows the physical source through turns and multiple rotations', () => {
  const me = { x:1,z:2 }
  const source = { x:1, z:12, kind:1 }
  assert.match(entranceCaption(source,me,0), /Wall scrape<b>Behind/)
  assert.match(entranceCaption(source,me,-Math.PI/2), /<b>Right/)
  assert.match(entranceCaption({ ...source, kind:5 },me,-5*Math.PI), /Splash<b>Ahead/)
  assert.match(entranceCaption({ ...source, kind:3 },me,Math.PI/2), /Rattling boards<b>Left/)
})

test('the radio checks queued specialists and drops a stale last-enemy call', () => {
  const r = yard(1)
  Object.assign(r.world,{ phase:1, round:4, left:0, alive:1, remaining:2 })
  const said = [], radio = createVoice({ sound:{ speak:text => { said.push(text) } } })
  const step = (foes=[]) => radio.step({ dt:1.3, events:[], foes, me:r.me, state:r.s })
  step()
  assert.equal(said.length,0)
  r.world.remaining = 1
  step([{ state:1, x:r.me.x, z:r.me.z+1 }])
  assert.equal(radio.waiting,1)
  r.world.remaining = 0
  step()
  assert.equal(radio.waiting,0)
  assert.equal(said.length,0)
  radio.reset()
  r.world.remaining = 1
  step()
  assert.match(said[0],/One left/)
})

test('a distant last crawler calls from its own position after five seconds and then every seven', () => {
  const r = yard(1,{x:25,z:29})
  Object.assign(r.world,{ phase:1, left:0, open:511, round:8 })
  const f = r.foe(-18,-11,{ lost:8, state:6, seed:29 })
  const calls = []
  for (let t=1;t<=750;t++) {
    for (const e of r.tick()) {
      assert.notEqual(e.tag,40)
      if (e.tag !== 46) continue
      calls.push(t)
      assert.equal(e.who,0)
      assert.equal(e.x,f.x)
      assert.equal(e.z,f.z)
      assert.equal(lastHeardArea(e.x,e.z),'Mess')
    }
  }
  assert.deepEqual(calls,[300,720])
  assert.equal(f.seed,29)
  assert.equal(f.lost,8)
  assert.equal(lastHeardArea(-23,-1),'Boathouse')
  Object.assign(r.me,{ x:f.x, z:f.z+2, y:f.y })
  assert.ok(!r.run(160).some(e => e.tag === 46))
})

test('a Slip caught on the flooded reef swims to the wreck ramp without vanishing', () => {
  const r = yard(1,{x:25,z:29})
  r.world.open = 511
  r.world.water = r.world.water_to = -.8
  r.world.round = 12
  const f = r.foe(-12.58,22.66,{kind:1,seed:63300})
  let ramp = false
  for (let t=0;t<1080;t++) {
    const { x,z } = f
    assert.ok(!r.tick().some(e => e.tag === 40))
    assert.ok(f.on && f.seed === 63300 && Math.hypot(f.x-x,f.z-z) < .16)
    if (t > 25) assert.ok(f.y >= r.world.water-.46)
    if (f.x > -20 && f.x < -16 && f.z > 23 && f.z < 27) ramp = true
    if (Math.hypot(f.x-25,f.z-29)<4) break
  }
  assert.ok(ramp && Math.hypot(f.x-25,f.z-29)<4)
})

test('a Slip can swim out of a flooded reef corner, but a dry one avoids the deep shortcut', () => {
  for (const [x,z,water] of [[-10.34,18.34,-.8],[-31.66,22.66,-.4],[-17,26.4,-.4]]) {
    const r = yard(1,{x:-24,z:6})
    Object.assign(r.world,{ open:511, round:44, water, water_to:water })
    r.run(20)
    const f = r.foe(x,z,{kind:1,seed:63300})
    const dry = water-heightAt(x,z) <= .85
    const near = () => Math.hypot(f.x+24,f.z-6) < 4
    for (let t=1;t<1080 && !near();t++) {
      const a = f.x, b = f.z
      assert.ok(!r.tick().some(e => e.tag === 40))
      assert.ok(f.on && f.seed === 63300 && Math.hypot(f.x-a,f.z-b) < .16)
      if (dry) assert.ok(water-heightAt(f.x,f.z) <= .85)
      if (t === 60) assert.ok(Math.hypot(f.x-x,f.z-z) > .75)
    }
    assert.ok(near())
  }
})

function announced(r, event) {
  const { value: index, kind, who, x, y, z } = event
  const entry = map.spawns[index], p = spots[index], f = r.s.foes[who]
  assert.ok(entry && p.name === entry.id)
  assert.equal(kind, p.kind)
  assert.equal(f.way, kind)
  assert.ok(Math.hypot(x - entry.at[0], y - heightAt(...entry.at), z - entry.at[1]) < .001)
  assert.ok(Math.hypot(r.me.x - x, r.me.z - z) > 7.99, entry.id)
  assert.equal(f.state, 0, entry.id)
  assert.equal(f.act, kind === 3 ? 16 : 15)
  assert.ok(Math.abs(Math.hypot(f.x-x, f.z-z) - (kind === 5 ? 0 : 1.35)) < .001, entry.id)
  if (kind === 5) {
    assert.ok([1,5].includes(f.kind))
    assert.ok(r.world.water - y >= .279 && r.world.water - y <= .851)
    assert.ok(f.y < y - 2)
  }
  return f
}

test('regulars, specialists and the Diver start at announced island entrances and stay counted', () => {
  assert.equal(map.spawns.length, 22)
  assert.deepEqual(new Set(map.spawns.map(s => s.kind)), new Set(['climb','water','shutter']))
  const seen = new Set(), kinds = new Set()
  let came = 0, queued = false
  for (const round of [1,3,5,6,8,9,10,12]) {
    const r = start(93 + round), w = r.world
    w.open = 511
    r.ask(3, round)
    const last = new Map(), live = new Map()
    for (let t = 0; t < 6000 && w.phase; t++) {
      r.me.hp = r.me.hp_max
      for (const e of r.tick()) if (e.tag === 40) {
        const f = announced(r, e)
        assert.ok(t - (last.get(e.value) ?? -100) >= 89)
        last.set(e.value, t)
        live.set(e.who, f.seed)
        kinds.add(f.kind)
        seen.add(e.kind)
        came++
      }
      const n = r.foes().length
      if (w.phase) assert.ok(w.remaining >= n + w.left)
      if (w.remaining > n + w.left) queued = true
      for (const [i,f] of r.s.foes.entries()) {
        if (!f.on || f.state === 8) continue
        assert.equal(live.get(i), f.seed, 'a new actor needs its own entrance cue')
        // Sweep landed actors to advance the whole wave, leaving the
        // director, gates, tide, arrival animation and queue untouched.
        if (f.state !== 0 && t % 15 === 0) { f.on = 0; f.state = 8; live.delete(i) }
      }
    }
    assert.equal(w.phase, 0, 'stalled at round ' + round)
    assert.equal(w.remaining, 0)
  }
  assert.ok(queued && came > 160 && kinds.has(7))
  assert.deepEqual(seen, new Set([1,3,5]))
})

test('the first scrape precedes a continuous vault into the yard, with a delay before damage', () => {
  const r = start(3)
  r.ask(3, 1)
  let e
  for (let t = 0; t < 180 && !e; t++) e = r.tick().find(e => e.tag === 40)
  const f = announced(r, e), base = f.y
  assert.equal(map.spawns[e.value].id, 'yardRocks')
  assert.ok(f.y < f.nh - 2)
  r.run(14)
  assert.equal(f.y, base)
  let frames = 0, descent = 0
  for (; f.state === 0 && frames < 130; frames++) {
    const { x,y,z } = f
    r.tick()
    if (f.y < y) descent++
    assert.ok(Math.hypot(f.x-x, f.y-y, f.z-z) < .19)
  }
  assert.ok(Math.abs(descent / 60 - Math.sqrt(2 * 3.6 / 14.5)) < .025)
  assert.ok(frames > 42 && frames < 130)
  assert.ok(Math.hypot(f.x-e.x,f.z-e.z) < .1)
  assert.equal(r.me.hp, r.me.hp_max)
})

test('a Crier calling after a body disappears sends a weakened runner through a real gate', () => {
  const r = yard(1, { x:3, z:14 })
  r.world.round = 5
  const victim = r.foe(3,8,{ hp:1 })
  r.face(3,8,.94)
  r.tick(['fire'])
  assert.equal(victim.fate,1)
  r.run(131)
  assert.equal(victim.on,0)
  r.foe(5,6,{ kind:2,state:2,act:5,k:.999 })
  const events = r.tick()
  assert.ok(events.some(e => e.tag === 34))
  const f = announced(r, events.find(e => e.tag === 40))
  assert.ok(Math.abs(f.hp / f.hp_max - .6) < 1e-5)
  assert.ok(Math.hypot(f.x-3, f.z-8) > 3)
  assert.equal(r.world.remaining, r.world.left + 2)
})
