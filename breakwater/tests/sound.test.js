// Every sound is made, is finite, starts promptly and is not silence; the score is
// the same each time and stays within what the sound card can carry.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { bank, createSound, jobs, RATE, roomOf, syllables } from '../loop/sound.js'
import { bar, home, paceOf, tune } from '../loop/score.js'
import { make } from '../loop/sound-worker.js'
const x = (await WebAssembly.instantiate(readFileSync(new URL('../wasm/sound.wasm', import.meta.url)))).instance.exports; x.__wasm_call_ctors?.(); const LONG = 262152, ptr = x.blood_alloc(LONG * 4, 16) >>> 0, m = { x, ptr, rate: RATE, u: new Uint32Array(x.memory.buffer, ptr, LONG), f: new Float32Array(x.memory.buffer, ptr, LONG) }
test('every sound in the bank is there to be heard', () => {
  const keys = new Set(), t0 = performance.now(); let secs = 0; for (const j of jobs(48000)) { assert.ok(!keys.has(j.key), j.key); keys.add(j.key); const w = make(m, j); secs += w.length / (j.rate ?? RATE); let top = 0, sum = 0; for (const v of w) { if (!Number.isFinite(v)) assert.fail(j.key + ' is not a number'); top = Math.max(top, Math.abs(v)); sum += v * v } assert.ok(w.length > 700, j.key); assert.ok(top > .3 && top <= 1, `${j.key} peaks at ${top}`); assert.ok(Math.sqrt(sum / w.length) > .01, j.key + ' is all but silent'); assert.ok(Math.abs(w.at(-1)) < .3 || j.id >= 120 && j.id < 130, j.key + ' ends in a click') }
  assert.ok(secs < 400); console.log(`${keys.size} sounds, ${secs.toFixed(0)} s, made in ${(performance.now() - t0).toFixed(0)} ms, ${(secs * RATE * 4 / 1e6).toFixed(0)} MB`)
})
test('the same number and seed make the same samples; another seed does not', () => { const j = { id: 31, seed: 5 }; assert.deepEqual(make(m, j), make(m, j)); assert.notDeepEqual(make(m, j), make(m, { id: 31, seed: 6 })) })
test('what warns you starts at once', () => { for (const n of ['windup', 'gurgle', 'scrape', 'net']) { const w = make(m, { id: bank[n][0], seed: 9 }); let at = 0; const top = Math.max(...w.map(Math.abs)); while (Math.abs(w[at]) < top * .12) at++; assert.ok(at / RATE < .16, `${n} is heard after ${(at / RATE).toFixed(2)} s`) } })
test('the tune stops a step short of home, and only the ending arrives', () => { assert.equal(tune.at(-1)[0][0], 64); assert.equal(home.at(-1)[0][0], 62); for (const t of [tune, home]) for (const b of t) assert.equal(b.reduce((n, [, l]) => n + l, 0), 6) })
test('more heat is more music, the Hush is nearly none, and nothing asks for too much', () => {
  const loud = (mood, heat) => { let n = 0; for (let b = 0; b < 8; b++) { const l = bar(mood, heat, b, { round: 9 }); assert.ok(l.length < 40); for (const o of l) { assert.ok(bank[o.name], o.name); assert.ok(o.at >= 0 && o.at < 6 && o.loud > 0 && o.loud < 1.2); n += o.loud } } return n }; assert.ok(loud('fight', 1) > loud('fight', .5) && loud('fight', .5) > loud('fight', 0)); assert.ok(loud('hush', 1) < 1); assert.deepEqual(bar('boss', .8, 5), bar('boss', .8, 5)); assert.ok(paceOf('fight', 1) < paceOf('fight', 0))
})
test('a line is a sound a syllable, and questions rise', () => { const n = syllables('Is it chained?'); assert.equal(n.length, 3); assert.ok(n.at(-1).lift > n[0].lift); assert.ok(syllables("You came! Boat's gone? Never mind. It's nearly morning.").length > 9); assert.equal(syllables('').length, 0) })
test('the cellar, a hall and the yard do not sound alike', () => { assert.deepEqual([roomOf(0, 5), roomOf(0, -14), roomOf(20, 21), roomOf(99, 99)], [0, 1, 2, 0]) })

test('each new action has its own transient, with a short muffled pulse from the suppressed PDW', () => {
  const transients = []
  const roughness = w => {
    let power = 0, high = 0
    for (let i = 1; i < w.length; i++) {
      power += w[i] ** 2
      high += (w[i] - w[i - 1]) ** 2
    }
    return high / power
  }
  for (const id of [21, 22, 23, 24, 25, 26]) {
    const name = 'shot' + id
    const samples = make(m, { id: bank[name][0], seed: 91 })
    const onset = samples.findIndex(v => Math.abs(v) > .1)
    assert.ok(onset >= 0 && onset < RATE * .004, name)
    const attack = samples.subarray(0, RATE * .05)
    for (const previous of transients) assert.notDeepEqual(attack, previous, name)
    transients.push(attack)
    if (id === 22) {
      const rifle = make(m, { id: bank.shot23[0], seed: 91 })
      assert.ok(samples.length < RATE * .14)
      assert.ok(roughness(samples) < roughness(rifle) * .15)
    }
  }
})

