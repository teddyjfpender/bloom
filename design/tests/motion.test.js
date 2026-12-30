import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from '../schema.js'
import { lengths, ring, specials } from '../moves.js'
import { createWardenMotion, clips, executions, moments, strideFor } from '../motion.js'
const read = path => readFileSync(new URL(path, import.meta.url))
const code = new WebAssembly.Module(read('../../afterglow/studio/studio.wasm')), file = JSON.parse(read('../vigil.json')), docs = Object.keys(file.classes).map(name => resolve(file, name))
const sample = await createWardenMotion(code), extra = ['cast', 'special', 'surge'], blows = ['cleave', 'whirl', 'parry', ...executions, ...extra]
// The legs as a fight drives them: stride and cadence follow the ground speed.
const at = (doc, v) => { const stride = strideFor(doc, v), k = doc.body.height / 2.34; return { ...doc, gait: { ...doc.gait, stride: stride / k, cadence: v / stride } } }
const paces = doc => [['walk', .5], ['walk', 1.2], ['walk', 2.1], ['run', 2.1], ['run', doc.gait.run], ['run', doc.gait.run * 1.34]].map(([clip, v]) => [clip, at(doc, v), `${clip} at ${v.toFixed(1)} m/s`])
// Heel and toe crease of each boot, on the floor of the world.
const edges = p => { const c = Math.cos(p.rootYaw), n = Math.sin(p.rootYaw); return [[p.lx, p.ly, p.lz, p.lp], [p.rx, p.ry, p.rz, p.rp]].flatMap(([x, y, z, q]) => [.22, -.34].map(e => { const fy = y - .15 * Math.cos(q) - e * Math.sin(q), fz = z - .15 * Math.sin(q) + e * Math.cos(q); return [fy, c * x + n * fz, c * fz - n * x + p.rootZ] })) }

