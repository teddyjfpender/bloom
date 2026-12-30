// Verify what a player can actually see from the original start. Sample the
// actor channel before postprocessing, so a shadow or lamp cannot count.
const assert = require('node:assert/strict')
module.exports = async function arrival({ page,tap,shot }) {
  await tap(0)
  await page.evaluate(async () => {
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.settings.entries = 'nearby'
    bw.keep.taught = 9
    bw.begin(11)
    bw.menu.setView(0)
    bw.ask(3,1)
    const { renderer, lens, scene, camera } = bw
    const render = renderer.render, gl = renderer.getContext()
    const { Vector3 } = await import('three')
    let tick = 0, measure = false, pixels, count
    renderer.render = function(s,cam) {
      render.call(this,s,cam)
      if (!measure || s !== scene || cam !== camera) return
      const rt = this.getRenderTarget()
      if (rt?.texture !== lens.air.colour.value) return
      const f = bw.state.foes[0], p = new Vector3(f.x,f.y + 1.1,f.z).project(camera)
      const { width, height } = rt
      const w = Math.ceil(.052*height), h = 2*w
      const x = Math.round(width*(.5+.5*p.x)-w/2), y = Math.round(height*(.5+.5*p.y)-h/2)
      if (x < 0 || x+w > width || y < 0 || y+h > height) throw Error('First entrance out of view')
      pixels = pixels?.length === w*h*4 ? pixels : new Float32Array(w*h*4)
      gl.readPixels(x,y,w,h,gl.RGBA,gl.FLOAT,pixels)
      if (gl.getError()) throw Error('Cannot read the scene buffer')
      count = 0
      for (let k=3; k<pixels.length; k+=4) if (pixels[k] < 0) count++
    }
    window.stopCounting = () => { renderer.render = render }
    window.advanceTo = n => {
      const f = bw.state.foes[0]
      count = -1
      for (;tick<n;tick++) {
        measure = tick === n-1
        bw.draw(1/60)
        if (tick%6===0) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
      }
      return [count,f.state,f.k,document.querySelector('#arrival').hidden]
    }
  })
  const samples = {}
  for (const [name,t] of [['warning',43],['climbing',70],['crossing',87],['landing',119],['pursuit',155]]) {
    const [pixels,state,u,hidden] = await page.evaluate(t => advanceTo(t),t)
    samples[name] = pixels
    await shot(name)
    if (name === 'warning') {
      assert.ok(!hidden && u===0 && state===0)
      assert.equal(pixels,0,'the warning should precede the body')
    } else {
      assert.ok(pixels>50, name + ' has ' + pixels + ' actor pixels')
      assert.equal(state, name==='pursuit' ? 1 : 0)
    }
  }
  console.log('Actor pixels at the first breach',samples)
  // Give the last distant crawler a quiet five seconds. Run the lead-in
  // without drawing, then check the real event and subtitle in the page.
  await page.evaluate(() => {
    stopCounting()
    bw.begin(12)
    const s = bw.state
    Object.assign(s.world,{ phase:1, left:0, open:511, round:8 })
    Object.assign(s.foes[0],{ x:-18, y:0, z:-11, on:1, size:1, hp:100, hp_max:100, lost:8, state:6, seed:29 })
    for (let t=0;t<299;t++) { s.input.seq++; bw.watch.tick(s.ptr) }
    bw.draw(1/60)
  })
  const left = page.locator('#left')
  assert.equal(await left.innerText(),'1 left · Heard near Mess')
  await shot('last-heard')
  await page.evaluate(() => { bw.keep.settings.subs = false; bw.draw(1/60) })
  assert.equal(await left.innerText(),'1 left')
}
