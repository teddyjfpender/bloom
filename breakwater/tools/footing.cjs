// In the live map, run a Hand and a Slip down the terrace steps in turn.
// Watch stands still. Feed a known path to the actual animator, then
// sample actor pixels in front of the steps, excluding their shadows.
const assert=require('node:assert/strict')

module.exports=async function footing({page,tap,shot}){
  await tap(0)
  await page.evaluate(async()=>{
    const {state,renderer,parts,controls,camera,lens}=bw
    const {Vector3}=await import('three')
    const {heightAt}=await import('/breakwater/data/map.js')
    const {kin}=await import('/breakwater/data/kin.js')
    await Promise.all([parts.world.rest,parts.hands.rest])
    bw.hold(true)
    bw.begin(11)
    bw.keep.taught=9
    bw.menu.setView(0)
    Object.assign(state.world,{open:511,power:1,phase_t:1e6})
    Object.assign(state.me,{x:21.75,y:1.2,z:-1.25,act:0})
    Object.assign(controls.look,{yaw:0,pitch:0})
    for(let i=0;i<12;i++)bw.draw(1/60)
    const render=renderer.render,step=parts.horde.step,gl=renderer.getContext()
    const who={}
    let sample=false,pixels=null,total,low
    parts.horde.step=f=>{
      Object.assign(f.shown.foes[0],who)
      step(f)
    }
    renderer.render=function(scene,cam){
      render.call(this,scene,cam)
      const rt=this.getRenderTarget()
      if(!sample || scene!==bw.scene || rt?.texture!==lens.air.colour.value)return
      const {width:w,height:h}=rt
      if(!pixels || pixels.length!==w*h*4)pixels=new Float32Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,pixels)
      if(gl.getError())throw Error('Cannot read the actor buffer')
      const foot=new Vector3(who.x,who.y+.38,who.z).project(camera)
      const line=Math.round((foot.y+1)*.5*h)
      for(let k=3;k<pixels.length;k+=4)if(pixels[k]<0){
        total++
        if(k<line*w*4)low++
      }
    }
    let t=0
    window.terrace=async(kind,at)=>{
      const speed=kin[kind].run
      if(!who.on || who.kind!==kind) {
        t=-12
        parts.horde.reset()
        Object.assign(who,{on:1,kind,size:1,seed:15+kind,x:21.75,yaw:0,state:1,vz:speed,fwd:speed})
      }
      total=low=0
      const end=Math.round(at/speed*60)
      for(;t<=end;t++){
        who.z=-9+t*speed/60
        who.y=heightAt(who.x,who.z)
        controls.look.pitch=Math.atan2(who.y+(kind ? .4 : .86)-camera.position.y,camera.position.z-who.z)
        sample=t===end
        bw.draw(1/60)
        if(t%8===0)await new Promise(requestAnimationFrame)
      }
      return {kind,at,total,low}
    }
    window.restoreDeck=()=>{renderer.render=render;parts.horde.step=step}
  })
  try{
    const samples=[]
    for(const kind of [0,1]) for(const at of [.2,1.6,3.2,4.8]){
      const r=await page.evaluate(([k,d])=>terrace(k,d),[kind,at])
      samples.push(r)
      await shot((kind?'slip':'hand')+Math.round(at*10))
      assert.ok(r.total>250 && r.low>10,JSON.stringify(r))
    }
    console.log('Terrace actor pixels',samples)
  }finally{
    await page.evaluate(()=>restoreDeck())
  }
}
