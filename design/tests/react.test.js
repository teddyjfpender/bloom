import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { acts, builds, createKin, limbs, statures } from '../horde.js'
import { blows, crawls, createReactions, footing, pace, whole } from '../react.js'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), dt = 1 / 60
const foe = (kind = 'pilgrim', more = {}) => ({ kind, x: 0, z: 0, yaw: 0, fwd: 0, side: 0, seed: 1.3, fresh: true, heat: .5, blow: [0, 0, 0], vx: 0, vz: 0, flung: 0, hp: 6, max: 6, ...whole(), ...more })
const ROW = 336
// One body in a kin of its own. bone(j) gives its three axes and where it is.
function stage(f, stones, walls) {
  const kin = createKin(code, 40, stones, walls), b = builds.indexOf(f.kind), t = statures[f.kind]
  const bone = (j, row = 0) => { const r = kin.rows.subarray((kin.first(b) + row) * ROW + j * 16, (kin.first(b) + row) * ROW + j * 16 + 16); return { x: [r[0] / t, r[4] / t, r[8] / t], y: [r[1] / t, r[5] / t, r[9] / t], z: [r[2] / t, r[6] / t, r[10] / t], o: [r[3], r[7], r[11]], plane: [...r.subarray(12, 16)] } }
  return { kin, f, bone, many: () => kin.many(b), step(n = 1, each = () => {}) { for (let i = 0; i < n; i++) { each(f, i); kin.step(dt, [f]) } } }
}
const move = f => { f.x += f.vx * dt; f.z += f.vz * dt; const w = Math.exp(-dt * (f.flung > 0 ? 3 : 8)); f.vx *= w; f.vz *= w; f.flung = Math.max(0, f.flung - dt) }
const struck = (hit, kind) => { const s = stage(foe(kind)); s.step(60); const was = s.bone(1), head = s.bone(2); s.f.hit = hit; s.step(6); return { was, now: s.bone(1), head, nod: s.bone(2) } }

