// The camera, walked to every open spot of the hall and turned right round.
import test from 'node:test'
import assert from 'node:assert/strict'
import { maps } from '../../afterglow/maps.js'
import { createArena, createWays, layout, outside, toBox } from '../arena.js'
import { lineTo } from '../aim.js'
import { createHeading, createLookout } from '../lookout.js'
const map = maps.necropolis, [half, near, far] = map.hall, rad = Math.PI / 180, pillars = map.props.filter(p => p.kind === 'pillar')
const night = (fallen, late) => { const s = createArena().state; for (const p of s.props) { if (fallen && p.kind === 'pillar') p.state = 'fallen'; if (late && p.kind === 'keystone') p.state = 'fallen'; if (late && p.kind === 'screens') p.state = 'broken' } Object.assign(s, layout(map, new Map(s.props.map(p => [p.id, p.state])))); s.turn += 1 + 2 * fallen + late; return s }
// The fighter alone, and a view like the player's.
const player = (x, z, more) => ({ x, z, foes: [], cues: [], clip: 'idle', tale: { phase: 'walk' }, ...more }), view = (azimuth, elevation = 12, more) => ({ azimuth, elevation, distance: 6.4, shoulder: 1.6, calm: false, ...more })
const TOP = 22.1 // metres a second: no frame may carry the camera faster round the fighter
const spots = (s, room, step) => { const out = []; for (let x = -half; x <= half; x += step) for (let z = near; z <= far; z += step) if (s.stones.every(([a, b]) => Math.hypot(x - a, z - b) >= 1.1 + room) && s.walls.every(w => toBox(x, z, w) >= room)) out.push([x, z]); return out }
// Stone in the way at a point, unless it has been thinned away there.
const solid = (s, x, y, z, { posts, sides }) => s.walls.some(w => { const i = map.walls.indexOf(w), great = i >= 0 && i < 4; return toBox(x, z, w) < .02 && (great ? !(y > 1.15 && sides[i] > .95) : y < 1.4) }) || s.stones.some(([a, b]) => y < .8 && Math.hypot(x - a, z - b) < 1.1) || pillars.some(p => s.props.find(q => q.id === p.id).state === 'standing' && !(y > .9 && posts.some(q => q[0] === p.x && q[1] === p.z && q[2] > .95)) && Math.hypot(x - p.x, z - p.z) < .7)
test('the fighter can be seen from wherever the camera hangs, and the head is in the picture', () => {
  for (const [fallen, late] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = night(fallen, late), look = createLookout(map)
    for (const [tall, room, step] of [[2.5, .8, 2], [2.8, .96, 3]]) for (const [x, z] of spots(s, room, step)) for (let az = 0; az < 360; az += 30) for (const el of [-12, 12, 38]) {
      look.reset(); const got = look.ride(s, { play: player(x, z), view: view(az, el), tall, snap: true }), { eye, look: at } = got, say = `${x}, ${z} facing ${az}, ${el} up: camera at ${eye.map(v => v.toFixed(1))}`
      assert.ok(eye.every(Number.isFinite), say); const n = 40; for (let i = 0; i <= n; i++) { const k = i / n, q = [x + (eye[0] - x) * k, 1.9 + (eye[1] - 1.9) * k, z + (eye[2] - z) * k]; assert.ok(!solid(s, ...q, got), `stone ${(k * 100).toFixed(0)}% of the way from ${say}`) }
      const f = at.map((v, i) => (v - eye[i]) / Math.hypot(...at.map((v, i) => v - eye[i]))), h = Math.hypot(f[0], f[2]), b = [x - eye[0], tall * .8 - eye[1], z - eye[2]], deep = f[0] * b[0] + f[1] * b[1] + f[2] * b[2], across = (f[0] * b[2] - f[2] * b[0]) / h / deep, up = (b[1] - f[1] * deep) / h / deep
      assert.ok(deep > .5 && Math.abs(across) < .74 && Math.abs(up) < .48, `the head is at ${across.toFixed(2)}, ${up.toFixed(2)} of .78, .51 from ${say}`) } }
})
test('pillars and great blocks thin out bit by bit', () => {
  const s = night(0, 0)
  for (const from of [0, 90, 180, 270]) { const look = createLookout(map); let was = null, most = 0
    for (let i = 0; i < 288; i++) { const x = -13 + i * 5.4 / 60, [u, w] = outside(s, x, pillars[0].z - 3, .8), got = look.ride(s, { play: player(u, w), view: view(from), tall: 2.5 }), all = [...got.posts.map(p => p[2]), ...got.sides]; if (was) all.forEach((k, j) => most = Math.max(most, Math.abs(k - was[j]))); was = all }
    assert.ok(most < .2, `went by ${most.toFixed(2)} in a frame`) }
})
test('open floor keeps the view the player chose', () => { const s = night(0, 0), look = createLookout(map), got = look.ride(s, { play: player(0, -3), view: view(180), tall: 2.5, snap: true }); assert.equal(got.swing, 0); assert.ok(got.sides.every(k => !k) && got.close === 0); assert.ok(Math.abs(Math.hypot(...got.eye.map((v, i) => v - got.look[i])) - 6.4) < 1e-6) })
test('an attacker close by is not left behind the suit', () => {
  const s = night(0, 0); let bad = 0, n = 0
  for (const d of [1.6, 2.2, 3]) for (let way = 0; way < 360; way += 20) { const look = createLookout(map), foe = { i: 0, kind: 'pilgrim', x: Math.sin(way * rad) * d, z: -3 + Math.cos(way * rad) * d, act: 'windup', wait: 0, rise: 0, t: .3, pace: 1, move: { wind: .9 } }, p = player(0, -3, { foes: [foe], cues: [{ i: 0, k: .3 }], tale: { phase: 'fight' } }); let got
    for (let i = 0; i < 45; i++) { got = look.ride(s, { play: p, view: view(0), tall: 2.5 }) } n++; if (got.check.lost(foe).n > .6) bad++ }
  assert.ok(bad / n < .05, `${bad} of ${n} could not be seen`)
})
test('running round the hall never throws the camera, at any frame rate', () => {
  // The route finder's own paths between every place, facing eight ways.
  const s = night(0, 0), ways = createWays(map), stops = map.places.map(p => outside(s, p.x, p.z, 1.95))
  for (const hz of [30, 60, 120]) { let most = 0
    for (let turn = 0; turn < 360; turn += hz === 60 ? 45 : 120) { const look = createLookout(map); let [x, z] = stops[0], az = 0, was
      for (const [gx, gz] of stops) for (let i = 0; i < hz * 20 && Math.hypot(gx - x, gz - z) > .4; i++) {
        const [u, w] = ways(s, x, z, gx, gz, 1.95), l = Math.hypot(u - x, w - z) || 1; [x, z] = outside(s, x + (u - x) / l * 5.4 / hz, z + (w - z) / l * 5.4 / hz, .8)
        const d = Math.atan2(-(u - x), w - z) + turn * rad - az; az += Math.max(-2 / hz, Math.min(2 / hz, Math.atan2(Math.sin(d), Math.cos(d))))
        const { eye } = look.ride(s, { play: player(x, z), view: view(az / rad), tall: 2.5, dt: 1 / hz }); if (was) { const a = az - was.az, X = was.eye[0] - was.x, Z = was.eye[2] - was.z; most = Math.max(most, hz * Math.hypot(eye[0] - was.x - X * Math.cos(a) + Z * Math.sin(a), eye[1] - was.eye[1], eye[2] - was.z - X * Math.sin(a) - Z * Math.cos(a))) } was = { eye, x, z, az } } }
    assert.ok(most < TOP, `${most.toFixed(1)} m/s at ${hz} Hz`) }
})
test('the picture always turns the way the thumb does', () => {
  const s = night(0, 0), foes = [0, 1, 2].map(i => ({ i, kind: 'pilgrim', x: Math.sin(i * 2) * 2, z: 6 + Math.cos(i * 2) * 2, act: 'windup', wait: 0, rise: 0, t: .3, pace: 1, move: { wind: .9 } }))
  for (const thumb of [230, 120, 40, -40, -120, -230]) { const look = createLookout(map); let az = 0, was = null; for (let i = 0; i < 240; i++) { const p = player(3, 6, { foes, cues: [{ i: i / 40 % 3 | 0, k: .5 }], tale: { phase: 'fight' } }); az += thumb / 60; const now = az + look.ride(s, { play: p, view: view(az), tall: 2.5 }).swing; if (was !== null) assert.ok((now - was) * thumb > 0, `turned back at frame ${i} with the thumb at ${thumb}`); was = now } }
})
test('the camera never moves the aim of a gun that is firing', () => {
  const s = night(0, 0)
  for (let way = 0; way < 360; way += 30) { const look = createLookout(map), foe = { i: 0, kind: 'pilgrim', x: Math.sin(way * rad) * 2.2, z: -3 + Math.cos(way * rad) * 2.2, act: 'windup', wait: 0, rise: 0, t: .3, pace: 1, move: { wind: .9 } }, p = player(0, -3, { clip: 'fire', tale: { phase: 'fight' } }); let from
    for (let i = 0; i < 90; i++) { if (i === 45) { p.foes = [foe]; p.cues = [{ i: 0, k: .4 }] } const { swing } = look.ride(s, { play: p, view: view(0), tall: 2.5 }); if (i === 44) from = swing; if (i > 44) assert.ok(Math.abs(swing - from) < 1, `swung ${(swing - from).toFixed(1)} degrees with a blow from ${way}`) } }
})
test('the gun can turn far enough to reach the crosshair four metres off', () => {
  const s = night(0, 0); let worst = 0
  for (const [x, z] of [[0, -3], [3, 6], [-9, 8], [9, -8]]) for (let az = 0; az < 360; az += 30) { const look = createLookout(map), p = player(x, z, { tale: { phase: 'fight' } }); let got; for (let i = 0; i < 90; i++) { if (i === 45) p.clip = 'fire'; got = look.ride(s, { play: p, view: view(az), tall: 2.5 }) }
    const d = got.look.map((v, i) => v - got.eye[i]), l = Math.hypot(d[0], d[2]), on = (x - got.eye[0]) * d[0] / l + (z - got.eye[2]) * d[2] / l + 4, at = { x: got.eye[0] + d[0] / l * on, z: got.eye[2] + d[2] / l * on }, turn = lineTo({ x, z }, at) - Math.atan2(-d[0], -d[2]); worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))) }
  assert.ok(worst < .7, `it would have to turn ${worst.toFixed(2)}`)
})
test('a line stops at stone and passes over low things', () => {
  const s = night(0, 0), look = createLookout(map); assert.ok(Math.abs(look.cast(s, [-4, 2.4, -13], [-1, 0, 0], 9, 0) - 3) < 1e-6); assert.equal(look.cast(s, [0, 2.4, 2.6], [1, 0, 0], 9), 9, 'a tomb is lower than that'); assert.ok(look.cast(s, [0, 1, 2.6], [1, 0, 0], 9) < 2.5); const f = night(1, 0); assert.equal(look.cast(f, [-7.05, 2.4, -6], [0, 0, 1], 5), 5, 'the pillar is down')
})
test('up on the stick stays up in the picture', () => {
  const heading = createHeading(); assert.equal(heading(30, 0, 0, false, 1 / 60), 30, 'at rest'); heading(30, 0, 1, false, 1 / 60)
  assert.equal(heading(60, 0, 1, false, 1 / 60), 31, 'a held stick bends slowly'); assert.equal(heading(60, 1, 0, false, 1 / 60), 60, 'a new push is read afresh'); assert.equal(heading(-20, 1, 0, true, 1 / 60), -20, 'taking aim is exact')
})
