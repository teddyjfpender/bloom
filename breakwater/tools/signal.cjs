// Use the same three actors, real drive controls and a one-tick lead-in
// to the first pulse. Check the charge, collateral contact and expiry.
const assert=require('node:assert/strict')
module.exports=async function signal({page,tap,shot}){
  await tap(0)
  await page.evaluate(async()=>{
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.taught=9
    window.steps=n=>{
      const gl=bw.renderer.getContext(),pixel=new Uint8Array(4)
      for(let i=0;i<n;i++){
        bw.draw(1/60)
        if(i%6===5)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      }
    }
  })
  for(const controller of [false,true]){
    const label=controller?'pad':'keys'
    await page.evaluate(controller=>{
      pad.axes.fill(0)
      bw.begin(13,undefined,23,2)
      bw.menu.setView(+controller)
      bw.ask(5,1|256)
      const {state:s}=bw
      Object.assign(s.world,{left:4,phase:1})
      Object.assign(s.me,{x:-3.1,y:0,z:5.55,act:0})
      Object.assign(bw.controls.look,{yaw:0,pitch:-.18})
      s.mission.progress=359
      steps(1)
      for(const [i,dx,dz,kind] of [[0,0,-1.3,0],[1,1.9,.35,0],[2,-2.1,.6,3]]){
        Object.assign(s.foes[i],{kind,x:s.me.x+dx,y:0,z:s.me.z+dz,on:1,state:1,size:1,hp:500,hp_max:500,seed:i+1})
      }
      s.world.left=0
      steps(2)
    },controller)
    // Move briefly on this device before reading the contextual binding.
    if(controller)await page.evaluate(()=>{pad.axes[0]=.55})
    else await page.keyboard.down('d')
    await page.evaluate(()=>steps(1))
    if(controller)await page.evaluate(()=>{pad.axes[0]=0})
    else await page.keyboard.up('d')
    const text=()=>page.locator('#orders small').textContent()
    assert.equal(await text(),controller?'Charged hook · R3':'Charged hook · V')
    await shot(label+'-pulse')
    if(controller)await page.evaluate(()=>press(11,true))
    else await page.keyboard.down('v')
    await page.evaluate(()=>steps(1))
    if(controller)await page.evaluate(()=>press(11,false))
    else await page.keyboard.up('v')
    const result=await page.evaluate(()=>{
      steps(22)
      const {mission,foes}=bw.state
      return {charge:mission.charge,bodies:foes.slice(0,3).map(f=>[f.state,f.hp])}
    })
    assert.equal(result.charge,0)
    assert.deepEqual(result.bodies.slice(0,2),[[7,370],[7,500]])
    assert.notEqual(result.bodies[2][0],7)
    assert.doesNotMatch(await text(),/Charged/)
    await page.evaluate(()=>{
      bw.controls.look.pitch=-.63
      bw.controls.look.yaw=-.51
      steps(9)
    })
    await shot(label+'-release')
    console.log(label,'charged swing',result.bodies)
  }
}
