// Optional real-browser test. Install Playwright locally, then run
// node tools/browser.cjs. This launches only a loopback server.
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const { mkdirSync, writeFileSync } = require('node:fs')
const { once } = require('node:events')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')
const env = process.env
const takes = require('./takes.cjs')
if(env.TAKE) assert.ok(Object.hasOwn(takes,env.TAKE),'Unknown take')
const width = +(env.WIDTH || 1280), height = +(env.HEIGHT || 720)
const count = +(env.FRAMES || 120), quality = env.QUALITY || 'high'
const touch = env.TOUCH === '1'
const offline = env.OFFLINE==='1'
// Run identical measurement code against an installed comparison checkout.
const root = env.BLOOM_ROOT || join(__dirname,'..')
const server = offline ? null : spawn(process.execPath,[join(root,'serve.js')],{
  env:{ ...env, PORT:0 }, stdio:['ignore','pipe','inherit']
})

async function startRun(page) {
  if(env.THEME) {
    await page.evaluate(id=>{
      const card=Array.from(document.querySelectorAll('#themes button')).find(b=>b.dataset.theme===id)
      if(!card) throw Error('Unknown world')
      card.click()
    },env.THEME)
    await page.waitForFunction(()=>!document.getElementById('start').disabled,null,{polling:50,timeout:60000})
    assert.equal(await page.locator('body').getAttribute('data-theme'),env.THEME)
  }
  return page.evaluate(({mode,weather,silent})=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    const quality=document.querySelector('#quality')
    quality.value=mode
    quality.dispatchEvent(new Event('change'))
    const sky=document.querySelector('#weather')
    if (weather) {
      sky.value=weather
      if(!sky.value) throw Error('Invalid weather')
      sky.dispatchEvent(new Event('change'))
    }
    if(silent) document.querySelector('#audio').click()
    // Anchor the first frame before the Playwright round trip. A small
    // positive bias keeps 60 Hz tick boundaries stable across takes.
    document.querySelector('#start').click()
    if(window.resetTime) window.resetTime(performance.now()+.25)
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  },{mode:quality,weather:env.WEATHER,silent:!!(env.SEQUENCE_DIR||env.FRAME_OUT)})
}

