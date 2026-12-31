import test from 'node:test'
import assert from 'node:assert/strict'
import { createNight } from '../loop/night.js'
import { createKeep } from '../loop/keep.js'
import { beginChapter, suggestedWeapon, campaignPage, campaignArchive, ending, provision } from '../loop/voyage.js'
import { runs, recordId } from '../data/runs.js'
import { daily } from '../data/shop.js'

function browser() {
  let text
  return { getItem(){return text}, setItem(_,v){text=v} }
}
function chapter(keep, route, {lost=false,seed=73}={}) {
  const start=beginChapter(keep,false,seed)
  const {mode}=start
  const night=createNight(keep)
  night.start(start)
  const state={me:{kills:10*mode,heads:3,gaffs:4},world:{over:lost?1:runs[mode].win,
    round:lost?1:3,clock:120,quest:0,boat:0},mission:{mode,route,stage:1,finish:mode*60}}
  return {run:night.set,info:night.end(state,'')}
}
test('the sixteen paths carry all four choices to a distinct epilogue across refreshes',()=>{
  const stories=new Set()
  for(let bits=0;bits<16;bits++){
    const store=browser()
    let keep=createKeep(store)
    Object.assign(keep.settings,{kit:3,weapon:25,mode:2,wind:2})
    const decisions=[]
    for(let i=0;i<4;i++) {
      const route=1+(bits>>i&1)
      const {run,info}=chapter(keep,route)
      assert.deepEqual(run.voyage,decisions)
      assert.equal(run.mode,i+1)
      assert.equal(run.weapon,25)
      assert.equal(run.kit,3)
      assert.equal(run.wind,2)
      assert.equal(info.campaign,true)
      assert.equal(info.finished,i===3)
      if (i<3) assert.equal(info.next,provision(i+2,route))
      else stories.add(info.coda)
      decisions.push(route)
      keep=createKeep(store)
      if (i<3) assert.match(campaignPage(keep),new RegExp(runs[i+2].name))
    }
    const { active,last,best,completed }=keep.voyage
    assert.equal(active,null)
    assert.equal(completed,1)
    assert.deepEqual(best,[0,0,600])
    assert.equal(last.kills,100)
    assert.equal(last.falls,0)
    assert.deepEqual(last.routes,decisions)
    assert.ok(campaignArchive(keep).includes(ending(last).text))
    assert.equal(keep.settings.mode,2)
    assert.equal(keep.routes.some(r=>r.wins),false)
    assert.deepEqual(keep.best,[0,0,0])
    assert.equal(keep.day,0)
  }
  assert.equal(stories.size,16)
})

test('death, retries and unrelated watches preserve the chapter seed, loadout and records',()=>{
  const store=browser(),keep=createKeep(store)
  Object.assign(keep.settings,{kit:1,weapon:24,wind:1,mode:3})
  chapter(keep,2)
  const failed=chapter(keep,1,{lost:true})
  assert.equal(failed.info.finished,false)
  assert.match(failed.info.play,/Retry/)
  assert.equal(keep.voyage.active.falls,1)
  assert.equal(keep.voyage.active.seconds,60)
  Object.assign(keep.settings,{kit:2,weapon:1,wind:0})
  const normal=createNight(keep)
  assert.equal(normal.start(daily(20261230)).voyage,undefined)
  assert.equal(normal.start().voyage,undefined)
  keep.finish({how:runs[2].win,wind:1,round:3,mode:2,route:1,secs:235,kills:12})
  const retry=createKeep(store)
  assert.deepEqual(beginChapter(retry,false,11),failed.run)
  const next=chapter(retry,2)
  assert.equal(next.info.next,provision(3,2))
  assert.deepEqual(retry.voyage.active.routes,[2,2])
  assert.equal(retry.routes[recordId(2,1,1)].best,235)
  assert.equal(retry.routes[recordId(2,2,1)].best,0)
  const reset=beginChapter(retry,true,3)
  assert.deepEqual([reset.mode,reset.wind,reset.weapon,reset.kit,reset.seed],[1,0,1,2,3])
  assert.deepEqual(createKeep(store).voyage.active.routes,[])
})

test('a new player can borrow the Meridian without replacing their saved starter',()=>{
  const keep=createKeep(browser())
  const menu=campaignPage(keep)
  assert.match(menu,/Play with Meridian/)
  assert.match(menu,/id="own-weapon"/)
  const v=beginChapter(keep,false,91,suggestedWeapon(keep))
  assert.equal(v.weapon,23)
  assert.equal(keep.settings.weapon,1)
  assert.equal(beginChapter(keep,false,92,25).weapon,23)
  assert.equal(beginChapter(keep,true,93).weapon,1)
  keep.settings.weapon=22
  assert.equal(suggestedWeapon(keep),22)
})

test('all sixteen paths stay readable after reload and repeating one moves it to the front',()=>{
  const store=browser(),keep=createKeep(store)
  for(let i=0;i<=16;i++) for(let mode=0;mode<4;mode++) chapter(keep,1+(i>>mode&1))
  const saved=createKeep(store)
  const {paths,completed}=saved.voyage
  assert.equal(completed,17)
  assert.equal(paths.length,16)
  assert.deepEqual(paths[0].routes,[1,1,1,1])
  assert.deepEqual(paths[1].routes,[2,2,2,2])
  const all=paths.map((p,i)=>{
    const h=campaignArchive(saved,i)
    assert.ok(h.includes('16/16 paths'))
    assert.ok(h.includes(ending(p).text))
    return h
  })
  assert.equal(new Set(all).size,16)
})

test('a missing or corrupt checkpoint cannot grant a chapter reward',()=>{
  const store=browser()
  const baseline={wind:1,kit:1,weapon:22,seed:21,routes:[2,2]}
  for(const extra of [{wind:5},{kit:-2},{weapon:18},{seed:0},{routes:[1,4]},{routes:[1,2,2,2]},{routes:'21'}]) {
    store.setItem('',JSON.stringify({voyage:{active:{...baseline,...extra}}}))
    const keep=createKeep(store)
    assert.equal(keep.voyage.active,null)
    assert.deepEqual(beginChapter(keep).voyage,[])
  }
})
