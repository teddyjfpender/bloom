// Plays the rules with the bot from keeper.js, no page needed, and says how it went.
//   node breakwater/tools/run.mjs [runs] [skill 0..1] [most minutes]
import { start } from '../tests/rig.js'
import { createKeeper, turnTo } from './keeper.js'
import { guns } from '../data/guns.js'
const [runs = 6, skill = .6, most = 12] = process.argv.slice(2).map(Number)
export function play(seed, skill, most = 12, each) {
  const r = start(seed), { s } = r; let n = seed * 7919 + 13; const dice = () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296, bot = createKeeper({ skill, dice }); s.price = id => guns[id].price
  const o = { seed, close: 9, me: 9, stuck: 0, hits: 0, shots: 0, landed: 0, paid: {}, rounds: [], still: new Map(), marks: [] }; let i = 0, last = 0
  for (; i < most * 3600 && !s.world.over; i++) {
    const p = bot.think(s, 1 / 60), i_ = s.input, turn = (2.6 + 3 * skill) / 60; i_.yaw = turnTo(i_.yaw, p.yaw, turn); i_.pitch += Math.max(-turn * .6, Math.min(turn * .6, p.pitch - i_.pitch))
    const [x, z] = p.move, c = Math.cos(i_.yaw), sn = Math.sin(i_.yaw); const ev = r.tick([...p.keys], [x * c - z * sn, -x * sn - z * c]); each?.(r, ev, i)
    for (const e of ev) { if (e.tag === 50) o.hits++; if (e.tag === 1 && !e.a) { o.shots++ } if (e.tag === 30 && e.a === 1) o.landed++; if (e.tag === 80) { o.rounds.push([e.value, +(i / 60).toFixed(0)]) } if (e.tag === 84) o.paid[e.kind] = (o.paid[e.kind] ?? 0) + e.value; if (e.tag === 45) o.marks.push(i) }
  }
  Object.assign(o, { round: s.world.round, time: i / 60, kills: s.me.kills, heads: s.me.heads, gaffs: s.me.gaffs, over: s.world.over, open: s.world.open.toString(2), arms: s.arms.map(a => a.id + ':' + a.mag + '/' + a.reserve).join(' '), salvage: s.me.salvage }); return o
}
if (process.argv[1]?.endsWith('run.mjs')) for (let k = 1; k <= runs; k++) { const t = performance.now(), o = play(k, skill, most); console.log(`run ${k}: round ${o.round} at ${o.time.toFixed(0)} s, ${o.over ? 'died' : 'alive'}; ${o.kills} kills, ${o.heads} heads, ${o.gaffs} gaff; ${o.shots} shots ${o.landed} landed; hurt ${o.hits}x; ${o.arms}; salvage ${o.salvage}; doors ${o.open}; ${((performance.now() - t) / o.time / 60).toFixed(3)} ms a tick`) }
