import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { edges, heightAt, spots } from '../data/map.js'
import { createEye } from '../view/eye.js'
import { start } from './rig.js'
const put = (r, x, z, yaw = 0, pitch = 0) => { r.me.x = x; r.me.z = z; r.me.y = heightAt(x, z); r.me.vx = r.me.vz = r.me.vy = 0; r.input.yaw = yaw; r.input.pitch = pitch }

test('a round goes to the middle of the picture, first and third person, within 2 cm', () => {
  let shots = 0, told = 0; const worst = [0, 0]
  for (const third of [0, 1]) for (const [x, z] of [[-9, 6], [8, 13], [0, 3], [-3, 14.5], [8.5, 2]]) for (const yaw of [0, 1, 2.2, -1.4, -2.6]) for (const pitch of [-.25, 0, .12]) {
    const r = start(3), camera = new T.PerspectiveCamera(57, 1.54, .05, 400), eye = createEye(camera); put(r, x, z, yaw, pitch); r.world.phase_t = 99
    const look = () => { eye.step(1 / 60, r.me, r.input, { asked: !!third, open: r.world.open }); Object.assign(r.input, { view: eye.third > .5 ? 1 : 0, cam_x: camera.position.x, cam_y: camera.position.y, cam_z: camera.position.z }) }
    for (let i = 0; i < 40; i++) { look(); r.tick(['aim']) } look(); const at = camera.position.clone(), way = camera.getWorldDirection(new T.Vector3()), hit = r.tick(['aim', 'fire']).find(e => e.tag === 1); assert.ok(hit, 'it fired'); shots++
    if (r.me.muzzle_blocked) { told++; continue } const end = new T.Vector3(hit.nx, hit.ny, hit.nz).sub(at), along = end.dot(way), off = end.addScaledVector(way, -along).length(); worst[third] = Math.max(worst[third], off * 10 / Math.max(10, along)); assert.ok(along > 0)
  }
  assert.equal(shots, 150); assert.ok(told < 25, `the cross said it could not reach ${told} times`); assert.ok(worst[0] < .02 && worst[1] < .02, `off by ${worst.map(v => (v * 100).toFixed(2))} cm`)
})
test('what is drawn as the head is what counts as the head', () => {
  const r = start(4)
  // Catch the first runner on the approach. A fixed fourteen-second wait
  // can put the player on the death screen before the shot.
  let f
  for (let i = 0; i < 1200 && !f; i++) {
    r.tick()
    f = r.foes().find(o => o.state === 1 && Math.hypot(o.x - r.me.x, o.z - r.me.z) <= 7)
  }
  assert.ok(f && !r.world.over, 'a live target comes into range')
  let ok = false; for (let i = 0; i < 90 && !ok; i++) { const [x, y, z] = r.head(f); r.face(x, z, y); r.tick(['aim']); ok = r.me.target === 3 } assert.ok(ok, 'the crosshair finds a head'); const hits = r.tick(['aim', 'fire']); assert.ok(hits.some(e => e.tag === 30 && e.kind === 1), 'and the shot counts as one')
})
test('nobody stands in anybody, in a wall or in the player, with 24 about', () => {
  const r = start(3); r.ask(3, 11); let body = 0, me = 0, wall = 0, most = 0
  for (let i = 0; i < 60 * 40; i++) { r.me.hp = 100; r.input.yaw = i / 60 * .7; r.tick([], [0, i % 900 < 600 ? 1 : 0]); if (i % 3) continue; const f = r.foes().filter(f => f.state !== 0); most = Math.max(most, f.length)
    f.forEach((A, p) => { const ra = .34 * A.size; me = Math.max(me, ra + .32 - Math.hypot(A.x - r.me.x, A.z - r.me.z)); for (const B of f.slice(p + 1)) if (Math.abs(A.y - B.y) < 1) body = Math.max(body, ra + .34 * B.size - Math.hypot(A.x - B.x, A.z - B.z)); for (const e of edges) { if (e.door && r.world.open & 1 << e.door - 1) continue; const cx = Math.min(e.box[2], Math.max(e.box[0], A.x)), cz = Math.min(e.box[3], Math.max(e.box[1], A.z)); if ((A.x - cx) * e.nx + (A.z - cz) * e.nz > -.4) wall = Math.max(wall, ra - Math.hypot(A.x - cx, A.z - cz)) } }) }
  assert.ok(most >= 22, `only ${most} were up`); assert.ok(body < .03, `bodies ${body}`); assert.ok(me < .03, `player ${me}`); assert.ok(wall < .03, `walls ${wall}`)
})
test('doors, guns and shutters take the money and do their work', () => {
  const r = start(2), use = n => r.run(n, ['use']); r.world.phase_t = 999; r.ask(4, 9500); assert.equal(r.me.salvage, 10000)
  put(r, -9.1, 6.7, Math.PI / 2); r.tick(); assert.equal(r.me.use_kind, 30); const cost = r.me.use_cost; let ev = use(20); assert.ok(ev.some(e => e.tag === 87)); assert.equal(r.me.salvage, 10000 - cost); assert.ok(r.world.open & 1); r.run(2)
  const rifle = spots.find(s => s.name === 'gun rifle'); put(r, rifle.at[0] + .8, rifle.at[1], Math.PI / 2); r.tick(); assert.equal(r.me.use_kind, 20); ev = use(20); assert.ok([...r.s.arms].some(a => a.id === 2), 'the rifle is carried'); r.run(2)
  r.me.salvage = 0; const i = spots.findIndex(s => s.name === 'yardStore'), n = r.world.boards >> 9 & 7; r.world.boards = 0; const [x, z] = spots[i].at; put(r, x + .8, z, Math.PI / 2); r.tick(); assert.equal(r.me.use_kind, 3); ev = use(60 * 5); assert.ok(ev.filter(e => e.tag === 86 && e.kind === 3).length >= 5, 'five boards go up'); assert.ok(r.me.salvage > 0); assert.ok(n <= 5)
})
test('a player who does nothing is found and killed, and not at once', () => {
  const r = start(1); let i = 0; const seen = []; for (; i < 60 * 90 && !r.world.over; i++) seen.push(...r.tick()); assert.equal(r.world.over, 1); assert.ok(i > 60 * 12, 'there is time to look round first'); assert.equal(seen.filter(e => e.tag === 50).length, 3, 'three blows from full health'); assert.ok(seen.some(e => e.tag === 97)); const first = seen.findIndex(e => e.tag === 50); assert.ok(seen.slice(0, first).some(e => e.tag === 33), 'the blow is shown before it lands')
})
test('the dead find a fair way in wherever the player can be', () => {
  // Doors in an order somebody could buy them in, and somewhere to stand behind each.
  const plans = [[0, [[-6, 6], [8, 14]]], [0b1, [[-16, 5], [0, 4]]], [0b10, [[0, -9], [9, 13]]], [0b10010, [[17, 6], [0, -15]]], [0b1000010, [[17, -11], [26, -10]]], [0b111, [[-20, -9], [-28, 3]]], [0b110011, [[16, 21], [30, 6]]], [0b111111111, [[0, 28], [-30, 30], [30, 29], [-18, 20.5], [16, 15], [26, -18]]]]
  for (const [open, places] of plans) for (const [x, z] of places) { const r = start(6); r.world.open = open; put(r, x, z); r.ask(3, 4); let near = 99; const ways = new Set()
    for (let i = 0; i < 60 * 16; i++) { r.me.hp = 100; put(r, x, z, i / 60); for (const e of r.tick()) if (e.tag === 40) { ways.add(e.value); near = Math.min(near, Math.hypot(spots[e.value].at[0] - x, spots[e.value].at[1] - z)) } } assert.ok(ways.size >= 2, `doors ${open.toString(2)} at ${x}, ${z}: only ${ways.size} ways in`); assert.ok(near >= 6, `doors ${open.toString(2)} at ${x}, ${z}: one ${near.toFixed(1)} m off`) }
})
