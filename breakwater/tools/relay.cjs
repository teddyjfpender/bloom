// A full run in the browser. No forced clears, invulnerability or refills.
// Example: ROUTE=2 GUN=23 QUERY=seed=36 node breakwater/tools/drive.cjs relay
const assert = require('node:assert/strict')

module.exports = async function relay({ page, tap, shot, rest }) {
  const path=Number(process.env.ROUTE??1)
  assert.ok(path===1 || path===2)
  const active=()=>page.evaluate(()=>document.activeElement?.id)
  await page.locator('#wind0').click()
  await page.locator('#runs').click()
  await shot('cards')
  for (let i=0;i<4;i++) await page.keyboard.press('ArrowRight')
  if (await active()!=='watch-4') await page.locator('#watch-4').focus()
  await shot('selection')
  await page.keyboard.press('Enter')
  assert.equal(await active(),'start')
  await shot('pair')
  await tap(0)
  await page.waitForFunction(()=>document.body.dataset.view==='play' && bw.state.mission.mode===4)
  await page.evaluate(()=>drive({skill:.96,god:false,buys:false}))
  const seen=new Set(), photos=new Set()
  let prev=0, selected=false
  for (let i=0;i<500;i++) {
    const r=await page.evaluate(()=>{
      const s=bw.state, m=s.mission
      return {clock:+s.world.clock.toFixed(1),mode:document.body.dataset.view,stage:m.stage,
        scores:Array.from(m.scores),tags:bw.keep.tags,route:m.route,over:s.world.over,
        id:s.arms[s.me.slot].id,slot:s.me.slot,hp:Math.round(s.me.hp),kills:s.me.kills,orders:document.querySelector('#orders').textContent}
    })
    if (r.clock>=prev || r.mode!=='play') { console.log(JSON.stringify(r)); prev=r.clock+10 }
    if (r.mode==='end') break
    if (r.mode==='branch' && !selected) {
      await page.evaluate(()=>{
        pad.axes.fill(0)
        for(let j=0;j<18;j++) press(j,false)
      })
      await rest(200)
      await shot('decision')
      if(path===2) await tap(15)
      if(await active()!=='pick'+(path-1)) await page.locator('#pick'+(path-1)).focus()
      await tap(0)
      selected=true
    } else if (r.mode==='play') {
      seen.add(r.id)
      const label=r.over===7 ? 'coda' : 'gun-'+r.id
      if (!photos.has(label) && (r.over ? r.over===7 : r.scores[r.slot]>0)){
        if (r.over===7) await rest(1500)
        await shot(label)
        photos.add(label)
      }
    }
    await rest(480)
  }
  await page.evaluate(()=>{window.driving=false; pad.axes.fill(0); for(let i=0;i<18;i++)press(i,false)})
  await shot('end')
  const end=await page.evaluate(()=>[bw.state.world.over,bw.state.mission.secured,bw.keep.tags,bw.state.mission.route])
  assert.deepEqual(end,[7,6,63,path])
  assert.deepEqual([...seen].sort(),[21,22,23,24,25,26])
  await page.locator('#records').click()
  await page.getByText('Crew of the relief boat',{exact:false}).scrollIntoViewIfNeeded()
  await shot('roll')
  await page.reload()
  await page.waitForFunction(()=>document.documentElement.dataset.ready)
  assert.deepEqual(await page.evaluate(()=>[bw.keep.tags,bw.keep.settings.mode]),[63,4])
  await page.locator('#records').click()
  assert.equal(await page.locator('.record').count(),7)
  assert.match(await page.locator('.record').first().textContent(),path===1?/Present/:/Blank paper/)
  await page.getByText('Owen Moss',{exact:false}).scrollIntoViewIfNeeded()
  await shot('saved')
  console.log('Six refits, six recovered tags, decision, ending and persistent records passed')
}
