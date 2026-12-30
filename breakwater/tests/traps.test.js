import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
const spots = [[4, 0, 12], [0, 0, -14], [-22, 0, 14], [20, 0, 18], [4, .6, 30], [8, .6, 30]]
test('each trap runs, rests and is ready again', () => {
  for (let n = 0; n < 6; n++) { const rig = start(5), seen = []; rig.world.power = 1; rig.world.trap[n] = 1; let on = 0, off = 0; for (let i = 0; i < 60 * 80; i++) { rig.me.hp = 100; rig.world.phase = 1; [rig.me.x, rig.me.y, rig.me.z] = [6, 0, 3]; for (const e of rig.tick()) if (e.tag === 64 || e.tag === 65) seen.push([e.tag, e.kind]); if (rig.world.trap[n] === 1) on++; if (rig.world.trap[n] === 2) off++ }
    assert.deepEqual(seen, [[64, n], [65, n]]); assert.equal(rig.world.trap[n], 0); assert.ok(Math.abs(off / 60 - 45) < .2, 'rests ' + off / 60); if (n < 5) assert.ok(Math.abs(on / 60 - 30) < .2, 'runs ' + on / 60) }
})
test('each trap kills the dead in its reach', () => {
  for (let n = 0; n < 6; n++) {
    const go = (on, me) => { const rig = start(5); rig.ask(3, 6); for (let i = 0; i < 700 && rig.foes().length < 4; i++) { rig.me.hp = 100; rig.tick() } const ids = rig.s.foes.map((f, i) => f.on && f.state !== 8 && f.state !== 0 ? i : -1).filter(i => i >= 0).slice(0, 3); if (on) rig.world.trap[n] = 1; let low = 100
      for (let i = 0; i < 60 * 14; i++) { rig.me.hp = 100; [rig.me.x, rig.me.y, rig.me.z] = me; for (const k of ids) { const f = rig.s.foes[k]; if (f.on && f.state !== 8) { [f.x, f.y, f.z] = spots[n]; f.x += (k % 3 - 1) * .4 } } rig.tick(); low = Math.min(low, rig.me.hp) }
      return { ids: ids.length, left: ids.filter(k => rig.s.foes[k].on && rig.s.foes[k].state !== 8).length, low } }
    const far = [30, 0, -18], a = go(true, far), b = go(false, far); assert.ok(a.ids > 0, 'nobody came'); assert.ok(a.left < b.left, `trap ${n}: ${a.left} left with it, ${b.left} without`)
  }
})
test('a trap is no friend of the player either', () => {
  for (let n = 0; n < 6; n++) { const rig = start(5); rig.world.trap[n] = 1; let low = 100; for (let i = 0; i < 60 * 14; i++) { rig.world.phase = 1; rig.me.hp = 100; [rig.me.x, rig.me.y, rig.me.z] = n === 0 && rig.world.spare[7] ? [(rig.world.spare[7] - 20000) / 100, 0, (rig.world.spare[8] - 20000) / 100] : spots[n]; rig.tick(); low = Math.min(low, rig.me.hp) } assert.ok(low < 100, 'trap ' + n) }
})
