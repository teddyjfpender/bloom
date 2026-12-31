import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load } from '../../breakwater/abi.js'
import { capacity, guns } from '../../breakwater/data/guns.js'
import { weaponTimeline } from '../breakwater/weapons.js'

const watch = new WebAssembly.Module(readFileSync(new URL('../../breakwater/wasm/watch.wasm', import.meta.url)))
async function player() {
  let steps = 0
  const seek = weaponTimeline(await load(watch), () => { steps++ }, () => { steps = 0 })
  return (clip, time, patch = {}) => {
    const { me, arm, frame, shots } = seek({ gun: 20, seed: 11, clip, time, ...patch })
    return { steps, frame, shots, act: me.act, aim: me.aim, speed: Math.hypot(me.vx, me.vz),
      mag: arm.mag, reserve: arm.reserve, capacity: capacity(arm), mods: arm.mods }
  }
}

test('The Picket bursts deterministically after a rewind or loadout change', async () => {
  const at = await player()
  const burst = at('fire', .45)
  assert.equal(burst.shots, 3)
  assert.equal(burst.mag, 27)
  assert.equal(at('fire', 1.38).shots, 9)
  assert.deepEqual(at('fire', .45), burst)
  assert.deepEqual(at('fire', .45, { grip: 'first', zoom: 2 }), burst)
  assert.equal(at('fire', .45, { mods: 1, refit: true }).capacity, 57)
  assert.deepEqual(at('fire', .45), burst)
})

test('Reload starts on cue, follows Watch timings and finishes every box and single-round weapon', async () => {
  const at = await player()
  assert.equal(at('reload', 0).act, 0)
  assert.equal(at('reload', .2).act, 2)
  assert.equal(at('reload', 1.35).mag, 0)
  assert.equal(at('reload', 1.35, { mods: 4 }).mag, 30)
  for (const [gun, g] of guns.entries()) {
    if (!g?.reserve) continue
    for (const mods of [0, 1023]) {
      const final = at('reload', 30, { gun, mods, refit: !!mods })
      assert.equal(final.mag, final.capacity, g.name)
      assert.equal(final.act, 0, g.name)
    }
  }
})

test('Inspect, aim and sprint play through real input and incompatible mods are filtered', async () => {
  const at = await player()
  assert.equal(at('inspect', .6).act, 6)
  assert.equal(at('inspect', 2.25).act, 0)
  assert.equal(at('aim', .6, { gun: 16 }).aim, 1)
  assert.equal(at('aim', 2.4, { gun: 16 }).aim, 0)
  assert.ok(at('sprint', 1.6).speed > 8)
  assert.equal(at('sprint', 2.4).speed, 0)
  assert.equal(at('idle', 0, { gun: 7, mods: 1023 }).mods, 0)
})
