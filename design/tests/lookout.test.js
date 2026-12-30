// The camera, walked to every open spot of the hall and turned right round.
import test from 'node:test'
import assert from 'node:assert/strict'
import { maps } from '../../afterglow/maps.js'
import { createArena, createWays, layout, outside, toBox } from '../arena.js'
import { createLookout } from '../lookout.js'
const map = maps.necropolis, [half, near, far] = map.hall, rad = Math.PI / 180, pillars = map.props.filter(p => p.kind === 'pillar')
const night = (fallen, late) => { const s = createArena().state; for (const p of s.props) { if (fallen && p.kind === 'pillar') p.state = 'fallen'; if (late && p.kind === 'keystone') p.state = 'fallen'; if (late && p.kind === 'screens') p.state = 'broken' } Object.assign(s, layout(map, new Map(s.props.map(p => [p.id, p.state])))); s.turn += 1 + 2 * fallen + late; return s }
// Where stage.js asks to be: behind the right shoulder.
const ask = (x, z, az, el, tall = 2.5, d = 5.6) => { const a = az * rad, e = el * rad, y = tall * .78 + .6, px = x - Math.cos(a) * 1.3, pz = z - Math.sin(a) * 1.3; return { body: [x, z], pivot: [px, y, pz], eye: [px + Math.sin(a) * Math.cos(e) * d, y + Math.sin(e) * d, pz - Math.cos(a) * Math.cos(e) * d] } }
const spots = (s, room, step) => { const out = []; for (let x = -half; x <= half; x += step) for (let z = near; z <= far; z += step) if (s.stones.every(([a, b]) => Math.hypot(x - a, z - b) >= 1.1 + room) && s.walls.every(w => toBox(x, z, w) >= room)) out.push([x, z]); return out }
const solid = (s, x, y, z, thin = []) => s.walls.some(w => toBox(x, z, w) < .02 && (y < 1.4 || map.walls.indexOf(w) >= 0 && map.walls.indexOf(w) < 4)) || s.stones.some(([a, b]) => y < .8 && Math.hypot(x - a, z - b) < 1.1) || pillars.some(p => s.props.find(q => q.id === p.id).state === 'standing' && !(y > .9 && thin.some(q => q[0] === p.x && q[1] === p.z && q[2] > .95)) && Math.hypot(x - p.x, z - p.z) < .7)
test('the camera is never in stone, always sees the fighter and keeps the head in the picture', () => {
  for (const [fallen, late] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = night(fallen, late), look = createLookout(map)
    for (const [tall, room, d] of [[2.5, .8], [2.8, .96], [2.3, .6], [2.4, .8, 7.28]]) for (const [x, z] of spots(s, room, tall === 2.5 ? 1 : 2)) for (let az = 0; az < 360; az += 20) for (const el of [-12, 12, 38]) {
      look.reset(); const { eye, look: at, tight, posts } = look.seat(s, { ...ask(x, z, az, el, tall, d), snap: true }), say = `${x}, ${z} facing ${az}, ${el} up: camera at ${eye.map(v => v.toFixed(1))}`
      assert.ok(eye.every(Number.isFinite) && !solid(s, ...eye, posts), 'in stone from ' + say); const n = 60; for (let i = 0; i < n; i++) { const k = i / n, q = [x + (eye[0] - x) * k, 1.9 + (eye[1] - 1.9) * k, z + (eye[2] - z) * k]; assert.ok(!solid(s, ...q, posts), 'cannot see the fighter from ' + say) }
      const a = at.map((v, i) => v - eye[i]), b = [x - eye[0], tall * .8 - eye[1], z - eye[2]], turn = Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) / rad; assert.ok(turn < 27 + 8 * tight + 4, `${turn.toFixed(0)} degrees off from ${say}`) } }
})
test('a pillar in the way thins out bit by bit, and one behind the fighter stays', () => {
  const s = night(0, 0), look = createLookout(map), p = pillars[0], thin = (x, z, az) => { look.reset(); return look.seat(s, { ...ask(x, z, az, 12), snap: true }).posts.find(q => q[0] === p.x)[2] }
  // The camera is on the near side of the fighter at 180, and beyond it at 0.
  assert.ok(thin(p.x - .6, p.z - 3, 180) > .95, 'between the two'); assert.equal(thin(p.x - .6, p.z + 3, 180), 0); assert.equal(thin(0, -8, 180), 0)
  look.reset(); let was = null; for (let x = -13; x < -1; x += 5.4 / 60) { const { posts } = look.seat(s, { ...ask(x, p.z - 3, 180, 12), dt: 1 / 60, snap: was === null }), k = posts.find(q => q[0] === p.x)[2]; if (was !== null) assert.ok(Math.abs(k - was) < .13, `went from ${was} to ${k} in a frame`); was = k }
})
test('open floor changes nothing', () => { const s = night(0, 0), look = createLookout(map), a = ask(0, -3, 180, 12), o = look.seat(s, { ...a, snap: true }); assert.ok(a.eye.every((v, i) => Math.abs(v - o.eye[i]) < 1e-6)); assert.deepEqual(o.look, o.pivot); assert.equal(o.tight, 0) })
test('running round the hall moves the camera smoothly at any frame rate', () => {
  // The route finder's own paths between every place, facing eight ways.
  const s = night(0, 0), ways = createWays(map), stops = map.places.map(p => outside(s, p.x, p.z, 1.95))
  for (const hz of [30, 60, 120]) { const speed = []; let jump = 0
    for (let turn = 0; turn < 360; turn += 45) { const look = createLookout(map); let [x, z] = stops[0], az = 0, was
      for (const [gx, gz] of [...stops, ...stops.toReversed()]) for (let i = 0; i < hz * 20 && Math.hypot(gx - x, gz - z) > .4; i++) {
        const [u, w] = ways(s, x, z, gx, gz, 1.95), l = Math.hypot(u - x, w - z) || 1; [x, z] = outside(s, x + (u - x) / l * 5.4 / hz, z + (w - z) / l * 5.4 / hz, .8)
        const d = Math.atan2(-(u - x), w - z) + turn * rad - az; az += Math.max(-2 / hz, Math.min(2 / hz, Math.atan2(Math.sin(d), Math.cos(d))))
        const { eye } = look.seat(s, { ...ask(x, z, az / rad, 12), dt: 1 / hz, snap: !was }); if (was) { const m = Math.hypot(...eye.map((v, i) => v - was[i])); jump = Math.max(jump, m); speed.push(m * hz) } was = eye } }
    speed.sort((a, b) => a - b); assert.ok(speed[speed.length * .99 | 0] < 40, `one frame in a hundred moves at ${speed[speed.length * .99 | 0].toFixed(0)} m/s at ${hz} Hz`); assert.ok(jump < 3, `the camera jumped ${jump.toFixed(1)} m at ${hz} Hz`) }
})
test('a line stops at stone and passes over low things', () => {
  const s = night(0, 0), look = createLookout(map); assert.ok(Math.abs(look.cast(s, [-4, 2.4, -13], [-1, 0, 0], 9, 0) - 3) < 1e-6); assert.equal(look.cast(s, [0, 2.4, 2.6], [1, 0, 0], 9), 9, 'a tomb is lower than that'); assert.ok(look.cast(s, [0, 1, 2.6], [1, 0, 0], 9) < 2.5); const f = night(1, 0); assert.equal(look.cast(f, [-7.05, 2.4, -6], [0, 0, 1], 5), 5, 'the pillar is down')
})
