import test from 'node:test'
import assert from 'node:assert/strict'
import { heightAt, floorAt, spots } from '../data/map.js'
import { start } from './rig.js'
test('from every way in, a walker gets to the player, whichever doors are open', () => {
  for (const [open, x, z] of [[0, 6, 6], [0b11, -16, 5], [0b111111111, 0, 28], [0b111111111, 26, -10]]) {
    const r = start(9); r.world.open = open; r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.ask(3, 7); const first = new Map(), came = new Set(); let i = 0
    for (; i < 60 * 75 && came.size < 8; i++) { r.me.hp = 100; r.me.x = x; r.me.z = z; r.tick(); for (const f of r.foes()) { if (f.state === 0) continue; first.has(f.seed) || first.set(f.seed, i); if (Math.hypot(f.x - x, f.z - z) < 1.8) came.add(f.seed) } }
    assert.ok(came.size >= 8, `doors ${open.toString(2)}: only ${came.size} of ${first.size} arrived`)
  }
})
test('nobody walks off the floor', () => {
  const r = start(12); r.world.open = 511; r.ask(3, 11); let bad = ''
  for (let i = 0; i < 60 * 30; i++) { r.me.hp = 100; r.input.yaw = i * .01; r.tick([], [0, 1]); if (i % 5) continue; for (const f of r.foes()) if (f.state !== 0 && f.kind !== 5) { if (floorAt(f.x, f.z) < 0) bad = `${f.kind} at ${f.x}, ${f.z}`; else if (Math.abs(f.y - heightAt(f.x, f.z)) > .5 && f.y < heightAt(f.x, f.z)) bad = `${f.kind} is ${(heightAt(f.x, f.z) - f.y).toFixed(2)} m under the floor` } }
  assert.equal(bad, '')
})
test('spots are all known kinds', () => { for (const s of spots) assert.ok(s.kind >= 0) })
