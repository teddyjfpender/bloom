// Played by drive.cjs in a fresh browser. Use actual menu clicks, physical
// keyboard events and the simulated DualSense, then step the live client at
// exactly 60 Hz. No wall-clock sleep is used to measure simulation response.
const assert = require('node:assert/strict')
module.exports = async function feel({ page, tap, shot }) {
  const click = id => page.locator('#' + id).click()
  const text = id => page.locator('#' + id + ' small').textContent()
  await click('settings')
  await shot('settings')
  const slider = page.locator('#set-blur')
  const savedBlur = await text('set-blur')
  await click('set-steady')
  for (const id of ['blur','shake','bob','surge']) assert.ok(await page.locator('#set-' + id).isDisabled())
  await click('set-steady')
  assert.ok(await slider.isEnabled())
  assert.equal(await text('set-blur'),savedBlur)
  await click('keyboard')
  await click('bind-reload')
  await page.keyboard.press('KeyF')
  assert.equal(await text('bind-use'), 'R')
  assert.equal(await text('bind-reload'), 'F')
  await shot('keys')
  await click('back')
  await click('controller')
  await click('bind-use'); await tap(4)
  assert.equal(await text('bind-use'), 'L1')
  assert.equal(await text('bind-belt'), 'R1')
  await shot('controller')
  await click('back')
  await click('back')
  await page.locator('#start').focus()
  await tap(0)
  const timings = await page.evaluate(async () => {
    if (document.body.dataset.view !== 'play') throw Error('Could not start')
    await bw.parts.hands.rest
    bw.hold(true)
    const { state:s, controls, camera, eye, menu } = bw
    const draw = () => bw.draw(1/60)
    const reset = () => {
      pad.buttons.forEach((b,i) => press(i,false)); pad.axes.fill(0)
      bw.begin(11); s.world.phase_t = 1e6; Object.assign(s.me,{ x:3.2,z:8 }); controls.look.yaw = 0
      s.me.act=0; draw(); draw()
    }
    const until = test => {
      for(let n=1;n<=60;n++) { draw(); if (test()) return n }
      throw Error('Did not finish in a second ' + String(test))
    }
    const result = []
    for (const view of [0,1]) {
      reset(); menu.setView(view)
      for (let i=0;i<12;i++) draw()
      const base = eye.wide
      pad.axes[1]=-1; press(10,true)
      const start=until(()=>-s.me.vz>=8.4*.95)
      press(10,false)
      for(let i=0;i<8;i++) draw()
      press(6,true)
      const aim=until(()=>s.me.aim>=.999 && eye.wide <= base/1.28+.15)
      press(6,false); pad.axes[1]=0
      const lower=until(()=>s.me.aim<=.001 && eye.wide>=base-.15)
      reset(); pad.axes[1]=-1; press(10,true)
      for(let i=0;i<13;i++) draw()
      const mag=s.arms[0].mag
      press(7,true)
      const shoot=until(()=>s.arms[0].mag<mag)
      const frame = bw.parts.hands.muzzle.clone().project(camera)
      reset(); pad.axes[2]=1
      const turn=until(()=>Math.abs(controls.look.yaw)>=Math.PI/2)
      reset()
      press(4,true); draw()
      const useButton = s.input.held
      press(4,false); draw()
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF'})); draw()
      const key = s.input.held
      dispatchEvent(new KeyboardEvent('keyup',{code:'KeyF'}))
      result.push({ view, start, aim, lower, shoot, turn, useButton, key, muzzle:frame.toArray() })
    }
    menu.setView(0); reset(); for(let i=0;i<12;i++) draw()
    return result
  })
  for (const t of timings) {
    assert.ok(t.start<=5 && t.aim===7 && t.lower===5 && t.shoot===1 && t.turn<=15, JSON.stringify(t))
    assert.ok(t.useButton & 128 && t.key & 32, 'The remapped use and reload buttons reach Watch')
    assert.ok(t.muzzle.every(Number.isFinite))
  }
  console.log('Live client response in 60 Hz steps',timings)
  // Render the same film twice with the shutter open and closed. Inspect
  // pre-grade pixels to exclude random grain, and history alpha to identify
  // screen regions. Count the changed pixels, including across the gun.
  const report = await page.evaluate(async () => {
    const { renderer:r, controls, lens, state:s } = bw
    const draw = () => bw.draw(1/60)
    s.world.phase_t = 1e6
    const enemy = s.foes[0]
    Object.assign(enemy,{ on:1, state:1, kind:0, hp:5000, hp_max:5000, size:1, x:4.64, y:0, z:3, yaw:Math.PI, seed:18 })
    for(let i=0;i<5;i++) draw()
    const render = r.render.bind(r)
    let pass, history, target
    r.render = (m,c) => {
      const u=m.material?.uniforms
      if (u?.wasSeen) history=r.getRenderTarget()
      if (u?.shutter) { pass=[m,c]; target=r.getRenderTarget() }
      render(m,c)
    }
    controls.look.yaw -= .069; draw(); r.render=render
    const u=pass[0].material.uniforms, open=u.shutter.value
    if(!target || history.texture!==u.from.value) throw Error('Missing history or film')
    const gl=r.getContext(), { width:w, height:h }=history
    const finish = new Uint8Array(4)
    const read=(rt,x,y,width,height)=> {
      const pixels=rt===history ? new Float32Array(width*height*4) : new Uint8Array(width*height*4)
      r.setRenderTarget(rt)
      gl.readPixels(x,y,width,height,gl.RGBA,rt===history?gl.FLOAT:gl.UNSIGNED_BYTE,pixels)
      if(gl.getError()) throw Error('Could not read linear half float target')
      return pixels
    }
    const repeat = (value,n=1) => {
      u.shutter.value=value
      r.setRenderTarget(target)
      const start=performance.now()
      for(let i=0;i<n;i++) render(...pass)
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,finish)
      return (performance.now()-start)/n
    }
    const rect=[Math.floor(w*.37),0,Math.floor(w*.55),Math.floor(h*.75)]
    const before=read(history,...rect)
    repeat(0); const off=read(target,...rect)
    repeat(open); const on=read(target,...rect)
    let held=0, blurredGun=0, world=0, body=0, bodyMoves=0, blurredCenter=0
    const vectors=new Set()
    for(let j=0;j<before.length;j+=4){
      const delta=Math.max(Math.abs(on[j]-off[j]),Math.abs(on[j+1]-off[j+1]),Math.abs(on[j+2]-off[j+2]))
      const alpha=before[j+3], changed=delta>.0005
      if(!Number.isFinite(alpha+delta)) throw Error('Non-finite motion data')
      if(alpha===0){ held++; if(changed) blurredGun++ }
      else if(alpha<0){ body++; vectors.add(alpha); if(changed) bodyMoves++ }
      else if(changed) world++
      const x=rect[0]+(j/4)%rect[2]-w/2,y=Math.floor(j/4/rect[2])-h/2
      if(changed && Math.hypot(x,y)<h*.04) blurredCenter++
    }
    // Alternate order to limit drift. The readback fences each batch.
    const cost=[]
    for(let i=0;i<11;i++){
      const n=8, diff=i%2 ? repeat(open,n)-repeat(0,n) : -repeat(0,n)+repeat(open,n)
      cost.push(+diff.toFixed(3))
    }
    u.shutter.value=open; r.setRenderTarget(null)
    bw.draw(.08); const hitch=lens.shutter
    controls.look.yaw+=1; draw(); const cut=lens.shutter
    draw()
    return { w,h,open,held,blurredGun,world,body,bodyMoves,vectors:vectors.size,blurredCenter,hitch,cut,medianFilmDeltaMs:cost.sort((a,b)=>a-b)[5] }
  })
  console.log('Shutter versus the same frame with blur off', report)
  assert.ok(report.open>.33 && report.open<=.5)
  assert.ok(report.held>50 && !report.blurredGun && !report.blurredCenter && report.world>100)
  assert.ok(report.body>100 && report.vectors>4 && report.bodyMoves>10)
  assert.equal(report.hitch+report.cut,0)
}
