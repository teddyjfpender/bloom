import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCinders, createEmbers, MOTE } from '../cinders.js'
import { burn, douse, flares, FLARES, ignite, keepLit } from '../flares.js'
import { createSolids } from '../solids.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), hot = { r: 1, g: .3, b: .1 }
const all = (pool, n) => Array.from({ length: n }, (_, i) => Array.from(pool.gpu.slice(i * MOTE, i * MOTE + MOTE)))
test('sparks bounce off the paving and a turned tomb, then burn out', () => {
  const yaw = .6, pool = createEmbers(code, [[2, -3, yaw]], hot); pool.spray(300, 2, 2.4, -3, { speed: 1.5, up: .1, life: 2, spread: .6 }); let most = 0, onLid = 0
  for (let i = 0; i < 240; i++) { const n = pool.step(1 / 60); most = Math.max(most, n); for (const [x, y, z] of all(pool, n)) { assert.ok(Number.isFinite(x + y + z) && y > .019); const dx = x - 2, dz = z + 3, a = Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz), b = Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz); if (a < .84 && b < 1.54) { assert.ok(y > 1.09, `inside the tomb at ${y}`); if (y < 1.12) onLid++ } } }
  assert.equal(most, 300); assert.ok(onLid > 50); assert.equal(pool.step(1 / 60), 0)
})
test('a slow frame puts a spark where quick ones do, and a full pool recycles', () => {
  const fly = hz => { const p = createEmbers(code, [], hot); p.spray(1, 0, 30, 0, { life: 9 }); for (let i = 0; i < hz / 5; i++) p.step(1 / hz); return all(p, 1)[0] }
  const quick = fly(240), slow = fly(15); for (let k = 0; k < 3; k++) assert.ok(Math.abs(quick[k] - slow[k]) < .002)
  const p = createEmbers(code, [], hot); for (let i = 0; i < 40; i++) p.spray(90, 0, 1, 0, { smoke: 1, life: 3, fall: -.5 }); assert.equal(p.step(1 / 60), 1400); assert.ok(all(p, 1400).every(q => Math.floor(q[11]) === 1 && q[7] > 0))
})
test('a light body gives way, a brute does not, and stone never moves', () => {
  const press = createSolids(code, { hall: [6, -20, 20], stones: [[0, -5]] }), body = (x, z, mass, solid = 1) => ({ x, z, room: .5, girth: 1.5, mass, slip: 0, solid })
  const suit = { ...body(0, 0, 0), girth: 1.75 }, near = body(.4, 0, 1), ghost = body(.1, 0, 1, -1); press([suit, near, ghost], false, 0); assert.equal(suit.x, 0); assert.ok(Math.hypot(near.x - suit.x, near.z) > .99); assert.equal(ghost.x, .1)
  const push = m => { const s = { ...body(0, 0, 0) }, f = body(.6, 0, m); press([s, f], true, 0); return -s.x }; assert.ok(push(9) > 3 * push(1))
  const s = body(0, 5, 0), f = body(.3, -5.2, 1); press([s, f], true, 0); assert.ok(Math.hypot(f.x, f.z + 5) > 1.49); const w = body(9, 40, 0); press([w], true, 0); assert.deepEqual([w.x, w.z], [6, 20])
})
test('a cut throws its embers in the plane of the blade', () => {
  const p = createEmbers(code, [], hot), n = [.35, .92, .16], d = Math.hypot(...n); n.forEach((v, i) => { n[i] = v / d })
  const ax = 0, ay = -n[2] / Math.hypot(n[1], n[2]), az = n[1] / Math.hypot(n[1], n[2]), bx = n[1] * az - n[2] * ay, by = n[2] * ax - n[0] * az, bz = n[0] * ay - n[1] * ax
  p.spray(200, 0, 9, 0, { speed: 12, up: 0, spread: 0, fall: 0, life: 3 }, { ax, ay, az, bx, by, bz, arc: 1.2, stray: 0, vx: 0, vy: 0, vz: 0 }); for (let i = 0; i < 12; i++) p.step(1 / 60)
  let wide = 0; for (const [x, y, z, , , , , , vx, vy, vz] of all(p, 200)) { assert.ok(Math.abs(x * n[0] + (y - 9) * n[1] + z * n[2]) < .01, 'left the plane'); assert.ok(vx * ax + vy * ay + vz * az > 0, 'flew back at the blade'); wide = Math.max(wide, Math.abs(x * bx + (y - 9) * by + z * bz)) } assert.ok(wide > .8)
})
const every = [['struck', { kind: 'pilgrim', by: 'blade', n: 2 }], ['struck', { kind: 'vastling', by: 'shot' }], ['felled', { kind: 'bearer', by: 'blade', fate: 'burst' }], ['felled', { kind: 'vastling', fate: 'part' }], ['severed', { y: 1.1, plane: [.3, .9, .1, 1.1] }], ['severed', { y: 1, plane: [0, 0, 1, 0] }], ['severed', {}], ['execute', { clip: 'rend' }], ['execute', { clip: 'crush' }], ['parried', {}], ['returned', {}], ['guard', {}], ['blocked', {}], ['staggered', {}], ['evaded', {}], ['bolt', {}], ['boltHit', {}], ['rammed', {}], ['wallhit', {}], ['slam', { radius: 2.4 }], ['blast', { radius: 2.6 }], ['burst', { radius: 6 }], ['gather', {}], ['charge', {}], ['landed', { hits: 3, heavy: true }], ['wounded', { n: 12 }], ['howl', { kind: 'prior' }], ['howl', { kind: 'prior', show: 1 }], ['howl', { kind: 'prior', show: 2 }], ['howl', { kind: 'prior', show: 3 }], ['boot', { n: .3, side: 1 }], ['boot', { n: 1, side: -1 }], ['boot', { n: 1.3, side: 1 }], ['chosen', { id: 'x' }], ['silence', { n: 1 }], ['vesper', { n: 1 }], ['goal', {}], ['toll', { radius: 11 }], ['chip', {}], ['crack', {}], ['topple', {}], ['crash', { harm: { box: [0, 0, 3, .5, .3] } }], ['shatter', {}], ['breach', {}], ['laid', { phase: 2 }], ['lamp', {}], ['relight', {}], ['snuff', {}], ['pound', {}], ['tombcrack', {}], ['execute', { clip: 'reap' }], ['struck', { kind: 'pilgrim', by: 'execute', n: 1 }], ['struck', { kind: 'pilgrim', by: 'execute', n: 24 }], ['execute', { clip: 'skewer' }], ['struck', { kind: 'pilgrim', by: 'execute', n: 24 }], ['boot', {}], ['unknown', {}]]
test('every event has its effect, placed or not, from pools that never grow', () => {
  const c = createCinders('#ff7a2a', code), me = { x: 1, y: 0, z: 2 }, parts = c.root.children.length, arrays = () => c.root.children.flatMap(o => Object.values(o.geometry.attributes).map(a => a.array ?? a.data.array)), was = arrays(); let clock = 0; assert.ok(parts <= 7, 'one draw call a pool')
  const go = (n, state) => { for (let i = 0; i < n; i++) { clock += 1 / 60; me.x += .1; c.hear([], me); c.update(1 / 60, clock, 800, state) } }
  for (let round = 0; round < 6; round++) for (const [type, more] of every) { c.hear([{ type, ...more }, { type, x: 2 - round, z: -3, ...more }], me); go(3, { rings: [], goal: null }) }
  const now = arrays(); assert.equal(c.root.children.length, parts); now.forEach((a, i) => { assert.equal(a, was[i], 'a buffer was replaced'); assert.ok(a.every(Number.isFinite)) })
  // Scars stay on the floor for a while, on their own; then they go too.
  go(600, undefined); const left = c.root.children.filter(o => o.visible); assert.ok(left.length > 0 && left.length <= 3, 'the floor remembers, and nothing else is still running'); assert.ok(!c.smoke.children[0].visible, 'smoke has cleared')
  go(5400, undefined); assert.ok(c.root.children.every(o => !o.visible), 'quiet once it has all worn away'); c.dispose()
})
test('rings, shocks and held ground share one draw each, and too many are dropped', () => {
  const c = createCinders('#ff7a2a', code), rings = Array.from({ length: 40 }, (_, i) => ({ x: i, z: 0, r: 2, k: i / 40, wave: i % 2, red: i % 3 === 0 })), goal = { type: 'hold', x: 1, z: 2, r: 4, progress: .4 }
  c.update(1 / 60, 1, 800, { rings, goal }); const shown = c.root.children.filter(o => o.visible); assert.equal(shown.length, 2); assert.equal(shown[0].geometry.instanceCount, 20)
  c.update(1 / 60, 1.1, 800, { rings: [], goal: { type: 'slay', progress: 0 } }); assert.ok(c.root.children.every(o => !o.visible)); c.dispose()
})

