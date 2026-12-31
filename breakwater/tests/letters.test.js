import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
import { guns, modern } from '../data/guns.js'
import { letters, letterIndex, reply } from '../data/letters.js'
import { crewOf, DEAD_LETTERS, runs } from '../data/runs.js'
import { daily } from '../data/shop.js'
import { armoury } from '../loop/armoury.js'
import { createKeep } from '../loop/keep.js'
import { createNight } from '../loop/night.js'
import { journal, orderOf } from '../loop/orders.js'
import { briefing, routeBook, runList } from '../loop/runs.js'
import { beginChapter } from '../loop/voyage.js'
import { createVoice } from '../loop/voice.js'

function memory() {
  const data=new Map()
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
}

test('Dead Letters loans the selected refit without overwriting the daily, kit or campaign checkpoint',()=>{
  const storage=memory(), keep=createKeep(storage)
  Object.assign(keep.settings,{mode:DEAD_LETTERS,weapon:1,wind:2,kit:3})
  const night=createNight(keep)
  const campaign=beginChapter(keep,false,42,21)
  assert.equal(campaign.mode,1)
  const checkpoint=JSON.stringify(keep.voyage)
  const day=daily(20261230)
  assert.deepEqual(night.start(day),day)
  assert.deepEqual(night.start(),{mode:DEAD_LETTERS,weapon:23,wind:2,kit:0})
  assert.match(briefing(DEAD_LETTERS,1),/Meridian/)
  const {s}=start(7,night.set)
  const orders=orderOf(s)
  assert.equal(orders.action,'2:00 · 0 pts')
  assert.ok(journal(s).includes(letters[23].task))
  s.world.over=1
  const end=night.end(s,'Fall')
  assert.equal(end.title,'Lost at sea')
  assert.match(end.line,/Meridian/)
  const saved=createKeep(storage)
  assert.equal(JSON.stringify(saved.voyage),checkpoint)
  assert.equal(saved.runs[0].weapon,23)
  assert.deepEqual([saved.settings.mode,saved.settings.weapon,saved.settings.kit],[5,1,3])
  assert.deepEqual([saved.step,saved.stuck,saved.day,saved.tags],[0,0,0,0])
  assert.deepEqual(saved.best,[0,0,0])
  assert.equal(saved.routes.length,24)
  assert.deepEqual(night.start(undefined,1,0),{wind:2,kit:3,weapon:1,second:false})
})

test('all six briefings, combat orders and the log identify the same weapon challenge',()=>{
  const keep=createKeep()
  keep.settings.mode=DEAD_LETTERS
  for (const id of modern) {
    const night=createNight(keep)
    keep.settings.weapon=id
    const {s}=start(9,night.start())
    const task=letters[id], name=crewOf(id).name
    const cards=runList(keep), issue=armoury(id,keep)
    assert.equal((cards.match(/class="watch"/g)||[]).length,6)
    assert.ok(cards.includes(task.task) && cards.includes(name))
    assert.doesNotMatch(cards,/undefined|NaN/)
    assert.equal((issue.match(/class="weapon"/g)||[]).length,6)
    assert.ok(issue.includes(task.task) && !issue.includes('id="equip-1"'))
    assert.equal(orderOf(s).detail,task.label+' · 0/'+task.goal)
    assert.ok(journal(s).includes(name))
    assert.doesNotMatch(journal(s),/undefined|NaN/)
    s.mission.progress=40*60
    s.mission.scores[0]=1090
    s.me.streak=8
    s.me.streak_t=1.6
    const current=orderOf(s)
    assert.equal(current.action,'1:20 · 1090 pts · 4×')
    assert.ok(Math.abs(current.progress-.5)<.001)
    s.mission.secured=task.goal
    s.me.streak_t=0
    assert.match(orderOf(s).detail,/Stay alive/)
    assert.ok(!orderOf(s).action.includes('×'))
    s.mission.progress=7200
    s.me.down=1
    assert.match(orderOf(s).detail,/stand up/)
  }
})

test('dead letters require both survival and precision while best scores persist after a fall',()=>{
  const storage=memory()
  function settle(id,wind,points,marks,won) {
    const keep=createKeep(storage), night=createNight(keep)
    Object.assign(keep.settings,{weapon:id,wind,mode:DEAD_LETTERS})
    const {s}=start(11,night.start())
    Object.assign(s.world,{over:won?8:1,round:3})
    s.mission.progress=won ? 7200 : 6000
    s.mission.scores.set([points,4])
    s.mission.secured=marks
    return night.end(s,'')
  }
  for (const id of modern) {
    const l=letters[id]
    const first=settle(id,1,3100,l.goal+6,false)
    assert.doesNotMatch(first.coda,/“/)
    const second=settle(id,1,3000,l.goal-1,true)
    assert.ok(!second.coda.includes(l.text))
    const k=createKeep(storage)
    assert.ok(!routeBook(k).includes(l.text))
    assert.ok(!routeBook(k).includes(reply.text))
    assert.deepEqual(k.mail[letterIndex(id,1)],{high:3100,marks:l.goal-1,wins:1})
    const delivered=settle(id,2,3500,l.goal,true)
    assert.equal(delivered.title,l.title)
    assert.ok(delivered.coda.includes(l.text))
    const saved=createKeep(storage)
    assert.ok(routeBook(saved).includes(l.text))
    assert.equal(routeBook(saved).includes(reply.text),id===modern.at(-1))
    assert.equal(delivered.next.includes('reply'),id===modern.at(-1))
    assert.equal(saved.mail[letterIndex(id,0)].high,0)
    assert.equal(saved.mail[letterIndex(id,2)].high,3500)
    assert.ok(armoury(id,saved).includes('Delivered'))
    assert.ok(runList(saved).includes(guns[id].name+' · 3500 best'))
    assert.match(settle(id,2,4100,l.goal,true).line,/New best 4100/)
  }
  const saved=createKeep(storage)
  assert.match(routeBook(saved),/6\/6 delivered/)
  assert.equal(saved.mail.length,18)
  assert.equal(saved.routes.reduce((n,r)=>n+r.wins,0),0)
  assert.equal(saved.runs.length,8)
  assert.equal(saved.runs[0].points,4100)
})

test('the mailboat radio follows all three bells without drawing from the campaign',()=>{
  const {s}=start(83,{mode:DEAD_LETTERS,weapon:22})
  const words=[], voice=createVoice({sound:{speak:text=>{words.push(text);return 2}}})
  const frame=events=>voice.step({state:s,dt:3,me:s.me,foes:[],events})
  frame([])
  for (const value of [1,2,3]) {
    s.world.round=value
    frame([{tag:80,value}])
  }
  s.world.over=runs[5].win
  frame([])
  assert.equal(words.length,4)
  assert.match(words[0],/Mailboat/)
  assert.match(words[1],/sack/)
  assert.match(words[2],/Forty/)
  assert.match(words[3],/clear/)
})
