// CPU-only fixed-step replay. Time the JS bridge and Wasm, excluding reset,
// input generation, event consumption, rendering and the initial warmups.
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { createSim } from './sim.js'
import { cover } from '../arena.js'

const bytes = readFileSync(new URL('./sim.wasm', import.meta.url))
const sim = await createSim(cover, bytes)
const inputs = Array.from({ length: 12000 }, (_, i) => ({
  yaw: i / 40, forward: 1, sprint: i % 120 > 18, fire: i % 120 <= 18,
  weapon: Math.floor(i / 300) % 3, jump: i % 127 === 0, pulse: i % 800 === 0,
  turret: i % 1000 === 0, build: i % 551 === 0, crouch: i % 141 < 24,
}))

const trials = 10
const elapsed = new Float64Array(inputs.length * trials)
let count = 0
function replay(measure) {
  sim.reset()
  let steps = 0, events = 0, peak = 0
  for (const k of inputs) {
    const start = performance.now()
    sim.step(k)
    const time = performance.now() - start
    if (measure) elapsed[count++] = time * 1000
    steps++
    let live = 0
    for (const e of sim.enemies) if (e.hp) live++
    peak = Math.max(peak, live)
    events += sim.events.length
    if (sim.player.status !== 0) break
  }
  const { status, score, wave, kills } = sim.player
  return { steps, events, peak, status, score, wave, kills }
}

const result = replay(false)
assert.equal(result.status, 2)
assert.equal(result.kills, 82)
assert.deepEqual(replay(false), result)
for (let i = 0; i < trials; i++) assert.deepEqual(replay(true), result)
const timings = elapsed.subarray(0,count).sort()
const quantile = q => +timings[Math.ceil(q*count)-1].toFixed(2)
console.log(JSON.stringify({
  cpu: cpus()[0].model, node: process.version, wasmBytes: bytes.length,
  trials, ticks: count, perReplay: result,
  tickMicroseconds: { p50: quantile(.5), p95: quantile(.95), p99: quantile(.99) },
}, null, 2))
