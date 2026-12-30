import test from 'node:test'
import assert from 'node:assert/strict'
import { voices } from '../sound.js'
// Browsers refuse a ramp to nothing, and the error would stop the frame it happened in.
test('a sound with no strength is silent, not an error', () => {
  let ramps = 0; const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime(v) { ramps++; assert.ok(Number.isFinite(v) && Math.fround(v) !== 0, `ramp to ${v}`) } })
  const node = () => ({ gain: param(), frequency: param(), Q: {}, connect: o => o, start() {}, stop() {} }), ctx = { createOscillator: node, createGain: node, createBufferSource: node, createBiquadFilter: node }, v = voices(ctx, null)
  v.metal(null, 0, 392, 0, .2); v.air(null, 0, 900, 200, 1, .2, 0); v.tone(null, 0, 100, 50, .2, 0, 'sine', .05); assert.ok(ramps > 6)
})
