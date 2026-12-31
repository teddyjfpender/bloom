import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { createVoice } from '../loop/voice.js'
import { runs, LAST_BOAT, DEAD_AIR, SIX_NAMES } from '../data/runs.js'

function wireless(){
  const spoken=[]
  const voice=createVoice({sound:{speak:(line,who)=>{spoken.push({line,who});return 2}}})
  function play(mode, voyage){
    voice.reset(Array.isArray(voyage))
    const {s}=start(42,{mode,voyage})
    const frame=(events=[],dt=3)=>voice.step({dt,state:s,events,me:s.me,foes:[]})
    frame()
    return {s,frame}
  }
  return {play,spoken}
}

test('the crossing has its own distress call and a standalone launch still uses its crew',()=>{
  const {play,spoken}=wireless()
  play(LAST_BOAT,[])
  play(LAST_BOAT)
  assert.match(spoken[0].line,/Seven voices/)
  assert.doesNotMatch(spoken[1].line,/Seven voices/)
  assert.deepEqual(spoken.map(s=>s.who),[2,2])
})

test('the other chapters call out the actual supplies brought from the last one',()=>{
  const {play,spoken}=wireless()
  for(const [voyage,cue] of [
    [[1],/two seconds/],[[2],/dressings/],[[1,1],/Nine seconds/],
    [[1,2],/deckhand/],[[2,1,1],/Bigger magazines/],[[2,2,2],/Brakes fitted/]
  ]){
    const {frame}=play(voyage.length+1,voyage)
    const first=spoken.at(-1).line
    frame()
    assert.match(first,cue)
    assert.equal(spoken.at(-1).line,first)
  }
  assert.equal(spoken.length,6)
})

test('a spent radio charge drops a stale instruction and the next attempt can hear it',()=>{
  for (const used of [true,false]) {
    const {play,spoken}=wireless()
    const {s,frame}=play(DEAD_AIR,[1])
    s.world.round=1
    s.mission.charge=1
    frame([{tag:102,kind:5}],.1)
    if (used) s.mission.charge=0
    frame()
    assert.equal(spoken.length,used?1:2)
    if (!used) assert.match(spoken[1].line,/hook/)
  }
})

test('the final reply follows the helmet and the roll even when it interrupts the last fight',()=>{
  const {play,spoken}=wireless(),replies=[]
  for (const legacy of [1,2]) for(const route of [1,2]) {
    const {s,frame}=play(SIX_NAMES,[1,1,legacy])
    s.mission.route=route
    s.world.round=2
    frame([{tag:81,value:2}])
    frame()
    assert.match(spoken.at(-1).line,/knocking/)
    s.world.over=runs[SIX_NAMES].win
    frame([],.4)
    replies.push(spoken.at(-1).line)
  }
  assert.equal(new Set(replies).size,4)
  assert.match(replies[0],/tomorrow/)
  assert.match(replies[3],/who /i)
})
