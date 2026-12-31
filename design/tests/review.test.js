import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, readURL, update, viewURL } from '../breakwater/review.js'
import { locations } from '../breakwater/island.js'

const base = 'http://localhost:3000/design/breakwater?old=1'
const pin = { x:.525, y:.24, aspect:1.55 }
const setting = patch => update(defaults, patch, locations)
const reopen = view => readURL(viewURL(view, pin, base), locations)

test('a review link preserves the exact tick, pin, camera and fittings across a reload', () => {
  for (const patch of [
    { subject:'weapon', clip:'reload', mods:3, grip:'held', focus:'grip', light:'dusk' },
    { subject:'zombie', clip:'fall', enemy:4, seed:444, overlay:'skeleton' },
    { subject:'map', location:'reef', power:false, night:true, open:true }
  ]) {
    const view = setting({ ...patch, time:2/60, playing:false, azimuth:71, elevation:50, zoom:1.75 })
    assert.deepEqual(reopen(view), { view, pin })
    const url = new URL(viewURL(view, pin, base))
    assert.equal(url.pathname, '/design/')
    assert.equal(url.searchParams.get('game'), 'breakwater')
    assert.equal(url.searchParams.has('old'), false)
  }
})

test('playtest links open the chosen setup from the start without a stale frame marker', () => {
  const start = setting({ subject:'play', gun:20, round:5, open:true, mods:3 })
  assert.equal(start.playing, false)
  assert.deepEqual(reopen({ ...start, time:45, azimuth:70, zoom:2 }), { view:start, pin:null })
})

test('invalid views are rejected atomically, and unsupported fittings and clips are cleared', () => {
  const before = { ...defaults }
  for (const patch of [{ gun:12 }, { subject:'clay' }, { clip:'revive' }, { seed:1.75 }, { location:'constructor' },
    { time:NaN }, { time:-1 }, { round:61 }, { wind:3 }, { wind:1.5 }, { kit:4 }, { mods:1024 }, { speed:Infinity }, { gun:20, typo:1 }, { constructor:false }]) {
    assert.throws(() => setting(patch), /Invalid studio setting|Unknown clip/)
  }
  assert.throws(() => readURL(base + '&playing=off', locations), /playing/)
  assert.deepEqual(defaults, before)
  assert.equal(readURL(base + '&x=4&y=0', locations).pin, null)
  assert.equal(setting({ gun:7, mods:1023 }).mods, 0)
  assert.equal(setting({ gun:11, clip:'reload' }).clip, 'idle')
  assert.equal(setting({ subject:'zombie' }).clip, 'run')
})

test('playtest links carry the wind and starting kit, including late survival rounds', () => {
  const setup = setting({ subject:'play', gun:24, round:60, open:true, kit:2, wind:2 })
  assert.deepEqual(reopen(setup), { view:setup, pin:null })
  const calm = update({ ...setup, time:8 }, { wind:0 }, locations)
  assert.equal(calm.time,0)
  assert.deepEqual(reopen(calm), { view:calm, pin:null })
  const letters = update(calm,{run:5},locations)
  assert.deepEqual([letters.wind,letters.kit,letters.round],[0,0,1])
  assert.deepEqual(reopen(letters), { view:letters, pin:null })
})

test('Dead Letters opens a new timed run with a modern gun, no route or chapter rewards',()=>{
  const base=setting({subject:'play',run:3,round:3,legacy:2,route:2,gun:1})
  const loan=update(base,{run:5},locations)
  assert.deepEqual([loan.gun,loan.round,loan.legacy,loan.route],[23,1,0,1])
  for (const gun of [21,22,23,24,25,26]) {
    const v=update(loan,{gun,round:2,legacy:2,route:2},locations)
    assert.deepEqual([v.gun,v.round,v.legacy,v.route],[gun,1,0,1])
    assert.deepEqual(reopen(v),{view:v,pin:null})
  }
  assert.throws(()=>update(loan,{run:6},locations),/setting/)
})

test('short runs keep their route and stage in a setup link',()=>{
  const v=setting({subject:'play',run:1,route:2,round:4,gun:26})
  const reopened=readURL(viewURL(v,null,base),locations).view
  assert.deepEqual([reopened.run,reopened.route,reopened.round,reopened.gun],[1,2,4,26])
  assert.equal(update(v,{run:2},locations).round,1)
  const pair=setting({subject:'play',run:4,route:2,round:3,gun:24,mods:129})
  // Osprey is the selected opener but Barrage holds the first slot on
  // this wave. It takes the extended magazine and rejects the penetrator.
  assert.equal(pair.mods,1)
  assert.equal(readURL(viewURL(pair,null,base),locations).view.mods,1)
  assert.equal(setting({subject:'play',run:4,gun:1}).gun,21)
  const late=update(pair,{legacy:2},locations)
  assert.equal(readURL(viewURL(late,null,base),locations).view.legacy,2)
  assert.equal(update(late,{run:2},locations).legacy,0)
  for (const patch of [{legacy:3},{legacy:1.3},{run:-1},{run:2.5},{route:0},{run:3,round:4},{run:4,round:4}]) {
    assert.throws(()=>update(v,patch,locations),/setting/)
  }
})
