import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'
const names = ['fire', 'aim', 'jump', 'slide', 'sprint', 'reload', 'swap', 'use', 'gaff']
// Presses at random from a fixed list, 20,000 ticks, and a look at the whole memory now and then.
function night(seed) {
  const r = start(seed), marks = []; let n = 99; const dice = () => (n = n * 16807 % 2147483647) / 2147483647; let keys = [], stick = [0, 0], turn = 0; r.ask(4, 5000)
  for (let i = 0; i < 20000; i++) { if (i % 17 === 0) { keys = names.filter(() => dice() < .2); stick = [dice() * 2 - 1, dice() * 2 - 1]; turn = (dice() - .5) * .1 } if (i % 900 === 0) r.me.hp = 100; r.input.yaw += turn; r.input.view = i % 4000 > 2000 ? 1 : 0; r.input.cam_x = r.me.x; r.input.cam_y = r.me.y + 1.8; r.input.cam_z = r.me.z; r.tick(keys, stick); if (r.world.over) r.world.over = 0; if (i % 500 === 499) marks.push(r.hash()) } return { marks, round: r.world.round, kills: r.me.kills }
}
test('the same seed and the same presses give the same bytes over 20,000 ticks', () => {
  const a = night(7), b = night(7), c = night(8); assert.deepEqual(a, b); assert.notDeepEqual(a.marks, c.marks)
})