test('beds of embers say where they are and how bright, and stop when they are out', () => {
  const p = createEmbers(code, [], hot); p.spray(200, 3, .5, -4, { life: 1, speed: .3, up: .2 }); p.step(1 / 60); const [x, , z, k] = p.lamps; assert.ok(Math.hypot(x - 3, z + 4) < .8 && k > 1, `${x} ${z} ${k}`)
  for (let i = 0; i < 90; i++) p.step(1 / 60); assert.equal(p.lamps[3], 0)
})
test('sudden lights are few, die away, and many at once do not add up to a flash', () => {
  douse(); const sum = () => flares.flareHue.value.slice(0, flares.flareCount.value).reduce((a, c) => a + Math.max(c.r ?? c.x, c.g ?? c.y, c.b ?? c.z), 0), peak = n => { douse(); let most = 0; for (let i = 0; i < n; i++) ignite(i % 3, 1, 0, { hue: { r: 1, g: 1, b: 1 }, power: 30, life: .4 }); for (let i = 0; i < 40; i++) { burn(1 / 60, 0, 0); most = Math.max(most, sum()) } return most }
  const one = peak(1), many = peak(40); assert.ok(one > 0 && many < one * 5, `${one} ${many}`); assert.ok(flares.flareCount.value <= FLARES); assert.equal(sum(), 0)
  keepLit(0, 1, 0, { r: 1, g: 1, b: 1 }, 5, 4); burn(1 / 60, 0, 0); assert.ok(sum() > 0); burn(1 / 60, 0, 0); assert.equal(sum(), 0, 'kept only while it is asked for')
  ignite(0, 1, 0, { hue: { r: 1, g: 1, b: 1 }, power: 30, life: .4 }); burn(1 / 60, 0, 0); burn(1 / 60, 0, 0); const full = sum(); douse(); ignite(0, 1, 0, { hue: { r: 1, g: 1, b: 1 }, power: 30, life: .4 }); burn(1 / 60, 0, 0, .33); burn(1 / 60, 0, 0, .33); assert.ok(sum() < full * .5, 'comfort mode dims them'); douse()
})
