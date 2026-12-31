// Check the real outline shader independently of moving actors, lightning
// and bloom. The only difference between the two buffers is the ink pass.
const assert = require('node:assert/strict')
module.exports = async function impact({page,tap}) {
  await tap(0)
  await page.waitForFunction(()=>document.body.dataset.view==='play')
  const frames=await page.evaluate(async ()=>{
    const { Color, Vector3, WebGLRenderTarget }=await import('three')
    const { strike }=await import('/breakwater/arms/impact.js')
    bw.hold(true)
    const { renderer:r, camera, flash, parts }=bw, hit=parts.impact
    const gl=r.getContext(), saved=r.getRenderTarget(), results=[]
    const count=r.info.programs.length
    const at=new Vector3(0,0,-4).applyMatrix4(camera.matrixWorld)
    for(const [width,height] of [[640,360],[400,400],[270,540]]) {
      const from=new WebGLRenderTarget(width,height), to=new WebGLRenderTarget(width,height)
      const read=()=>{
        const bytes=new Uint8Array(width*height*4)
        hit.render(from,to)
        r.readRenderTargetPixels(to,0,0,width,height,bytes)
        return bytes
      }
      for (const night of [0,1]) {
        r.setRenderTarget(from)
        const old=r.getClearColor(new Color())
        r.setClearColor(night ? 0x4c4b50 : 0xada7a1)
        r.clear()
        r.setClearColor(old)
        hit.step(1,null,true)
        const zero=read()
        flash.step(2)
        strike(1,at.x,at.y,at.z,night)
        hit.step(1/60)
        hit.step(.052)
        const one=read()
        let changed=0,outside=0
        for(let k=0;k<width*height;k++) {
          const p=k*4
          if (zero[p]===one[p] && zero[p+1]===one[p+1] && zero[p+2]===one[p+2]) continue
          changed++
          const x=k%width+.5-width/2, y=Math.floor(k/width)+.5-height/2
          if (Math.hypot(x,y)>.236*Math.sqrt(width*height)) outside++
        }
        hit.step(1/60,null,true)
        results.push({width,height,night,changed,outside,area:changed/(width*height),active:hit.active(),error:gl.getError()})
      }
      r.setRenderTarget(saved)
      from.dispose()
      to.dispose()
    }
    return {results,early:count,late:r.info.programs.length}
  })
  assert.equal(frames.late,frames.early,'first impact must not link another shader during play')
  for(const f of frames.results){
    assert.ok(f.area>.01 && f.area<.18,JSON.stringify(f))
    assert.equal(f.outside+f.error,0)
    assert.equal(f.active,false)
  }
  console.log('Six impact frames, largest changed area',Math.max(...frames.results.map(f=>f.area)))
}