test('each entrance warns promptly and trails off before the next arrival', () => {
  for (const name of ['sill', 'ledge', 'tide']) for (const job of jobs().filter(j => j.id === bank[name][0])) {
    const wave = make(m, job)
    const at = wave.findIndex(v => Math.abs(v) > .1)
    assert.ok(at >= 0 && at < RATE * .025, job.key)
    assert.ok(wave.length < RATE * .5, job.key)
  }
})

test('the worker covers the entire starting rack before rendering variations', () => {
  const tasks = jobs(), repeat = tasks.findIndex(j=>j.key==='shot11')
  const ready = new Set(tasks.slice(0,repeat).map(j=>j.key))
  for (const id of [1,2,21,22,23,24,25,26]) assert.ok(ready.has('shot'+id+'0'))
  for (const name of ['windup','sill','tide','ledge']) assert.ok(ready.has(name+'0'))
})

// Run the real routing, buffer arrivals and Web Audio scheduling on
// an independent clock. The source spy records the requested start.
function playback(t, opening = []) {
  const starts = [], panners = [], played = [], stops = []
  let worker
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} })
  const node = () => ({ connect(to) { this.bus = to }, disconnect() {} })
  class Device {
    sampleRate = RATE
    state = 'running'
    currentTime = 0
    listener = { setPosition() {}, setOrientation() {} }
    createBuffer() { return { copyToChannel(data) { this.key = data } } }
    createGain() { return { ...node(), gain: param() } }
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() } }
    createConvolver = node
    createDynamicsCompressor() { return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() } }
    createPanner() {
      const p = { ...node(), positionX: param(), positionY: param(), positionZ: param() }
      panners.push(p)
      return p
    }
    createBufferSource() {
      return { ...node(), playbackRate: param(), stop(at) { stops.push(at) }, start(at) {
        const key = this.buffer.key.slice(0, -1)
        starts.push(key)
        played.push({ key, at, loud: this.bus.gain?.value, pan: this.bus.bus?.positionX?.value })
      } }
    }
  }
  class BankWorker {
    postMessage() { worker = this }
  }
  const install = (...names) => {
    for (const name of names) {
      assert.ok(bank[name], name)
      const key = name + '0'
      worker.onmessage({ data: { key, wave: key } })
    }
  }
  const ctx = new Device()
  for (const [name, value] of [['AudioContext', function () { return ctx }], ['Worker', BankWorker]]) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => saved ? Object.defineProperty(globalThis, name, saved) : delete globalThis[name])
  }
  // The sound worker has returned only variation zero of each.
  // Force the picker to ask for a later variation before it is ready.
  t.mock.method(Math,'random',()=>.99)
  const sound = createSound()
  sound.prepare()
  install(...opening)
  const me = { x: 0, y: 0, z: 0, slot: 0, hp: 100, hp_max: 100 }
  const state = { me, arms: [{ id: 26 }], cables: [{}], foes: [{ lost: 0, size: 1 }], world: { round: 1, phase: 1, clock: 0, spare: [] } }
  const run = (time, ...events) => {
    state.world.clock = ctx.currentTime = time
    sound.step({ me, state, events, calm: state.calm, foes: [], dt: .016, look: { yaw: 0 } })
  }
  return { starts, panners, played, stops, run, install, ctx, sound, state }
}

test('the nearest entrance gets one spatial warning, and scatter pellets make one report', t => {
  const { starts, panners, run } = playback(t, ['shot26', 'ledge', 'tide', 'sill', 'moan'])
  const board = { tag: 40, value: 8, kind: 3, x: 6, y: 1, z: -3 }
  const tide = { tag: 40, value: 9, kind: 5, x: -11, y: 0, z: 5 }
  run(.1, tide, board, board)
  assert.equal(panners[0].panningModel, 'HRTF')
  assert.deepEqual([panners[0].positionX.value, panners[0].positionY.value, panners[0].positionZ.value], [6, 2.12, -3])
  run(.12, tide)
  run(.3, board, tide)
  run(.6, board)
  run(.7, { ...board, value: 1, kind: 1 }, { ...board, value: 5, x: 90 })
  run(.9, ...Array.from({ length: 8 }, (_, a) => ({ tag: 1, kind: 26, a })))
  run(6, { tag:46, x:-33, y:.35, z:27 })
  assert.deepEqual(starts, ['sill', 'tide', 'ledge', 'shot26', 'moan'])
  const last = panners.at(-1)
  assert.deepEqual([last.positionX.value,last.positionY.value,last.positionZ.value],[-33,.35,27])
})

const cues = ['feed', 'stagger', 'catch', 'settle', 'cinder', 'hurl']
const shot = kind => ({ tag: 1, kind, a: 0 })
const earned = kind => ({ tag: 101, kind, who: 0, x: -3, y: 1.35, z: -4 })

