// Check a live mission call, both inputs, the paused scroll and the saved
// story after reloading. Advance the voice queue directly for late rounds.
const assert = require('node:assert/strict')

module.exports = async function radio({page,tap,shot,rest}) {
  const view=name=>page.waitForFunction(n=>document.body.dataset.view===n,name)
  await page.locator('#runs').click()
  await page.locator('#watch-4').click()
  await page.evaluate(()=>{bw.keep.settings.subs=false})
  await tap(0)
  await view('play')
  await page.waitForFunction(()=>bw.parts.voice.messages.length)
  await page.keyboard.press('Tab')
  await view('log')
  const clock=()=>page.evaluate(()=>bw.state.world.clock)
  const paused=await clock()
  await page.keyboard.press('ArrowLeft')
  const root=page.locator('#log .radio')
  assert.match(await root.innerText(),/six tags/i)
  assert.equal(await root.locator('.calls article').count(),1)
  assert.equal(await root.locator('.saved article').count(),0)
  await shot('first')
  await tap(5)
  assert.equal(await page.evaluate(()=>bw.log.tab),0)
  await tap(4)
  assert.equal(await page.evaluate(()=>bw.log.tab),4)
  const late=()=>page.evaluate(async()=>{
    const {state:s,parts:{voice}}=bw
    const {fourthTap,lines}=await import('/breakwater/data/lines.js')
    voice.reset()
    for (const {i,round} of fourthTap.slice(0,9)) {
      const state={me:s.me,foes:[],world:{clock:round*60,round,phase:0,over:0,spare:s.world.spare}}
      const cue={tag:lines[i].on.startsWith('round:') ? 80 : 81,value:round}
      // Leave enough time for even the longest spoken call to finish.
      for (let t=0;t<12;t++) voice.step({dt:1,state,me:s.me,foes:[],events:t===0 ? [cue] : []})
    }
  })
  await page.evaluate(()=>{for (let i=0;i<4;i++) bw.keep.tag(i)})
  await late()
  // Start a new watch before the archive check, so none of the late
  // calls are shown with a mission's wave label.
  assert.equal(await clock(),paused)
  await page.reload()
  await page.waitForFunction(()=>document.documentElement.dataset.ready)
  await page.locator('#book').click()
  await view('log')
  await page.locator('#log nav button').last().click()
  assert.match(await root.innerText(),/Standing by/i)
  assert.match(await root.innerText(),/Ivo Reyes/)
  assert.match(await root.innerText(),/9 \/ 12/)
  assert.doesNotMatch(await root.innerText(),/Owen Moss|He made it home/)
  const initial=page.viewportSize()
  await tap(1)
  await page.locator('#runs').click()
  await page.locator('#watch-0').click()
  await page.locator('#start').click()
  await view('play')
  await late()
  await tap(13)
  await view('log')
  if (await page.evaluate(()=>bw.log.tab)===0) await tap(4)
  const stopped=await clock()
  assert.equal(await root.locator('.calls article').count(),9)
  await shot('wireless')
  for (const [width,height] of [[320,568],[390,844],[721,568],[768,600],[844,390],[1280,720]]) {
    await page.setViewportSize({width,height})
    await rest(65)
    const fail=await page.evaluate(()=>Array.from(document.querySelectorAll('#log,#log nav,#log nav button,#log .radio,#log .radio article'))
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.tagName,el.className,el.scrollWidth-el.clientWidth]))
    assert.deepEqual(fail,[],String(width)+' px')
    if(width===390) await shot('narrow')
  }
  await page.setViewportSize(initial)
  await tap(13)
  const below=await root.evaluate(el=>el.scrollTop)
  assert.ok(below>0)
  await page.keyboard.press('ArrowUp')
  assert.ok(await root.evaluate(el=>el.scrollTop)<below)
  assert.equal(await clock(),stopped)
  await page.keyboard.press('Tab')
  await view('play')
  console.log('Radio, late calls, saved roll, pause, subtitles off and six widths passed')
}
