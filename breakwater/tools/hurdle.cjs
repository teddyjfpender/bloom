// Start a loaded Hand in a yard duel. The gaff, knockdown and
// player motion come from regular keyboard and gamepad input.
const assert=require('node:assert/strict')
module.exports=async function hurdle({page,tap,shot}){
  await tap(0)
  await page.evaluate(async()=>{
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.taught=9
  })
  const tick=n=>page.evaluate(n=>{for(let i=0;i<n;i++)bw.draw(1/60)},n)
  for(const padMode of [false,true]){
    const device=padMode?'pad':'keys'
    await page.evaluate(isPad=>{
      pad.axes.fill(0)
      pad.buttons.forEach((_,i)=>press(i,false))
      bw.begin(11,undefined,23)
      const {state:s}=bw
      bw.menu.setView(+isPad)
      s.world.phase_t=1e6
      Object.assign(s.me,{x:4,y:0,z:10,act:0})
      Object.assign(bw.controls.look,{yaw:0,pitch:-.14})
      for(let k=0;k<24;k++)bw.draw(1/60)
      Object.assign(s.world,{round:35,left:0,phase:1})
      Object.assign(s.foes[0],{kind:0,state:1,x:3.6,y:0,z:8.8,size:1,seed:1,hp:2600,hp_max:2600,on:1})
    },padMode)
    if(padMode)await page.evaluate(()=>press(11,true))
    else await page.keyboard.down('v')
    await tick(1)
    if(padMode)await page.evaluate(()=>press(11,false))
    else await page.keyboard.up('v')
    await tick(31)
    const result=await page.evaluate(()=>{
      const f=bw.state.foes[0],lesson=document.querySelector('#lesson')
      return {state:f.state,hp:f.hp,hidden:lesson.hidden,hint:lesson.textContent,offer:!document.querySelector('#use').hidden}
    })
    assert.equal(result.state,7,JSON.stringify(result))
    assert.equal(result.hp,2470)
    assert.ok(!result.hidden && !result.offer && /Jump over/.test(result.hint),JSON.stringify(result))
    await shot(device+'-counter')
    if(padMode) await page.evaluate(()=>{pad.axes[1]=-1;press(10,true);press(0,true)})
    else for(const key of ['w','Shift','Space'])await page.keyboard.down(key)
    await tick(2)
    if(padMode)await page.evaluate(()=>press(0,false))
    else await page.keyboard.up('Space')
    const over=await page.evaluate(()=>{
      const m=bw.state.me,f=bw.state.foes[0]
      for(let n=0;n<39;n++) {
        bw.draw(1/60)
        if(Math.hypot(f.x-m.x,f.z-m.z)<.35)return [m.y-f.y,f.state,m.air]
      }
      return []
    })
    assert.ok(over[0]>.38 && over[1]===7 && over[2]===1,JSON.stringify(over))
    await shot(device+'-clear')
    await tick(28)
    const landed=await page.evaluate(()=>{
      const m=bw.state.me,f=bw.state.foes[0]
      return {air:m.air,gap:f.z-m.z,hp:m.hp}
    })
    assert.ok(!landed.air && landed.gap>2 && landed.hp===100,JSON.stringify(landed))
    if(padMode)await page.evaluate(()=>{pad.axes.fill(0);press(10,false)})
    else for(const key of ['Shift','w'])await page.keyboard.up(key)
    await shot(device+'-landed')
    console.log(device,result.hint,'clearance',over[0].toFixed(2),'m, exit',landed.gap.toFixed(2),'m')
  }
}
