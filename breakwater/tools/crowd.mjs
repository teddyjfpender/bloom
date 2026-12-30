// What a full yard costs, without a page: the rules and the bodies, by themselves.
//   node breakwater/tools/crowd.mjs [round] [seconds]
import { start } from '../tests/rig.js'
import { morgue } from '../dead/morgue.js'
import { readFileSync } from 'node:fs'
import { createKeeper, turnTo } from './keeper.js'
const [round = 13, secs = 40] = process.argv.slice(2).map(Number), r = start(round), { p, run } = morgue(readFileSync(new URL('../wasm/dead.wasm', import.meta.url)), r.deck), rules = [], bodies = []; let n = round, up = 0, down = 0
const dice = () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296, bot = createKeeper({ skill: .9, dice, buys: false }); r.world.open = 511; r.ask(3, round)
for (let i = 0; i < 60 * secs; i++) {
  r.me.hp = 100; r.s.arms[0].reserve = 48; const k = bot.think(r.s, 1 / 60), I = r.input; I.yaw = turnTo(I.yaw, k.yaw, .08); I.pitch += Math.max(-.05, Math.min(.05, k.pitch - I.pitch)); const [x, z] = k.move, c = Math.cos(I.yaw), s = Math.sin(I.yaw); let t = performance.now(); const ev = r.tick([...k.keys], [x * c - z * s, -x * s - z * c]).filter(e => e.tag >= 30 && e.tag <= 32); const a = performance.now() - t
  const size = p.foes[1].at - p.foes[0].at; p.foes[0].u.set(r.s.u.subarray(r.s.at.foes, r.s.at.foes + 32 * size), p.foes[0].at); p.water = r.world.water; p.hits_n = Math.min(64, ev.length); ev.slice(0, 64).forEach((e, j) => { for (const w in e) p.hits[j][w] = e[w] }); t = performance.now(); run(); const b = performance.now() - t; const live = r.foes().length; up = Math.max(up, live); down = Math.max(down, [...Array(40)].filter((_, j) => p.rows[(32 + j) * 368 + 354] > 0).length); if (live > 19) { rules.push(a); bodies.push(b) }
}
const say = (name, l) => { l.sort((a, b) => a - b); return `${name}: median ${l[l.length >> 1]?.toFixed(3)}, 95% ${l[Math.floor(l.length * .95)]?.toFixed(3)} ms` }
console.log(`round ${round}: up to ${up} up and ${down} down; over ${rules.length} ticks with 20 or more up\n${say('rules ', rules)}\n${say('bodies', bodies)}`)
