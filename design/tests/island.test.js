import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { start } from '../../breakwater/tests/rig.js'
import { map } from '../../breakwater/data/map.js'
import { defaults } from '../breakwater/review.js'
import { createIsland, locations, submittedBodies } from '../breakwater/island.js'

// Exercise the viewport contract with the real Watch state and camera. The
// browser supplies the canvas and GL passes in the full studio.
async function fixture() {
  const { s, ask, tick } = start(11)
  const frame = new EventTarget(), doc = new EventTarget(), win = new EventTarget()
  const camera = new T.PerspectiveCamera(57, 16 / 9, .05, 400)
  const scene = new T.Scene(), root = new T.Group(), hands = new T.Group()
  scene.add(root, hands)
  const step = () => {}, draws = []
  const bw = {
    camera, scene, state: s, ask, controls: { look: { yaw: 0, pitch: 0 }, clear: step },
    renderer: { domElement: { width: 640, height: 360 } }, lens: { reset: step, render: step, frame: {} },
    parts: { world: { root, batches: [], step }, light: { sun: new T.DirectionalLight(), step },
      weather: { step }, water: { step }, impact: { step }, flares: { step }, hands: {} },
    keep: {}, menu: { setView: step }, sound: { volume: step }, hold: on => assert.equal(on, true),
    begin: seed => assert.equal(seed, 11),
    draw(dt) { draws.push(dt); if (dt === 1 / 60) tick() }
  }
  Object.assign(doc, { documentElement: { dataset: { ready: 1 } }, body: { dataset: {} },
    getElementById: () => ({}), createElement: () => ({ getContext: () => ({ drawImage: step }) }) })
  Object.assign(win, { bw })
  Object.assign(frame, { contentDocument: doc, contentWindow: win, ownerDocument: {} })
  const island = await createIsland({ frame })
  return { island, frame, win, s, hands, camera, draws }
}

test('each island station has an orbit camera, independent power and door controls and a frozen simulation', async () => {
  const { island, s, frame, hands, camera } = await fixture()
  for (const { id, name } of map.floors) assert.equal(locations[id], name)
  for (const location of Object.keys(locations)) {
    const v = { ...defaults, subject: 'map', location, playing: false }
    island.pose(v, 0)
    const from = camera.position.clone()
    island.pose({ ...v, azimuth: 80, elevation: 20, zoom: 2, open: true, power: false, night: true }, 0)
    assert.ok(camera.position.distanceTo(from) > .1, location)
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
    assert.ok(camera.zoom > 1)
    assert.equal(s.world.open, 511)
    assert.equal(s.world.power, 0)
    assert.equal(island.metrics().Light, 'Night')
  }
  assert.equal(frame.inert, true)
  assert.equal(hands.visible, false)
  assert.equal(s.input.seq, 0)
})

test('a paused playtest accepts a single step at unchanged time, and capture cannot consume a tick', async () => {
  const { island, frame, win, s, draws } = await fixture()
  const v = { ...defaults, subject: 'play', round: 7, playing: false, mods: 19, gun: 20, refit: true }
  island.pose(v, 0)
  assert.equal(s.world.round, 7)
  assert.equal(s.arms[0].mag, 57)
  assert.equal(s.arms[0].reserve, 270)
  assert.equal(s.me.act, 0)
  island.pose(v, 1 / 60)
  island.pose(v, 0)
  const capture = island.capture(320)
  assert.deepEqual([capture.width, capture.height], [320, 180])
  assert.deepEqual(draws, [0, 1 / 60])
  assert.equal(s.input.seq, 1)
  island.pose({ ...v, playing: true }, 0)
  assert.equal(frame.inert, false)
  let pauses = 0
  frame.addEventListener('islandpause', () => pauses++)
  win.dispatchEvent(new Event('blur'))
  island.sleep()
  assert.equal(pauses, 1)
  assert.equal(frame.inert, true)
})

test('playtest notes count a body once across detail levels and ignore shadow-only rows', () => {
  const mesh = (actors, shadow = false) => ({
    visible:true, castShadow:shadow, geometry:{ instanceCount:actors.length, attributes:{ pick:{ getX:i => actors[i] } } }
  })
  const group = { visible:true, children:[mesh([0, 1, 2], true), mesh([0, 2]), mesh([2]), { ...mesh([3]), visible:false }] }
  assert.deepEqual([...submittedBodies(group)], [0, 2])
  group.visible = false
  assert.equal(submittedBodies(group).size, 0)
})
