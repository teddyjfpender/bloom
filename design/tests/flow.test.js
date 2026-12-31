import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Euler, Object3D, Vector3 } from 'three'
import { castings, createWarden } from '../warden.js'
import { createClash } from '../clash.js'
import { createEdge, createFlow, createStride } from '../flow.js'
import { createFoundry, openForge } from '../forge.js'
import { clips, createWardenMotion } from '../motion.js'
import { resolve } from '../schema.js'
import { crossfade, mark, perform } from '../../tools/flow.mjs'

const here = import.meta.url, file = JSON.parse(readFileSync(new URL('../vigil.json', here))), names = ['warden', 'vesper', 'stoker', 'sexton'].filter(n => file.classes?.[n])
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', here))), sample = await createWardenMotion(code), flow = createFlow(code)
// Older builds of the clips lack some moves: use the nearest one they do have.
const have = (...l) => l.find(c => clips.includes(c)), whirl = have('whirl', 'return'), cleave = have('cleave', 'slash'), parry = have('parry', 'hit')
const plays = {
  'run, dash, whirl': [{ clip: 'idle', for: .4 }, { clip: 'run', for: .8, speed: 5.4 }, { clip: 'charge', for: .34, speed: 5.4 }, { clip: whirl, for: .6, landed: 1 }, { clip: 'idle', for: 1.6 }],
  'slash, dash away': [{ clip: 'idle', for: .3 }, { clip: 'slash', for: .33, landed: 1 }, { clip: 'charge', for: .5, yaw: 1.2 }, { clip: 'idle', for: 1.6 }],
  'fire, cleave': [{ clip: 'fire', for: 1, shot: 1 }, { clip: cleave, for: .8, landed: 1.4 }, { clip: 'idle', for: 1.6 }],
  'stop, turn': [{ clip: 'run', for: 1, speed: 5.4 }, { clip: 'idle', for: .7 }, { clip: 'fire', for: 1.2, turn: 2.2 }, { clip: 'idle', for: 1.6 }],
  'wounded running': [{ clip: 'run', for: .7, speed: 5.4 }, { clip: 'hit', for: .5, wounded: 20 }, { clip: 'walk', for: 1, speed: 1.6 }, { clip: 'idle', for: 1.6 }],
  'strafe': [{ clip: 'fire', for: 1.5, speed: 3.2, course: 1.57, yaw: 0, shot: 1 }, { clip: 'run', for: 1, speed: 5.4, turn: 2 }, { clip: 'idle', for: 1.6 }],
  'every clip': clips.filter(c => c !== 'death').map((clip, i) => ({ clip, for: .4, yaw: i * 1.7, speed: ['run', 'walk'].includes(clip) ? 4 : 0, landed: 1, shot: 1 })).concat({ clip: 'death', for: 1.4 })
}
const play = (beats, name = 'warden', more = {}) => { const doc = resolve(file, name); return perform({ sample, flow, doc, beats, ...more }) }
const loose = new Set(['spin', 'flash', 'trail', 'heat', 'dust', 'fall', 'phase', 'duration', 'rootZ', 'rootYaw', 'hips', 'gait']), angles = new Set(['byaw', 'broll', 'gyaw', 'bpitch', 'gpitch'])
const length = (p, s) => { const side = s < 0 ? 'l' : 'r', hip = new Vector3(s * .19, -.02, 0).applyEuler(new Euler(p.ppitch, p.pyaw, p.proll, 'YXZ')).add(new Vector3(p.px, p.py, p.pz)); return hip.distanceTo(new Vector3(p[side + 'x'], p[side + 'y'], p[side + 'z'])) }

