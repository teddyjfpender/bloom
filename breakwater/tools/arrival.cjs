// Verify what a player can actually see from the original start. Sample the
// actor channel before postprocessing, so a shadow or lamp cannot count.
const assert = require('node:assert/strict')
module.exports = async function arrival({ page,tap,shot,shutter=false }) {
  await tap(0)
  await page.evaluate(async shutter => {
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.settings.entries = 'nearby'
    bw.keep.taught = 9
    bw.begin(shutter ? 2 : 11)
    bw.menu.setView(0)
    if (shutter) {
      // The first regular arrival on this route is at the yard store.
      // A bare sill represents an opening used earlier in the night.
      bw.state.world.boards=0
      Object.assign(bw.state.me,{x:0,z:14.8,y:0})
      Object.assign(bw.controls.look,{yaw:Math.PI/2,pitch:-.022})
    }
    bw.ask(3,shutter ? 6 : 1)
    const { renderer, lens, scene, camera } = bw
    const render = renderer.render, gl = renderer.getContext()
    const { Vector3 } = await import('three')
    let tick = 0, measure = false, pixels, count
    renderer.render = function(s,cam) {
      render.call(this,s,cam)
      if (!measure || s !== scene || cam !== camera) return
      const rt = this.getRenderTarget()
      if (rt?.texture !== lens.air.colour.value) return
      // During the lunge the torso drops below the view. Sample the
      // actual head hitbox from Watch as it approaches the reticle.
      const f = bw.state.foes[0], head = axis=>bw.watch.head_at(bw.state.ptr,0,axis)
      const p = (shutter ? new Vector3(-10,1.4,14.8) : tick>204 ? new Vector3(head(0),head(1),head(2)) : new Vector3(f.x,f.y+1.1,f.z)).project(camera)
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
  },shutter)
  const samples = {}
  if (shutter) {
    for (const [name,t] of [['warning',37],['rising',51],['sill',68],['vault',84],['landing',113]]) {
      const [pixels,state,u,hidden]=await page.evaluate(t=>advanceTo(t),t)
      samples[name]=pixels
      await shot(name)
      if (name==='warning') {
        assert.ok(!hidden && !u && state===0)
        assert.equal(await page.evaluate(()=>bw.state.foes[0].way),3)
        assert.equal(pixels,0,'a full body cannot precede the window cue')
      } else {
        assert.ok(pixels>30,name+' lost the body inside the window')
        assert.equal(state,name==='landing' ? 1 : 0)
      }
    }
    await page.evaluate(()=>stopCounting())
    console.log('Actor pixels through the open yard window',samples)
    return
  }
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
  // Keep watching the same body from its run into the shoulder drop.
  // A sustained sprint should be readable before any damage is possible.
  for (const [name,t] of [['closing',225],['sprint',247],['windup',276],['strike',296]]) {
    const [pixels,state] = await page.evaluate(t=>advanceTo(t),t)
    const [v,hp] = await page.evaluate(()=>{
      const f=bw.state.foes[0]
      return [Math.hypot(f.vx,f.vz),bw.state.me.hp]
    })
    assert.ok(pixels>100, name+' lost the runner')
    samples[name] = pixels
    if (name==='sprint' || name==='closing') assert.ok(state===1 && v>6)
    if (name==='windup') assert.equal(state,2)
    assert.equal(hp,100,name+' hit before the tell')
    await shot(name)
  }
  console.log('Actor pixels at the first breach',samples)
  // Turn our back on the same attack. The red arrow should start
  // during the windup, then give way to the real direction of damage.
  const lead=await page.evaluate(()=>{
    stopCounting()
    const s=bw.state, f=s.foes[0]
    const dx=f.x-s.me.x,dz=f.z-s.me.z
    bw.controls.look.yaw=Math.atan2(dx,dz)
    // This is the last tick before contact. Draw the turn without advancing the attack.
    bw.draw(0)
    return [s.me.hp,f.state,document.querySelectorAll('#where .strike:not([hidden])').length]
  })
  assert.deepEqual(lead,[100,2,1])
  await shot('turn-away')
  const landed=await page.evaluate(()=>{
    const s=bw.state
    for(let n=0;n<30 && s.me.hp>=100;n++) bw.draw(1/60)
    const damage=document.querySelector('#where .hurt:not([hidden])')
    const e=s.events.slice(0,s.event_count).find(x=>x.tag===50)
    if(!e || !damage) return [s.me.hp,false]
    const angle=Math.atan2(e.nx,-e.nz)+bw.controls.look.yaw
    const seen=parseFloat(damage.style.transform.split('(')[1])
    return [s.me.hp,Math.cos(seen-angle)>.9999]
  })
  assert.ok(landed[0]<100 && landed[1],JSON.stringify(landed))
  await shot('direction')
  // Give the last distant crawler a quiet five seconds. Run the lead-in
  // without drawing, then check the real event and subtitle in the page.
  await page.evaluate(() => {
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