test('the first report survives a late buffer or device wake without replaying stale shots', t => {
  const { run, ctx, played, starts, install, sound } = playback(t)
  run(.1, shot(23))
  assert.equal(starts.length, 0)
  ctx.currentTime += .015
  install('shot22', 'shot23', 'shot25')
  assert.deepEqual(starts, ['shot23'])
  assert.equal(played[0].at, ctx.currentTime)
  ctx.state = 'suspended'
  run(.2, shot(25))
  ctx.state = 'running'
  run(.215)
  assert.deepEqual(starts, ['shot23', 'shot25'])
  run(.3, shot(24))
  ctx.currentTime += .10
  install('shot24')
  run(.5, shot(26))
  sound.volume(0)
  install('shot26')
  sound.volume(.7)
  run(.6, shot(21))
  sound.rest(true)
  install('shot21')
  sound.rest(false)
  assert.deepEqual(starts, ['shot23', 'shot25'])
})

test('refit cues mark successful actions once, respect warning priority and stay below the report', t => {
  const { run, played, starts } = playback(t, [...cues, 'windup', ...cues.map((_, i) => 'shot' + (21 + i))])
  for (const [i, cue] of cues.entries()) {
    const id = 21 + i, start = i + 1
    run(start, shot(id))
    assert.ok(!starts.includes(cue))
    run(start + .1, shot(id), earned(id), earned(id))
    const mark = played.find(v => v.key === cue)
    assert.ok(mark.at > start + .1 && mark.at < start + .20, cue)
    assert.ok(mark.loud > 0 && mark.loud <= .22, cue)
    assert.equal(mark.pan, [22, 25, 26].includes(id) ? -3 : undefined)
    run(start + .2, shot(id), earned(id))
    run(start + .6, earned(id), { tag: 33, who: 0, x: -3, y: 1.5, z: -4 })
    run(start + .7, earned(id))
    assert.equal(starts.filter(v => v === cue).length, 1)
  }
})

test('an incoming attack can stop a pending refit effect and comfort mode softens it', t => {
  const { run, played, state, stops } = playback(t, ['settle', 'windup'])
  run(.1, earned(24))
  run(.12, { tag: 33, who: 0, x: 0, y: 1.3, z: 2 })
  assert.ok(stops.length === 1 && stops[0] < played[0].at)
  state.calm = true
  run(.6, earned(24))
  const cues = played.filter(v => v.key === 'settle')
  assert.equal(cues.length, 2)
  assert.ok(cues[1].loud < cues[0].loud * .7)
})

test('one impact comes from the target after the report, including lethal hits under sustained fire', t => {
  const { run, played, starts, state } = playback(t, ['shot22', 'thud', 'body'])
  const target = { who: 0, kind: 0, x: 3, y: 1.2, z: -4 }
  state.arms[0].id = 22
  for (let i = 0; i < 20; i++) {
    const at = .3 + i / 20
    const events = [{ ...target, tag: 30 }]
    if (i === 19) events.push({ ...target, tag: 31 })
    run(at, ...events, shot(22))
    const report = played.findLast(o => o.key === 'shot22')
    const impact = played.findLast(o => o.key === 'thud')
    assert.equal(report.at, at)
    assert.ok(impact.at > at + .015 && impact.at < at + .03)
    assert.equal(impact.pan, 3)
  }
  assert.equal(starts.filter(v => v === 'shot22').length, 20)
  assert.equal(starts.filter(v => v === 'thud').length, 20)
  assert.equal(starts.filter(v => v === 'body').length, 1)
})

test('the refit effects decay quickly and leave space between the fastest belt shots', () => {
  const power = samples => samples.reduce((sum, v) => sum + v*v, 0)
  for (const name of cues) {
    const w = make(m, { id: bank[name][0], seed: 42 })
    assert.ok(w.length < .18 * RATE && w.at(-1) === 0, name)
    assert.ok(power(w.subarray(0, Math.floor(.02 * RATE))) > .1, name)
  }
  const period = Math.floor(RATE / 15), length = RATE / 100
  let attack = 0, floor = 0
  for (const job of jobs().filter(j => j.id === bank.shot25[0])) {
    const w = make(m, job)
    attack += power(w.subarray(0, length))
    floor += power(w.subarray(period - length, period))
  }
  assert.ok(attack > floor * 16, 'less than 12 dB between onset and next shot')
})

test('one Barrage head pellet takes priority over body impacts and the fall of the same target', t => {
  const { run, played, starts, state } = playback(t, ['shot26', 'thud', 'skull', 'body', 'snap'])
  state.arms[0].id = 26
  state.foes[0].lost = 16
  const target = { who: 0, x: 3, y: 1.2, z: -4 }
  run(.5, { ...target, tag: 30, kind: 0 }, shot(26), { ...target, tag: 30, kind: 1, x: 2.9 },
    { ...target, tag: 31, kind: 1 }, { ...shot(26), a: 1 })
  assert.equal(starts.filter(v => v === 'shot26').length, 1)
  assert.equal(starts.filter(v => v === 'skull').length, 1)
  assert.equal(starts.filter(v => v === 'body').length, 1)
  assert.ok(!starts.includes('thud'))
  assert.equal(played.find(v => v.key === 'skull').pan, 2.9)
})
