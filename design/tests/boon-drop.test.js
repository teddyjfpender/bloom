import test from 'node:test'
import assert from 'node:assert/strict'
import { createBoonDrops } from '../boon-drop.js'
import { burn, douse, flares } from '../flares.js'

function setup(t) {
  const layer = createBoonDrops()
  t.after(() => { layer.dispose(); douse() })
  const [medal, halo] = layer.root.children
  const { anchor, signal } = medal.geometry.attributes
  const drop = { id: 'altar', kind: 'boon', x: 3, z: -7, age: 0, ready: false, near: false }
  const state = { x: 3, z: -6, rewards: [drop], reward: drop }
  return { ...layer, medal, halo, anchor, signal, state, drop }
}

test('a reward rises from its actual trigger, lights the floor and only opens when ready', t => {
  const { update, state, drop, halo, anchor, signal } = setup(t)
  assert.equal(halo.material.uniforms.reach.value, 2.35)
  let y = 0
  for (const age of [0, .4, .89, 1.35]) {
    drop.age = age
    update(state)
    assert.equal(anchor.getX(0), drop.x)
    assert.equal(anchor.getZ(0), drop.z)
    assert.ok(anchor.getY(0) > y)
    y = anchor.getY(0)
    assert.ok(signal.getZ(0) < 1)
  }
  assert.ok(y > 1.7 && y < 2)
  const ordinary = signal.getZ(0)
  drop.delay = 2.62
  update(state)
  assert.ok(signal.getZ(0) < ordinary)
  drop.age = drop.delay
  drop.ready = true
  update(state)
  assert.equal(signal.getZ(0), 1)
  const light = signal.getY(0)
  drop.near = true
  douse()
  update(state)
  assert.ok(signal.getY(0) > light)
  assert.equal(burn(1/60, state.x, state.z), 1)
  const at = flares.flareAt.value[0]
  assert.equal(at.x, drop.x)
  assert.equal(at.z, drop.z)
  const energy = signal.getY(0)
  update(state, true)
  assert.ok(signal.getY(0) < energy)
  assert.ok(halo.material.uniforms.motion.value < .5)
  assert.equal(signal.getZ(0), 1)
})

test('both prewarmed meshes share five rewards and survive pickup, scene changes and reset', t => {
  const { update, clear, root, medal, halo, anchor, signal, state, drop } = setup(t)
  assert.equal(root.visible, false)
  const meshes = root.children.slice()
  assert.equal(meshes.length, 2)
  const materials = meshes.map(m => m.material)
  state.rewards = Array.from({ length: 5 }, (_, i) => ({
    ...drop, id: i, x: i, kind: i === 2 ? 'route' : 'boon', age: 4, ready: true, near: true
  }))
  state.reward = state.rewards[2]
  update(state)
  for (const { geometry } of meshes) {
    assert.equal(geometry.instanceCount, 5)
    assert.equal(geometry.attributes.anchor, anchor)
    assert.equal(geometry.attributes.signal, signal)
    assert.ok(geometry.index.array.every(i => i < geometry.attributes.position.count))
    for (const a of Object.values(geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
  }
  assert.equal(signal.getW(2), 1)
  assert.ok(signal.getY(2) > signal.getY(1))
  state.rewards.splice(2, 1)
  state.reward = null
  update(state)
  assert.equal(medal.geometry.instanceCount, 4)
  assert.equal(halo.geometry.instanceCount, 4)
  assert.equal(signal.getW(2), 0)
  assert.equal(anchor.getX(2), 3)
  for (const idle of [null, {}, { rewards: [] }]) {
    update(idle)
    assert.equal(root.visible, false)
    assert.ok(meshes.every(m => !m.geometry.instanceCount))
    update(state)
    assert.ok(root.visible)
  }
  clear()
  assert.equal(root.visible, false)
  meshes.forEach((m, i) => {
    assert.equal(root.children[i], m)
    assert.equal(m.material, materials[i])
  })
})
