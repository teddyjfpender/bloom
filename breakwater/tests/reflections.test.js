import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createReflections } from '../arms/reflections.js'
import { createSkin } from '../arms/skin.js'
import { panes } from '../place/kit.js'
import { doors } from '../data/map.js'

const sample = ({ texture: { image: { width, height, data } } }, azimuth, elevation) => {
  const x = Math.floor(width * azimuth), y = Math.floor(height * (.5 + .5 * elevation))
  const offset = (y * width + x) * 4
  return Array.from(data.subarray(offset, offset + 4))
}

test('roof coverage, water and sky are stable while the eye turns', () => {
  const p = createReflections(), world = { water: -1.6 }
  const source = p.texture.image.data
  assert.ok(source.byteLength <= 16384)
  assert.equal(p.texture.wrapS, T.RepeatWrapping)
  assert.ok(p.texture.generateMipmaps)
  assert.equal(p.update(0, 1.62, 7, world), true)
  assert.equal(sample(p, .5, .94)[0], 255)
  assert.equal(sample(p, .5, -.94)[0], 0)
  const version = p.texture.version
  assert.equal(p.update(.02, 1.62, 7, { ...world, power: 1 }), false)
  assert.equal(p.texture.version, version, 'lamp changes should not trigger a geometry upload')
  assert.equal(p.update(-22, 1.62, -10, world), true)
  assert.equal(sample(p, .5, .94)[0], 0)
  assert.equal(p.texture.image.data, source)
  assert.equal(p.update(-13, -.38, 20, world), true)
  const depth = sample(p, 0, -.94)[3]
  assert.equal(p.update(-13, -.38, 20, { water: -.8 }), true)
  assert.ok(sample(p, 0, -.94)[3] > depth)
})

test('the reflection follows a door and its temporary closure, including while stationary', () => {
  const p = createReflections(), open = 1 << doors.find(d => d.id === 'D1').bit
  const west = () => sample(p, .5, .02)
  p.update(-8, 1.62, 6, {})
  const closed = west()
  assert.equal(p.update(-8, 1.62, 6, { open }), true)
  assert.ok(west()[3] < closed[3], 'open passage should reflect a more distant surface')
  assert.equal(p.update(-8, 1.62, 6, { open, shut: open }), true)
  assert.deepEqual(west(), closed)
})

test('rebuilding a window darkens only the affected bearings', () => {
  const p = createReflections()
  const pane = panes.find(p => p.x === -30 && p.z === -12)
  p.update(-27, 1.62, -12, { boards: 0 })
  const before = sample(p, 0, 0)
  assert.equal(sample(p, .5, 0)[0], 255)
  p.update(-27, 1.62, -12, { boards: 5 << (3 * pane.n) })
  assert.equal(sample(p, .5, 0)[0], 0)
  assert.deepEqual(sample(p, 0, 0), before)
})

test('opaque and glass materials share one directional texture and the baked lighting sample', () => {
  const probes = new Set()
  for (const glass of [false, true]) {
    const { face } = createSkin({ joints: null, table: [], glass })
    const s = { ...T.ShaderLib.standard, uniforms: {} }
    face.onBeforeCompile(s)
    probes.add(s.uniforms.harbourView.value)
    const at = s.fragmentShader.indexOf('air=airAt(')
    const local = s.fragmentShader.indexOf('building=reflectStation(')
    assert.ok(at > 0 && at < local && local < s.fragmentShader.indexOf('#include <lights_fragment_end>'))
    assert.equal(s.fragmentShader.match(/air=airAt\(/g)?.length, 1)
  }
  assert.equal(probes.size, 1)
})
