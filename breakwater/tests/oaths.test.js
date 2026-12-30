import test from 'node:test'
import assert from 'node:assert/strict'
import { createNight } from '../loop/night.js'
import { start } from './rig.js'
import { yard } from './yard.js'

function clear(r, round) {
  r.ask(3, round)
  r.tick()
  assert.equal(r.world.spare[1],1)
  return createNight({}).answers(r.s)
}

for (const pinned of [-1,0,2,4,5]) test('renewals preserve four distinct rules and the daily oath '+pinned, () => {
  const daily=pinned<0 ? 0 : 1<<pinned, r=start(77,{oaths:daily})
  const queue=[], cap=daily ? 3 : 4
  for (const i of [14,19]) Object.assign(r.deck.tally[i], {
    count:0, slip:0, crier:0, plater:0, netter:0, buoy:0, lantern:0, special:0
  })
  r.s.u.fill(0)
  r.e.boot(r.s.ptr,r.deck.ptr)
  let kept=0, replaced=0
  for (let n=0;n<16;n++) {
    const offers=clear(r,20+n*5)
    const renew=(r.world.spare[2]>>>24)-1
    assert.equal(new Set(offers).size,3)
    assert.ok(offers.every(id=>id>=0 && id<6 && id!==pinned))
    const old=queue.length===cap ? queue.shift() : -1
    assert.equal(renew,old)
    assert.ok(offers.every(id=>!queue.includes(id)))
    if (old>=0) assert.ok(offers.includes(old))
    const choice=old>=0 && n%2 ? offers.indexOf(old) : offers.findIndex(id=>id!==old)
    const picked=offers[choice]
    const before=r.world.spare[3]
    r.ask(1,3)
    assert.equal(r.world.spare[1],1)
    assert.equal(r.world.spare[3],before)
    r.ask(1,choice)
    assert.equal(r.world.spare[1],0)
    if (picked===old) kept++
    else if (old>=0) replaced++
    queue.push(picked)
    assert.equal(r.world.spare[3],queue.reduce((mask,id)=>mask | 1<<id,daily))
  }
  assert.ok(kept>=5 && replaced>=5)
})

test('Heavy water changes only the blows landed while the oath is active', () => {
  function blow(before,after) {
    const r=yard(0,{x:5,z:9,seed:11})
    r.world.left=0
    r.world.round=1
    r.world.spare[3]=before
    r.foe(5,7.8,{seed:11})
    r.run(20)
    r.world.spare[3]=after
    return r.run(48).find(e=>e.tag===50).value
  }
  const normal=blow(0,0)
  assert.equal(blow(16,0),normal)
  assert.ok(Math.abs(blow(0,16)-normal*1.34)<.001)
  assert.equal(blow(16,16),blow(0,16))
})
