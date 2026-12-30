import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../casts.js'
import { createZombies } from '../breakwater/zombies.js'
import { defaults, clips, enemies } from '../breakwater/review.js'
import { keyOf } from '../../breakwater/view/foundry.js'

async function fixture(t) {
  const binary = new URL('../../breakwater/casts/dead.bin', import.meta.url)
  const made = new Map(unpack(gunzipSync(readFileSync(binary))).casts)
  const foundry = { made, pack: async () => made.size, get: (...args) => made.get(keyOf(...args)) }
  t.mock.method(globalThis, 'fetch', async path => new Response(readFileSync(path)))
  const camera = new T.PerspectiveCamera(32, 1.5, .02, 80), scene = new T.Scene()
  const stage = await createZombies({ camera, scene, foundry })
  // Check the palette actually submitted to the game's skin shader.
  const actor = scene.getObjectByName('dead'), shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  actor.children[0].material.onBeforeCompile(shader)
  const { data, width } = shader.uniforms.bones.value.image
  function sample(v, time) {
    stage.pose({ ...defaults, ...v, time })
    const start = data[354] ? 0 : 32 * width * 4
    const pose = data.slice(start, start + 368)
    assert.equal(pose[354], 1)
    assert.equal(pose[352], v.enemy)
    assert.ok(pose.every(Number.isFinite))
    assert.ok(stage.metrics().Triangles > 1000)
    return pose
  }
  return { scene, camera, stage, sample }
}

test('all eight kinds scrub and loop the same Blood poses after changing clips or seeds', async t => {
  const { stage, sample } = await fixture(t)
  for (const enemy of enemies) for (const clip of clips.zombie) {
    const v = { enemy, clip }, d = stage.duration(v)
    const first = sample(v, 0), mid = sample(v, d * .55)
    assert.notDeepEqual(first.slice(0, 352), mid.slice(0, 352))
    assert.deepEqual(sample(v, d), first)
    sample({ ...v, seed: 241 }, .32)
    assert.deepEqual(sample(v, d * .55), mid)
    const end = sample({ ...v, playing: false }, d)
    if (clip === 'fall') assert.ok(!first[367] && end[367] && end[7] < first[7] - .2)
    if (clip === 'revive') assert.ok(first[367] && !end[367] && end[7] > first[7] + .2)
    if (clip === 'idle' || clip === 'attack') {
      for (let i = 0; i < 16; i++) for (const j of [3, 7, 11]) {
        assert.ok(Math.abs(first[i * 16 + j] - end[i * 16 + j]) < .025)
      }
    }
  }
})

test('orbit, zoom and overlays leave the captured pose untouched', async t => {
  const { scene, camera, sample } = await fixture(t)
  const v = { enemy: 6, clip: 'run' }
  const before = sample(v, .63), position = camera.position.clone()
  for (const overlay of ['skeleton', 'wireframe', 'none']) {
    const after = sample({ ...v, overlay, azimuth: 150, elevation: 42, zoom: 2 }, .63)
    assert.deepEqual(after, before)
    assert.notDeepEqual(camera.position, position)
    assert.equal(scene.getObjectByName('Wire overlay').visible, overlay === 'wireframe')
    assert.equal(scene.getObjectByName('Joint overlay').visible, overlay === 'skeleton')
  }
})

test('the acceleration clip starts and finishes at rest, reaches a sprint and scrubs back through braking', async t => {
  const { stage, sample } = await fixture(t)
  for (const enemy of enemies) {
    const v = { enemy, clip: 'accelerate', playing: false }
    const speed = () => parseFloat(stage.metrics().Speed)
    const acceleration = () => parseFloat(stage.metrics().Acceleration)
    sample(v, .1)
    assert.equal(speed(), 0)
    sample(v, .45)
    assert.ok(acceleration() > 0)
    const starting = speed()
    sample(v, 1.7)
    assert.ok(speed() > starting && acceleration() === 0)
    const braking = sample(v, 2.55)
    assert.ok(acceleration() < 0)
    sample(v, stage.duration(v))
    assert.equal(speed(), 0)
    assert.deepEqual(sample(v, 2.55), braking)
  }
})