test('where a blow lands decides how the body gives', () => {
  const chest = struck({ push: [0, 0, -1], high: .78, side: 0 }), belly = struck({ push: [0, 0, -1], high: .55, side: 0 })
  assert.ok(chest.now.y[2] < chest.was.y[2] - .15, 'struck high from the front it is thrown back')
  assert.ok(belly.now.y[2] > belly.was.y[2] + .15, 'struck in the belly it folds over the blow')
  const right = struck({ push: [0, 0, -1], high: .78, side: .8 }), left = struck({ push: [0, 0, -1], high: .78, side: -.8 })
  assert.ok(right.now.x[2] < right.was.x[2] - .2 && left.now.x[2] > left.was.x[2] + .2, 'the struck shoulder is the one that goes back')
  const jaw = struck({ push: [.8, 0, -.4], high: .95, side: 0 }); assert.ok(jaw.nod.z[0] > jaw.head.z[0] + .3, 'a blow to the jaw turns the face along it')
  const knee = struck({ push: [.2, 0, -.9], high: .25, side: .8 }); assert.ok(knee.now.o[1] < knee.was.o[1] - .08, 'a knee that is struck gives')
  const back = struck({ push: [0, 0, 1], high: .78, side: 0 }); assert.ok(back.now.y[2] > back.was.y[2] + .1, 'from behind it pitches forward')
})
test('harder blows show more and heavier bodies show less', () => {
  const lean = (p, kind) => { const { was, now } = struck({ push: [0, 0, -p], high: .78, side: 0 }, kind); return was.y[2] - now.y[2] }
  assert.ok(lean(.3) > .05 && lean(1) > lean(.3) * 1.3 && lean(2.4) > lean(1)); assert.ok(lean(1, 'prior') < lean(1, 'bearer') && lean(1, 'bearer') < lean(1))
})
test('a body knocked back steps to catch itself and comes to rest on its feet', () => {
  const s = stage(foe()); s.step(60); s.f.hit = { push: [0, 0, -1.5], high: .78, side: .3 }; s.f.vz = -7; const was = [s.bone(12).o, s.bone(13).o], up = [0, 0], air = [false, false]; let low = 9
  s.step(90, f => { move(f); for (const i of [0, 1]) { const y = s.bone(12 + i).o[1]; if (y > was[i][1] + .04 && !air[i]) { air[i] = true; up[i]++ } else if (y < was[i][1] + .02) air[i] = false } low = Math.min(low, s.bone(0).o[1]) })
  assert.ok(up[0] + up[1] >= 2, `${up} steps`); assert.ok(low > .5 * statures.pilgrim, 'it kept its feet')
  const mid = (s.bone(12).o[2] + s.bone(13).o[2]) / 2; assert.ok(Math.abs(mid - s.bone(0).o[2]) < .25, 'hips over the feet at the end')
})
for (const kind of ['pilgrim', 'warder', 'cantor', 'vastling']) test(`${kind}: thrown down it lies, gets up, and never jumps on the way`, () => {
  for (const yaw of [0, 1.6, 3.1, -1.6]) {
    const s = stage(foe(kind, { yaw })), r = createReactions(); s.step(60); const tall = s.bone(2).o[1]; let low = 9, worst = 0, at = 0, last = null, t = 0
    s.f.vx = -11; s.f.blow = [-11, 1.6, 0]; s.f.flung = .4; r.hit(s.f, { by: 'charge', dx: -1, dz: 0 }); r.floor(s.f); assert.equal(s.f.down, 1)
    s.step(260, f => { r.step(f, dt); move(f); t++; low = Math.min(low, s.bone(2).o[1]); const now = [0, 1, 2, 4, 6, 8, 10].flatMap(j => s.bone(j).o); if (last && t > 1) for (let i = 0; i < now.length; i++) { const d = Math.abs(now[i] - last[i]); if (d > worst) { worst = d; at = t + ' of bone word ' + i + ' down ' + s.f.down.toFixed(2) } } last = now })
    assert.equal(s.f.down, 0); assert.ok(low < tall * .45, `${kind} went down to ${low}`); assert.ok(Math.abs(s.bone(2).o[1] - tall) < .3, 'and stands again'); assert.ok(worst < .36, `${kind} at yaw ${yaw} jumps ${worst.toFixed(2)} m on frame ${at}`)
  }
})
test('a body thrown at a block of masonry keeps every limb on its own side, alive or dead', () => {
  for (const [half, turn] of [[2, 0], [.45, 0], [.45, .5]]) for (const dead of [false, true]) {
    const s = stage(foe('pilgrim', { yaw: 1.4 }), [], [[3, 0, half, 3, turn]]), r = createReactions(), deep = o => { const c = Math.cos(turn), n = Math.sin(turn), u = c * (o[0] - 3) - n * o[2], v = n * (o[0] - 3) + c * o[2]; return Math.min(half - Math.abs(u), 3 - Math.abs(v)) }; let worst = 0, past = 0
    s.step(60, f => { f.x = 1.2 - half }); s.f.vx = 15; s.f.flung = .5; if (dead) { s.f.out = true; s.f.fell = { fate: 'fall', blow: [12, 2, 0] } } else r.floor(s.f, 1)
    s.step(90, f => { if (dead) return; r.step(f, dt); move(f); if (deep([f.x, 0, f.z]) > -.38) { f.x = 3 - (half + .38) / Math.cos(turn); f.vx *= -.15 } }); for (let row = 0; row < s.many(); row++) for (const j of [0, 1, 2, 5, 6, 9, 10, 12, 13]) { const { o } = s.bone(j, row); worst = Math.max(worst, deep(o)); const c = Math.cos(turn), n = Math.sin(turn); if (c * (o[0] - 3) - n * o[2] > half && Math.abs(n * (o[0] - 3) + c * o[2]) < 3) past++ }
    assert.ok(s.many() > 0, 'it is still there to be seen'); assert.ok(worst < .06, `${worst.toFixed(2)} m into a block ${half} deep, turned ${turn}${dead ? ', dead' : ''}`); assert.equal(past, 0, 'through to the far side')
  }
})
test('a thrown body fetches up against a tomb instead of passing through it', () => {
  const s = stage(foe('pilgrim', { yaw: -1.57 }), [[2.6, 0, .1]]); s.step(40); Object.assign(s.f, { vx: 14, blow: [14, 2, 0], flung: .5, down: 1 }); let deep = 0
  s.step(90, f => { move(f); if (f.x > 1.25 && f.vx > 0) f.vx *= -.15; for (const j of [0, 1, 2]) { const [x, y, z] = s.bone(j).o; if (y < .9) deep = Math.max(deep, .95 - Math.hypot(x - 2.6, z)) } }); assert.ok(deep < .3, `${deep} m inside the stone`)
})
test('what is cut off is gone from the body and lies on the floor', () => {
  for (const [limb, upper, lower, end] of [[limbs.rightArm, 3, 4, 14], [limbs.leftArm, 5, 6, 15], [limbs.rightLeg, 7, 8, 12], [limbs.leftLeg, 9, 10, 13]]) {
    const s = stage(foe()); s.step(30); assert.equal(s.many(), 1); s.f.lost = limb; if (limb > 2) s.f.down = 1; s.step(); assert.equal(s.many(), 2)
    assert.deepEqual([lower, end].map(j => s.bone(j).plane[3]), [-1, -1]); assert.ok(s.bone(upper).plane[1] > .9 && s.bone(upper).plane[3] > 0, 'a stump')
    assert.deepEqual([lower, end].map(j => s.bone(j, 1).plane[3]), [1, 1]); assert.equal(s.bone(1, 1).plane[3], -1); s.step(120); assert.equal(s.many(), 2); assert.ok(s.bone(end, 1).o[1] < .4, 'the limb fell')
  }
  const s = stage(foe('pilgrim', { lost: 5 })); s.step(3); assert.equal(s.many(), 1, 'one that arrives maimed sheds nothing'); Object.assign(s.f, { out: true, fell: { fate: 'fall', blow: [0, 1, -3] } }); s.step(30); assert.equal(s.bone(4).plane[3], -1, 'and it does not grow back in death')
})
test('without a leg it crawls and still strikes', () => {
  const s = stage(foe('pilgrim', { lost: 12, fwd: .8 })); s.step(60, f => { f.z += .8 * dt }); assert.ok(s.bone(2).o[1] < 1 && s.bone(1).y[2] > .6, 'down on its front')
  let high = 0; s.step(66, (f, i) => { f.fwd = 0; f.act = 'claw'; f.u = Math.min(1, i / 60); high = Math.max(high, s.bone(14).o[1], s.bone(15).o[1]) }); assert.ok(high > .75, 'an arm drawn back over it'); assert.ok(Math.max(s.bone(14).o[2], s.bone(15).o[2]) > s.f.z + .6, 'then out in front')
})
test('nothing anybody can suffer produces a broken number', () => {
  const kin = createKin(code, 6, [[0, 3]]), r = createReactions({ seed: 3 }); let q = 9; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, foes = Array.from({ length: 24 }, (_, i) => foe(builds[i % 7], { x: rnd() * 10 - 5, z: rnd() * 10 - 5, seed: i }))
  for (let t = 0; t < 1500; t++) {
    for (const f of foes) {
      if (f.out) { if ((f.gone -= dt) < 0) Object.assign(f, foe(f.kind, { x: rnd() * 10 - 5, z: rnd() * 10 - 5, seed: rnd() * 99, out: false })); continue }
      f.act = acts[Math.floor(rnd() * .02 + (f.pick ??= rnd() * 11)) % 11]; f.u = (t / 50 + f.seed) % 2; f.fwd = Math.sin(t / 40 + f.seed) * 4; f.yaw += rnd() * .1; if (rnd() < .01) { f.pick = rnd() * 11; r.hit(f, { by: ['cut', 'shot', 'charge', 'thrown'][Math.floor(rnd() * 4)], clip: ['slash', 'whirl', 'cleave'][Math.floor(rnd() * 3)], dx: rnd() - .5, dz: rnd() - .5 }); f.hp -= .7 }
      if (rnd() < .003) r.startle(foes, f.x, f.z); r.step(f, dt); move(f); if (f.hp < 0) Object.assign(f, { out: true, gone: 1, fell: { fate: ['fall', 'part', 'burst', 'behead'][Math.floor(rnd() * 4)], blow: [3, 2, -3], plane: [.3, .9, .1, 1.1] } })
    }
    kin.step(rnd() < .02 ? .1 : dt, foes); if (t % 5 === 0) for (let b = 0; b < 7; b++) for (let i = kin.first(b) * ROW, e = i + kin.many(b) * ROW; i < e; i++) if (!Number.isFinite(kin.rows[i]) || Math.abs(kin.rows[i]) > 200) assert.fail(`${builds[b]} word ${i % ROW} is ${kin.rows[i]} at step ${t}`)
  }
})
// ---- The rules of it
test('light blows check a stride, heavy ones put a body down, and weight resists', () => {
  const r = createReactions(), ask = (kind, by, clip) => r.hit(foe(kind), { by, clip, dx: 0, dz: -1 })
  assert.equal(ask('pilgrim', 'shot'), 'flinch'); assert.equal(ask('pilgrim', 'cut', 'slash'), 'reel'); assert.equal(ask('pilgrim', 'cut', 'cleave'), 'floor'); assert.equal(ask('pilgrim', 'charge'), 'floor')
  assert.equal(ask('warder', 'cut', 'slash'), 'flinch'); assert.equal(ask('bearer', 'charge'), 'flinch'); assert.equal(ask('prior', 'cut', 'slash'), null); for (const kind of ['bearer', 'prior']) assert.equal(r.floor(foe(kind)), false)
  for (const b of Object.values(blows)) assert.ok(b.high > 0 && b.high <= 1 && b.force > 0); assert.deepEqual(Object.keys(footing).sort(), [...builds].sort())
})
test('the side struck follows from who is standing where', () => {
  const r = createReactions(), side = yaw => { const f = foe('pilgrim', { yaw }); r.hit(f, { by: 'cut', clip: 'slash', dx: 0, dz: 1 }); return f.hit.side }
  // Pushed toward +z: at yaw pi it faces the blade, at yaw 0 its back is turned.
  assert.ok(side(Math.PI) * side(0) < 0); const a = foe('pilgrim', { yaw: Math.PI }), b = foe('pilgrim', { yaw: Math.PI }); r.hit(a, { by: 'cut', clip: 'slash', dx: 0, dz: 1 }); r.hit(b, { by: 'cut', clip: 'return', dx: 0, dz: 1 }); assert.ok(a.hit.side * b.hit.side < 0 && a.hit.push[0] * b.hit.push[0] < 0)
})
test('a fast gun cannot hold anybody still', () => {
  const r = createReactions(), f = foe(); let held = 0; for (let t = 0; t < 600; t++) { if (t % 8 === 0) r.hit(f, { by: 'shot', dx: 0, dz: -1 }); if (r.step(f, dt)) held++ } assert.ok(held < 600 * .55, `held for ${held} of 600`)
})
test('the wounded limp, the maimed slow down, and a crawler does not last', () => {
  const r = createReactions({ rnd: () => .99 }), f = foe('pilgrim', { hp: 3 }); r.hit(f, { by: 'cut', clip: 'slash', dx: 0, dz: -1 }); assert.ok(Math.abs(f.limp) > .5 && !f.lost); assert.ok(pace(f) < .85)
  const g = foe(); assert.ok(r.sever(g, 4) && !r.sever(g, 4)); assert.ok(crawls(g) && g.down === 1 && pace(g) < .4); let end = 0; for (let t = 1; t < 900 && !end; t++) if (r.step(g, dt) === 'dead') end = t * dt; assert.ok(end > 5 && end < 9, `${end}`)
})
test('those near a bad death shrink from it once, but not brutes or a swing under way', () => {
  const r = createReactions(), near = foe('pilgrim', { x: 2 }), far = foe('pilgrim', { x: 9 }), big = foe('bearer', { x: -2 }), busy = foe('pilgrim', { z: 2, move: { wind: .6 }, t: .5 }), all = [near, far, big, busy]
  assert.equal(r.startle(all, 0, 0), 1); assert.ok(near.shy[0] > 0 && near.check > 0 && near.wait > .5 && near.vx > 0); assert.ok(busy.move && !busy.shy); near.shy = null; assert.equal(r.startle(all, 0, 0), 0, 'only once')
})
test('hit again on the way up it goes down again, and a grab hauls it upright', () => {
  const r = createReactions(), f = foe(); r.floor(f); for (let i = 0; i < 40; i++) r.step(f, dt); assert.ok(f.down > 0 && f.down < 1); r.hit(f, { by: 'cut', clip: 'slash', dx: 0, dz: -1 }); assert.equal(f.down, 1); r.grab(f); let t = 0; while (f.down > 0 && t++ < 60) r.step(f, dt); assert.ok(t < 16, `${t} frames`)
})
