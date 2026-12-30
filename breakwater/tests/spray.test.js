import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load, rooms } from '../abi.js'
const code = new WebAssembly.Module(readFileSync(new URL('../wasm/spray.wasm', import.meta.url)))
// One floor at height nought, and one wall at x = 2 that faces -x.
async function air() {
  const e = await load(code), [p] = rooms(e, ['SprayPack']); p.water = -5; p.floors_n = 1; Object.assign(p.floors[0], { x0: -20, z0: -20, x1: 20, z1: 20, h0: 0, h1: 0 }); p.walls_n = 1; Object.assign(p.walls[0], { x0: 2, z0: -20, x1: 2.4, z1: 20, base: 0, top: 4, nx: -1, nz: 0, door: 0 })
  const throw_ = (n, o = {}) => { p.gore_n = n; for (let i = 0; i < n; i++) Object.assign(p.gore[i], { kind: 0, x: 0, y: 1.4, z: 0, nx: 1, ny: .2, nz: 0, amount: 1, speed: 5, wet: 0, ...o }) }
  const run = n => { for (let i = 0; i < n; i++) { p.dt = 1 / 60; e.spray(p.ptr); p.gore_n = 0 } }
  const marks = () => Array.from({ length: 512 }, (_, i) => p.stains[i]).filter(s => s.size > 0); return { p, throw_, run, marks }
}
test('blood that is thrown lands: on the floor lying flat, on the wall facing out', async () => {
  const a = await air(); a.throw_(4); a.run(1); assert.ok(Array.from({ length: 1536 }, (_, i) => a.p.motes[i]).some(m => m.life > 0), 'it flies'); a.run(180); const m = a.marks(), floor = m.filter(s => s.ny > .9), wall = m.filter(s => s.nx < -.9)
  assert.ok(floor.length > 5, `${floor.length} on the floor`); assert.ok(wall.length > 2, `${wall.length} on the wall`); for (const s of floor) assert.ok(Math.abs(s.y) < .06, `floor mark at ${s.y}`); for (const s of wall) assert.ok(Math.abs(s.x - 2) < .06, `wall mark at ${s.x}`)
})
test('however much is thrown, the lists stay full of real numbers and never overflow', async () => {
  const a = await air(); for (let i = 0; i < 120; i++) { a.throw_(128, { kind: i % 14, amount: 1.5, speed: 9 }); a.run(1) } assert.ok(a.p.stains_n <= 512); assert.ok(a.p.f.subarray(a.p.at.motes, a.p.at.motes + 1536 * 16).every(Number.isFinite)); a.run(600); // Meat, chips and cases lie where they fall on purpose; everything else must be gone.
  const left = Array.from({ length: 1536 }, (_, i) => a.p.motes[i]).filter(m => m.life > 0 && ![1, 6, 11].includes(m.kind)).length; assert.ok(left < 20, `${left} still in the air`)
})
test('a new night is clean', async () => { const a = await air(); a.throw_(9); a.run(120); assert.ok(a.marks().length); a.p.task = 1; a.run(1); a.p.task = 0; a.run(1); assert.equal(a.marks().length, 0) })
