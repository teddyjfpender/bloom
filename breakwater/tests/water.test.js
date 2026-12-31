import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load, rooms, sizeOf, view } from '../abi.js'
import { createWater } from '../place/water.js'

const code = new WebAssembly.Module(readFileSync(new URL('../wasm/sea.wasm', import.meta.url)))
async function grid() {
  const e = await load(code), [pack] = rooms(e, ['SeaPack', e.sea_words()])
  return { pack, run: () => e.sea(pack.ptr) }
}

async function shore() {
  const sea = await grid(), water = createWater({ scene: { add() {} }, sea })
  const data = new Float32Array(sizeOf('State')), state = view('State', data, new Uint32Array(data.buffer))
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  water.material.onBeforeCompile(shader)
  const frame = { state, me: state.me, foes: [], events: [], clock: 0, dt: 0 }
  const step = (dt = 1 / 60) => { frame.dt = dt; frame.clock += dt; water.step(frame) }
  return { ...sea, water, frame, step, wakes: shader.uniforms.wakes.value, map: shader.uniforms.sheet.value }
}

// Independent evaluation of the eight open-water waves in shader phase order.
const f = Math.fround
const waves = [
  [.196, .092, .210, 1.46], [.300, -.120, .120, 1.78], [.410, .330, .085, 2.27], [.735, .080, .050, 2.69],
  [.620, -.690, .040, 3.02], [1.310, .520, .022, 3.72], [1.050, -1.600, .016, 4.33], [2.350, .900, .010, 4.97]
].map(row => row.map(f))

test('the near grid follows the same crests as the open sea, including after six hours', async () => {
  const { pack: p, run } = await grid()
  p.dt = 1 / 30
  p.water = 1.6
  p.storm = 1
  p.ground.fill(-6)
  assert.equal(p.height.length, 144 * 116)
  for (const t of [0, .17, 960.31, 21600.87]) {
    p.clock = t
    run()
    let worst = 0
    for (let i = 0; i < p.height.length; i++) {
      const x = i % 144 * .5 - 35.75, z = Math.floor(i / 144) * .5 - 23.75
      let h = 0
      for (const [a, b, strength, rate] of waves) {
        const s = Math.sin(f(f(f(a * x) + f(b * z)) - f(rate * p.clock)))
        h += strength * (s + .28 * (s * s - .5))
      }
      worst = Math.max(worst, Math.abs(p.height[i] - (p.water + 1.245 * h)))
    }
    assert.ok(worst < .000002, `wave error at ${t}s was ${worst} m`)
  }
})

test('foam follows the highest actual neighbour through changing tides and all four borders', async () => {
  const { pack: p, run } = await grid()
  const width = 144, cells = p.height.length
  p.dt = 1 / 30
  p.storm = .87
  for (let i = 0; i < cells; i++) p.ground[i] = ((i * 17 + (i % width) * 7) % 67) * .05 - 2.6
  for (const tide of [-1.6, -.4, .35, -1.2]) {
    p.water = tide
    p.clock += .17
    const was = p.height.slice(), foam = p.foam.slice()
    run()
    for (let c = 0; c < cells; c++) {
      const h = p.height[c]
      if (h <= f(p.ground[c] - f(.05))) {
        assert.equal(p.foam[c], 0)
        continue
      }
      let high = -Infinity
      if (c % width) high = Math.max(high, p.ground[c - 1])
      if ((c + 1) % width) high = Math.max(high, p.ground[c + 1])
      if (c >= width) high = Math.max(high, p.ground[c - width])
      if (c + width < cells) high = Math.max(high, p.ground[c + width])
      const edge = f(h - high), crest = f(f(h - p.water) - .5)
      const rush = Math.min(1, Math.max(0, (h - was[c]) / p.dt * .9))
      let expected = foam[c] * (1 - .42 * p.dt)
      if (edge < f(.1)) expected = Math.max(expected, .22 + .75 * rush * (.4 + p.storm))
      else if (edge < f(.7)) expected = Math.max(expected, .55 * rush * (.3 + p.storm) * (1 - edge))
      if (crest > 0) expected = Math.max(expected, Math.min(1, crest * 1.6))
      assert.ok(Math.abs(p.foam[c] - expected) < .000002, `foam at ${c} with tide ${tide}`)
    }
  }
})

