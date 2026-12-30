import test from 'node:test'
import assert from 'node:assert/strict'
import { kin } from '../data/kin.js'
import { createKeeper, turnTo } from '../tools/keeper.js'
import { start } from './rig.js'
test('every kind keeps its own ground: not in each other, not in the player', () => {
  let body = 0, me = 0, what = '', who = ''
  for (const round of [6, 8, 10, 14]) {
    const r = start(round + 40); let n = round; const dice = () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296, bot = createKeeper({ skill: .4, dice, buys: false }); r.world.open = 511; r.ask(3, round)
    for (let i = 0; i < 60 * 45; i++) { r.me.hp = 100; const p = bot.think(r.s, 1 / 60), I = r.input; I.yaw = turnTo(I.yaw, p.yaw, .08); p.keys.delete('fire'); const [x, z] = p.move, c = Math.cos(I.yaw), s = Math.sin(I.yaw); r.tick([...p.keys], [x * c - z * s, -x * s - z * c]); if (i % 4) continue
      const up = r.foes().filter(f => f.state !== 0 && f.kind !== 5); up.forEach((A, a) => { const ra = kin[A.kind].girth * A.size; if (Math.abs(A.y - r.me.y) < 1) { const o = ra + .32 - Math.hypot(A.x - r.me.x, A.z - r.me.z); if (o > me) { me = o; who = `${kin[A.kind].name} state ${A.state} act ${A.act} round ${round}` } } for (const B of up.slice(a + 1)) if (Math.abs(A.y - B.y) < 1) { const o = ra + kin[B.kind].girth * B.size - Math.hypot(A.x - B.x, A.z - B.z); if (o > body) { body = o; what = `${kin[A.kind].name}/${A.state} ${kin[B.kind].name}/${B.state} round ${round}` } } }) } }
  assert.ok(body < .05, `${body.toFixed(3)} m: ${what}`); assert.ok(me < .05, `player ${me.toFixed(3)} m: ${who}`)
})
