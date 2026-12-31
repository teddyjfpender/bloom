// Menu, modal, input and story rendering. Combat has its own live tests.
const assert = require('node:assert/strict')
module.exports = async function runs({ page, tap, shot, rest }) {
  const active = () => page.evaluate(()=>document.activeElement?.id)
  const view = name => page.waitForFunction(n=>document.body.dataset.view===n,name,{timeout:65000})
  const normal = page.viewportSize()
  await tap(13)
  assert.equal(await active(),'armoury')
  await tap(15)
  assert.equal(await active(),'runs')
  await tap(0)
  assert.equal(await active(),'watch-0')
  await shot('runs')
  for (const [width,height] of [[390,844],[768,600],[1280,720]]) {
    await page.setViewportSize({width,height})
    const overflow = await page.evaluate(()=>[document.querySelector('#menu'),...document.querySelectorAll('.runs button')]
      .filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.id))
    assert.deepEqual(overflow,[])
  }
  await page.setViewportSize(normal)
  await page.keyboard.press('ArrowRight')
  assert.equal(await active(),'watch-1')
  await page.keyboard.press('Enter')
  assert.equal(await active(),'start')
  await page.locator('#armoury').click()
  await page.locator('#equip-23').click()
  await shot('loadout')
  await page.reload()
  await page.waitForFunction(()=>document.documentElement.dataset.ready)
  await page.waitForFunction(()=>bw.state.mission.mode===1)
  assert.equal(await page.evaluate(()=>bw.state.arms[0].id),23)
  await tap(0)
  await view('play')
  // Fast-forward the opening wave. Leave the choice, portrait, cards and
  // button edges to the normal page. Never set spare[1] from JavaScript.
  async function clear() {
    await page.evaluate(()=>{
      const { state:s,watch } = bw
      for(let i=0;i<4000 && !s.world.spare[1];i++) {
        for (const f of s.foes) if (f.on && f.state) { f.on=0; f.state=8 }
        s.me.hp=s.me.hp_max
        watch.tick(s.ptr)
      }
    })
    await view('branch')
    const at = await page.evaluate(()=>bw.state.world.clock)
    await rest(180)
    assert.equal(await page.evaluate(()=>bw.state.world.clock),at)
  }
  await clear()
  assert.equal(await active(),'pick0')
  await shot('choice')
  await tap(15)
  assert.equal(await active(),'pick1')
  await tap(0)
  await view('play')
  assert.deepEqual(await page.evaluate(()=>[bw.state.mission.route,bw.state.mission.post]),[2,2])
  await rest(600)
  await shot('orders')
  await tap(13)
  await view('log')
  await shot('mission-map')
  await page.locator('#log nav button').nth(1).click()
  await shot('journal')
  await tap(1)
  await view('play')

  // The live mission controls cargo interaction. Stand inside its real
  // pickup radius and keep the pad bumper down until the case disappears.
  await page.evaluate(async ()=>{
    const { heightAt } = await import('/breakwater/data/map.js')
    const { posts } = await import('/breakwater/data/runs.js')
    window.visitPost = (id,dx,dz,pitch=0)=>{
      const p=posts[id], x=p.x+dx,z=p.z+dz, y=heightAt(x,z)
      if (!Number.isFinite(y)) throw Error('Visit off land')
      Object.assign(bw.state.me,{x,y,z,vx:0,vy:0,vz:0})
      bw.controls.look.pitch=pitch
      bw.controls.look.yaw=Math.atan2(dx,dz)
    }
    window.passTime = (ticks,until)=>{
      const { state:s,watch } = bw
      for (let i=0;i<ticks && !s.world.over && !until?.();i++) {
        for (const f of s.foes) if (f.on && f.state) { f.on=0; f.state=8 }
        s.me.hp=s.me.hp_max
        watch.tick(s.ptr)
      }
    }
    visitPost(2,.24,1.53,-.72)
  })
  await page.waitForFunction(()=>bw.state.me.use_id===15)
  await rest(550)
  await shot('case')
  await page.evaluate(()=>press(5,true))
  await page.waitForFunction(()=>bw.state.mission.secured===1)
  await page.evaluate(()=>press(5,false))
  await rest(200)
  await page.evaluate(()=>{
    passTime(6000,()=>bw.state.world.boat===2)
    visitPost(3,3.8,1.5,-.1)
  })
  await rest(500)
  await shot('landing')
  await page.evaluate(()=>passTime(2800,()=>bw.state.world.boat_t<8))
  await rest(1700)
  await shot('approach')
  await page.evaluate(()=>{
    passTime(3200,()=>bw.state.world.boat===3)
    visitPost(3,1.25,.32,-.13)
  })
  await page.waitForFunction(()=>bw.state.me.use_id===10)
  await shot('board')
  await page.keyboard.down('f')
  await page.waitForFunction(()=>bw.state.world.over===2)
  await page.keyboard.up('f')
  // Wait for the tracking shot, measured in game time. Browsers cap
  // background frames while other graphics checks are running.
  await page.waitForFunction(()=>bw.camera.position.z>47 || document.body.dataset.view==='end',null,{timeout:65000})
  await shot('departure')
  await tap(0)
  await view('end')
  await shot('ending')
  assert.match(await page.locator('#menu-heading').textContent(),/Two pulses/)
  assert.equal(await page.evaluate(()=>bw.keep.routes.reduce((n,r)=>n+r.wins,0)),1)
  await page.locator('#records').click()
  await shot('records')
  await page.locator('#back').click()
  await page.locator('#home').click()
  await page.locator('#runs').click()
  await page.locator('#watch-2').click()
  await page.locator('#start').click()
  await view('play')
  await page.waitForFunction(()=>bw.state.mission.inside===1)
  await rest(500)
  await shot('mast')
  await clear()
  await tap(0)
  await view('play')
  await page.evaluate(()=>visitPost(5,2.5,2.5,-.24))
  await rest(550)
  await shot('relay')
  await page.evaluate(()=>{
    passTime(4000,()=>bw.state.mission.post===7)
    visitPost(7,-1,1.1,-.4)
    passTime(4500,()=>bw.state.world.over===5)
  })
  assert.equal(await page.evaluate(()=>bw.state.world.over),5)
  await rest(1200)
  await shot('broadcast')
  await view('end')
  await page.locator('#home').click()
  await page.locator('#runs').click()
  await page.locator('#watch-3').click()
  await page.locator('#start').click()
  await view('play')
  await clear()
  await shot('tactics')
  await tap(0)
  await page.evaluate(()=>passTime(5900,()=>bw.state.world.boss>0))
  assert.deepEqual(await page.evaluate(()=>[bw.state.arms[0].mods,bw.state.arms[0].refit]),[5,1])
  await rest(900)
  await shot('hunt')
  await page.evaluate(()=>passTime(4600))
  await rest(1100)
  await shot('silence')
  await view('end')
  await tap(0)
  await view('play')
  assert.equal(await page.evaluate(()=>bw.state.mission.mode),3)
  assert.equal(await page.evaluate(()=>bw.state.mission.route),0)
  assert.equal(await page.evaluate(()=>bw.keep.best[1]),0)
  console.log('Run cards, persistence, radio branch, pad pickup, boarding, three endings and replay passed')
}
