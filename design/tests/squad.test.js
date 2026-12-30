import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSquad, gaits } from '../squad.js'
import { maps } from '../../afterglow/maps.js'
import { measure, minster, scenes, simulate } from '../../tools/squad.mjs'
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url))), hyp = Math.hypot, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), of = (kind, n) => Array(n).fill(kind)
const body = (kind, x, z, more = {}) => ({ kind, out: false, x, z, yaw: Math.atan2(-x, -z), mx: 0, mz: 0, act: 'roam', rise: 0, wait: 0, ...more }), player = { x: 0, z: 0, vx: 0, vz: 0, aim: 0, health: 1, room: .62 }
// The plainest possible world: bodies go exactly where they are told.
const run = (squad, foes, seconds, who = player, see) => { for (let i = 0; i < seconds * 60; i++) { const out = squad.step(1 / 60, { player: typeof who === 'function' ? who(i / 60) : who, foes, bolts: [], zones: [] }); foes.forEach((f, k) => { const a = out[k]; if (f.out) return; f.mx = a.vx; f.mz = a.vz; f.yaw = a.face; f.x += f.mx / 60; f.z += f.mz / 60 }); see?.(i / 60, out) } }
for (const name of Object.keys(scenes)) test(`${name}: nobody jams, jitters, overlaps, walks on the spot or strikes unannounced`, () => {
  const m = measure(scenes[name]); assert.ok(m.spot < .06, `on the spot ${m.spot.toFixed(2)} s`); assert.ok(m.shove < .06, `pushed about ${m.shove.toFixed(2)} s`); assert.ok(m.over < .1, `inside each other ${m.over.toFixed(2)} s`)
  assert.ok(m.jerk < .01, `jitter ${m.jerk.toFixed(3)}`); assert.ok(m.crab < .05, `running sideways ${m.crab.toFixed(3)}`); assert.ok(m.unseen < .02, `unannounced ${m.unseen.toFixed(2)} s`); assert.ok(m.burnt < .4, `in the fire ${m.burnt.toFixed(2)} s`)
})
test('every body finds its way round blocks and tombs from anywhere in the hall', () => {
  for (const map of [maps.necropolis, minster]) for (const kind of ['pilgrim', 'bearer', 'wick', 'vastling']) { const squad = createSquad({ code, map }), [half, near, end] = map.hall
    for (let x = 1 - half; x < half; x += 4) for (let z = near + 1; z < end; z += 6) { if (!squad.free(x, z, gaits[kind].room + .2) || hyp(x, z) < 5) continue; squad.reset(); const f = body(kind, x, z); let near = 99; run(squad, [f], (hyp(x, z) * 1.5 + 6) / gaits[kind].run + 1.5, player, () => { near = Math.min(near, hyp(f.x, f.z)) }); assert.ok(near < 7.2, `${kind} from ${x}, ${z} got no nearer than ${near.toFixed(1)}`) } }
})
test('the side ways in cost more in front of the gun and come round behind', () => {
  const squad = createSquad({ code, map: minster }); run(squad, [body('pilgrim', 0, -9)], 2); const at = (x, z, k) => squad.distance(x, z, k)
  assert.ok(at(0, -4, 4) > at(0, 4, 4) * 2, 'the back way is not cheaper from behind'); assert.ok(at(-4, 0, 2) < at(4, 0, 2), 'left'); assert.ok(at(4, 0, 3) < at(-4, 0, 3), 'right'); assert.ok(Math.abs(at(0, -4, 1) - 4) < 2.5, `straight ${at(0, -4, 1)}`)
})
test('the danger map holds the gun line, but not through stone', () => {
  const squad = createSquad({ code, map: minster }), foes = [body('pilgrim', 12, 12)]; const aim = Math.atan2(9.4, 13) ; for (let i = 0; i < 10; i++) squad.step(1 / 60, { player: { ...player, aim: -aim, firing: true }, foes, bolts: [], zones: [{ x: -4, z: 0, r: 1, k: 1 }] })
  assert.ok(squad.danger(9.4 * .5, -13 * .5)[1] > .5, 'on the line'); assert.ok(squad.danger(9.4 * 1.5, -13 * 1.5)[1] < .1, 'behind the kiln'); assert.ok(squad.danger(-4, 0)[0] > .9 && squad.danger(4, 0)[0] === 0)
})
test('a pincer holds the front and strikes from both sides at once', () => {
  let sides = null; simulate(scenes.pincer, (t, s, foes, advice, squad) => { if (sides || !squad.state.events.some(e => e.type === 'push')) return; sides = foes.map((f, i) => [advice[i].role, wrap(Math.atan2(f.x, f.z) - s.aim - Math.PI)]) }); const flank = sides.filter(([r]) => r === 'flank').map(([, a]) => a)
  assert.ok(sides.some(([r]) => r === 'hold')); assert.ok(flank.filter(a => a > .9).length >= 2 && flank.filter(a => a < -.9).length >= 2, flank.map(a => a.toFixed(1)).join(' '))
})
test('shields walk in front of the singers', () => {
  let n = 0, ok = 0; simulate(scenes.screen, (t, s, foes, advice) => { if (t < 2 || t > 6) return; const mean = k => { const l = foes.filter(f => f.kind === k).map(f => hyp(f.x - s.x, f.z - s.z)); return l.reduce((a, b) => a + b, 0) / l.length }; n++; if (mean('warder') + 2 < mean('cantor')) ok++ }, false); assert.ok(ok > n * .9, `${ok} of ${n}`)
})
test('a stampede runs right through and out the far side', () => {
  const past = new Set(), front = new Set(); simulate(scenes.stampede, (t, s, foes) => foes.forEach((f, i) => { if (f.z < -4) front.add(i); if (front.has(i) && f.z > 1.5) past.add(i) }), false); assert.ok(past.size >= 7, `${past.size} of 12`)
})
test('when a brute falls the rest give ground, then come back', () => {
  const far = []; simulate({ ...scenes.rout, time: 9 }, (t, s, foes) => far.push([t, foes.filter(f => !f.out && f.kind === 'pilgrim').reduce((a, f) => a + hyp(f.x - s.x, f.z - s.z), 0) / 9]), false); const at = t => far.find(([u]) => u >= t)[1], widest = Math.max(...far.filter(([t]) => t > 4 && t < 6.5).map(([, d]) => d))
  assert.ok(widest > at(3.9) + 2.5, `${at(3.9).toFixed(1)} to ${widest.toFixed(1)} m`); assert.ok(at(8.9) < widest - 2, 'never came back')
})
test('the pack breaks off the gun line, keeps moving and never strafes at speed', () => {
  const squad = createSquad({ code, map: minster }), foes = [-1, 0, 1].map(i => body('vastling', i * 1.5, -8 - Math.abs(i))); let scattered = 0, moving = 0, side = 0, n = 0, turned = 0
  run(squad, foes, 8, { ...player, firing: true }, (t, out) => { scattered += squad.state.events.splice(0).filter(e => e.type === 'scatter').length; foes.forEach((f, i) => { const v = hyp(f.mx, f.mz); n++; if (v > 1.5) moving++; if (v > 3) side = Math.max(side, Math.abs(f.mx * Math.cos(f.yaw) - f.mz * Math.sin(f.yaw)) / v); turned = Math.max(turned, Math.abs(out[i].turn)) }) })
  assert.ok(scattered >= 2, `${scattered} scattered`); assert.ok(moving > n * .85, `moving ${(moving / n).toFixed(2)}`); assert.ok(side < .35, `sideways ${side.toFixed(2)}`); assert.ok(turned > 1 && turned <= gaits.vastling.turn + .01)
})
test('a singer backs away facing you', () => {
  const squad = createSquad({ code, map: minster }), f = body('cantor', 0, -5); let back = 0, facing = 0, n = 0; run(squad, [f], 3, t => ({ ...player, z: -Math.min(2.4, t * .8), vz: t < 3 ? -.8 : 0 }), () => { const v = hyp(f.mx, f.mz); if (v < .4) return; n++; const fwd = f.mx * Math.sin(f.yaw) + f.mz * Math.cos(f.yaw); if (fwd < -.2) back++; if (Math.abs(wrap(f.yaw - Math.atan2(-f.x, -f.z))) < 1) facing++ })
  assert.ok(back > 20 && facing > n * .5, `${back} back, ${facing} facing, of ${n}`)
})
test('nobody turns or gathers speed faster than the build allows', () => {
  for (const kind of Object.keys(gaits)) { const g = gaits[kind], squad = createSquad({ code, map: minster }), foes = [body(kind, 3, -9), body('pilgrim', -3, -9)], was = {}; let q = 0
    run(squad, foes, 6, t => ({ ...player, x: Math.sin(t) * 2, aim: t }), () => { const f = foes[0], fwd = f.mx * Math.sin(f.yaw) + f.mz * Math.cos(f.yaw); if (q++) { assert.ok(Math.abs(wrap(f.yaw - was.yaw)) * 60 < g.turn + .05, `${kind} spins`); assert.ok(fwd - was.fwd < g.acc / 60 + .12, `${kind} leaps ${((fwd - was.fwd) * 60).toFixed(0)}`) } was.yaw = f.yaw; was.fwd = fwd }) }
})
test('whoever comes from behind is announced before it may strike', () => {
  const squad = createSquad({ code, map: minster }), f = body('pilgrim', 1, 8); let told = -1, howled = false, first = -1, side = 0; run(squad, [f], 5, player, (t, out) => { if (squad.state.events.splice(0).some(e => e.type === 'howl' && e.behind)) howled = true; if (told < 0 && squad.state.threats.length) { told = t; side = squad.state.threats[0].turn } if (first < 0 && out[0].wantsToAttack) first = t })
  assert.ok(howled && told >= 0 && first > told + .4, `told ${told}, strikes ${first}`); assert.ok(side > 1.5, 'it is behind and to the right')
})
test('a blow begun out of sight is heard at once and stays marked until it lands', () => {
  const squad = createSquad({ code, map: minster }), f = body('pilgrim', 0, -3), who = t => ({ ...player, aim: t < .5 ? 0 : Math.PI }); let heard = -1, marked = 0, frames = 0
  // It was in view a moment ago, so it may strike the instant you turn your back.
  run(squad, [f], .5, who); squad.state.events.length = 0; Object.assign(f, { act: 'pounce', mx: 0, mz: 0 }); const from = .5
  run(squad, [f], .8, t => ({ ...player, aim: Math.PI }), t => { frames++; if (heard < 0 && squad.state.events.some(e => e.type === 'howl' && e.behind)) heard = t; if (squad.state.threats[0]?.k === 1) marked++ }); assert.ok(heard >= 0 && heard < .05, `heard at ${heard} s after ${from}`); assert.ok(marked > frames * .95, `marked ${marked} of ${frames}`)
})
test('nobody strikes from behind unheard, however many come at once', () => {
  const squad = createSquad({ code, map: minster, seed: 11 }), foes = [[-6, 5], [-3, 8], [0, 7], [3, 8], [6, 5], [7, 1]].map(([x, z]) => body('pilgrim', x, z)), cried = foes.map(() => -9); let sooner = 0
  run(squad, foes, 6, player, (t, out) => { for (const e of squad.state.events.splice(0)) if (e.behind) foes.forEach((f, i) => { if (Math.abs(wrap(Math.atan2(f.x, f.z) - Math.atan2(e.x, e.z))) < .55) cried[i] = t }); foes.forEach((f, i) => { if (Math.abs(wrap(Math.atan2(f.x, f.z) - Math.PI)) > 1 && squad.minds[i].seen <= 0 && out[i].wantsToAttack && cried[i] < 0) sooner++ }) }); assert.equal(sooner, 0)
})
test('with your back to a corner they come in rows, not in a heap', () => {
  let touching = 0, n = 0; simulate({ ...scenes.corner, who: of('pilgrim', 10), play: 'ring', time: 11 }, (t, s, foes, advice, squad) => { if (squad.state.play !== 'ring') squad.plan('ring'); if (t < 6) return; n++; touching += foes.filter(f => hyp(f.x - s.x, f.z - s.z) < 2.3).length }, false); assert.ok(n > 30, `${n} frames in the ring`); assert.ok(touching / n < 4.5, `${(touching / n).toFixed(1)} against you`)
})
test('shields plant themselves in front of you while the rest circle', () => {
  const squad = createSquad({ code, map: minster }), foes = [body('warder', 7, 5), body('warder', -7, 5), ...[-2, 0, 2].map(x => body('pilgrim', x, -9))]; run(squad, foes, 7, player, () => { if (squad.state.play !== 'ring') squad.plan('ring') }); for (const f of foes.slice(0, 2)) assert.ok(Math.abs(wrap(Math.atan2(f.x, f.z) - Math.PI)) < .9, `warder at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`)
})
test('somebody keeps at you while the others draw up to charge', () => {
  let n = 0, kept = 0; simulate({ ...scenes.stampede, time: 3 }, (t, s, foes, advice, squad) => { if (squad.state.play !== 'stampede' || squad.state.phase > 1) return; n++; if (advice.some(a => a.role === 'inner' && (a.wantsToAttack || a.left < 4))) kept++ }, false); assert.ok(n > 60 && kept > n * .5, `${kept} of ${n}`)
})
test('a lame body lags, and a fallen one is left to lie', () => {
  const gone = able => { const squad = createSquad({ code, map: minster, able }), f = body('pilgrim', 0, -14); run(squad, [f], 2); return f.z + 14 }, whole = gone(undefined), lame = gone(() => .3); assert.ok(lame < whole * .5, `${lame.toFixed(1)} against ${whole.toFixed(1)} m`)
  const squad = createSquad({ code, map: minster }), down = body('pilgrim', 0, -4, { down: 1 }); run(squad, [down], 1, player, (t, out) => assert.ok(!out[0].vx && !out[0].vz && !out[0].wantsToAttack))
})
test('a fallen wall opens the way and new stone shuts it', () => {
  const wall = [0, -8, 15, .5, 0], squad = createSquad({ code, map: { hall: [15, -27, 22], stones: [], walls: [wall] } }), f = body('pilgrim', 0, -14); run(squad, [f], 5); assert.ok(f.z < -8, 'walked through it'); squad.lay({ stones: [], walls: [] }); run(squad, [f], 5); assert.ok(f.z > -5, `still at ${f.z.toFixed(1)}`)
})
test('the same seed plays the same way, and a reset starts afresh', () => {
  const path = squad => { const foes = [...of('pilgrim', 5), ...of('vastling', 3)].map((k, i) => body(k, i * 1.3 - 4, -9)); run(squad, foes, 4); return foes.map(f => [f.x, f.z]) }, a = createSquad({ code, map: minster, seed: 4 }), b = createSquad({ code, map: minster, seed: 4 }); assert.deepEqual(path(a), path(b)); b.reset(); assert.ok(path(b).flat().every(Number.isFinite))
})
test('a whole horde thinks well inside a frame', () => {
  // Best of three: other work on the machine can only make it look slower.
  let best = 9; for (let i = 0; i < 3; i++) best = Math.min(best, measure({ ...scenes.minster, time: 5 }).mid); assert.ok(best < .3, `${best.toFixed(3)} ms`)
})
