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

test('the nearest entrance gets one spatial warning, and scatter pellets make one report', t => {
  const starts = [], panners = []
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} })
  const node = () => ({ connect() {}, disconnect() {} })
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
    createBufferSource() { return { ...node(), playbackRate: param(), start() { starts.push(this.buffer.key.slice(0, -1)) } } }
  }
  class BankWorker {
    postMessage({ jobs }) {
      for (const { key } of jobs) if (/^(shot26|ledge|tide|sill|moan)0$/.test(key)) this.onmessage({ data: { key, wave: key } })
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
  const me = { x: 0, y: 0, z: 0, slot: 0, hp: 100, hp_max: 100 }
  const state = { me, arms: [{ id: 26 }], cables: [{}], world: { round: 1, phase: 1, clock: 0, spare: [] } }
  const run = (time, ...events) => {
    state.world.clock = ctx.currentTime = time
    sound.step({ me, state, events, foes: [], dt: .016, look: { yaw: 0 } })
  }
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
