// MENU=1 node tools/browser.cjs. Inject the standard browser snapshots,
// including a second device. No debug hooks are needed in the game.
const assert=require('node:assert/strict')

module.exports=async function exerciseMenu(page,url) {
  await page.addInitScript(()=>{
    window.pads=[]
    window.connectPad=index=>{
      window.pads[index]={id:'Gamepad '+index,mapping:'standard',index,connected:true,
        axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false})),
        vibrationActuator:{playEffect:async()=>{window.buzzed=true;return 'complete'}}}
    }
    Object.defineProperty(navigator,'getGamepads',{value:()=>window.pads})
    window.pressPad=async(index,key)=>{
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const button=window.pads[index].buttons[key]
      button.pressed=true
      await tick()
      await tick()
      button.pressed=false
      await tick()
      await tick()
    }
  })
  const press=(key,index=0)=>page.evaluate(([i,k])=>window.pressPad(i,k),[index,key])
  const mode=name=>page.waitForFunction(view=>document.body.dataset.view===view,name,{timeout:30000})
  const ready=()=>page.waitForFunction(()=>!document.querySelector('#start').disabled,null,{timeout:60000})
  const text=id=>page.locator('#'+id).textContent()
  const binding=name=>page.locator('#bindings button[aria-label^="'+name+' ·"]')
  async function dress(theme) {
    await page.click('button[data-theme="'+theme+'"]')
    await ready()
    assert.equal(await page.locator('body').getAttribute('data-theme'),theme)
    assert.equal(await page.locator('#themes [aria-pressed=true]').getAttribute('data-theme'),theme)
    assert.ok(!(await text('description')).includes('Could not load'))
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    assert.equal(await page.evaluate(()=>document.querySelector('#world').getContext('webgl2').getError()),0)
  }
  await page.goto(url)
  await ready()
  await mode('intro')
  await page.click('#profile')
  await page.fill('#callsign','Robin')
  await page.click('#createProfile button')
  assert.equal(await text('profileName'),'Robin')
  await page.click('#settings')
  await page.selectOption('#quality','fast')
  await page.selectOption('#cap','90')
  await page.check('#steady')
  assert.ok(await page.isDisabled('#blur'))
  await page.uncheck('#steady')
  await page.keyboard.press('Escape')
  await page.click('#guide')
  await binding('Move forward').click()
  await page.keyboard.press('s')
  assert.equal(await binding('Move back').textContent(),'W')
  assert.equal(await binding('Move forward').textContent(),'S')
  await binding('Pause / resume').click()
  await page.keyboard.press('o')
  await page.click('#back')
  await page.click('#connect')
  await page.evaluate(()=>{window.connectPad(0);window.connectPad(1)})
  await page.waitForSelector('#deviceRow:visible')
  await page.selectOption('#device','1')
  await page.waitForFunction(()=>document.querySelector('#padState').textContent.endsWith('Gamepad 1'))
  await page.selectOption('#prompts','shapes')
  assert.equal(await binding('Fire').textContent(),'R2')
  assert.match(await text('padHelp'),/× to select/)
  await page.selectOption('#prompts','auto')
  await page.click('#buzz')
  assert.ok(await page.evaluate(()=>window.buzzed))
  await page.click('#testInput')
  await page.evaluate(()=>{window.pads[1].axes[0]=1;window.pads[1].buttons[1].pressed=true})
  await page.waitForFunction(()=>document.querySelector('#pressed').textContent==='B')
  assert.ok(await page.isVisible('#manual'))
  assert.ok((await page.locator('.axis i').first().getAttribute('style')).includes('14px'))
  await page.evaluate(()=>{window.pads[1].axes[0]=0;window.pads[1].buttons[1].pressed=false})
  await press(9,1)
  assert.equal(await page.getAttribute('#testInput','aria-pressed'),'false')
  await binding('Fire').click()
  await press(4,1)
  assert.equal(await binding('Fire').textContent(),'LB')
  assert.equal(await binding('Dash').textContent(),'RT')
  await press(1,1)
  assert.ok(!await page.isVisible('#manual'))
  // Selecting a world temporarily disables its button while the worker
  // bakes the lighting. Keep D-pad focus across that asynchronous swap.
  await page.focus('[data-theme=medieval]')
  await press(0,1)
  await ready()
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.theme),'medieval')
  await press(15,1)
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.theme),'wwii')
  await page.reload()
  await ready()
  await mode('intro')
  assert.equal(await text('profileName'),'Robin')
  assert.equal(await text('worldName'),'Crownfall')
  assert.equal(await page.inputValue('#quality'),'fast')
  assert.equal(await page.inputValue('#cap'),'90')
  await page.click('#guide')
  assert.equal(await binding('Move forward').textContent(),'S')
  await page.click('[data-tab=controller]')
  assert.equal(await binding('Fire').textContent(),'LB')
  await page.click('#back')
  await page.evaluate(()=>window.connectPad(0))
  await page.waitForFunction(()=>document.getElementById('connect').classList.contains('connected'))
  await page.focus('#start')
  await press(15)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'guide')
  await press(12)
  assert.equal(await page.evaluate(()=>document.activeElement.parentElement.id),'themes')
  await press(13)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'guide')
  await press(14)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'start')
  await press(0)
  await mode('play')
  await page.keyboard.press('o')
  await mode('pause')
  assert.ok(await page.isDisabled('#profile'))
  // Worlds have maps of their own. Moving on ends the run, after asking.
  for(const theme of ['wwii','future','afterglow','medieval']){
    await page.click('button[data-theme="'+theme+'"]')
    await page.keyboard.press('Escape')
    assert.equal(await page.getAttribute('body','data-view'),'pause')
    await page.click('button[data-theme="'+theme+'"]')
    await page.click('#accept')
    await mode('intro')
    await dress(theme)
    await page.click('#start')
    await mode('play')
    await page.keyboard.press('o')
    await mode('pause')
  }
  await press(9)
  await mode('play')
  await press(4)
  await page.evaluate(()=>{window.pads[0]=null})
  await mode('pause')
  assert.match(await text('description'),/disconnected/)
  await page.evaluate(()=>window.connectPad(0))
  await page.waitForFunction(()=>!document.getElementById('description').textContent.includes('disconnected'))
  assert.equal(await page.getAttribute('body','data-view'),'pause')
  await page.click('#lobby')
  await page.keyboard.press('Escape')
  assert.ok(!await page.isVisible('#confirm'))
  await page.click('#lobby')
  await page.click('#accept')
  await mode('intro')
  await page.click('#profile')
  await page.click('#signout')
  await ready()
  assert.equal(await text('worldName'),'Afterglow')
  assert.equal(await text('profileName'),'Sign in')
  await page.click('#profile')
  await page.click('#players button')
  await ready()
  await page.click('#profile')
  await page.click('#deleteProfile')
  await page.click('#accept')
  await ready()
  assert.equal(await text('profileName'),'Sign in')

  // A player using only a controller can create a local profile and
  // read the entire field guide in a small landscape viewport.
  await page.focus('#profile')
  await press(0)
  await press(12)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'suggest')
  await press(0)
  const name=await page.inputValue('#callsign')
  assert.ok(name)
  await press(0)
  assert.equal(await text('profileName'),name)
  await page.setViewportSize({width:560,height:328})
  await page.focus('#guide')
  await press(0)
  await press(13)
  await press(0)
  await press(13)
  const scroll=()=>page.evaluate(()=>document.querySelector('#manual .scroll').scrollTop)
  assert.ok(await scroll()>0)
  await press(12)
  assert.equal(await scroll(),0)
  await press(1)
  assert.ok(!await page.isVisible('#manual'))
  // Include contextual Climb and Repair even when the current player
  // isn't near a wall. Their hit targets must fit alongside Fire.
  for(const [width,height] of [[320,480],[390,844],[568,320],[844,390]]) {
    await page.setViewportSize({width,height})
    const issues=await page.evaluate(()=>{
      const issues=[]
      const hidden=document.querySelectorAll('#touch[hidden],#touch button[hidden]')
      for(const item of hidden) item.hidden=false
      const targets=Array.from(document.querySelectorAll('#touch button,#stick'),node=>{
        const {left,top,width}=node.getBoundingClientRect()
        return {id:node.id||node.dataset.key,x:left+width/2,y:top+width/2,r:width/2}
      })
      for(let i=0;i<targets.length;i++) {
        const a=targets[i]
        for(const b of targets.slice(i+1))
          if(Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r) issues.push(a.id+' overlaps '+b.id)
      }
      for(const item of hidden) item.hidden=true
      for(const node of document.querySelectorAll('#menu button')) {
        const r=node.getBoundingClientRect()
        if(r.width && (r.right>innerWidth || r.left<0 || node.scrollWidth>node.clientWidth+1))
          issues.push(node.id+' exceeds the available width')
      }
      return issues
    })
    assert.deepEqual(issues,[],width+'×'+height+' touch layout')
  }
  console.log('Profile, keyboard, controller, hot swap, pause, touch and four-world menu checks passed')
}
