// The enemy bodies: what Blood poses, steps and drops, read back as matrices.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { acts, builds, createHorde, createKin, foeCastings, statures } from '../horde.js'
import { createFoundry, openForge } from '../forge.js'
const read = path => readFileSync(new URL(path, import.meta.url)), code = new WebAssembly.Module(read('../../afterglow/studio/studio.wasm'))
const ROW = 336, BONES = 20, dt = 1 / 60, half = 60, beast = k => k === 'vastling'
const foe = (kind, more = {}) => ({ kind, x: 0, z: 0, yaw: 0, fwd: 0, side: 0, act: 'roam', u: 0, seed: 1, heat: .4, fresh: true, ...more })
const rowsOf = (kin, kind) => { const b = builds.indexOf(kind), at = kin.first(b); return Array.from({ length: kin.many(b) }, (_, i) => kin.rows.slice((at + i) * ROW, (at + i + 1) * ROW)) }
const point = (row, bone, p = [0, 0, 0]) => [0, 1, 2].map(r => { const q = bone * 16 + r * 4; return row[q] * p[0] + row[q + 1] * p[1] + row[q + 2] * p[2] + row[q + 3] })
const plane = (row, bone) => row.subarray(bone * 16 + 12, bone * 16 + 16), shown = (row, bone) => plane(row, bone)[3] > -.5 || Math.hypot(...plane(row, bone).subarray(0, 3)) > 0
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), joints = [4, 6, 14, 15, 8, 10, 12, 13, 2]
const drive = f => { f.x += (Math.sin(f.yaw) * f.fwd + Math.cos(f.yaw) * f.side) * dt; f.z += (Math.cos(f.yaw) * f.fwd - Math.sin(f.yaw) * f.side) * dt }
// Upper arm, forearm, thigh and shin: the joint at each end, and how long the bone is.
const limbs = kind => { const [a, b, c, d] = beast(kind) ? [.30, .285, .37, .35] : [.30, .275, .42, .405]; return [[3, 4, a], [4, 14, b], [5, 6, a], [6, 15, b], [7, 8, c], [8, 12, d], [9, 10, c], [10, 13, d]] }
const soundLimbs = (row, kind, label, slack = .004) => { for (const [from, to, long] of limbs(kind)) { const d = far(point(row, from), point(row, to)) / statures[kind]; assert.ok(d < long + slack, `${label}: bone ${from} to ${to} is ${d.toFixed(3)}, longer than ${long}`) } }

