// Real boss entrance and damage on a fixed section of hose. Keep the other
// trades out of the sightline and let Watch move the suit across the yard.
const assert = require('node:assert/strict')

module.exports=async function diver({page,tap,shot}) {
  await tap(0)
  await page.evaluate(async()=>{
    await Promise.all([bw.parts.world.rest,bw.parts.hands.rest])
    bw.hold(true)
    bw.keep.taught=9
    bw.begin(1,undefined,23)
    const {state:s,watch}=bw
    s.world.open=511
    bw.ask(3,10)
    window.advanceDiver=()=>{
      s.me.hp=100
      watch.tick(s.ptr)
      for(const f of s.foes) if(f.on && f.kind!==7 && f.state) f.on=0
    }
    for(let i=0;i<2800 && !s.world.boss;i++) advanceDiver()
    if (!s.world.boss) throw Error('missing Diver entrance')
    bw.draw(1/60)
  })
  const line=async()=>page.locator('#chief small').innerText()
  assert.match(await line(),/Wait for her to land/)
  await page.evaluate(()=>{
    const {state:s}=bw
    const boss=s.foes[s.world.boss-1], c=s.cables[1]
    for(let i=0;i<210 && !boss.state;i++) advanceDiver()
    for(const f of s.foes) if(f!==boss) f.on=0
    Object.assign(s.world,{phase:0,phase_t:1e6})
    Object.assign(s.me,{x:3.5,y:0,z:8,vx:0,vz:0,act:0})
    Object.assign(boss,{x:7,y:0,z:8,vx:0,vz:0,yaw:-Math.PI/2})
    Object.assign(bw.controls.look,{yaw:0,pitch:Math.atan2(.06-s.me.eye,4)})
    window.feedLine=()=>{
      for(let i=0;i<c.count;i++) c.node.set([3.5+(i-16.5)*.8,.06,4],3*i)
    }
    window.layLine=n=>{
      for(let i=0;i<n;i++) {
        feedLine()
        bw.draw(1/60)
      }
    }
    press(6,true)
    layLine(18)
  })
  const sample=()=>page.evaluate(()=>{
    const {state:s}=bw
    const boss=s.foes[s.world.boss-1]
    return { line:document.querySelector('#chief small').innerText,
      sight:document.getElementById('cross').className,
      target:s.me.target,hp:boss.hp,remaining:+s.cables[1].tension.toFixed(3) }
  })
  const before=await sample()
  assert.match(before.line,/Shoot or hook the hose/)
  assert.match(before.sight,/line on/)
  assert.equal(before.target,4)
  await shot('hose')
  await page.evaluate(()=>{press(7,true); layLine(1); press(7,false)})
  const after=await sample()
  assert.equal(before.hp,after.hp)
  assert.ok(after.remaining<1)
  await shot('damage')
  await page.evaluate(()=>{
    const s=bw.state
    for(let i=0;i<330 && !s.cables[1].state;i++){
      feedLine()
      s.input.pressed=s.input.held=0
      if(i%20===19) s.input.pressed=s.input.held=1
      advanceDiver()
    }
    press(6,false)
    const boss=s.foes[s.world.boss-1]
    Object.assign(bw.controls.look,{yaw:Math.atan2(s.me.x-boss.x,s.me.z-boss.z),pitch:0})
    for(let i=0;i<10;i++)bw.draw(1/60)
  })
  const open=await sample()
  assert.match(open.line,/Aim for the helmet/)
  assert.equal(open.remaining,0)
  await shot('opening')
  console.log('Diver',JSON.stringify({before,after,open}))
}
