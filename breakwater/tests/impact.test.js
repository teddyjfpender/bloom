import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createFlash } from '../view/flash.js'
import { createImpact, strike } from '../arms/impact.js'

test('Comfort cuts an impact already on screen and leaves only the pressure ring',()=>{
  const flash=createFlash(), camera=new PerspectiveCamera()
  const impact=createImpact({ camera, lens:{air:{depth:{},unproject:{}}}, flash })
  let rings=0, slow=0
  const step=quiet=>impact.step(.016,()=>slow++,quiet,()=>rings++)
  strike(1,0,0,-4)
  step(false)
  assert.equal(impact.active(),true)
  step(true)
  assert.equal(impact.active(),false)
  flash.step(2)
  strike(.8,0,0,-4)
  step(true)
  assert.equal(impact.active(),false)
  assert.equal(rings,2)
  assert.equal(slow,1)
  assert.equal(flash.given.length,1)
  impact.quad.dispose()
  impact.quad.material.dispose()
})
