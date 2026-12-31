// A player chooses their own route. Leave the real clock, map, camera,
// controller, keyboard and shop in charge of the UI and purchase.
const assert=require('node:assert/strict')
module.exports=async function supply({page,tap,shot,rest}){
  const view=name=>page.waitForFunction(n=>document.body.dataset.view===n,name)
  await page.locator('#armoury').click()
  await page.locator('#equip-23').click()
  await page.locator('#start').click()
  await view('play')
  await page.evaluate(()=>{
    const {state:s}=bw
    s.arms[0].reserve=0
    s.world.phase_t=90
    s.me.salvage=800
    bw.keep.taught=9
  })
  await page.waitForFunction(()=>document.querySelector('#other').textContent.includes('Find ammo'))
  await shot('empty')
  await page.keyboard.press('Tab')
  await view('log')
  const button=page.locator('#ammo-pin')
  const pinned=()=>button.getAttribute('aria-pressed')
  const stock=()=>page.evaluate(()=>[bw.state.world.clock,bw.state.me.salvage,bw.state.arms[0].reserve])
  const paused=await stock()
  assert.equal(await pinned(),'false')
  assert.match(await button.innerText(),/475 salvage/)
  await shot('chart')
  await page.keyboard.press('KeyF')
  assert.equal(await page.evaluate(()=>bw.log.tab),1)
  await page.keyboard.press('KeyQ')
  assert.equal(await page.evaluate(()=>bw.log.tab),0)
  await page.keyboard.press('KeyR')
  assert.equal(await pinned(),'true')
  await button.click()
  assert.equal(await pinned(),'false')
  const initial=page.viewportSize()
  for(const [width,height] of [[390,844],[768,600],[1280,720]]) {
    await page.setViewportSize({width,height})
    await rest(80)
    const overflow=await page.evaluate(()=>['#log','#log nav','#log .map','#ammo-pin']
      .filter(id=>{ const el=document.querySelector(id);return el.scrollWidth>el.clientWidth+1 }))
    assert.deepEqual(overflow,[])
    if(width===390) await shot('chart-narrow')
  }
  await page.setViewportSize(initial)
  await page.keyboard.press('Escape')
  await view('play')
  await tap(13)
  await view('log')
  await tap(2)
  assert.equal(await pinned(),'true')
  const stopped=await stock()
  await rest(280)
  assert.deepEqual(await stock(),stopped)
  assert.deepEqual(stopped.slice(1),paused.slice(1))
  await shot('marked')
  await tap(1)
  await view('play')
  await page.waitForFunction(()=>bw.state.supply.tracking && !document.querySelector('#orders').hidden)
  assert.match(await page.locator('#orders').innerText(),/Meridian/)
  await shot('route')
  // The route itself is exercised end-to-end by the headless tests.
  await page.evaluate(()=>{
    const {state:s,controls}=bw
    Object.assign(s.me,{x:-3,y:0,z:2,vx:0,vz:0})
    controls.look.yaw=0
    controls.look.pitch=-.18
  })
  await page.waitForFunction(()=>bw.state.me.use_kind===20 && bw.state.me.use_id===23)
  await shot('arrive')
  await page.keyboard.down('KeyF')
  await page.waitForFunction(()=>bw.state.arms[0].reserve>0)
  await page.keyboard.up('KeyF')
  await page.waitForFunction(()=>!bw.state.supply.tracking && document.querySelector('#orders').hidden)
  assert.deepEqual((await stock()).slice(1),[325,180])
  await shot('stocked')
  console.log('Ammo chart, keyboard, pad, three sizes and paid refill passed')
}
