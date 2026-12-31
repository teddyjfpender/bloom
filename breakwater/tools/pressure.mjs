// Reproduce the wave pacing and entry checks. A moving keeper gets health
// and ammunition back each tick. The Picket still has to reload. Spawn
// choice, warnings, the tide, movement, door collision and damage all run.
//   node breakwater/tools/pressure.mjs [number of seeds] [round ...]
import assert from 'node:assert/strict'
import { start } from '../tests/rig.js'
import { map } from '../data/map.js'
import { capacity, EXTENDED, RAPID } from '../data/guns.js'
import { createKeeper, turnTo } from './keeper.js'

const count = Number(process.argv[2] ?? 12)
const rounds = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [1,2,3,5,8,12]
assert.ok(Number.isInteger(count) && count > 0)
const entrances = new Map(map.spawns.map(p => [p.id,0]))
let minDistance = Infinity
function wave(round, seed) {
  const r = start(seed), { s, world, me, input } = r
  const bot = createKeeper({ skill:.9, buys:false, seed })
  if (round > 3) world.open = 511
  r.ask(3,round)
  const gun = s.arms[0]
  Object.assign(gun,{ id:20, mods:EXTENDED | RAPID })
  gun.mag = capacity(gun)
  let ticks = 0, lastKill = 0, finalGap = 0, hints = 0, hits = 0, longest = 0, gap = 0, nearby = 0
  for (; ticks < 150*60 && world.phase; ticks++) {
    me.hp = me.hp_max
    gun.reserve = 100
    const k = bot.think(s,1/60)
    input.yaw = turnTo(input.yaw,k.yaw,.08)
    input.pitch += Math.max(-.05,Math.min(.05,k.pitch-input.pitch))
    const [x,z] = k.move, c = Math.cos(input.yaw), sn = Math.sin(input.yaw)
    const kills = me.kills
    for (const e of r.tick([...k.keys],[x*c-z*sn,-x*sn-z*c])) {
      if (e.tag === 50) hits++
      if (e.tag === 46) hints++
      if (e.tag !== 40) continue
      const p = map.spawns[e.value]
      assert.ok(p && Math.hypot(e.x-p.at[0],e.z-p.at[1]) < .001, 'unmarked entrance')
      const distance = Math.hypot(e.x-me.x,e.z-me.z)
      assert.ok(distance >= 7.999, `round ${round} seed ${seed} at ${p.id}, ${distance} m`)
      minDistance = Math.min(minDistance,distance)
      entrances.set(p.id,entrances.get(p.id)+1)
    }
    if (me.kills > kills) {
      finalGap = ticks - lastKill
      lastKill = ticks
    }
    if (s.foes.some(f => f.on && f.state !== 0 && f.state !== 8 && Math.hypot(f.x-me.x,f.z-me.z) < 8)) {
      nearby++
      gap = 0
    } else if (nearby) longest = Math.max(longest,++gap)
  }
  if (world.phase) {
    console.warn('Unfinished wave', { round, seed, remaining:world.remaining,
      foes:r.foes().map(({kind,state,x,y,z}) => ({kind,state,x,y,z})) })
    process.exitCode = 1
  }
  return { ticks, nearby, longest, hits, hints, finalGap, kills:me.kills }
}

const summary = []
for (const round of rounds) {
  assert.ok(Number.isInteger(round) && round > 0)
  const runs = Array.from({length:count},(_,i) => wave(round,i+1))
  const range = (key, seconds = true) => {
    const sorted = runs.map(r => r[key]).sort((a,b) => a-b)
    const mid = (sorted[Math.floor((count-1)/2)] + sorted[Math.floor(count/2)]) / 2
    const fmt = n => seconds ? (n/60).toFixed(1) : n
    return fmt(mid) + ' / ' + fmt(sorted.at(-1))
  }
  summary.push({ round, 'duration':range('ticks'), 'within 8 m':range('nearby'),
    'longest gap':range('longest'), 'final kill gap':range('finalGap'), calls:range('hints',false),
    hits:range('hits',false), kills:range('kills',false) })
}
console.log('Median / maximum over', count, 'seeds. Times in seconds. Gaps start after the first close enemy.')
console.table(summary)
console.log([...entrances.values()].reduce((a,b) => a+b,0),'arrivals by entrance',Object.fromEntries(entrances))
console.log('Closest entrance',minDistance.toFixed(2),'m')
