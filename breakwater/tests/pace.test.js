import test from 'node:test'
import assert from 'node:assert/strict'
import { createPace, createBackdrop } from '../view/pace.js'
import { createKeep } from '../loop/keep.js'

test('the default keeps the yard scales, with the final buffer native until sustained pressure',()=>{
  const p=createPace()
  assert.equal(p.scene(2),.62)
  assert.equal(p.scene(1),.85)
  assert.equal(p.output(2),1)
  p.step(.25)
  for(let i=0;i<180;i++) p.step(1/60)
  assert.equal(p.share,1)
  for(let i=0;i<240;i++) p.step(1/30)
  assert.equal(p.share,.72)
  assert.equal(p.output(2),.85)
  assert.equal(p.output(1),1)
  p.reset('detail')
  assert.equal(p.scene(1),1)
  assert.equal(p.scene(2),.78)
  assert.equal(p.output(2),1)
})
test('high refresh detects a sustained faster display and keeps a 60 Hz device at full preset quality',()=>{
  for(const [hz,rate] of [[60,60],[75,72],[90,90],[100,100],[120,120],[144,120]]) {
    const p=createPace('fast')
    for(let i=0;i<120;i++) p.step(i%8 ? 1/60 : 1/120)
    assert.equal(p.rate,60)
    for(let i=0;i<hz*3;i++) p.step(1/hz)
    assert.equal(p.rate,rate)
    assert.equal(p.share,1)
    for(let i=0;i<180;i++) p.step(1/60)
    if(hz>=90) assert.ok(p.share<1)
    if(hz===60) assert.equal(p.share,1)
    p.reset()
    assert.equal(p.rate,60)
  }
})
test('a settled menu does not draw the 3D scene. Manual draws, resize and play never wait',()=>{
  const b=createBackdrop()
  const frame=()=>b.draw(1/60,false,false)
  for(let i=0;i<65;i++) frame()
  for(let i=0;i<600;i++) assert.equal(frame(),false)
  b.invalidate()
  assert.equal(frame(),true)
  for(let i=0;i<65;i++) frame()
  assert.equal(b.draw(0,false,true),true)
  for(let i=0;i<65;i++) frame()
  assert.equal(b.draw(1/60,true,false),true)
  assert.equal(frame(),true)
})
test('a graphics preference and the FPS counter persist independently of a run',()=>{
  let saved
  const storage={setItem(k,v){saved=v},getItem(){return saved}}
  const keep=createKeep(storage)
  assert.equal(keep.settings.quality,'balanced')
  keep.turn('quality')
  keep.turn('fps')
  const k=createKeep(storage)
  assert.equal(k.settings.quality,'fast')
  assert.equal(k.settings.fps,true)
  saved=JSON.stringify({settings:{quality:42,fps:'yes'}})
  assert.equal(createKeep(storage).settings.quality,'balanced')
  assert.equal(createKeep(storage).settings.fps,false)
})