test('every build and act is finite, true and never longer than its bones', () => {
  for (const kind of builds) for (const act of acts) for (const bare of [false, true]) {
    const kin = createKin(code, half), f = foe(kind, { act, bare, seed: 3 })
    for (let u = 0; u <= 2; u += .02) {
      f.u = u; f.fwd = act === 'rush' && u > 1 ? 5 : 0; drive(f); kin.step(dt, [f]); const [row] = rowsOf(kin, kind), label = `${kind} ${act} at ${u.toFixed(2)}`
      assert.ok(row.every(Number.isFinite), label + ' is not finite')
      for (let b = 0; b < BONES; b++) { const q = b * 16, x = Math.hypot(row[q], row[q + 4], row[q + 8]) / statures[kind], y = Math.hypot(row[q + 1], row[q + 5], row[q + 9]) / statures[kind], skew = (row[q] * row[q + 1] + row[q + 4] * row[q + 5] + row[q + 8] * row[q + 9]) / statures[kind] ** 2
        assert.ok(Math.abs(x - 1) < .01 && Math.abs(y - 1) < .01 && Math.abs(skew) < .01, `${label}: bone ${b} is bent out of true`) }
      soundLimbs(row, kind, label); assert.ok([...kin.head(0), ...kin.hand(0)].every(Number.isFinite))
    }
  }
})
test('standing feet rest on the floor and hold their ground while they do', () => {
  for (const kind of builds) for (let seed = 0; seed < 8; seed++) {
    const kin = createKin(code, half), f = foe(kind, { seed }); let was
    for (let i = 0; i < 150; i++) {
      kin.step(dt, [f]); const [row] = rowsOf(kin, kind), s = statures[kind], feet = beast(kind) ? [[12, .22], [13, .22], [14, .225], [15, .225]] : [[12, .075], [13, .075]]
      const at = feet.map(([b, up]) => point(row, b, beast(kind) ? [0, -up, 0] : [0, 0, 0]).map((v, k) => k === 1 && !beast(kind) ? v / s - up : v / s))
      at.forEach((p, k) => assert.ok(Math.abs(p[1]) < .03, `${kind} ${seed}: foot ${k} is ${(p[1] * s * 100).toFixed(1)} cm off the floor`))
      if (was && i > 60) at.forEach((p, k) => assert.ok(far(p, was[k]) < .004, `${kind} ${seed}: a standing foot slides`)); was = at
    }
  }
})
test('a walking foot does not skate while it carries the body', () => {
  for (const [kind, speed] of [['pilgrim', 1.4], ['pilgrim', 3], ['warder', 1.4], ['cantor', 1.6], ['bearer', 1.8], ['prior', 2.2], ['wick', 4.6], ['vastling', 1.6], ['vastling', 6.4]]) {
    const kin = createKin(code, half), f = foe(kind, { fwd: speed, z: -20 }), s = statures[kind], long = beast(kind) ? .22 : .075; let was, slid = 0, stood = 0
    for (let i = 0; i < 240; i++) {
      drive(f); kin.step(dt, [f]); const [row] = rowsOf(kin, kind), now = [12, 13].map(b => { const p = point(row, b, beast(kind) ? [0, -long, 0] : [0, 0, 0]); return [p[0], p[1] - (beast(kind) ? 0 : long * s), p[2]] })
      if (was && i > 60) now.forEach((p, k) => { if (Math.abs(p[1]) < .008 * s && Math.abs(was[k][1]) < .008 * s) { stood++; slid += Math.hypot(p[0] - was[k][0], p[2] - was[k][2]) } }); was = now
    }
    assert.ok(stood > 20, `${kind} hardly touches the floor`); assert.ok(slid / stood / dt < speed * .12, `${kind} at ${speed} m/s skates at ${(slid / stood / dt).toFixed(2)} m/s`)
  }
})
test('changing act, speed or heading never makes a body jump', () => {
  for (const kind of builds) for (const act of acts) {
    const kin = createKin(code, half), f = foe(kind, { seed: 2 }); let was, clock = 0
    for (let i = 0; i < 180; i++) {
      clock += dt
      // Walk, break into the act half way through another, then drop it early.
      f.fwd = i < 40 ? 2 : 0; if (i === 40) { f.act = act === 'claw' ? 'sweep' : 'claw'; f.u = 0 } if (i === 62) { f.act = act; f.u = 0 } if (i === 110) { f.act = 'roam'; f.u = 0 } if (f.act !== 'roam') f.u = Math.min(2, f.u + dt / .8); if (i === 130) f.yaw = 2
      drive(f); kin.step(dt, [f]); const [row] = rowsOf(kin, kind), now = joints.map(b => point(row, b).map((v, k) => (v - [f.x, 0, f.z][k]) / statures[kind]))
      // A blow is allowed to be a blur while it lands. Everything else has to flow.
      const most = f.act !== 'roam' && f.u > .84 && f.u < 1.12 ? .78 : .42; if (was) now.forEach((p, k) => assert.ok(far(p, was[k]) < most, `${kind} ${act}: joint ${joints[k]} jumps ${far(p, was[k]).toFixed(2)} on frame ${i}`)); was = now
    }
  }
})
test('the blow lands when the rules say it does', () => {
  // How far ahead of the chest the striking end is, at the top of the wind-up and at u = 1.
  const reach = (kind, act, bone, tip) => { const kin = createKin(code, half), f = foe(kind, { act, seed: 1 }), out = {}; for (let u = 0; u < 1.001; u += dt / .8) { f.u = u; kin.step(dt, [f]); const [row] = rowsOf(kin, kind); out[u < .8 ? 'back' : 'hit'] = point(row, bone, tip) } return out }
  const maul = reach('bearer', 'slam', 11, [0, .74, 0]); assert.ok(maul.back[1] > 2.2 && maul.hit[1] < .75 && maul.hit[2] > 1, `the bell goes from ${maul.back} to ${maul.hit}`)
  const blade = reach('prior', 'sweep', 11, [0, 1.4, 0]); assert.ok(blade.back[2] < 0 && blade.hit[2] > 2, `the blade goes from ${blade.back} to ${blade.hit}`)
  const slab = reach('warder', 'bash', 11, [0, 0, .1]); assert.ok(slab.hit[2] > slab.back[2] + .3)
  const hook = reach('vastling', 'claw', 14, [0, -.2, 0]), other = reach('vastling', 'claw', 15, [0, -.2, 0]); assert.ok(Math.max(hook.back[1], other.back[1]) > 1.2 && Math.max(hook.hit[2], other.hit[2]) > .8)
})
test('both of the great ones keep two hands on the haft through a slam', () => {
  for (const kind of ['bearer', 'prior']) for (const act of ['slam', ...(kind === 'prior' ? ['sweep'] : [])]) { const kin = createKin(code, half), f = foe(kind, { act })
    for (let u = 0; u < 1.3; u += dt / 1.1) { f.u = u; kin.step(dt, [f]); if (u < .55) continue; const [row] = rowsOf(kin, kind), hand = point(row, 15, [0, -.09, .036]), a = point(row, 11), b = point(row, 11, [0, 1, 0]), along = b.map((v, i) => (v - a[i]) / statures[kind]), t = hand.reduce((s, v, i) => s + (v - a[i]) * along[i], 0), off = far(hand, a.map((v, i) => v + along[i] * t)) / statures[kind]
      assert.ok(off < .13, `${kind} ${act}: the other hand is ${(off * statures[kind] * 100).toFixed(0)} cm off the haft at ${u.toFixed(2)}`) } }
})
test('a head follows the player before the hips do', () => {
  const faces = (row, bone) => Math.atan2(row[bone * 16 + 2], row[bone * 16 + 10])
  for (const kind of builds) { const kin = createKin(code, half), f = foe(kind); for (let i = 0; i < 40; i++) kin.step(dt, [f]); f.yaw = 1.2; for (let i = 0; i < 9; i++) kin.step(dt, [f]); const [row] = rowsOf(kin, kind), from = faces(row, beast(kind) ? 0 : 0); let head = faces(row, 2)
    if (!beast(kind)) assert.ok(head > from + .15, `${kind}: head ${head.toFixed(2)} hips ${from.toFixed(2)}`); for (let i = 0; i < 150; i++) kin.step(dt, [f]); head = faces(rowsOf(kin, kind)[0], 2); assert.ok(Math.abs(head - 1.2) < .45, `${kind} ends up looking ${head.toFixed(2)}`) }
})
test('a shove is answered with steps', () => {
  for (const kind of builds) { const kin = createKin(code, half), f = foe(kind); for (let i = 0; i < 60; i++) kin.step(dt, [f]); let lifted = 0
    for (let i = 0; i < 40; i++) { f.z -= 4 * statures[kind] * dt * Math.max(0, 1 - i / 24); if (!i) f.blow = [0, 1, -6]; kin.step(dt, [f]); const [row] = rowsOf(kin, kind); lifted = Math.max(lifted, ...[12, 13].map(b => point(row, b, beast(kind) ? [0, -.22, 0] : [0, -.075, 0])[1])); soundLimbs(row, kind, kind + ' shoved') }
    assert.ok(lifted > .03 * statures[kind], `${kind} slides back without lifting a foot`); assert.deepEqual(f.blow, [0, 0, 0]) }
})
test('pilgrims do not all move alike', () => {
  const kin = createKin(code, half), foes = Array.from({ length: 12 }, (_, i) => foe('pilgrim', { seed: i, x: i * 2, fwd: 3 })); for (let i = 0; i < 120; i++) { foes.forEach(drive); kin.step(dt, foes) }
  const shape = rowsOf(kin, 'pilgrim').map((r, i) => [point(r, 2)[1], ...[14, 15].flatMap(b => { const p = point(r, b); return [p[1], p[2] - foes[i].z] })]); let close = 0
  for (let a = 0; a < 12; a++) for (let b = 0; b < a; b++) if (Math.hypot(...shape[a].map((v, k) => v - shape[b][k])) < .12) close++
  assert.ok(close < 6, `${close} pairs of 66 look the same`)
})
const fell = (kin, kind, fate, more = {}, seed = 1) => { const f = foe(kind, { seed, fwd: 1.5 }); for (let i = 0; i < 30; i++) kin.step(dt, [f]); f.out = true; f.fell = { fate, blow: [1.5, 1, -3], plane: [0, 1, 0, .8], ...more }; kin.step(dt, [f]); assert.equal(f.fell, null); return f }
test('a cut puts each half on its own side of the plane', () => {
  for (const kind of builds) for (const [n, h] of [[[0, 1, 0], 1], [[.96, .28, 0], 1], [[.3, .9, .316], 1.1]]) {
    const kin = createKin(code, half), high = h * (beast(kind) ? .6 : statures[kind] / 1.16), f = fell(kin, kind, 'part', { plane: [...n, high] }), rows = rowsOf(kin, kind); assert.equal(rows.length, 2, `${kind} makes ${rows.length} halves`)
    let seen = [0, 0]
    rows.forEach((row, k) => { for (let b = 0; b < BONES; b++) if (shown(row, b)) seen[k]++; else {
      // What one half drops the other must keep, at least in part.
      if (!(b === 19 && !beast(kind))) assert.ok(shown(rows[1 - k], b), `${kind}: bone ${b} vanished from both halves`) }
      const way = k ? -1 : 1; for (let b = 0; b < BONES; b++) { const p = plane(row, b); if (Math.hypot(p[0], p[1], p[2]) < .1) continue
        // The stored plane, tried at points of the bone, agrees with the cut in the world.
        for (const at of [[0, 0, 0], [.1, -.2, .1], [-.1, .2, 0]]) { const w = point(row, b, at), world = (n[0] * (w[0] - f.x) + n[1] * (w[1] - high) + n[2] * (w[2] - f.z)) * way, local = p[0] * at[0] + p[1] * at[1] + p[2] * at[2] + p[3]; assert.ok(Math.abs(world - local) < .22, `${kind} bone ${b}: ${world.toFixed(2)} and ${local.toFixed(2)}`) } } })
    assert.ok(seen[0] > 3 && seen[1] > 3, `${kind}: ${seen}`)
  }
})
test('ragdolls fall, keep their limbs and come to rest on the floor', () => {
  for (const kind of builds) for (const fate of ['fall', 'part', 'burst', 'behead']) for (const seed of [1, 2, 3]) {
    const kin = createKin(code, half); fell(kin, kind, fate, {}, seed); const s = statures[kind]; let was
    for (let i = 0; i < 300; i++) { kin.step(dt, []); const rows = rowsOf(kin, kind); rows.forEach((row, k) => {
      const label = `${kind} ${fate} ${seed}, half ${k}, ${(i * dt).toFixed(2)} s`; assert.ok(row.every(Number.isFinite), label)
      for (let b = 0; b < 11; b++) if (shown(row, b)) assert.ok(point(row, b)[1] > -.04 * s, `${label}: bone ${b} is ${point(row, b)[1].toFixed(2)} below the floor`)
      if (i > 5) for (const [from, to, long] of limbs(kind)) if (shown(row, from) && shown(row, to)) { const d = far(point(row, from), point(row, to)) / s; assert.ok(d < long * 1.16, `${label}: bone ${from} stretches to ${d.toFixed(2)}`) } })
      if (i === 299) rows.forEach((row, k) => { for (let b = 0; b < 11; b++) if (shown(row, b)) { assert.ok(point(row, b)[1] < .75 * s, `${kind} ${fate} ${seed}: bone ${b} of half ${k} hangs at ${point(row, b)[1].toFixed(2)}`); assert.ok(far(point(row, b), was[k][b]) < .002, `${kind} ${fate} ${seed}: bone ${b} still moves ${far(point(row, b), was[k][b]).toFixed(4)}`) } })
      was = rows.map(row => Array.from({ length: BONES }, (_, b) => point(row, b))) }
  }
})
test('bodies thrown at each other strike and do not pass through', () => {
  for (const [kind, speed] of [['pilgrim', 4], ['pilgrim', 7], ['bearer', 6]]) {
    const kin = createKin(code, half), s = statures[kind], pair = [-1.2, 1.2].map((x, i) => foe(kind, { x: x * s, seed: i + 1 })); for (let i = 0; i < 20; i++) kin.step(dt, pair)
    pair.forEach((f, i) => { f.out = true; f.fell = { fate: 'fall', blow: [i ? -speed : speed, 1.5, 0], plane: [0, 1, 0, .8] } }); let near = 9
    for (let i = 0; i < 60; i++) { kin.step(dt, i ? [] : pair); const [a, b] = rowsOf(kin, kind).map(row => point(row, 1)); near = Math.min(near, far(a, b)); if (i < 40) assert.ok(a[0] < b[0] + .15 * s, `${kind} at ${speed} went through on frame ${i}`) }
    assert.ok(near > .26 * s, `${kind} at ${speed}: chests come within ${near.toFixed(2)} m`)
  }
})
test('a belly folds and a knee goes down', () => {
  const struck = high => { const kin = createKin(code, half), f = foe('pilgrim'); for (let i = 0; i < 40; i++) kin.step(dt, [f]); f.hit = { push: [0, 0, -1.6], high, side: .5 }; for (let i = 0; i < 18; i++) kin.step(dt, [f]); const [row] = rowsOf(kin, 'pilgrim'), at = b => point(row, b); return { head: at(2)[1], hips: at(0)[1], heels: Math.abs(at(12)[2] - at(13)[2]) } }
  const belly = struck(.5), knee = struck(.26); assert.ok(belly.head < belly.hips + .30, `the head stays ${(belly.head - belly.hips).toFixed(2)} above the hips`); assert.ok(knee.hips < belly.hips - .12, `hips ${knee.hips.toFixed(2)} and ${belly.hips.toFixed(2)}`); assert.ok(knee.heels > belly.heels + .1, `heels ${knee.heels.toFixed(2)} and ${belly.heels.toFixed(2)} apart`)
})
test('dolls cool, sink away and make room for new ones', () => {
  const kin = createKin(code, half); for (let i = 0; i < 40; i++) fell(kin, 'pilgrim', 'part', {}, i); assert.equal(kin.many(0), 32, 'the pool holds 32')
  for (let i = 0; i < 60 * 9.5; i++) kin.step(dt, []); assert.equal(kin.many(0), 0, 'the dead go back into the paving'); fell(kin, 'pilgrim', 'fall'); assert.equal(kin.many(0), 1)
  kin.clear(); kin.step(dt, []); assert.equal(kin.many(0), 0); assert.throws(() => kin.step(dt, Array.from({ length: 25 }, () => foe('wick'))), /Too many/)
})
test('a full floor steps in well under a millisecond', () => {
  const kin = createKin(code, half), foes = Array.from({ length: 24 }, (_, i) => foe(builds[i % 7], { x: i * 2 - 24, seed: i, fwd: 3 })), spent = []
  for (let n = 0; n < 6; n++) { const dying = Array.from({ length: 24 }, (_, i) => ({ ...foe(builds[i % 7], { x: i, seed: i }), out: true, fell: { fate: 'part', blow: [1, 2, 1], plane: [0, 1, 0, 1] } })); kin.step(dt, dying)
    foes.forEach(f => { f.fresh = true }); for (let i = 0; i < 40; i++) { foes.forEach(drive); const t = performance.now(); kin.step(dt, foes); spent.push(performance.now() - t) } assert.equal(builds.reduce((s, _, b) => s + kin.many(b), 0), 56) }
  spent.sort((a, b) => a - b); const mid = spent[spent.length >> 1]; assert.ok(mid < .8, `${mid.toFixed(3)} ms`)
})
test('the sculptures are cast quickly, within budget, and stand on their soles', async () => {
  const cast = await openForge(await WebAssembly.compile(read('../forge/forge.wasm'))), foundry = createFoundry(cast), t = process.cpuUsage(); await foundry.prepare(foeCastings()); const { user, system } = process.cpuUsage(t), spent = (user + system) / 1000 // processor time: other tests share the machine
  const horde = createHorde(code, foundry, { half }), budget = { pilgrim: 36500, wick: 26000, warder: 29000, cantor: 32000, bearer: 50000, prior: 65000, vastling: 25000 } // the pilgrim's holds three heads, of which each body shows one
  assert.ok(spent < 2500, `casting took ${spent.toFixed(0)} ms on one core`)
  for (const [b, kind] of builds.entries()) { const g = horde.bodies[b].mesh.geometry, tris = g.index.count / 3; assert.ok(tris > 8000 && tris < budget[kind], `${kind} has ${tris} triangles`)
    horde.kin.clear(); const f = [foe(kind)]; for (let i = 0; i < 40; i++) horde.step(dt, f); const [row] = rowsOf(horde.kin, kind), p = g.attributes.position.array, m = g.attributes.made.array; let low = 9
    for (let i = 0; i < p.length / 3; i++) { const bone = m[i * 4]; if (bone === 12 || bone === 13) { const q = bone * 16 + 4; low = Math.min(low, row[q] * p[i * 3] + row[q + 1] * p[i * 3 + 1] + row[q + 2] * p[i * 3 + 2] + row[q + 3]) } }
    assert.ok(Math.abs(low) < .06, `${kind}'s soles are at ${low.toFixed(3)}`) }
  horde.dispose()
})