test('every number stays finite and sane at any frame rate, even or uneven', () => {
  for (const name of names) for (const [title, beats] of Object.entries(plays)) for (const dt of [1 / 240, 1 / 60, 1 / 30, 1 / 15, 0]) {
    const rates = [1 / 240, 1 / 15, 1 / 90, 1 / 40, 1 / 144, 1 / 22]
    for (const f of play(beats, name, dt ? { dt } : { jitter: i => rates[(i * 7) % 6] })) for (const k in f.pose) assert.ok(Number.isFinite(f.pose[k]) && (loose.has(k) || Math.abs(f.pose[k]) < 6.5), `${name}, ${title}, ${f.clip} ${f.time.toFixed(3)}: ${k} is ${f.pose[k]}`)
  }
})
test('no joint jumps further in 1/240 s than the clips are allowed to', () => {
  for (const name of names) for (const [title, beats] of Object.entries(plays)) { const fs = play(beats, name, { dt: 1 / 240 })
    for (let i = 1; i < fs.length; i++) for (const k in fs[i].raw) if (!loose.has(k) && !angles.has(k)) { const own = fs[i].cut ? 0 : Math.abs(fs[i].raw[k] - fs[i - 1].raw[k]), j = Math.abs(fs[i].pose[k] - fs[i - 1].pose[k]); assert.ok(j <= Math.max(.14, 1.5 * own + .02), `${name}, ${title}: ${k} moves ${j.toFixed(3)} entering ${fs[i].clip} ${fs[i].time.toFixed(3)}`) } }
})
test('a cut keeps the speed of the hands that the old cross-fade threw away', () => {
  const jerk = fs => { let sum = 0; for (let i = 2; i < fs.length; i++) if (fs[i].cut) for (const k of ['bx', 'by', 'bz', 'gx', 'gy', 'gz']) sum += Math.abs(fs[i].pose[k] - 2 * fs[i - 1].pose[k] + fs[i - 2].pose[k]) * 240; return sum }
  for (const title of ['run, dash, whirl', 'slash, dash away', 'wounded running']) { const fs = play(plays[title], 'warden', { dt: 1 / 240 }), now = jerk(fs), old = jerk(crossfade(fs)); assert.ok(now < old * .75, `${title}: change of speed at the cuts ${now.toFixed(2)} against ${old.toFixed(2)}`) }
})
test('at rest the pose is the clip, to the last bit, once the barrels stop', () => {
  for (const name of names) for (const [title, beats] of Object.entries(plays)) { if (title === 'every clip') continue
    const f = play([...beats, { clip: 'idle', for: 2 }], name).at(-1); for (const k in f.raw) if (k !== 'spin') assert.ok(Math.abs(f.pose[k] - f.raw[k]) < 1e-6, `${name}, ${title}: ${k} rests ${f.pose[k] - f.raw[k]} away`); assert.ok(Math.abs(f.pose.spin - f.raw.spin) < .01) }
})
test('a boot that is down stays where it was put', () => {
  for (const name of names) for (const [title, beats] of Object.entries(plays)) { const fs = play(beats, name), all = []
    for (let i = 1; i < fs.length; i++) if (!['charge', 'death'].includes(fs[i].clip)) for (const s of ['L', 'R']) { const a = mark(fs[i - 1], s), b = mark(fs[i], s); if (a.up < .002 && b.up < .002) all.push(Math.hypot(a.x - b.x, a.z - b.z)) }
    assert.ok(all.length > 20); all.sort((a, b) => a - b); assert.ok(all[Math.floor(all.length * .9)] < .006, `${name}, ${title}: one frame in ten slides ${all[Math.floor(all.length * .9)].toFixed(4)}`); // A boot set down at a run may still cover one frame of ground.
    assert.ok(all.at(-1) < .08, `${name}, ${title}: worst slide ${all.at(-1).toFixed(4)}`) }
})
test('legs and arms never pass their length', () => {
  for (const name of names) for (const [title, beats] of Object.entries(plays)) for (const dt of [1 / 60, 1 / 15]) for (const f of play(beats, name, { dt })) { if (f.clip === 'death') continue
    for (const s of [-1, 1]) { const was = length(f.raw, s), now = length(f.pose, s); assert.ok(now < Math.max(.955, was + .002), `${name}, ${title}, ${f.clip} ${f.time.toFixed(2)}: leg ${now.toFixed(3)}, clip ${was.toFixed(3)}`) } }
})
test('standing and turning, the boots step round instead of twisting', () => {
  const fs = play([{ clip: 'idle', for: .5 }, { clip: 'idle', for: 2.4, turn: 1.6 }, { clip: 'idle', for: 1.5 }]); let steps = 0, was = [false, false]
  for (const f of fs) { ['L', 'R'].forEach((s, i) => { const up = mark(f, s).up > .02; if (up && !was[i]) steps++; was[i] = up }); assert.ok(Math.abs(f.pose.lyaw) < 1 && Math.abs(f.pose.ryaw) < 1); assert.ok(mark(f, 'L').up < .02 || mark(f, 'R').up < .02, 'both boots left the floor') }
  assert.ok(steps >= 5 && steps <= 24, `${steps} steps`)
})
test('a blade that lands bites, then tears through', () => {
  const beats = n => [{ clip: 'idle', for: .4 }, { clip: 'slash', for: .8, landed: n }], hit = play(beats(1), 'warden', { dt: 1 / 240 }), miss = play(beats(0), 'warden', { dt: 1 / 240 }), at = hit.findIndex(f => f.ctx.landed)
  const run = (fs, a, b) => { let n = 0; for (let i = a + 1; i <= b; i++) n += Math.hypot(...['bx', 'by', 'bz'].map(k => fs[i].pose[k] - fs[i - 1].pose[k])); return n }
  const bite = run(hit, at, at + 7), free = run(miss, at, at + 7), tear = run(hit, at + 18, at + 36), after = run(miss, at + 18, at + 36)
  assert.ok(bite < free * .8, `in the wound ${bite.toFixed(3)}, in the air ${free.toFixed(3)}`); assert.ok(tear > after * 1.02, `torn loose ${tear.toFixed(3)}, in the air ${after.toFixed(3)}`)
})
test('a strike leans toward the height and distance of what it is aimed at', () => {
  const doc = resolve(file, 'warden'), edge = f => { const p = f.pose, t = .66 * doc.blade.length, l = Math.cos(p.bpitch) * t, a = p.byaw + 0; return { y: p.by + Math.sin(p.bpitch) * t, r: Math.hypot(p.bx - Math.sin(a) * l, p.bz - Math.cos(a) * l) } }
  const go = foe => { const fs = perform({ sample, flow, doc, beats: [{ clip: 'idle', for: .3 }, { clip: 'slash', for: .8, landed: 0 }], foe }), land = fs.at(-1).ctx.land; return edge(fs.find(f => f.clip === 'slash' && f.time >= land)) }
  const low = go({ x: 0, y: .45, z: -2.2, room: .4 }), high = go({ x: 0, y: 1.9, z: -2.2, room: .4 }); assert.ok(high.y - low.y > .12, `low ${low.y.toFixed(2)}, high ${high.y.toFixed(2)}`)
  const near = go({ x: 0, y: 1, z: -1, room: .4 }), far = go({ x: 0, y: 1, z: -3.2, room: .4 }); assert.ok(far.r > near.r + .05, `near ${near.r.toFixed(2)}, far ${far.r.toFixed(2)}`)
})
test('no time passed means nothing moved, and a moved body starts afresh', () => {
  const doc = resolve(file, 'warden'), p = sample(doc, 'slash', .2), at = { clip: 'slash', time: .2, x: 0, z: 0, yaw: 0, scale: 1, doc }; flow.reset(); flow.blend(sample(doc, 'idle', 0), { ...at, clip: 'idle', dt: 1 / 60 }); const a = flow.blend(p, { ...at, dt: 1 / 60 }); assert.equal(flow.blend(p, { ...at, dt: 0 }), a)
  const b = flow.blend(p, { ...at, x: 40, dt: 1 / 60 }); for (const k in p) assert.ok(Math.abs(b[k] - p[k]) < 1e-6, k)
})
test('legs follow the travel whichever way the body faces', () => {
  const doc = resolve(file, 'warden'), stride = createStride()
  for (let a = -3.1; a < 3.1; a += .3) { const p = stride(sample(doc, 'fire', .5), { walk: (c, u) => sample(doc, c, u / doc.gait.cadence), clip: 'walk', phase: .3, aside: a }); assert.ok(Math.abs(p.hips) <= 1.26); for (const k in p) assert.ok(Number.isFinite(p[k]), k) }
})
test('armour runs into armour no more often than under the cross-fade', async () => {
  const cast = await openForge(await WebAssembly.compile(readFileSync(new URL('../forge/forge.wasm', here)))), foundry = createFoundry(cast)
  for (const name of names) { const doc = resolve(file, name); await foundry.prepare(castings(doc, 3)); const rig = createWarden(doc, foundry, 3), clash = createClash(rig, cast.feel), count = fs => { let n = 0, worst = 0; fs.forEach((f, i) => { if (i % 3) return; rig.pose(f.pose); for (const h of clash(.055)) { n++; worst = Math.max(worst, h.depth) } }); return [n, worst] }
    const set = [['cleave', 'charge', 'idle'], [whirl, parry, 'idle'], ['run', parry, 'fire'], ['charge', 'slash', 'charge'], ['burst', 'return', 'idle'], ['hit', 'slash', 'fire']].map(l => l.map((c, i) => ({ clip: have(c, cleave), for: c === 'idle' ? .5 : .32, speed: c === 'run' ? 5.4 : 0, yaw: i * .5 })))
    const now = [0, 0], old = [0, 0]; for (const beats of set) { const fs = play([{ clip: 'idle', for: .2 }, ...beats], name); for (const [sum, got] of [[now, count(fs)], [old, count(crossfade(fs))]]) { sum[0] += got[0]; sum[1] = Math.max(sum[1], got[1]) } }
    assert.ok(now[0] <= old[0] + 6 && now[1] < .2, `${name}: ${now.map(v => +v.toFixed(3))} against ${old.map(v => +v.toFixed(3))}`) }
})
test('the trail is drawn where the blade was, not where the clip says it was', () => {
  const edge = createEdge(), tip = new Object3D(), hilt = new Object3D(), root = new Object3D(), other = () => 'clip', put = (o, x, y, z) => { o.position.set(x, y, z); o.updateMatrixWorld(true) }; assert.equal(edge.reader(root, other), other)
  // The suit walks one metre along z while the blade sweeps across it.
  for (let i = 0; i <= 10; i++) { put(tip, i / 10, 1, -2); put(hilt, 0, 1, -1); edge.add('slash', i / 60, tip, hilt, 1, { x: 0, z: -i / 10, yaw: 0 }) }
  put(root, 0, 0, -1); const read = edge.reader(root, other); for (const i of [2, 5, 8]) { const v = read(i / 60).tip.applyMatrix4(root.matrixWorld); assert.ok(v.distanceTo(new Vector3(i / 10, 1, -2 - i / 10)) < 1e-3, v.toArray().join()) }
  assert.equal(read(-.1).pose.trail, 0); put(tip, 0, 0, 0); edge.add('return', 0, tip, hilt, 1, { x: 0, z: 0, yaw: 0 }); assert.equal(edge.reader(root, other), other, 'a new cut keeps none of the last one')
})
