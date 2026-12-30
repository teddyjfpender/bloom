import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load, rooms } from '../abi.js'
import { guns } from '../data/guns.js'
// The arms by themselves: a keeper who can be put in any pose, one frame at a time.
const code = new WebAssembly.Module(readFileSync(new URL('../wasm/hands.wasm', import.meta.url)))
async function keeper(id, third = 0) {
  const e = await load(code), [p] = rooms(e, ['HandsPack']); Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, slot: 0 }); Object.assign(p.arms[0], { id, mag: guns[id].mag, reserve: 50, charge: 1 }); p.third = third; p.water = -3; p.eye.set([0, 0, 9, 9, 9, 0])
  const at = b => [3, 7, 11].map(k => p.bones[b * 12 + k]), step = (n = 1) => { for (let i = 0; i < n; i++) { p.dt = 1 / 60; p.eye[2] += p.dt; p.eye[3] += p.dt; p.eye[4] += p.dt; p.eye[5] += p.dt; e.hands(p.ptr) } }
  return { p, at, step, far: (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) }
}
const all = guns.map((g, i) => i).filter(i => i && guns[i])
test('every weapon, in both views: the bones are whole, and the muzzle is out in front of the hand', async () => {
  for (const id of all) for (const third of [0, 1]) { const k = await keeper(id, third); k.step(90); assert.ok(k.p.bones.every(Number.isFinite), `${guns[id].name}: not a number`)
    for (const b of [2, 20]) { const m = k.p.bones.subarray(b * 12, b * 12 + 12), len = Math.hypot(m[0], m[4], m[8]); assert.ok(len === 0 || Math.abs(len - 1) < .02, `${guns[id].name}: hand ${b} is stretched to ${len}`) }
    assert.ok([0, 1, 2].every(i => Number.isFinite(k.p.muzzle[i]))); if (!third) assert.ok(k.p.muzzle[2] < k.at(2)[2] + .02 && k.p.muzzle[2] < -.2, `${guns[id].name}: muzzle at ${k.p.muzzle[2]}`) }
})
test('nothing snaps: aim, shot, reload, blow, swap and run each move the hands smoothly', async () => {
  for (const id of all) { const k = await keeper(id), m = k.p.me; k.step(60); let last = [2, 20].map(k.at), worst = 0, when = ''
    const go = (n, name, each) => { for (let i = 0; i < n; i++) { each?.(i / n, i); k.step(); const now = [2, 20].map(k.at); now.forEach((v, h) => { const d = k.far(v, last[h]); if (d > worst) { worst = d; when = name } }); last = now } }
    go(20, 'aim', t => { m.aim = t }); go(20, 'lower', t => { m.aim = 1 - t }); k.p.eye[2] = 0; go(40, 'shot'); m.act = 2; m.act_len = 2; go(120, 'reload', (t, i) => { m.act_t = i / 60 }); m.act = 0; m.act_t = 0; go(40, 'after'); go(60, 'run', (t, i) => { m.vz = -6.2 * Math.min(1, t * 4); m.stride += .17 }); go(40, 'stop', () => { m.vz = 0 })
    assert.ok(worst < .16, `${guns[id].name}: ${worst.toFixed(3)} m in one frame during ${when}`) }
})
