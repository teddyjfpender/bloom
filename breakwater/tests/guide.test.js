import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPad, remap } from '../../afterglow/preferences.js'
import { controlPanel, padLayout } from '../loop/controller.js'
import { commands, labels, layout } from '../loop/bindings.js'
import { stationCard } from '../loop/station.js'
import { modRows } from '../data/guns.js'
import { uses } from '../data/uses.js'
import { yard } from './yard.js'

test('the diagram, legend and game agree on all 16 physical positions after a swap', () => {
  const pad = defaultPad.slice()
  remap(pad,5,4)
  for (const [device,shape,action] of [
    ['DualSense Wireless Controller','×','L1'], ['Xbox','A','LB'], ['Nintendo Switch','B','L']
  ]) {
    const rows = padLayout('auto',device,pad)
    const words = labels(true,device,undefined,pad)
    assert.equal(new Set(rows.map(r => r.id)).size,16)
    assert.equal(rows[9].id,'pause')
    assert.equal(rows[0].name,shape)
    assert.equal(rows[4].id,'use')
    assert.equal(words.use,action)
    assert.equal(words.details,words.inspect)
    for (const {id,name} of rows) assert.equal(name,words[id])
    const guide = controlPanel(true,{prompts:'auto',pad},layout(),device)
    for (const {index} of rows) {
      assert.equal(guide.split('data-physical="' + index + '"').length,3)
    }
    assert.equal(guide.includes('undefined'),false)
  }
  const keys = controlPanel(false,{prompts:'auto',pad},layout(),'')
  for (const [id] of commands) assert.ok(keys.includes('id="bind-' + id + '"'))
})

test('station cards quote the current transaction, even for refills, shortfalls and alternate fittings', () => {
  const r = yard(1), words = labels(false), me = r.me
  Object.assign(me,{use_kind:20,use_id:20,use_cost:750,use_why:1,salvage:500})
  const card = () => stationCard(r.s,words)
  assert.equal(card().title,'Picket')
  assert.match(card().card,/250 short/)
  assert.match(card().card,/Three-round burst/)
  assert.match(card().card,/spare slot/)
  r.hold(20)
  Object.assign(me,{use_cost:375,use_why:0})
  assert.equal(card().title,'Picket rounds')
  assert.match(card().card,/375/)
  for (const row of modRows) for (const bit of row) {
    Object.assign(me,{use_kind:28,use_id:bit})
    const {title,card:html} = card()
    assert.ok(html.includes('class="current"><b>' + title))
    assert.equal(html.split('<li ').length,row.length+1)
    assert.doesNotMatch(html,/undefined|NaN/)
  }
  assert.equal(me.salvage,500)
  assert.equal(r.s.arms[0].mods,0)
})

test('the Ice Cellar handle and the Pig and Rooster plaque each get their own aim target', () => {
  const r = yard(1,{x:8.65,z:15.8})
  for (const [x,z,kind,id] of [[10,15.25,30,6],[9.2,16.82,22,1],[10,15.25,30,6]]) {
    r.face(x,z)
    r.tick()
    assert.deepEqual([r.me.use_kind,r.me.use_id],[kind,id])
  }
})

test('both approaches name the actual destination and repairs and Morse taps stay direct', () => {
  const r = yard(1)
  for (const u of uses.filter(u => u.kind===30)) {
    Object.assign(r.me,{x:u.at[0],z:u.at[1],use_kind:u.kind,use_id:u.id,use_cost:u.price})
    const card = stationCard(r.s,labels(false))
    assert.equal(card.title,'Open ' + u.name)
  }
  for (const [use_kind,use_id] of [[3,1],[50,6],[0,0]]) {
    Object.assign(r.me,{use_kind,use_id})
    assert.equal(stationCard(r.s,labels(false)),undefined)
  }
})
