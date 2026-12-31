import assert from 'node:assert/strict'
import test from 'node:test'
import { spots } from '../data/map.js'
import { createKeeper } from '../tools/keeper.js'
import { yard } from './yard.js'

test('a seeded Keeper picks a repeatable route and can shop for every wall gun', () => {
  const choices = new Set()
  for (let seed = 1; seed <= 128; seed++) {
    const { plan } = createKeeper({ seed })
    assert.deepEqual(plan, createKeeper({ seed }).plan)
    for (const id of plan) if (typeof id === 'number') choices.add(id)
  }
  assert.deepEqual(choices, new Set(spots.filter(s => s.kind === 20).map(s => s.id)))
  assert.deepEqual(createKeeper({ classic: true }).plan, [2, 'D1', 'D2', 4, 'D7', 'D3', 'D5'])
})

test('the Keeper holds an automatic trigger and releases between separate shots or bursts', () => {
  for (const [id, refit, hold] of [[13, 0, false], [17, 0, true], [20, 0, false], [20, 1, true]]) {
    const r = yard(id, { x: 8, z: 12, refit }), bot = createKeeper({ buys: false, seed: 11 })
    r.foe(8, 6)
    r.me.target = 2
    assert.ok(bot.think(r.s, 1 / 60).keys.has('fire'))
    assert.equal(bot.think(r.s, 1 / 60).keys.has('fire'), hold)
  }
})

test('the Keeper waits for the climbing body to clear the wall', () => {
  const r = yard(13, { x: 8, z: 12 }), bot = createKeeper({ buys: false, seed: 11 })
  const f = r.foe(8, 6, { state: 0, act: 15, k: .1 })
  assert.equal(bot.think(r.s, 1 / 60).target, null)
  f.k = .75
  assert.equal(bot.think(r.s, .08).target.f, f)
})