test('bodies are shared out by distance, thin out as they go, and stay themselves', async () => {
  const foundry = createFoundry(await openForge(await WebAssembly.compile(read('../forge/forge.wasm')))); await foundry.prepare(foeCastings())
  const horde = createHorde(code, foundry, { half: 40 }), camera = new T.PerspectiveCamera(50, 1.5, .1, 200); let frame = 0
  const look = () => { camera.updateMatrixWorld(); horde.bodies[0].levels[0].mesh.onBeforeRender({ info: { render: { frame: ++frame } } }, null, camera) }
  for (const { levels } of horde.bodies) { const n = levels.map(l => l.mesh.geometry.index.count / 3); assert.ok(n[1] < n[0] * .65 && n[2] < n[1] * .65 && n[3] === n[2], `levels hold ${n}`) }
  const foes = [-3, -5, -11, -22, 30].map((z, i) => foe('pilgrim', { x: 0, z, seed: i * 3.1 + 1 })); camera.position.set(0, 1.5, 0); horde.step(dt, foes); look()
  const { levels } = horde.bodies[builds.indexOf('pilgrim')], counts = () => levels.map(l => l.mesh.geometry.instanceCount)
  assert.deepEqual(counts(), [2, 1, 1, 5], 'near, middle, far, and a shadow for each, even behind the camera')
  // Walking away from it, a body is always drawn, and only twice while it changes over.
  for (let z = -3; z > -30; z -= .1) { horde.kin.clear(); horde.step(dt, [foe('pilgrim', { x: 0, z })]); look(); const [a, b, c] = counts(); assert.ok(a + b + c >= 1 && a + b + c <= 2, `${a + b + c} drawn at ${z.toFixed(1)}`) }
  // Each keeps the seed that chose its head and tears, whatever row it moves to.
  horde.kin.clear(); horde.step(dt, foes); const seed = () => rowsOf(horde.kin, 'pilgrim').map(r => r[324]), before = seed(); assert.equal(new Set(before).size, foes.length); horde.step(dt, foes); assert.deepEqual(seed(), before)
  horde.dispose()
})