for (const doc of docs) test(`${doc.class}: every clip is finite, repeatable and free of pops`, () => {
  for (const clip of clips) {
    const { duration } = sample(doc, clip, 0); assert.ok(duration > .3 && duration < 8, clip)
    let last
    for (let t = 0; t < duration; t += 1 / 240) {
      const p = sample(doc, clip, t)
      for (const [k, v] of Object.entries(p)) assert.ok(Number.isFinite(v), clip + ' ' + k)
      if (last) for (const k of ['px', 'py', 'pz', 'pyaw', 'spitch', 'syaw', 'bx', 'by', 'bz', 'gx', 'gy', 'rootZ', 'rootYaw', 'ly', 'lz', 'ry', 'rz', 'lp', 'rp'])
        assert.ok(Math.abs(p[k] - last[k]) < .14, `${clip} ${k} jumps ${Math.abs(p[k] - last[k]).toFixed(3)} at ${t.toFixed(3)}`)
      last = p
    }
    assert.deepEqual(sample(doc, clip, .2), sample(doc, clip, .2))
  }
})
for (const doc of docs) test(`${doc.class}: planted boots never slide`, () => {
  // The rules carry the body through a charge faster than legs can step, so it skids on purpose.
  for (const clip of clips.filter(c => c !== 'charge')) {
    const { duration } = sample(doc, clip, 0)
    for (const [x, y, z] of [['lx', 'ly', 'lz'], ['rx', 'ry', 'rz']]) for (let t = .01, a = sample(doc, clip, 0); t < duration; t += .01) {
      const b = sample(doc, clip, t)
      if (a[y] < .1501 && b[y] < .1501) { const world = p => [Math.cos(p.rootYaw) * p[x] + Math.sin(p.rootYaw) * p[z], Math.cos(p.rootYaw) * p[z] - Math.sin(p.rootYaw) * p[x] + p.rootZ], [m, n] = [world(a), world(b)]; assert.ok(Math.hypot(n[0] - m[0], n[1] - m[1]) < .012, `${clip} ${z} slides at ${t.toFixed(2)}`) }
      a = b
    }
  }
})
for (const doc of docs) test(`${doc.class}: a boot rolls from heel to toe without skating or sinking`, () => {
  // A whirl spins on the sole, so its ankles are checked above instead.
  for (const [clip, d, label] of [...paces(doc), ...['slash', 'return', 'cleave', 'parry', 'rend', 'crush', 'skewer', ...extra].filter(c => !(c === 'surge' && doc.class === 'warden')).map(c => [c, doc, c])]) {
    const { duration } = sample(d, clip, 0); let last
    for (let t = 0; t < duration; t += 1 / 240) {
      const now = edges(sample(d, clip, t)); now.forEach((e, i) => { assert.ok(e[0] > -.004, `${label}: a boot is ${e[0].toFixed(3)} m under the floor at ${t.toFixed(2)}`)
        if (last && e[0] < .0008 && last[i][0] < .0008) assert.ok(Math.hypot(e[1] - last[i][1], e[2] - last[i][2]) < .006, `${label}: a boot edge skates at ${t.toFixed(2)}`) }); last = now } }
})
for (const doc of docs) test(`${doc.class}: the run is long, driven and heavy`, () => {
  const v = doc.gait.run, d = at(doc, v), k = doc.body.height / 2.34, n = 240, all = Array.from({ length: n }, (_, i) => sample(d, 'run', i / n * sample(d, 'run', 0).duration))
  assert.ok(v / strideFor(doc, v) < 1.85, 'too many steps a second'); assert.ok(strideFor(doc, v) > 3.2)
  const up = p => Math.min(...edges(p).map(e => e[0])), off = all.filter(p => up(p) > .01).length / n; assert.ok(off > .06 && off < .5, `off the ground for ${off}`)
  const y = all.map(p => p.py), low = y.indexOf(Math.min(...y.slice(0, n / 2))) / n; assert.ok(Math.max(...y) - Math.min(...y) > .09, 'no compression'); assert.ok(low > .05 && low < .2, `lowest at ${low} of the stride, not just after the boot lands`)
  // The heel is thrown up behind, and the knee comes through high.
  assert.ok(all.some(p => p.ly > .55 && p.lz > .25) && all.some(p => p.ly > .45 && p.lz < -.05))
  // Hips and chest wring against each other, and each arm goes with the far leg.
  const c = all[0]; assert.ok(c.lz < c.rz && c.pyaw < 0 && c.syaw > .3 && c.bz < c.gz); assert.ok(all.every(p => p.ppitch + p.spitch < -.25)); const gaze = all.map(p => p.ppitch + p.spitch + p.hpitch); assert.ok(Math.max(...gaze) - Math.min(...gaze) < .08, 'the helm nods')
  assert.ok(k > .9)
})
for (const doc of docs) test(`${doc.class}: the heavy moves land when moments says`, () => {
  const m = moments(doc), len = c => sample(doc, c, 0).duration, tip = (c, t) => { const p = sample(doc, c, t); return p.by + Math.sin(p.bpitch) * doc.blade.length }
  for (const [clip, lo, hi] of [['cleave', 1.3, 1.71], ['whirl', 1.1, 1.5], ['parry', .49, .51], ['rend', 1.3, 1.71], ['crush', 1.4, 1.95], ['reap', .9, 1.2], ['skewer', .98, 1.32]]) assert.ok(len(clip) > lo && len(clip) < hi, `${clip} ${len(clip)}`)
  // Overhead and hanging just before, on the floor at the blow, held there after.
  for (const [clip, t] of [['cleave', m.cleave], ['crush', m.crush[1]]]) { assert.ok(tip(clip, t - .2) > tip(clip, t) + .7, clip); assert.ok(tip(clip, t) < .5 && tip(clip, t + .15) < .35, `${clip} ${tip(clip, t)}`); assert.ok(sample(doc, clip, t - .04).trail > .4) }
  const hit = sample(doc, 'crush', m.crush[0]); assert.ok(hit.ry > .9 && hit.rz < -.75, 'the kick is not out'); const smash = sample(doc, 'rend', m.rend[0]), drawn = sample(doc, 'rend', m.rend[0] * .5); assert.ok(smash.gz < drawn.gz - .7, 'the gun fist has not gone through')
  assert.ok(sample(doc, 'rend', m.rend[1]).syaw - sample(doc, 'rend', m.rend[1] - .18).syaw > .8)
  const [from, to] = m.whirl; assert.ok(sample(doc, 'whirl', from).rootYaw < 1 && sample(doc, 'whirl', to).rootYaw > 5.9 && Math.abs(sample(doc, 'whirl', len('whirl')).rootYaw - 2 * Math.PI) < 1e-5)
  for (const c of clips.filter(c => !['whirl', 'reap'].includes(c) && !(c === 'surge' && doc.class === 'warden'))) for (const t of [0, .3, .6]) assert.equal(sample(doc, c, t).rootYaw, 0)
  // The turn brings the blade back to the front, higher than a whirl, for the neck.
  const neck = sample(doc, 'reap', m.reap[1]); assert.ok(neck.rootYaw > 5.6 && neck.rootYaw < 6.4, `reap has turned ${neck.rootYaw}`); assert.ok(neck.by > sample(doc, 'whirl', m.whirl[1]).by + .1); assert.ok(neck.trail > .4)
  // The point goes in level and forward, then leaves by the top.
  const [stab, rip] = m.skewer.map(t => sample(doc, 'skewer', t)), wound = sample(doc, 'skewer', m.skewer[0] - .1); assert.ok(stab.bz < wound.bz - .3, 'no thrust'); assert.ok(tip('skewer', m.skewer[0]) < 1.6 && tip('skewer', m.skewer[1] + .1) > tip('skewer', m.skewer[0]) + .7, 'no rip'); assert.ok(rip.trail > .4)
  const block = sample(doc, 'parry', m.parry[0] + .02); assert.ok(block.byaw > .6 && block.bz < -.35, 'the weapon is not across the body')
})
for (const doc of docs) test(`${doc.class}: looping clips and combo joins meet the guard`, () => {
  const keys = ['px', 'py', 'bx', 'by', 'bz', 'gx', 'gy', 'gz', 'lz', 'rz']
  const near = (a, b, label) => { for (const k of keys) assert.ok(Math.abs(a[k] - b[k]) < .03, `${label} ${k} ${a[k]} ${b[k]}`) }
  for (const clip of ['idle', 'walk', 'fire', 'slash', 'return', 'charge', 'burst', 'hit', 'combo', ...blows]) near(sample(doc, clip, 0), sample(doc, clip, sample(doc, clip, 0).duration - 1e-3), clip)
})
for (const doc of docs) test(`${doc.class}: no clip asks a standing leg to stretch past its length`, () => {
  for (const [clip, d, label] of ['idle', 'walk', 'fire', 'slash', 'return', 'charge', 'burst', 'hit', 'combo', ...blows].map(c => [c, doc, c]).concat(paces(doc))) { const { duration } = sample(d, clip, 0)
    for (let t = 0; t < duration; t += 1 / 120) { const p = sample(d, clip, t)
      for (const [s, x, y, z] of [[-1, p.lx, p.ly, p.lz], [1, p.rx, p.ry, p.rz]]) {
        const far = Math.hypot(x - p.px - s * .19 * Math.cos(p.pyaw), y - p.py + .02, z - p.pz + s * .19 * Math.sin(p.pyaw)); assert.ok(far < .955, `${label} ${s < 0 ? 'left' : 'right'} leg needs ${far.toFixed(3)} m at ${t.toFixed(2)}`) } } }
})
for (const doc of docs) test(`${doc.class}: both arms work in every strike, and weapons stay above the floor`, () => {
  for (const clip of ['slash', 'return', 'walk', 'run', 'charge', 'burst', ...blows]) { const { duration } = sample(doc, clip, 0), lo = [9, 9, 9], hi = [-9, -9, -9]
    for (let t = 0; t < duration; t += 1 / 60) { const p = sample(doc, clip, t); ['gx', 'gy', 'gz'].forEach((k, i) => { lo[i] = Math.min(lo[i], p[k]); hi[i] = Math.max(hi[i], p[k]) }) }
    const span = Math.hypot(...hi.map((v, i) => v - lo[i])); assert.ok(span > (clip === 'walk' ? .15 : .3), `${clip}: the gun arm only travels ${span.toFixed(2)} m`) }
  for (const clip of clips) { const { duration } = sample(doc, clip, 0); for (let t = 0; t < duration; t += 1 / 60) { const p = sample(doc, clip, t); assert.ok(p.by + Math.sin(p.bpitch) * doc.blade.length > .03 && p.gy + Math.sin(p.gpitch) * doc.gun.length > .03, `${clip} at ${t.toFixed(2)}`) } }
})
for (const doc of docs) test(`${doc.class}: the ring and both specials land where the rules say, and last as long`, () => {
  const { tap, hold } = specials[doc.class], long = lengths(doc), tip = p => p.by + Math.sin(p.bpitch) * doc.blade.length; for (const c of extra) assert.ok(Math.abs(sample(doc, c, 0).duration - long[c]) < 1e-3, `${c} lasts ${sample(doc, c, 0).duration}`)
  // How fast the hands are going, so a blow can be told from a wave.
  const speed = (c, t, k = 'b') => { const a = sample(doc, c, t - .02), b = sample(doc, c, t); return Math.hypot(b[k + 'x'] - a[k + 'x'], b[k + 'y'] - a[k + 'y'], b[k + 'z'] - a[k + 'z']) / .02 }
  const fist = sample(doc, 'cast', ring.at); assert.ok(fist.gy < .75 && sample(doc, 'cast', ring.at - .1).gy > fist.gy + .5, `the fist is ${fist.gy.toFixed(2)} m up`)
  if (doc.class !== 'stoker') assert.ok(Math.max(...[.02, .05, .08].map(d => speed('special', tap.at - d))) > 2.5, 'the special drifts')
  const wait = sample(doc, 'surge', hold.hang), rest = sample(doc, 'surge', 0); assert.ok(Math.hypot(wait.bx - rest.bx, wait.by - rest.by, wait.bz - rest.bz) > .2 || rest.py - wait.py > .15, 'a charge does not show')
  if (doc.class === 'sexton') { assert.ok(tip(sample(doc, 'surge', hold.hang + hold.at)) < .5, 'the glaive is not in the floor'); assert.ok(sample(doc, 'special', tap.at).by < .95) }
  if (doc.class === 'vesper') { const top = Math.max(...Array.from({ length: 40 }, (_, i) => sample(doc, 'surge', hold.hang + hold.at * i / 40).py)); assert.ok(top > 2); assert.ok(sample(doc, 'surge', hold.hang + hold.at).py < .85) }
  if (doc.class === 'stoker') assert.ok(sample(doc, 'special', tap.throws + .04).bz < sample(doc, 'special', tap.throws - .08).bz - .3, 'nothing is thrown')
  if (doc.class === 'warden') assert.ok(sample(doc, 'special', tap.at).bz < sample(doc, 'special', tap.at - .09).bz - .4)
})
