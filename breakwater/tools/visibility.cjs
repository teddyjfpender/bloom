// The first two Hands stay in view while a Crier raises a third. Count actual
// actor pixels in the scene buffer, where scenery and shadows have positive alpha.
const assert = require('node:assert/strict')

module.exports = async function visibility({ page, tap, shot }) {
  await tap(0)
  const samples = await page.evaluate(async () => {
    const { state, controls, camera, parts, lens, renderer } = bw
    const { Vector3 } = await import('three')
    await Promise.all([parts.world.rest, parts.hands.rest])
    bw.hold(true)
    bw.begin(11)
    bw.keep.taught = 9
    bw.menu.setView(0)
    state.world.phase_t = 1e6
    Object.assign(state.me, { x: 3.2, z: 7.2, act: 0 })
    controls.look.yaw = 0
    controls.look.pitch = -.13
    for (let i = 0; i < 5; i++) bw.draw(1 / 60)

    const xs = [1.52, 4.88, 3.2], z = 3.2, samples = []
    const step = parts.horde.step, render = renderer.render, gl = renderer.getContext()
    let frame = 0
    // Set the state Watch hands to the pose solver. The first frame of
    // recovery is already one tick past the beginning and has no earlier fall.
    parts.horde.step = f => {
      for (let i = 0; i < (frame < 4 ? 2 : 3); i++) {
        const rising = i === 2 && frame < 72
        Object.assign(f.shown.foes[i], {
          on: 1, kind: 0, size: 1, seed: 500 + i, x: xs[i], y: 0, z, yaw: 0,
          state: rising ? 7 : 1, way: rising ? 6 : 0, k: rising ? 1 + (frame - 3) / 69 : 0
        })
      }
      step(f)
    }
    renderer.render = function (scene, cam) {
      render.call(this, scene, cam)
      const rt = this.getRenderTarget()
      if (scene !== bw.scene || rt?.texture !== lens.air.colour.value || ![3, 4, 38, 71, 120].includes(frame)) return
      const { width, height } = rt, pixels = new Float32Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, pixels)
      if (gl.getError()) throw Error('Cannot read the scene buffer')
      const bodies = xs.map(x => {
        const ndc = new Vector3(x, 1, z).project(camera)
        const centre = Math.round((ndc.x * .5 + .5) * width), radius = Math.floor(height * .072)
        let count = 0
        for (let y = 0; y < height; y++) for (let col = centre - radius; col < centre + radius; col++) {
          if (pixels[4 * (y * width + col) + 3] < 0) count++
        }
        return count
      })
      samples.push({ frame, bodies })
    }
    try {
      for (; frame <= 120; frame++) {
        bw.draw(1 / 60)
        if (frame % 8 === 0) await new Promise(requestAnimationFrame)
      }
    } finally {
      parts.horde.step = step
      renderer.render = render
    }
    return samples
  })
  await shot('revival')
  console.log('Actor pixels during revival', samples)
  assert.equal(samples.length, 5)
  for (const { frame, bodies } of samples) {
    assert.deepEqual(bodies.map(count => count > 100), [true, true, frame >= 4], 'actor visibility at frame ' + frame)
  }
}
