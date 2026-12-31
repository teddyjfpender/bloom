// Compare the moving weapon and hands with a frozen, supersampled view.
// The two histories receive exactly the same scene, shade, jitter and poses.
// RELOAD=1 compares the current weapon and the pixels it just uncovered
// through a magazine change, an interruption and the following reload.
// Every read fences the GPU. This tool measures image error, never FPS.
const assert=require('node:assert/strict')

module.exports=async function focus({page,tap}) {
  const reloads=process.env.RELOAD==='1'
  const guns=(process.env.SET || '23').split(',').map(Number)
  assert.ok(guns.every(id=>Number.isInteger(id) && id>=21 && id<=26))
  await page.locator('#start').focus()
  await tap(0)
  await page.evaluate(async()=>{
    await Promise.all([bw.parts.hands.rest,bw.parts.world.rest])
    bw.hold(true)
  })
  for (const id of guns) {
    const rows=await page.evaluate(async ([id,reloads])=>{
      const {state:s,lens,renderer:r,controls,parts}=bw, gl=r.getContext()
      const {width:w,height:h}=r.domElement
      const render=r.render.bind(r), film=lens.render.bind(lens)
      const reference=new Float32Array(w*h), pixels=new Float32Array(4*w*h)
      let current, prior, previousAim=0, legacy=0, frozen=false, weight=0, index=0
      function read(rt) {
        r.setRenderTarget(rt)
        gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,pixels)
        if (gl.getError()) throw Error('Could not read the linear history')
        r.setRenderTarget(null)
        return pixels
      }
      // Restore the previous behaviour for the comparison buffer alone.
      lens.render=options=>{
        const aim=options.aim ?? 0
        legacy=Math.min(1,Math.abs(aim-previousAim)*8)
        previousAim=aim
        film(options)
      }
      r.render=(m,c)=>{
        const u=m.material?.uniforms
        if (!u?.wasSeen) return render(m,c)
        current=r.getRenderTarget()
        const keep=u.keep.value
        if (frozen) {
          u.keep.value=0
          render(m,c)
          u.keep.value=keep
          return
        }
        if (!prior) prior=[current.clone(),current.clone()]
        const past=u.past.value
        weight=u.draw.value
        u.draw.value=legacy
        if (keep) u.past.value=prior[index].texture
        index^=1
        r.setRenderTarget(prior[index])
        render(m,c)
        u.past.value=past
        u.draw.value=weight
        r.setRenderTarget(current)
        render(m,c)
      }
      function value(f,j) {
        const y=.2126*f[j]+.7152*f[j+1]+.0722*f[j+2]
        return 255*Math.sqrt(y/(.35+y))
      }
      const rows=[]
      // Let the browser service its render queue between forced frames.
      // The game is held and receives exactly one simulation tick per draw.
      const present=()=>new Promise(ok=>requestAnimationFrame(ok))
      async function pose(action,t,act) {
        pad.buttons.forEach((_,i)=>press(i,false))
        pad.axes.fill(0)
        bw.begin(11,undefined,id,0)
        bw.menu.setView(0)
        Object.assign(s.me,{x:3.2,z:8,act:0,act_t:0,act_len:0})
        s.world.phase_t=1e6
        controls.look.yaw=controls.look.pitch=0
        Object.assign(s.arms[0],{refit:1,mods:3})
        lens.resize(w,h,1,bw.share())
        previousAim=0
        for (let k=0;k<14;k++) { await present(); bw.draw(1/60) }
        for (let k=0;k<t;k++) { await present(); act(k); bw.draw(1/60) }
        if (current.width!==w || current.height!==h) throw Error('Use a fixed share and SCALE=1')
        const live=read(current).slice(), old=read(prior[index]).slice()
        // The alpha tag comes from the current depth and material, independent
        // of the previous image's weight. Both histories have the same mask.
        const previous=reloads ? read(prior[index^1]).slice() : null
        // With input and pose frozen, draw all sixteen subpixel positions
        // without history. Alpha zero in the original history identifies
        // the foreground protected from the world shutter.
        frozen=true
        reference.fill(0)
        for (let n=0;n<16;n++) {
          await present()
          film({clock:0,keyDir:parts.light.key,dt:0,aim:s.me.aim,blur:0})
          const f=read(current)
          for (let j=0;j<f.length;j+=4) if (!live[j+3] || previous?.[j+3]===0) reference[j/4]+=value(f,j)/16
        }
        frozen=false
        const error=(f,cleared=false)=>{
          let sum=0, count=0, large=0
          for (let j=0;j<f.length;j+=4) if (cleared ? live[j+3] && !previous[j+3] : !live[j+3]) {
            const d=value(f,j)-reference[j/4]
            sum+=d*d
            count++
            if (Math.abs(d)>16) large++
          }
          if (cleared && !count) return {count:0,rms:null,large:0}
          if (!count || !Number.isFinite(sum)) throw Error('No measurable weapon')
          return { count, rms:+Math.sqrt(sum/count).toFixed(3), large }
        }
        const row={id,action,t,weight:+weight.toFixed(3),before:error(old),after:error(live)}
        if (previous) {
          row.released=[error(old,true),error(live,true)]
          row.act=s.me.act
        }
        rows.push(row)
      }
      const reload=k=>{ if(!k) s.arms[0].mag=1; press(2,!k) }
      try {
        if (reloads) {
          // Press fire with one round left. The shot should interrupt the
          // exchange and the empty magazine should prompt a fresh reload.
          const cancel=k=>{ reload(k); press(7,k===18) }
          await pose('reload',8,reload)
          if (s.me.act!==2) throw Error('Reload did not start')
          const end=Math.ceil(s.me.act_len*60)
          for (const tick of [12,18,22,26,30,34,38,45,52,60,68,75]) {
            if (tick<end) await pose('reload',tick,reload)
          }
          for (let tick=84;tick<end;tick+=12) await pose('reload',tick,reload)
          await pose('reload',end+2,reload)
          if (s.me.act===2) throw Error('Reload did not finish')
          for (const tick of [19,20,22,24,28,32]) {
            await pose('cancel',tick,cancel)
            if (tick===19 && s.me.act===2) throw Error('Reload did not release')
          }
        } else {
          await pose('idle',12,()=>{})
          await pose('aim',5,()=>press(6,true))
          await pose('turn',9,()=>{pad.axes[2]=.83})
          await pose('walk',11,()=>{pad.axes[1]=-.66})
          await pose('sprint',13,k=>{pad.axes[1]=-1;press(10,!k)})
          await pose('fire',4,k=>press(7,!k))
          await pose('reload',12,reload)
          await pose('reload',34,reload)
          await pose('hold',31,()=>press(6,true))
        }
      } finally {
        r.render=render
        lens.render=film
        prior?.forEach(rt=>rt.dispose())
      }
      return rows
    },[id,reloads])
    for(const row of rows) console.log(JSON.stringify(row))
  }
}
