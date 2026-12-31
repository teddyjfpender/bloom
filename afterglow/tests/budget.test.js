import test from 'node:test'
import assert from 'node:assert/strict'
import { frameBudget, frameClock, frameMeter } from '../render.js'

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

test('refresh measurement rejects isolated short intervals, and ignores overload while playing',()=>{
  const clock=frameClock()
  let now=1000
  clock.observe(now,true)
  for(let i=0;i<36;i++) clock.observe(now+=1000/(i%10?144:240),true)
  for(let i=0;i<72;i++) assert.equal(clock.observe(now+=1000/60,false),144)
  for(let i=0;i<36;i++) clock.observe(now+=1000/60,true)
  assert.equal(clock.observe(now+=1,true),60)
  clock.reset()
  assert.equal(clock.due(now,30),true)
  assert.equal(clock.due(now+16.7,30),false)
  assert.equal(clock.due(now+500,30),true)
  assert.equal(clock.due(now+501,30),false)
})

test('fractional display limits pace evenly without triggering automatic resolution drops',()=>{
  for(const [hz,limit] of [[60,30],[120,90],[144,60],[165,120],[240,144],[120,0]]) {
    const clock=frameClock(), budget=frameBudget()
    for(let i=0;i<=40;i++) clock.observe(1000+i*1000/hz,true)
    budget.rate(limit||hz,hz,limit)
    let count=0,previous=0
    for(let i=0;i<hz*4;i++) {
      const time=2000+i*1000/hz
      if(!clock.due(time,limit)) continue
      if(previous) assert.equal(budget.sample((time-previous)/1000),1)
      previous=time
      count++
    }
    assert.equal(count,(limit||hz)*4)
  }
})

test('a frame limit takes effect from the first callback on a high refresh display',()=>{
  for(const [hz,limit] of [[120,60],[144,90],[240,144],[60,60],[60,120]]) {
    const clock=frameClock()
    let draws=0
    for(let i=0;i<hz;i++) {
      const now=i*1000/hz
      clock.observe(now,false)
      if(clock.due(now,limit)) draws++
    }
    assert.equal(draws,Math.min(hz,limit))
  }
})

test('adaptive quality detects overload at a high refresh target',()=>{
  const budget=frameBudget()
  budget.rate(144)
  for(let i=0;i<70;i++) budget.sample(1/75)
  assert.ok(budget.sample(0)<1)
})


test('frame meter measures only presented intervals and resets without stale percentiles',()=>{
  const meter=frameMeter()
  for(let i=0;i<10;i++) meter.tick(.05)
  meter.reset()
  assert.equal(meter.tick(0),undefined)
  let timing
  for(let i=0;i<55;i++) timing=meter.tick(i%10===0?.012:.01) || timing
  assert.equal(timing,'98 FPS   10.2 ms   p95 12.0 ms')
})
