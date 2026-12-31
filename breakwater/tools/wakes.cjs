// Follow the real player's wakes into the sea shader. Walk on the dry
// Signal Yard first, then follow a clear line backwards over the Reef.
const assert = require('node:assert/strict')
module.exports = async function wakes({page,tap,rest,shot}) {
  await tap(0)
  await page.waitForFunction(()=>document.body.dataset.view==='play')
  await page.evaluate(()=>{
    const { state,renderer,parts,controls }=bw
    controls.look.pitch=-.8
    controls.look.yaw=-Math.PI/2
    window.wading = () => {
      const waves=renderer.properties.get(parts.water.material).uniforms.wakes.value
      const { x,y,z }=state.me
      return { x,y,z, depth:state.world.water-y, rings:waves.filter(r=>r.z<2.5 && r.w===.22).map(r=>r.toArray()) }
    }
  })
  const sample=()=>page.evaluate(()=>wading())
  const start=await sample()
  await page.keyboard.down('KeyS')
  await rest(550)
  await page.keyboard.up('KeyS')
  const dry=await sample()
  assert.ok(dry.depth<0 && Math.abs(dry.x-start.x)>.65,JSON.stringify(dry))
  assert.equal(dry.rings.length,0)
  await page.evaluate(()=>{
    Object.assign(bw.state.me,{x:-13,y:-2,z:21,vx:0,vy:0,vz:0})
  })
  await rest(300)
  const wet=await sample()
  assert.ok(wet.depth>.1 && wet.depth<1,JSON.stringify(wet))
  await page.keyboard.down('KeyS')
  await rest(1180)
  await page.keyboard.up('KeyS')
  const water=await sample()
  const trail=water.rings.filter(r=>r[0]>water.x && r[0]<wet.x && Math.abs(r[1]-wet.z)<.25)
  assert.ok(trail.length>=2,JSON.stringify(water))
  await shot('trail')
  await rest(3000)
  const clear=await sample()
  assert.equal(clear.rings.filter(r=>r[0]<-12 && Math.abs(r[1]-wet.z)<.25).length,0)
  console.log('Reef walk',wet.x-water.x,'m,',trail.length,'wakes. None on dry ground or after standing still.')
}
