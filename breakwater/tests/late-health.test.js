import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './rig.js'

function hand(round, wind = 1) {
  const r = start(17, { wind })
  r.world.open = 511
  r.ask(3, round)
  for (let tick = 0; tick < 600; tick++) {
    for (const e of r.tick()) {
      if (e.tag !== 40) continue
      const f = r.s.foes[e.who]
      if (f.kind === 0) return f.hp_max
    }
  }
  assert.fail('no first Hand')
}

test('the first twenty tides keep their health table and the next four rise by five percent', () => {
  const r = start(17, { wind: 1 })
  for (let n = 1; n <= 24; n++) {
    const table = r.deck.tally[Math.min(n, 20) - 1]
    assert.ok(Math.abs(hand(n) - table.hp * 1.05 ** Math.max(n - 20, 0)) < .01, n)
  }
})

test('later tides approach a ceiling proportionate to the wind', () => {
  for (const wind of [0, 1, 2]) {
    const base = hand(20, wind)
    const samples = [24, 25, 39, 40, 49, 60, 100].map(n => hand(n, wind))
    for (let i = 1; i < samples.length; i++) assert.ok(samples[i] > samples[i - 1])
    assert.ok(samples[3] > 1.72 * base && samples[3] < 1.77 * base)
    assert.ok(samples[5] > 1.95 * base && samples[5] < 2.02 * base)
    assert.ok(samples[6] < 2.1 * base)
  }
})
