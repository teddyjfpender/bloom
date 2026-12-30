import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { structs } from '../abi.js'
import { morgue } from '../dead/morgue.js'
import { heightAt } from '../data/map.js'
import { createKeeper, turnTo } from '../tools/keeper.js'
import { start } from './rig.js'
const wide = n => structs[n].reduce((s, [, , c]) => s + c, 0), code = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
test('the drawn body stays with the body in the rules, on its feet, whole, whatever happens to it', () => {
  let miss = 0, sunk = 0, bad = 0, seen = 0, dolls = 0, low = 0, where = '', deep = '', far = []
  for (const round of [2, 6, 9]) {
    const r = start(round), { p, run } = morgue(code, r.deck); let n = round; const dice = () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296, bot = createKeeper({ skill: .8, dice, buys: false }); r.world.open = 511; r.ask(3, round)
    for (let i = 0; i < 60 * 40; i++) {
      r.me.hp = 100; r.s.arms[0].reserve = 48; const k = bot.think(r.s, 1 / 60), I = r.input; I.yaw = turnTo(I.yaw, k.yaw, .08); I.pitch += Math.max(-.05, Math.min(.05, k.pitch - I.pitch)); const [x, z] = k.move, c = Math.cos(I.yaw), s = Math.sin(I.yaw), ev = r.tick([...k.keys], [x * c - z * s, -x * s - z * c]).filter(e => e.tag >= 30 && e.tag <= 32)
      p.foes[0].u.set(r.s.u.subarray(r.s.at.foes, r.s.at.foes + 32 * wide('Foe')), p.foes[0].at); p.water = r.world.water; p.hits_n = Math.min(64, ev.length); ev.slice(0, 64).forEach((e, j) => { for (const w in e) p.hits[j][w] = e[w] }); run()
      for (let row = 0; row < 72; row++) { const o = row * 368, on = p.rows[o + 354]; if (!(on > 0)) continue; for (let q = 0; q < 352; q++) if (!Number.isFinite(p.rows[o + q])) bad++
        if (row > 31) { dolls++; const hx = p.rows[o + 3], hy = p.rows[o + 7], hz = p.rows[o + 11], g = heightAt(hx, hz); if (Number.isFinite(g) && g > -40 && on > .9 && p.rows[o + 362] > 1 && p.rows[o + 362] < 17 && p.rows[o + 355] < .7) low = Math.max(low, g - hy); continue }
        const f = r.s.foes[row]
        if (f.state === 0 || f.state === 7 || f.kind === 5 || f.fresh) continue
        seen++
        // Check the submitted skull matrix after foot drag, hit reaction and aiming.
        const base = o + 2 * 16
        const m = Math.hypot(...r.head(f).map((target, axis) => {
          const at = base + axis * 4
          return p.rows[at + 3] + .135 * p.rows[at + 1] + .055 * p.rows[at + 2] - target
        }))
        far.push(m); if (m > miss) { miss = m; where = `kind ${f.kind} state ${f.state} act ${f.act} lost ${f.lost}` }
        if (f.kind !== 1 && f.state === 1 && !(f.lost & 12)) for (const b of [12, 13]) { const X = p.rows[o + b * 16 + 3], Y = p.rows[o + b * 16 + 7], Z = p.rows[o + b * 16 + 11], g = heightAt(X, Z); if (Number.isFinite(g) && g > -40 && Math.abs(g - f.y) < .05 && g - Y > sunk) { sunk = g - Y; deep = `kind ${f.kind} bone ${b}` } } } }
  }
  far.sort((a, b) => a - b)
  const p99 = far[Math.floor(far.length * .99)]
  console.log(`# heads: ${seen} samples, median ${far[far.length >> 1].toFixed(3)}, 99% ${p99.toFixed(3)}, worst ${miss.toFixed(3)} ${where}; feet ${sunk.toFixed(3)}; fallen ${low.toFixed(3)}`)
  assert.equal(bad, 0, 'a bone is not a number')
  assert.ok(seen > 2000 && dolls > 200, `${seen} looks, ${dolls} at the fallen`)
  assert.ok(p99 < .10, `heads are off by ${p99.toFixed(3)} m`)
  assert.ok(miss < .10, `head outside the target after a hit: ${miss.toFixed(3)} m, ${where}`)
  assert.ok(sunk < .04, `a foot ${sunk.toFixed(3)} m under: ${deep}`)
  assert.ok(low < .12, `the fallen are ${low.toFixed(2)} m under the floor`)
})
