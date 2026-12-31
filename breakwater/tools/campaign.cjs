// Test the actual menu, save and handoff in Chromium. Fast-forward combat,
// reposition at the mission stations and fill Six Names score counters.
// tools/voyages.mjs exercises the combat itself with player inputs.
const assert = require('node:assert/strict')

module.exports = async function campaign({page,tap,shot,rest}) {
  const original=page.viewportSize()
  const active=()=>page.evaluate(()=>document.activeElement?.id)
  const view=name=>page.waitForFunction(n=>document.body.dataset.view===n,name,{timeout:15000})
  const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.ready)
  const book=()=>page.evaluate(()=>bw.keep.voyage)
  const click=id=>page.locator('#'+id).click({timeout:5000})
  async function fit(label,selectors='#menu, .grid button, .voyage-cover, .voyage-route') {
    for(const [width,height] of [[390,844],[768,600],[1280,720]]) {
      await page.setViewportSize({width,height})
      await rest(90)
      if(width===390) await shot(label+'-phone')
      if(width===1280) await shot(label)
      const wide=await page.evaluate(sel=>Array.from(document.querySelectorAll(sel))
        .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth]),selectors)
      assert.deepEqual(wide,[],label+' has overflow at '+width+' '+JSON.stringify(wide))
    }
    await page.setViewportSize(original)
  }
  async function chapter(n,effect) {
    await view('play')
    const data=await page.evaluate(()=>{
      const s=bw.state
      return [s.mission.mode,s.mission.legacy,s.arms[0].id]
    })
    assert.deepEqual(data,[n,effect,23])
    assert.equal((await book()).active.routes.length,n-1)
    console.log('Chapter',n,'inherited',effect)
  }
  // The Watch controls when the choice appears. Keep the radio in
  // range, clear active foes, and stop at a decision, landing or ending.
  async function jump() {
    return page.evaluate(async()=>{
      const {posts}=await import('/breakwater/data/runs.js')
      const {heightAt}=await import('/breakwater/data/map.js')
      const {state:s,watch}=bw,w=s.world,m=s.mission
      const visit=(id,dx,dz,pitch)=>{
        const x=posts[id].x+dx,z=posts[id].z+dz,y=heightAt(x,z)
        if (!Number.isFinite(y)) throw Error('Station off the island')
        Object.assign(s.me,{x,y,z,vx:0,vy:0,vz:0})
        Object.assign(bw.controls.look,{yaw:Math.atan2(dx,dz),pitch})
      }
      for(let i=0;i<12000 && !w.spare[1] && !w.over;i++){
        if (m.mode===1 && w.boat===2 && !m.inside) visit(3,3.8,1.5,-.1)
        if (m.mode===1 && w.boat===3) {visit(3,1.25,.32,-.13);break}
        if (m.mode===2 && (m.post===5 || m.post===7) && !m.inside) {
          if (m.post===5) visit(5,2.5,2.5,-.24)
          else visit(7,-1,1.1,-.4)
        }
        if (m.mode===4) {
          m.scores[0]=m.scores[1]=m.target
          m.progress=m.target*2
          m.secured=2*m.stage
        }
        s.me.hp=s.me.hp_max
        for (const f of s.foes) if (f.on && f.state) {f.on=0;f.state=8}
        watch.tick(s.ptr)
      }
      return {over:w.over,choice:w.spare[1],boat:w.boat,post:m.post}
    })
  }
  async function choose(n,route) {
    assert.equal((await jump()).choice,3)
    await view('branch')
    assert.equal(await active(),'pick0')
    assert.equal(await page.locator('.reply .carry').count(),n===4?0:2)
    if(n===1) await fit('supplies')
    if(n===3) await shot('inherit')
    if(route===2) await tap(15)
    assert.equal(await active(),'pick'+(route-1))
    await tap(0)
    await view('play')
    assert.equal(await page.evaluate(()=>bw.state.mission.route),route)
  }
  async function win(n,over) {
    if(n===1){
      await page.evaluate(async()=>{
        const {posts}=await import('/breakwater/data/runs.js')
        const {heightAt}=await import('/breakwater/data/map.js')
        const x=posts[2].x+.24,z=posts[2].z+1.53
        Object.assign(bw.state.me,{x,y:heightAt(x,z),z,vx:0,vy:0,vz:0})
        Object.assign(bw.controls.look,{yaw:Math.atan2(.24,1.53),pitch:-.72})
      })
      await page.waitForFunction(()=>bw.state.me.use_id===15)
      await page.evaluate(()=>press(5,true))
      await page.waitForFunction(()=>bw.state.mission.secured===1)
      await page.evaluate(()=>press(5,false))
      assert.equal((await jump()).boat,3)
      await page.waitForFunction(()=>bw.state.me.use_id===10)
      await page.keyboard.down('f')
      await page.waitForFunction(()=>bw.state.world.over===2)
      await page.keyboard.up('f')
    } else assert.equal((await jump()).over,over)
    await view('end')
    await shot('result'+n)
    if(n<4) assert.equal((await book()).active.routes.length,n)
  }

  await click('runs')
  await click('voyage')
  await fit('starter')
  assert.match(await page.locator('#sail').textContent(),/Meridian/)
  await page.waitForSelector('#own-weapon')
  await tap(1)
  await tap(1)
  await click('armoury')
  await click('equip-23')
  await fit('intro')
  await click('runs')
  await fit('types')
  await click('voyage')
  await fit('campaign')
  assert.equal(await active(),'sail')
  await tap(1)
  assert.equal(await active(),'voyage')
  await tap(0)
  await tap(0)
  await chapter(1,0)
  await choose(1,2)
  await win(1,2)
  const saved=(await book()).active
  await page.reload()
  await ready()
  await click('armoury')
  await click('equip-25')
  await click('runs')
  await click('voyage')
  await fit('continue')
  await click('reset-voyage')
  assert.equal((await page.locator('#reset-voyage').textContent()).startsWith('Confirm restart'),true)
  await tap(1)
  assert.deepEqual((await book()).active,saved)
  await tap(0)
  await tap(0)
  await chapter(2,2)
  await tap(9)
  await view('pause')
  await click('again')
  await click('again')
  await chapter(2,2)
  assert.deepEqual((await book()).active,saved)
  await choose(2,1)
  await win(2,5)
  await tap(0)
  await chapter(3,1)
  await choose(3,2)
  await win(3,6)
  await tap(0)
  await chapter(4,2)
  for(const mods of await page.evaluate(()=>bw.state.arms.map(a=>a.mods))) assert.equal(mods&10,10)
  await choose(4,1)
  await win(4,7)
  const result=await book()
  assert.equal(result.active,null)
  assert.equal(result.completed,1)
  assert.deepEqual(result.last.routes,[2,1,2,1])
  assert.deepEqual(await page.evaluate(()=>[bw.keep.settings.weapon,bw.keep.routes.some(r=>r.wins)]),[25,false])
  await tap(0)
  await page.waitForSelector('.records')
  assert.match(await page.locator('#menu').innerText(),/Seven aboard/)
  await shot('archive')
  await page.reload()
  await ready()
  assert.deepEqual(await book(),result)
  console.log('Checkpoint, loadout, pause retry, four linked choices, inherited perks and separate records passed')
}
