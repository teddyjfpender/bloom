import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load, rooms } from '../abi.js'
import { guns } from '../data/guns.js'
import { yard } from './yard.js'

// Stock movement times, from take-off to the first tick free to shoot.
const courses = [
  { name: 'mast', x: 0, z: 10.92, ticks: 28 },
  { name: 'run', x: 0, z: 12.46, ticks: 21, run: true },
  { name: 'Swallow', x: 0, z: 12.46, ticks: 14, run: true, ink: true },
  { name: 'wing', x: -5.5, z: 4.8, ticks: 28 },
  { name: 'terrace', x: 16, z: -9.4, yaw: Math.PI, ticks: 51 },
  { name: 'rescue line', x: -8.5, z: 14, ticks: 32, line: true }
]

function takeoff(course, early = false) {
  const r = yard(25, course)
  r.tick(['fire'])
  r.run(28)
  Object.assign(r.s.arms[1], { id: 1, mag: 6, reserve: 48 })
  if (course.ink) r.me.ink[0] = 3
  if (course.line) {
    Object.assign(r.me, { belts: 1, belt: 1 })
    r.face(-9, 4, 5)
  }
  const keys = course.run ? ['sprint'] : [], stick = course.run ? [0, 1] : [0, 0]
  r.run(11, keys, stick)
  r.tick(early ? [...keys,'reload'] : keys, stick)
  r.tick([...keys, course.line ? 'belt' : 'jump'], stick)
  assert.equal(r.me.stance, 3, course.name)
  return r
}

test('a vault, drop or swing follows the same arc through a reload or swap', () => {
  for (const course of courses) {
    const expected = []
    for (const action of ['', 'early', 'reload', 'swap']) {
      // The rescue line deliberately puts away the current weapon on launch.
      if (course.line && action === 'early') continue
      const r = takeoff(course, action === 'early'), m = r.me
      let last = m.mantle, y = m.y, dy = 0
      for (let i = 1; i <= course.ticks; i++) {
        r.tick(i === 9 && (action === 'reload' || action === 'swap') ? [action] : [])
        const step = m.y - y
        if (i > 1) assert.ok(Math.abs(step - dy) < .09, course.name + ' snapped at the apex')
        dy = step
        y = m.y
        const pose = [m.x, y, m.z, m.mantle]
        if (!action) expected.push(pose)
        else assert.deepEqual(pose, expected[i - 1], course.name + ' ' + action)
        if (i < course.ticks) assert.ok(m.mantle > last && m.mantle < 1)
        last = m.mantle
      }
      assert.deepEqual([m.stance, m.air, m.mantle], [0, 0, 0])
      if (course.line) assert.equal(r.s.cables[0].on, 0)
      if (action === 'early' || action === 'reload') {
        const elapsed = action === 'early' ? course.ticks + 1 : course.ticks - 9
        const gun = guns[25]
        r.run(Math.ceil(gun.reload * 60) - elapsed - 1)
        assert.equal(r.s.arms[0].mag, gun.mag - 1, 'a climb shortened the reload')
        r.tick()
        assert.equal(r.s.arms[0].mag, gun.mag)
      }
    }
  }
})

test('a hit at take-off costs health but its shove decays before landing', () => {
  const course = courses[0]
  for (const down of [false, true]) {
    const r = takeoff(course), m = r.me
    if (down) Object.assign(m, { hp: 1, lifelines: 1 })
    r.foe(m.x, m.z + .98, { state: 2, act: 1, k: .996, yaw: Math.PI })
    assert.ok(r.tick().some(e => e.tag === 50))
    if (down) {
      assert.ok(m.down > 0 && m.stance === 5 && !m.mantle)
    } else {
      assert.ok(m.hp > 0 && m.hp < m.hp_max && m.stance === 3)
      r.run(course.ticks - 2)
      const shot = r.tick(['fire'])
      assert.ok(shot.some(e => e.tag === 1), 'ready on the landing tick')
      const z = m.z
      r.tick()
      assert.ok(Math.abs(m.z - z) < .001, 'the earlier hit pushed the player after landing')
    }
  }
})

test('both first-person and shoulder hands follow climb progress independently of the last gun action', async () => {
  const code = new WebAssembly.Module(readFileSync(new URL('../wasm/hands.wasm', import.meta.url)))
  async function pose(third, mantle, act_len) {
    const e = await load(code), [p] = rooms(e, ['HandsPack'])
    Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, stance: 3, mantle, act_len })
    Object.assign(p.arms[0], { id: 23, mag: 30, reserve: 50 })
    p.third = third
    p.dt = 1/60
    p.water = -3
    p.eye.set([0, 0, 9, 9, 9, 0])
    for (let i = 0; i < 20; i++) e.hands(p.ptr)
    assert.ok(p.bones.every(Number.isFinite))
    return p.muzzle.slice(0, 3)
  }
  for (const third of [0, 1]) {
    const mid = await pose(third, .5, .34)
    assert.deepEqual(mid, await pose(third, .5, 2.68))
    assert.ok(Math.abs(mid[2] - (await pose(third, 0, .34))[2]) > .02)
  }
})