async function main() {
  const url = offline ? pathToFileURL(join(root,'dist/Bloom-Momentum.html'))
    : new URL(String((await once(server.stdout,'data'))[0]).trim())
  console.log('Testing',url.href)
  const browser = await chromium.launch({
    executablePath:env.CHROMIUM || undefined,
    args:env.SOFTWARE==='1' ? ['--enable-unsafe-swiftshader','--use-angle=swiftshader',
      '--disable-accelerated-2d-canvas'] : env.UNCAPPED==='1'
        ? ['--disable-frame-rate-limit','--disable-gpu-vsync'] : []
  })
  try {
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch})
    const errors=[]
    if(offline) {
      await page.context().setOffline(true)
      page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('External request '+r.url())})
    }
    page.on('crash',()=>{console.error('Chromium renderer crashed');page.close().catch(()=>{})})
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
    page.on('console',m=>{if (m.type()==='error') { console.error(m.text()); errors.push(m.text()) }})
    page.on('response',r=>{if (r.status()>=400) errors.push(r.url())})
    if(env.LOBBY_OUT) {
      await page.goto(url.href)
      await page.waitForFunction(()=>document.body.dataset.view==='intro',null,{timeout:60000})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      const session=await page.context().newCDPSession(page)
      const {data}=await session.send('Page.captureScreenshot',{format:'webp',quality:92})
      writeFileSync(env.LOBBY_OUT,Buffer.from(data,'base64'))
      assert.deepEqual(errors,[])
      return
    }
    if(env.MENU==='1') {
      await require('./menu.cjs')(page,url.href)
      assert.deepEqual(errors,[])
      return
    }
    if (env.LIVE==='1') {
      // The browser owns the frame clock. No forced GPU readback, WebGL
      // wrappers, screenshot capture or in-game performance overlay.
      await page.goto(url.href)
      await page.waitForFunction(()=>document.body.dataset.view==='intro',null,{timeout:60000})
      const driver=await startRun(page)
      await page.keyboard.down('f')
      const result=await page.evaluate(async ({count,warm,duration,warmMs})=>{
        const game=document.querySelector('#world')
        let previous,frames=[]
        const sizes=new Set()
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        if(warmMs) {
          const start=await next()
          while(await next()-start<warmMs) {}
        } else for(let i=0;i<warm;i++) await next()
        const start=previous=await next()
        for(let i=0;duration?previous-start<duration:i<count;i++){
          const now=await next()
          if(document.body.dataset.view!=='play') break
          const elapsed=now-previous
          if(elapsed>0) frames.push(elapsed)
          previous=now
          sizes.add(game.width+'x'+game.height)
        }
        if(!frames.length) throw Error('No gameplay intervals captured')
        frames.sort((a,b)=>a-b)
        const avg=a=>a.reduce((s,t)=>s+t,0)/a.length
        const fps=a=>+(1000/avg(a)).toFixed(2)
        const at=q=>+frames[Math.ceil(q*frames.length)-1].toFixed(2)
        return {frames:frames.length,spanMs:+(previous-start).toFixed(2),sizes:[...sizes],fps:fps(frames),
          slowestPercentFPS:fps(frames.slice(-Math.ceil(frames.length*.01))),
          frameMs:{p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)}}
      },{count,warm:Number(env.WARMUP||8),duration:Number(env.DURATION_MS||0),warmMs:Number(env.WARM_MS||0)})
      await page.keyboard.up('f')
      console.log(JSON.stringify({driver,quality,width,height,uncapped:env.UNCAPPED==='1',...result},null,2))
      assert.deepEqual(errors,[])
      return
    }
    // Control the clock only in the test page. The renderer, worker, input,
    // Wasm, shaders, HUD and asset requests all run unmodified.
    await page.addInitScript(()=>{
      let callbacks=new Map(), id=0, time=0, calls=0, triangles=0, lines=0
      window.resetTime=(value=0)=>{time=value}
      window.requestAnimationFrame=cb=>{ callbacks.set(++id,cb);return id }
      window.cancelAnimationFrame=key=>callbacks.delete(key)
      const proto=WebGL2RenderingContext.prototype
      for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const draw=proto[name]
        proto[name]=function(...args) {
          if(window.fastForward) return
          calls++
          const indexed=name.startsWith('drawElements')
          if(args[0]===this.LINES) lines+=args[indexed?1:2]/2
          if(args[0]===this.TRIANGLES) triangles+=args[indexed?1:2]/3*(name.endsWith('Instanced')?args.at(-1):1)
          return draw.apply(this,args)
        }
      }
      // Dispatch each scripted input in the same callback as its captured
      // frame. The interactive smoke test below still uses Playwright keys.
      window.sampleFrame=(keys,hz,capture=true)=>{
        for(const key of keys) {
          const name=key.replace(/^[+-]/,'')
          const code = name==='Shift' ? 'ShiftLeft' : name==='Space' ? 'Space' : name.startsWith('Arrow') ? name :
            /^[0-9]$/.test(name) ? 'Digit'+name : 'Key'+name.toUpperCase()
          if(key[0]!=='-') window.dispatchEvent(new KeyboardEvent('keydown',{code}))
          if(key[0]!=='+') window.dispatchEvent(new KeyboardEvent('keyup',{code}))
        }
        return window.renderStep(capture,hz)
      }
      const pixel = new Uint8Array(4)
      window.renderStep = (capture=false,hz=60) => {
        const game=document.querySelector('#world')
        const gl=game.getContext('webgl2')
        const run=callbacks
        callbacks=new Map()
        calls=triangles=lines=0
        if(!time) time=performance.now()
        time+=1000/hz
        const start=performance.now()
        run.forEach(cb=>cb(time))
        if(window.fastForward) return
        const submit=performance.now()-start
        // Force completion. Includes readback cost and excludes presentation.
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        const ms=performance.now()-start
        if (capture) {
          const output=window.outputFrame??=document.createElement('canvas')
          if(output.width!==game.width) output.width=game.width
          if(output.height!==game.height) output.height=game.height
          const ctx=output.getContext('2d',{alpha:false,willReadFrequently:true})
          ctx.drawImage(game,0,0)
          ctx.drawImage(document.querySelector('#hud'),0,0,output.width,output.height)
          return output.toDataURL('image/webp',.91).split(',')[1]
        }
        return {ms,submit,calls,triangles,lines,w:game.width,h:game.height,error:gl.getError()}
      }
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>document.body.dataset.view==='intro',null,{polling:100,timeout:60000})
    const driver=await startRun(page)
    console.log(driver)
    if(env.CHECK_PACING==='1') {
      // Count frames that submit actual WebGL work. Start before the
      // refresh estimate settles, then change the limit at each pause.
      const counts=await page.evaluate(()=>{
        const cap=document.querySelector('#cap')
        return [60,90,30,0].map((limit,i)=>{
          if(i) window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))
          cap.value=String(limit)
          cap.dispatchEvent(new Event('change'))
          if(i) document.querySelector('#start').click()
          window.resetTime(performance.now()+.25)
          let drawn=0
          for(let callback=0;callback<120;callback++) {
            const result=window.renderStep(false,120)
            if(result.error) throw Error('WebGL error '+result.error)
            if(result.calls) drawn++
          }
          return drawn
        })
      })
      console.log('Rendered frames per 120 callbacks',counts)
      assert.deepEqual(counts,[60,90,30,120])
      assert.deepEqual(errors,[])
      return
    }
    if(env.CHECK_MOTION==='1') {
      // Inspect the opaque pass *before* the final resolve forces alpha=1.
      // The probes live only in the test page and never in timed draws.
      const result=await page.evaluate(()=>{
        const canvas=document.querySelector('#world'), gl=canvas.getContext('webgl2')
        const {width,height}=canvas
        const pixels=new Uint8Array(width*height*4)
        let pose=0, moving=0, world=0, sample=false
        const bind=gl.bindFramebuffer
        gl.bindFramebuffer=function(target,next) {
          if(sample && target===gl.FRAMEBUFFER && gl.getParameter(gl.FRAMEBUFFER_BINDING)) {
            const size=gl.getParameter(gl.VIEWPORT)
            if(size[2]===width && size[3]===height) {
              gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
              for(let i=3;i<pixels.length;i+=4){
                if(pixels[i]===255) world++
                if(pixels[i]<=224) {
                  pose++
                  if(pixels[i]!==112) moving++
                }
              }
              sample=false
            }
          }
          return bind.call(gl,target,next)
        }
        window.renderStep()
        window.sampleFrame(['+w','+Shift'],30,false)
        window.renderStep(false,30)
        // Repeat just the final fullscreen triangle with zero exposure.
        // All geometry, lighting, AA, history and camera samples stay
        // identical, isolating actual shutter changes from ordinary motion.
        const draw=gl.drawArrays
        let changed=0,centre=0,exposure=0
        gl.drawArrays=function(...args) {
          const result=draw.apply(gl,args)
          if(args[2]!==3 || gl.getParameter(gl.FRAMEBUFFER_BINDING)) return result
          const program=gl.getParameter(gl.CURRENT_PROGRAM)
          const location=gl.getUniformLocation(program,'shutter')
          if(!location) return result
          exposure=gl.getUniform(program,location)
          const blurred=new Uint8Array(pixels.length)
          gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,blurred)
          gl.uniform1f(location,0)
          draw.apply(gl,args)
          gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          gl.uniform1f(location,exposure)
          draw.apply(gl,args)
          const radius2=(height*.04)**2
          for(let i=0;i<pixels.length;i+=4) {
            const diff=Math.abs(blurred[i]-pixels[i])+Math.abs(blurred[i+1]-pixels[i+1])+
              Math.abs(blurred[i+2]-pixels[i+2])
            if(diff<3) continue
            changed++
            const x=(i/4)%width+.5-width*.5, y=Math.floor(i/4/width)+.5-height*.5
            if(x*x+y*y<radius2) centre++
          }
          return result
        }
        sample=true
        window.sampleFrame(['+ArrowRight'],30,false)
        gl.bindFramebuffer=bind
        gl.drawArrays=draw
        return {pose,moving,world,changed,centre,exposure,total:width*height,error:gl.getError()}
      })
      console.log(JSON.stringify(result))
      assert.equal(result.error,0)
      assert.ok(result.world>result.total*.25 && result.pose>result.total*.01)
      assert.ok(result.moving>result.pose*.025)
      assert.ok(result.exposure>0 && result.changed>result.total*.001)
      assert.equal(result.centre,0)
      assert.deepEqual(errors,[])
      return
    }
    const step=async()=>{
      const res=await page.evaluate(()=>window.renderStep())
      if(env.LOG_STEPS) console.log(res)
      return res
    }
    if (env.SEQUENCE_DIR) {
      // Record at a fixed game clock (30 Hz named takes, 20 Hz original). The encoder
      // consumes these frames offline. Never use capture mode to time FPS.
      mkdirSync(env.SEQUENCE_DIR,{recursive:true})
      const vault=[
        [0,['+f']], [5,['+z']], [14,['-z','-f']], [15,['+b']], [22,['-b','+w']],
        [29,['-w','h']], [36,['3']], [39,['+f']], [47,['-f','+d']],
        [55,['-d','q']], [60,['2','+a']], [66,['-a','+f']], [71,['-f','e']],
        [78,['+d','x']], [82,['-d','+ArrowLeft']], [86,['-ArrowLeft','+f']],
        [97,['-f','+w','+Shift']], [104,['+c']], [109,['-w','-Shift','-c']]
      ]
      const hz=env.TAKE?30:20
      const actions = new Map(env.TAKE?takes[env.TAKE]:env.VAULT==='1'?vault:[
        [0,['+f']], [5,['+z']], [15,['-z','-f','+d']], [23,['-d','+t']],
        [32,['-t','+a']], [41,['-a','3']], [46,['+f']], [53,['+w','+Shift']],
        [59,['-f','+c']], [66,['-c','-Shift','-w','q']], [71,['+a','x']],
        [76,['-a','2','+ArrowLeft']], [80,['-ArrowLeft','+f']],
        [88,['-f','e']], [97,['+d','+ArrowRight']], [101,['-ArrowRight']],
        [108,['-d','+f']]
      ])
      const length=Number(env.SEQUENCE_FRAMES || 112)
      const from=Number(env.SEQUENCE_FROM || 0)
      assert.ok(Number.isInteger(length) && length>=1 && length<=300)
      assert.ok(Number.isInteger(from) && from>=0 && from<length)
      // Replay any earlier inputs through the same game code. Skip raster
      // work only on discarded frames, then refresh both history targets.
      const skip=Math.max(0,from-3)
      if(skip) {
        const keys=Array.from({length:skip},(_,i)=>actions.get(i)||[])
        await page.evaluate(({keys,hz})=>{
          window.fastForward=true
          try { for(const input of keys) window.sampleFrame(input,hz,false) }
          finally { window.fastForward=false }
        },{keys,hz})
      }
      for(let i=skip;i<length;i++){
        let timer
        const timeout=new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('Browser stalled at capture frame '+i)),60000)
        })
        const data=await Promise.race([page.evaluate(([keys,hz,capture])=>{
          if(document.body.dataset.view!=='play') throw Error('Gameplay interrupted')
          return window.sampleFrame(keys,hz,capture)
        },[actions.get(i)||[],hz,i>=from]),timeout])
          .finally(()=>clearTimeout(timer))
        if(i<from) continue
        writeFileSync(join(env.SEQUENCE_DIR,String(i).padStart(3,'0')+'.webp'), Buffer.from(data,'base64'))
        assert.deepEqual(errors,[])
      }
      return
    }
    if (env.FRAME_OUT) {
      const frame=await page.evaluate(build=>{
        window.renderStep()
        if(build){
          window.sampleFrame(['t','+a'],12,false)
          for(let i=1;i<5;i++) window.renderStep(false,12)
        }
        return window.sampleFrame(build?['-a']:['+f'],60)
      },env.BUILD_SHOT==='1')
      writeFileSync(env.FRAME_OUT,Buffer.from(frame,'base64'))
      assert.deepEqual(errors,[])
      return
    }
    let results=[]
    if(env.BATCH==='1'){
      results=await page.evaluate(count=>{
        for(let i=0;i<5;i++) window.renderStep()
        const timings=[]
        for(let i=0;i<count;i++){
          const keys=i===0?['+f']:i===Math.floor(count/3)?['+z']:
            i===Math.floor(2*count/3)?['-z']:[]
          timings.push(window.sampleFrame(keys,60,false))
        }
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyF'}))
        return timings
      },count)
    } else {
      for(let i=0;i<5;i++)await step()
      await page.keyboard.down('f')
      for(let i=0;i<count;i++){
        if (i===Math.floor(count/3)) await page.keyboard.down('z')
        if (i===Math.floor(2*count/3)) await page.keyboard.up('z')
        results.push(await step())
      }
      await page.keyboard.up('f')
    }
    const stats={}
    for (const key of ['ms','submit','calls','triangles']) {
      const values=results.map(r=>r[key]).sort((a,b)=>a-b)
      stats[key]=[.5,.95,.99].map(q=>+values[Math.ceil(q*values.length)-1].toFixed(2))
    }
    console.log(JSON.stringify({driver,quality,width,height,count,first:results[0],p50_p95_p99:stats},null,2))
    assert.ok(results.every(r=>r.error===0&&r.calls>10&&r.triangles>5000))
    assert.deepEqual(errors,[])
    if(env.BENCH_ONLY==='1') return
    // Hold to preview both holograms, cancel the wall with aim and
    // place the sentry by releasing the key. Exercise the repair action.
    await page.keyboard.down('b')
    const preview=await step()
    assert.equal(preview.error,0)
    await page.keyboard.down('z')
    await page.keyboard.up('b')
    await step()
    await page.keyboard.up('z')
    await page.keyboard.down('t')
    await step()
    await page.keyboard.up('t')
    await step()
    for(const key of ['v','3','g','x','e','q']){
      await page.keyboard.press(key)
      await step()
    }
    await page.keyboard.press('p')
    assert.equal(await page.locator('body').getAttribute('data-view'),'pause')
    // Exercise both directions of the history buffer transition while
    // paused. A weather change should redraw the stationary scene.
    const switched=await page.evaluate(()=>{
      function select(id,value){
        const picker=document.getElementById(id)
        picker.value=value
        picker.dispatchEvent(new Event('change'))
      }
      const weather=document.querySelector('#weather').value
      const quality=document.querySelector('#quality').value
      select('quality','high')
      const high=window.renderStep()
      select('weather',weather==='clear'?'squall':'clear')
      const changed=window.renderStep()
      select('quality','fast')
      const fast=window.renderStep()
      select('quality','high')
      const again=window.renderStep()
      select('weather',weather)
      select('quality',quality)
      return {high,changed,fast,again}
    })
    assert.ok(Object.values(switched).every(r=>!r.error && r.calls>10))
    assert.ok(switched.fast.w<switched.high.w && switched.fast.h<switched.high.h)
    assert.equal(switched.again.w,switched.high.w)
    assert.equal(switched.again.h,switched.high.h)
    assert.equal(Math.abs(switched.high.lines-switched.changed.lines),2800)
    assert.equal(switched.fast.lines,switched.changed.lines?1050:0)
    await page.evaluate(()=>[document.querySelector('#restart').click(),window.resetTime()])
    assert.equal(await page.locator('body').getAttribute('data-view'),'play')
    await step()
    if (touch) {
      assert.ok(await page.locator('#touch').isVisible())
      await page.dispatchEvent('[data-key=KeyF]','pointerdown',{pointerType:'touch',pointerId:7})
      await step()
      await page.dispatchEvent('[data-key=KeyF]','pointerup',{pointerType:'touch',pointerId:7})
    }
    assert.deepEqual(errors,[])
    console.log('Browser smoke passed')
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.kill())
