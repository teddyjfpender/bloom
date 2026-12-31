import { test } from 'node:test'
import assert from 'node:assert/strict'
import { neighbour, directions } from '../navigate.js'

const [up,down,left,right]=[12,13,14,15].map(i=>directions[i])
const box=(name,x,y,w,h=40)=>({name,getBoundingClientRect:()=>({left:x,right:x+w,top:y,bottom:y+h})})
// The front screen: tools, five worlds, four classes, one wide button.
const tools=['audio','full'].map((n,i)=>box(n,900+i*50,0,44))
const worlds=[0,1,2,3,4].map(i=>box('world'+i,i*100,200,94,60))
const classes=[0,1,2,3].map(i=>box('class'+i,i*125,280,119))
const play=box('play',0,340,494,60), all=[...tools,...worlds,...classes,play]
const walk=(from,...ways)=>ways.reduce((at,way)=>neighbour(all,at,way),from).name

test('left and right stay in the row, up and down change row',()=>{
  assert.equal(walk(worlds[1],right),'world2')
  assert.equal(walk(worlds[1],left),'world0')
  assert.equal(walk(worlds[3],down),'class2')
  assert.equal(walk(classes[0],up),'world0')
  assert.equal(walk(classes[3],right),'class3')
  assert.equal(walk(play,down),'play')
  assert.equal(walk(worlds[4],up),'audio')
})
test('passing through a wide button returns to the same column',()=>{
  assert.equal(walk(classes[3],down,up),'class3')
  assert.equal(walk(classes[0],down,up,up),'world0')
})
