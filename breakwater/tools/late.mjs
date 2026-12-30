// node breakwater/tools/late.mjs [round 1..20] [--wave] [--classic] [--fitted]
// Compare the same targets first. --wave adds a moving bot under pressure.
import { acceptsMod, capacity, EXTENDED, guns, RAPID } from '../data/guns.js'
import { tally } from '../data/tally.js'
import { yard } from '../tests/yard.js'
import { createKeeper, turnTo } from './keeper.js'

const args = process.argv.slice(2)
const round = Number(args.find(v => !v.startsWith('--')) ?? 13)
if (!Number.isInteger(round) || round < 1 || round > tally.length) throw Error('Choose a round from 1 to 20')
const hp = tally[round - 1].hp, classic = args.includes('--classic')
const ids = guns.flatMap((g, id) => g.reserve && g.damage ? [id] : [])
function equip(id, options) {
  const r = yard(id, options), arm = r.s.arms[0]
  if (args.includes('--fitted')) {
    for (const mod of [EXTENDED, RAPID]) if (acceptsMod(id, mod)) arm.mods |= mod
    arm.mag = capacity(arm)
  }
  return r
}

// A single Hand at the indicated health. Settle the sights, then hold
// automatics or tap every 100 ms. The game's own cooldowns, reloads, pellet
// spread, burn, stagger and knockdown apply. Zero means a first-shot kill.
function kill(id, refit, distance, head, seed) {
  const r = equip(id, { x: 8, z: 12, seed, refit })
  const f = r.foe(8, 12 - distance, { hp, hp_max: hp })
  const hold = guns[id].auto || id === 20 && (refit || r.s.arms[0].mods & RAPID)
  for (let tick = -24; tick < 480; tick++) {
    if (head) {
      const [x, y, z] = r.head(f)
      r.face(x, z, y)
    } else r.face(f.x, f.z, f.y + (f.state === 7 ? .3 : 1.08))
    const fire = tick >= 0 && (hold || tick % 6 === 0)
    if (r.tick(fire ? ['aim', 'fire'] : ['aim']).some(e => e.tag === 31 && e.who === 0)) return tick / 60
  }
  return Infinity
}

function median(id, refit, distance, head = false) {
  const time = [11, 22, 33].map(seed => kill(id, refit, distance, head, seed)).sort((a, b) => a - b)[1]
  return Number.isFinite(time) ? time.toFixed(2) : '>8'
}

// One fixed seed and starting point, a refitted gun with its normal supply,
// no shopping and health replenished each tick. No changes to the enemies.
function wave(id) {
  const seed = 11, r = equip(id, { x: -2, z: 3, seed, refit: 1 })
  r.world.open = 31
  r.ask(3, round)
  const bot = createKeeper({ skill: .8, seed, buys: false, classic })
  let shots = 0, bulletKills = 0, hurts = 0
  for (let i = 0; i < 1800 && r.world.phase; i++) {
    r.me.hp = r.me.hp_max
    const p = bot.think(r.s, 1 / 60), input = r.input
    input.yaw = turnTo(input.yaw, p.yaw, .08)
    input.pitch += Math.max(-.05, Math.min(.05, p.pitch - input.pitch))
    const [x, z] = p.move, c = Math.cos(input.yaw), s = Math.sin(input.yaw)
    for (const e of r.tick([...p.keys], [x * c - z * s, -x * s - z * c])) {
      if (e.tag === 1 && !e.a) shots++
      if (e.tag === 31 && e.kind === 1) bulletKills++
      if (e.tag === 50) hurts++
    }
  }
  return { shots, bulletKills, kills: r.me.kills, hurts }
}

console.log(`Round ${round}, ${hp} HP. Median seconds from first shot across seeds 11, 22 and 33.`)
if (args.includes('--fitted')) console.log('Extended Mags and Rapid Fire wherever compatible.')
console.table(ids.map(id => ({
  gun: guns[id].name,
  '4m body': median(id, 0, 4),
  '9m body': median(id, 0, 9),
  '9m head': median(id, 0, 9, true),
  '9m body refit': median(id, 1, 9),
  '9m head refit': median(id, 1, 9, true)
})))
if (args.includes('--wave')) {
  console.log(`30 seconds or round clear, seed 11, refit, health restored, ${classic ? 'classic' : 'current'} tactics.`)
  console.table(ids.map(id => ({ gun: guns[id].name, ...wave(id) })))
}
