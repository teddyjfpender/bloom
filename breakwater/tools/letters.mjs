// Compare a timed run with the regular pilot against the tactics from
// its weapon card. This drives Watch with the same movement, aim, reload,
// entry, damage and score rules used in a game.
// node breakwater/tools/letters.mjs --seed=1 --count=6 --wind=1 --skill=regular
// Add --plain to skip the gun tactics, --gun=25 for a single weapon.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { start } from '../tests/rig.js'
import { modern } from '../data/guns.js'
import { DEAD_LETTERS, runs } from '../data/runs.js'
import { letters } from '../data/letters.js'
import { createPilot } from './patrols.mjs'

export function delivery(seed,weapon,wind,skill,signature=true) {
  const r=start(seed,{mode:DEAD_LETTERS,weapon,wind})
  const {world:w,s,me}=r, m=s.mission
  const drive=createPilot(r,skill,seed,0,false,signature)
  let points=0, marks=0, kills=0, hits=0, peak=0, dry=0, alive=0, arrived=0
  const bells=[]
  for (let t=0;t<8400 && !w.over;t++) {
    const before=m.progress
    for (const e of drive(t)) {
      if (e.tag===80) bells.push(t+1)
      if (e.tag===40) arrived++
      if (e.tag===50) hits++
      if (e.tag===31 && before<m.target) kills++
      if (e.tag===104) {
        assert.equal(e.value,10*(1+e.b)*e.a)
        assert.equal(e.kind,e.b ? weapon : 0)
        points+=e.value
        marks+=e.b
        peak=Math.max(peak,e.a)
      }
    }
    alive=Math.max(alive,w.alive)
    if (!s.arms[0].mag && !s.arms[0].reserve) dry++
    assert.ok(!w.spare[1])
  }
  const won=w.over===runs[DEAD_LETTERS].win
  assert.ok(won || w.over===1)
  assert.equal(me.kills,kills)
  assert.equal(m.secured,marks)
  assert.deepEqual([...m.scores],[points,peak])
  if (won) assert.deepEqual(bells,[240,2640,5040])
  return {seed,weapon,wind,skill,signature,won,delivered:won && marks>=letters[weapon].goal,
    seconds:Math.round(m.progress/6)/10,kills,marks,points,peak,hits,dry,arrived,alive}
}

if (process.argv[1]?.endsWith('letters.mjs')) {
  const {values}=parseArgs({options:{
    seed:{type:'string',default:'1'},count:{type:'string',default:'1'},
    wind:{type:'string',default:'1'},skill:{type:'string',default:'regular'},
    gun:{type:'string',default:modern.join(',')},plain:{type:'boolean',default:false}
  }})
  const seed=Number(values.seed), count=Number(values.count), gun=values.gun.split(',').map(Number)
  const winds=values.wind.split(',').map(Number)
  assert.ok(Number.isInteger(seed) && seed>0 && Number.isInteger(count) && count>0 && seed+count<=2**32)
  assert.ok(gun.every(id=>modern.includes(id)) && winds.every(n=>[0,1,2].includes(n)))
  for (let i=seed;i<seed+count;i++) for (const wind of winds) for (const id of gun) {
    console.log(JSON.stringify(delivery(i,id,wind,values.skill,!values.plain)))
  }
}
