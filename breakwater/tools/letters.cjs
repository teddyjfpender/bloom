// Runs through the real menu, controller and journal. The short check
// advances each clock to the next bell and sets scores to exercise delivery.
// LIVE=1 sends ordinary simulated pad input through victory or defeat.
// DELIVER=1 also requires a successful delivery at the chosen seed.
const assert=require('node:assert/strict')

module.exports=async function letters({page,tap,shot,rest}) {
  const view=name=>page.waitForFunction(n=>document.body.dataset.view===n,name)
  const active=()=>page.evaluate(()=>document.activeElement?.id)
  const click=id=>page.locator('#'+id).click()
  const initial=page.viewportSize(), live=process.env.LIVE==='1'
  const weapon=+(process.env.GUN || 22)
  assert.ok(weapon>=21 && weapon<=26)
  const fit=async label=>{
    for(const [width,height] of [[320,640],[390,844],[768,600],[1041,700],[1280,800],[1512,982]]) {
      await page.setViewportSize({width,height})
      await rest(75)
      const failures=await page.evaluate(()=>Array.from(document.querySelectorAll('#menu,.grid,.grid button'))
        .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth]))
      if (width===390 || width===1280 || failures.length) await shot(label+'-'+width)
      assert.deepEqual(failures,[],label+' overflow at '+width+' '+JSON.stringify(failures))
    }
    await page.setViewportSize(initial)
  }
  await click('wind0')
  await click('runs')
  assert.equal(await page.locator('.watch').count(),6)
  await page.locator('#watch-5').focus()
  assert.match(await page.locator('#run-note').innerText(),/double points/)
  await fit('runs')
  await page.keyboard.press('Enter')
  assert.equal(await active(),'start')
  await fit('issue')
  await click('armoury')
  assert.equal(await page.locator('.armoury .weapon').count(),6)
  await fit('locker')
  await page.locator('#equip-'+weapon).focus()
  await tap(0)
  assert.equal(await active(),'start')
  await tap(0)
  await view('play')
  const meta=await page.evaluate(async id=>{
    const {letters}=await import('/breakwater/data/letters.js')
    const {mission:m,arms:[a]}=bw.state
    return {issued:[a.id,a.refit,a.mods,m.mode,m.target],letter:letters[id]}
  },weapon)
  assert.deepEqual(meta.issued,[weapon,1,3,5,7200])
  await page.waitForFunction(()=>bw.state.world.round===1)
  await tap(13)
  await view('log')
  await page.keyboard.press('ArrowRight')
  assert.ok((await page.locator('#log').innerText()).includes(meta.letter.task))
  const then=await page.evaluate(()=>bw.state.mission.progress)
  await shot('orders')
  await rest(250)
  assert.equal(await page.evaluate(()=>bw.state.mission.progress),then)
  await tap(1)
  await view('play')
  const read=()=>page.evaluate(()=>{
    const {state:{world:w,mission:m,me}}=bw
    return {time:m.progress,wave:m.stage,over:w.over,points:m.scores[0],marks:m.secured,hp:Math.round(me.hp),
      kills:me.kills,orders:document.querySelector('#orders').innerText}
  })
  if (live) {
    const seen=new Set()
    // A chance for a qualifying shot still depends on what the shot hits.
    await page.evaluate(()=>{
      const cue=document.querySelector('#letterAim')
      const sample=()=>{
        const {mission:m,world:w}=bw.state
        if(w.over || !window.letterCheck) return
        if(!cue.hidden) window.letterCheck.visible++
        if(Boolean(m.inside)===cue.hidden) window.letterCheck.missed++
        requestAnimationFrame(sample)
      }
      window.letterCheck={visible:0,missed:0}
      requestAnimationFrame(sample)
    })
    await page.evaluate(()=>drive({skill:.97,god:false,buys:false}))
    while (true) {
      const data=await read()
      if (data.over) break
      const wave=data.wave
      if (!seen.has(wave) && data.time>(wave-1)*2400+680) {
        console.log(JSON.stringify(data))
        assert.ok(data.orders.includes(data.points+' pts'))
        await shot('wave-'+wave)
        seen.add(wave)
      }
      await rest(650)
    }
    await page.evaluate(()=>{window.driving=false;pad.axes.fill(0);for(let i=0;i<18;i++) press(i,false)})
    const cue=await page.evaluate(()=>window.letterCheck)
    console.log('Played from the menu',await read(),cue)
    assert.equal(cue.missed,0)
    if ((await read()).over===8) assert.equal(seen.size,3)
  } else {
    for(const wave of [1,2,3]) {
      const before=await read()
      assert.equal(before.wave,wave)
      assert.match(before.orders,/pts/)
      await page.evaluate(([wave,goal])=>{
        const m=bw.state.mission
        m.progress=wave*2400-2
        m.scores.set([wave*580,wave+1])
        m.secured=Math.ceil(wave*goal/3)
      },[wave,meta.letter.goal])
      await page.waitForFunction(n=>bw.state.mission.stage>n || bw.state.world.over>0,wave)
      if (wave<3) await shot('bell-'+(wave+1))
    }
  }
  const summary=await read()
  if(live && summary.over===1) {
    assert.ok(summary.time>0 && summary.time<=7200)
    assert.equal(summary.hp,0)
  } else {
    assert.equal(summary.time,7200)
    assert.equal(summary.over,8)
  }
  assert.ok(summary.points>0)
  await rest(1400)
  await shot(summary.over===8?'boat':'fallen')
  await view('end')
  await shot('result')
  const delivered=summary.over===8 && summary.marks>=meta.letter.goal
  if (summary.over===1) assert.match(await page.locator('#menu').innerText(),/Lost at sea/)
  assert.equal((await page.locator('#menu').innerText()).includes(meta.letter.text),delivered)
  assert.equal(await active(),'start')
  await click('armoury')
  assert.equal(await active(),'equip-'+weapon)
  assert.equal(await page.locator('.armoury .weapon').count(),6)
  await tap(1)
  assert.equal(await active(),'armoury')
  await page.locator('#start').focus()
  await tap(0)
  await view('play')
  assert.deepEqual(await page.evaluate(()=>[bw.state.mission.progress,bw.state.mission.scores[0],bw.state.mission.secured]),[0,0,0])
  await page.reload()
  await page.waitForFunction(()=>document.documentElement.dataset.ready)
  assert.deepEqual(await page.evaluate(()=>[bw.keep.settings.mode,bw.keep.settings.weapon]),[5,weapon])
  await click('records')
  const record=page.locator('.post').nth(weapon-21)
  await record.scrollIntoViewIfNeeded()
  assert.ok((await record.innerText()).includes(String(summary.points)))
  assert.equal((await record.innerText()).includes(meta.letter.text),delivered)
  await shot('letters')
  console.log('Dead Letters, six sizes, refit, orders, clock, ending, replay and archive passed',{live,delivered})
  if (process.env.DELIVER==='1') assert.ok(delivered,'No letter delivered this run')
}
