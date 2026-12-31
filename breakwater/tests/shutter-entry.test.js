import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { map } from '../data/map.js'
import { morgue } from '../dead/morgue.js'
import { start } from './rig.js'

const dead = readFileSync(new URL('../wasm/dead.wasm', import.meta.url))
const openings = [[2, 1, 0], [6, 6, 2], [1, 8, 5]] // seed, round, kind

// Face the Yard store. Sweep landed foes to advance the wave, leaving the
// queue, boards and the bodies breaking them alone. A second visitor has
// no boards to hide behind, the first must still pull off all five.
function shutter(seed, round, kind, closed = false) {
  const r = start(seed, { weapon: 24 })
  Object.assign(r.me, { x: 3, z: 14.8 })
  r.face(-10, 14.8, 1.6)
  r.ask(3, round)
  for (let t = 0; t < 3000 && r.world.phase; t++) {
    r.me.hp = r.me.hp_max
    for (const e of r.tick()) {
      if (e.tag !== 40 || e.kind !== 3 || map.spawns[e.value].id !== 'yardStore') continue
      const f = r.s.foes[e.who]
      if (f.kind === kind && !!(r.world.boards & 7) === closed) return { r, f, gate: e }
    }
    if (t % 15 === 0) for (const f of r.foes()) if (f.state) { f.on = 0; f.state = 8 }
  }
  assert.fail('no shutter arrival for kind ' + kind)
}

test('a Hand, Crier and Buoy rise into view, duck through the frame and land on time', () => {
  for (const args of openings) {
    const { r, f, gate } = shutter(...args), { p, run } = morgue(dead, r.deck)
    const words = r.s.foes[1].at - r.s.foes[0].at
    p.dt = 1 / 60
    p.eye.set([r.me.x, r.me.y + r.me.eye, r.me.z])
    let crossed = false, prev, t = 0
    for (; !f.state && t < 120; t++) {
      p.water = r.world.water
      p.foes[0].u.set(f.u.subarray(f.at, f.at + words), p.foes[0].at)
      run()
      const head = r.head(f)
      const skull = head.map((_, axis) => {
        const q = 2 * 16 + axis * 4
        return p.rows[q + 3] + .135 * p.rows[q + 1] + .055 * p.rows[q + 2]
      })
      assert.ok(Math.hypot(...skull.map((x, k) => x - head[k])) < .08, 'visible head matches the shot')
      if (!t) assert.ok(skull[1] < .5 && skull[0] < -10.5, 'begin below and behind the sill')
      if (prev) assert.ok(Math.hypot(...skull.map((x, k) => x - prev[k])) < .24, 'continuous rise')
      if (skull[0] < -9.84) assert.ok(skull[1] < 1.9, 'leave room for the crown below the lintel')
      if (Math.abs(skull[0] + 10) < .10) {
        assert.ok(skull[1] > .95, 'head clears the sill')
        crossed = true
      }
      prev = skull
      r.tick()
    }
    assert.equal(t, f.kind === 0 ? 74 : 99)
    assert.ok(crossed && f.state === 1 && Math.hypot(f.x - gate.x, f.y - gate.y, f.z - gate.z) < .01)
    if (f.kind === 5) assert.ok(f.look > 1.59, 'Buoy resumes its usual height inside')
  }
})

test('a shot can catch the face above an open sill during the warning', () => {
  for (const args of openings) {
    const { r, f, gate } = shutter(...args)
    r.run(12, ['aim'])
    const [x, y, z] = r.head(f)
    assert.ok(f.act === 16 && y > .95 && y < 1.90)
    r.face(x, z, y)
    const hit = r.tick(['aim', 'fire']).find(e => e.tag === 30 && e.who === gate.who)
    assert.ok(hit)
    if (f.kind !== 5) assert.equal(hit.kind, 1)
  }
})

test('a boarded window keeps its full five blows before the crossing', () => {
  const { r, f, gate } = shutter(1, 1, 0, true)
  const left = []
  for (let t = 0; t < 430 && !f.state; t++) {
    if (r.world.boards & 7) assert.ok(f.act === 16 && f.x < -10)
    for (const e of r.tick()) if (e.tag === 42 && e.who === gate.who) left.push(e.value)
  }
  assert.deepEqual(left, [4, 3, 2, 1, 0])
  assert.equal(f.state, 1)
})
