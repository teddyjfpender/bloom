import test from 'node:test'
import assert from 'node:assert/strict'
import { frameBudget } from '../render.js'

test('one-off stalls leave the frame targets intact and sustained overload descends quickly',()=>{
  const control=frameBudget()
  for(let i=0;i<240;i++) assert.equal(control.sample(i%60===0?.125:1/60),1)
  for(let i=0;i<40;i++) control.sample(.04)
  assert.equal(control.sample(0),.55)
  control.reset()
  assert.equal(control.sample(0),1)
})

test('failed attempts at enabling high quality back off and still recover',()=>{
  const control=frameBudget()
  let time=0,scale=1
  const probes=[]
  while(time<60) {
    const dt=scale>.73?1/30:1/60
    const next=control.sample(dt)
    time+=dt
    if(next>.73 && scale<=.73) probes.push(time)
    scale=next
  }
  assert.ok(probes.length>=3 && probes.length<=5)
  assert.ok(probes[1]-probes[0]>=6)
  assert.ok(probes[2]-probes[1]>=12)
  for(let i=0;i<90*45;i++) scale=control.sample(1/90)
  assert.equal(scale,1)
})

test('a recurring miss every third frame triggers a downgrade even with fast intervening frames',()=>{
  const control=frameBudget()
  let scale
  for(let i=0;i<40;i++) scale=control.sample(i%3===0?.026:.010)
  assert.ok(scale<1)
})