test('a stain can travel through initially empty rows in the same update', async () => {
  const { pack: p, run } = await grid()
  p.dt = .1
  p.wind[1] = 1
  p.blood[16] = 1
  p.pokes.set([3.25, 4.25, 1, 1])
  p.pokes_n = 1
  run()
  // An old stain on the top edge propagates three cells before thinning
  // below the transport threshold. The fresh poke spans rows 53 to 59.
  assert.ok(p.blood[3 * 144 + 16] > 0)
  assert.equal(p.blood[4 * 144 + 16], 0)
  assert.ok(p.blood[60 * 144 + 78] > 0)
  assert.equal(p.blood[61 * 144 + 16], 0)
})

test('splash bounds preserve fractional foam and blood footprints on all four edges', async () => {
  const { pack: p, run } = await grid()
  p.ground.fill(5)
  const marks = [[-36.1, -24.2, .6, 0], [35.92, 33.6, 1, 1], [0, -24, .2, 1], [-88, 52, 1, 0], [2.15, 10.94, .3, 0]]
  p.pokes.set(marks.flat())
  p.pokes_n = marks.length
  run()
  assert.equal(p.pokes_n, 0)
  for (let i = 0; i < p.height.length; i++) {
    const x = i % 144 * .5 - 35.75, z = Math.floor(i / 144) * .5 - 23.75
    let foam = 0, blood = 0
    for (const [a, b, strength, red] of marks) {
      const hit = strength * Math.max(0, 1 - Math.hypot(x - a, z - b) / (.6 + 1.2 * strength))
      if (red) blood += .6 * hit
      else foam += hit
    }
    assert.ok(Math.abs(p.foam[i] - foam) < .00001 && Math.abs(p.blood[i] - blood) < .00001)
  }
})

test('the keeper and the dead raise distinct wakes after wading, never from standing or a camera jump', async () => {
  const { frame, step, wakes } = await shore()
  const me = frame.me, foe = frame.state.foes[0]
  frame.foes.push(foe)
  frame.state.world.water = .25
  Object.assign(me, { x: 1, z: 4 })
  Object.assign(foe, { x: 5, z: 4 })
  const fresh = () => wakes.filter(r => r.z === 0).map(r => [r.x, r.y])
  step()
  me.x = 1.5
  step()
  assert.deepEqual(fresh(), [])
  me.x = 1.625
  foe.z = 4.75
  step()
  assert.deepEqual(fresh(), [[1.625, 4], [5, 4.75]])
  step()
  assert.deepEqual(fresh(), [])
  me.x = 20
  step()
  assert.deepEqual(fresh(), [])
  me.y = .3
  me.x++
  step()
  me.y = 0
  step()
  me.x++
  step(0)
  step()
  assert.deepEqual(fresh(), [])
})

test('a held view keeps its full water texture and only uploads again when the surface changes', async () => {
  const { frame, step, pack, map, water } = await shore()
  frame.state.world.water = -.65
  step(0)
  const { data, width, height } = map.image
  assert.deepEqual([width, height], [144, 116])
  assert.equal(data.buffer, pack.f.buffer)
  for (let i = 0; i < pack.height.length; i++) {
    assert.equal(data[4 * i], f(pack.height[i] - pack.water))
    assert.equal(data[4 * i + 1], pack.foam[i])
    assert.equal(data[4 * i + 2], pack.blood[i])
    assert.equal(data[4 * i + 3], pack.ground[i])
  }
  let version = map.version
  for (let i = 0; i < 10; i++) step(0)
  assert.equal(map.version, version)
  water.poke(-35.75, -23.75, 1)
  step(0)
  step(0)
  assert.equal(data[1], 1)
  assert.equal(map.version, ++version)
  frame.state.world.water = 1.25
  step(0)
  step(0)
  assert.equal(map.version, version + 1)
  water.poke(.25, .25, .75, 1)
  step()
  step()
  assert.equal(map.image.data, data)
  const marks = pack.blood.findIndex(value => value > 0)
  assert.ok(marks >= 0)
  assert.equal(data[marks * 4 + 2], pack.blood[marks])
})
