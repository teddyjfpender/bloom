// Real browser and renderer with a simulated controller. Health and ammo
// are topped up to keep the same page and the same horde alive. These are
// rendering checks. Use patrols.mjs to measure combat outcomes.
// ROUND=39 GUN=23 QUERY=seed=233 node breakwater/tools/drive.cjs endurance 7500 .91
const assert = require('node:assert/strict')
module.exports = async function endurance({page,tap,shot,rest,seconds,skill}) {
  assert.ok(Number.isFinite(seconds) && seconds>0)
  const round=Number(process.env.ROUND??13)
  assert.ok(Number.isInteger(round) && round>=1 && round<=999)
  await tap(0)
  await page.evaluate(async ([skill,round])=>{
    const { Frustum,Matrix4,Vector3 }=await import('three')
    const { heightAt }=await import('/breakwater/data/map.js')
    const { guns, capacity,reserveCapacity }=await import('/breakwater/data/guns.js')
    const { state:s,camera,renderer,parts,lens }=bw
    await Promise.all([parts.world.rest,parts.hands.rest])
    const { horde }=parts, gl=renderer.getContext()
    const weapon=s.arms[0].id
    bw.keep.taught=9
    const meta=window.check={frames:0,visible:0,shadowOnly:0,peak:0,missed:0,arrivals:0,recoveries:0,rallies:0,
      ingress:0,landed:0,outside:0,buoys:0,invalid:0,close:0,closePixels:0,dropped:0,unsubmitted:0,passes:0,overflows:0,checks:0,enemyPixels:0,pixelFrames:0,lost:0,errors:[],guns:[],oaths:0}
    renderer.domElement.addEventListener('webglcontextlost',()=>meta.lost++)
    const frustum=new Frustum(), view=new Matrix4(), pt=new Vector3()
    const rows=horde.poses, target=new Vector3()
    let live=0, probe=0, prior=0, block=null, near=0
    // Check both boundaries. Every live slot should reach the interpolated
    // frame and every in-view body should reach a real colour pass.
    let expected=0, rendered=0
    const masks=new Map()
    const step=horde.step, render=renderer.render
    horde.step=f=>{
      step(f)
      const w=s.world
      meta.frames++
      meta.peak=Math.max(w.alive,meta.peak)
      for (const e of f.events) {
        if (e.tag===40) meta.arrivals++
        if (e.tag===34) meta.rallies++
      }
      let drawn=0,shadow=0
      expected=0
      for (const mesh of horde.mesh.children) {
        if (!mesh.visible || !mesh.userData.body) continue
        const g=mesh.geometry,pick=g.attributes.pick
        if (!pick) continue
        if (g.instanceCount>pick.count) meta.overflows++
        let mask=0
        for(let j=0;j<g.instanceCount;j++) {
          const slot=pick.getX(j)
          if (slot>=32) continue
          if (mesh.castShadow) shadow|=1<<slot
          else mask|=1<<slot
        }
        if (!mask) continue
        drawn|=mask
        if (!masks.has(mesh)) {
          const after=mesh.onAfterRender
          mesh.onAfterRender=function(...args) {
            after.apply(this,args)
            if(args[2]===camera) rendered|=masks.get(this)
          }
        }
        masks.set(mesh,mask)
      }
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      live=0
      near=0
      let rising=0
      for (let i=0;i<s.foes.length;i++) {
        const actor=f.shown.foes[i], actual=s.foes[i]
        // A broken climb can leave a live slot below the world, invisible
        // to a frustum test. Check the actual positions before any camera
        // culling. An incoming climber can still be outside the floor.
        if (actual.on && actual.state!==8) {
          const {x,y,z,kind,state,seed}=actual
          const landed=state!==0
          if (landed) meta.landed++
          const floor=landed ? heightAt(x,z) : 0
          if (!Number.isFinite(x+y+z+floor) || y < (landed ? floor-1.5 : -20)) {
            meta.outside++
            if (meta.errors.length<4) meta.errors.push({clock:w.clock,i,state,kind,seed,x,y,z,floor})
          }
        }
        if(actual.on && actual.state!==8 && (!actor.on || actor.state===8 || actor.seed!==actual.seed)){
          meta.dropped++
          if(meta.errors.length<4) meta.errors.push({clock:w.clock,i,state:actual.state,seed:actual.seed,shown:actor.seed})
        }
        if (!actor.on || actor.state===8) continue
        if (actor.state===7) rising|=1<<i
        // Check every attached joint of the actual Blood pose, including the
        // vault, emergence from the sea and the Buoy high above its anchor.
        const row=i*368
        let seen=false,invalid=!(rows[row+354]>0) || rows[row+352]!==actor.kind
        for (let j=row;j<row+352;j+=16) {
          if (rows[j+15]<-.5) continue
          pt.set(rows[j+3],rows[j+7],rows[j+11])
          if (!Number.isFinite(pt.x+pt.y+pt.z)) invalid=true
          if (seen || !frustum.containsPoint(pt)) continue
          seen=true
        }
        if (invalid) {
          meta.invalid++
          if (meta.errors.length<4) meta.errors.push({clock:w.clock,i,state:actor.state,kind:actor.kind,invalid})
        }
        if (!seen) continue
        if (actor.state===0) meta.ingress++
        if (actor.kind===5) meta.buoys++
        expected|=1<<i
        meta.visible++
        live++
        if (w.clock>=probe && actor.state>0 && actor.state<6 && !actor.kind) {
          // Project the midpoint from spine to skull. Nearby scenery, the
          // player's gun or another body can still obscure it.
          pt.set((rows[row+19]+rows[row+35])*.5,(rows[row+23]+rows[row+39])*.5,(rows[row+27]+rows[row+43])*.5)
          const d=pt.distanceTo(camera.position)
          if (d>1.3 && d<(near||7)) {
            pt.project(camera)
            if (Math.abs(pt.x)<.65 && Math.abs(pt.y)<.65) { target.copy(pt); near=d }
          }
        }
        if (drawn&(1<<i)) continue
        meta.missed++
        if (shadow&(1<<i)) meta.shadowOnly++
        if (meta.errors.length<4) meta.errors.push({clock:w.clock,i,state:actor.state,kind:actor.kind,x:actor.x,y:actor.y,z:actor.z})
      }
      if (rising&~prior) meta.recoveries++
      prior=rising
    }
    renderer.render=function(scene,cam){
      const rt=this.getRenderTarget()
      const world=scene===bw.scene && cam===camera && rt?.texture===lens.air.colour.value
      if(world) rendered=0
      render.call(this,scene,cam)
      if(!world || !live) return
      meta.passes++
      if(expected&~rendered){
        meta.unsubmitted++
        if(meta.errors.length<4) meta.errors.push({clock:s.world.clock,skipped:(expected&~rendered)>>>0})
      }
      if(s.world.clock<probe) return
      probe=s.world.clock+6
      // Skin has negative alpha on this pass. An occluded enemy may be
      // submitted without leaving any pixels. Keep these counts separate.
      const {width,height}=rt
      if(block?.length!==width*height*4) block=new Float32Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.FLOAT,block)
      if (gl.getError()) throw Error('Cannot sample the colour buffer')
      let n=0
      for(let j=3;j<block.length;j+=4) if (block[j]<0) n++
      meta.checks++
      meta.enemyPixels+=n
      if(n) meta.pixelFrames++
      if (near) {
        meta.close++
        const x=Math.floor((.5+.5*target.x)*width), y=Math.floor((.5+.5*target.y)*height)
        const r=Math.min(x,y,width-1-x,height-1-y,Math.ceil(.14*height*camera.projectionMatrix.elements[5]/near))
        let tagged=0
        for(let j=y-r;j<=y+r;j++) for(let i=x-r;i<=x+r;i++) if(block[4*(j*width+i)+3]<0) tagged++
        if(tagged>16) meta.closePixels++
      }
    }
    s.world.open=511
    s.world.power=1
    bw.ask(3,round)
    const equip=()=>{
      const a=s.arms[0]
      if(s.world.spare[1] && bw.menu.page==='oath') { bw.menu.press(1); meta.oaths++ }
      if (s.me.act===0 && !a.refit) {
        a.id=weapon
        a.refit=1
        a.mods=weapon===1 ? 14 : 15
        a.mag=capacity(a)
        meta.guns.push(guns[weapon].name)
      }
      a.reserve=reserveCapacity(a)
      if(window.driving) requestAnimationFrame(equip)
    }
    await drive({skill,god:true,buys:false})
    equip()
    bw.times.length=0
  },[skill,round])
  const began=Date.now(), gaps=[], logic=[]
  let prev=0,next=0,seq=-1,last,change=0,noted=false
  const q=(a,f)=>Number(a[Math.min(a.length-1,Math.floor(f*a.length))].toFixed(2))
  while(prev<seconds) {
    await rest(Math.min(10000,(seconds-prev)*1000))
    const report=await page.evaluate(()=>{
      const {state:s,renderer}=bw
      return { ...check,view:document.body.dataset.view,seq:s.input.seq,seconds:Math.round(s.world.clock),
        round:s.world.round,kills:s.me.kills,alive:s.world.alive,queue:s.world.remaining,
        heap:Math.round((performance.memory?.usedJSHeapSize??0)/1048576),...renderer.info.memory,
        programs:renderer.info.programs.length, share:+bw.share().toFixed(2), times:bw.times.splice(0) }
    })
    for(const t of report.times) { gaps.push(t.gap); logic.push(t.think) }
    delete report.times
    prev=(Date.now()-began)/1000
    if (last?.round!==report.round || last.kills!==report.kills) { change=prev; noted=false }
    // A steady frame rate can mask a stalled wave. Keep one still and a
    // few positions for every minute without a kill, including the boss.
    const quiet=prev-change>=59
    if (prev>=next || prev>=seconds || report.errors.length || report.seq===seq) {
      gaps.sort((a,b)=>a-b)
      logic.sort((a,b)=>a-b)
      assert.ok(gaps.length,'no new frames')
      if (quiet) {
        report.lull=await page.evaluate(()=>{
          const { world:w,me:m,arms,foes,cables }=bw.state
          const at=f=>[+f.x.toFixed(1),+f.y.toFixed(1),+f.z.toFixed(1)]
          return { phase:w.phase, left:w.left, open:w.open & ~w.shut, keeper:at(m),
            weapon:arms[m.slot].id, mag:arms[m.slot].mag, aim:m.target, stance:m.stance,
            hose:cables[1].on ? +cables[1].tension.toFixed(2) : null,
            live:foes.filter(f=>f.on && f.state!==8).map(f=>[f.kind,f.state,Math.ceil(f.hp),...at(f)]) }
        })
        report.lull.duration=Math.round(prev-change)
      }
      console.log(JSON.stringify({...report,elapsed:Math.round(prev),fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(1),p95:q(gaps,.95),p99:q(gaps,.99),think95:q(logic,.95)}))
      if(report.seq===seq || report.errors.length || next===0 || prev>=seconds || quiet && !noted) await shot('endurance-'+Math.round(prev))
      if (quiet) noted=true
      gaps.length=logic.length=0
      next+=60
    }
    assert.equal(report.outside+report.lost+report.missed+report.overflows+report.invalid+report.dropped+report.unsubmitted,0,JSON.stringify(report.errors))
    assert.ok(report.seq>seq,'simulation stalled')
    seq=report.seq
    last=report
  }
  assert.ok(last.landed>0 && last.visible>0 && last.passes>0 && last.pixelFrames>0)
}
