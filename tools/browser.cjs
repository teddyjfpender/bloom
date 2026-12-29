// Optional real-browser test. Install Playwright locally, then run
// node tools/browser.cjs. This launches only a loopback server.
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const { writeFileSync } = require('node:fs')
const { once } = require('node:events')
const { join } = require('node:path')
const env = process.env
const width = +(env.WIDTH || 1280), height = +(env.HEIGHT || 720)
const count = +(env.FRAMES || 120), quality = env.QUALITY || 'high'
const touch = env.TOUCH === '1'
const server = spawn(process.execPath,[join(__dirname,'../serve.js')],{
  env:{ ...env, PORT:0 }, stdio:['ignore','pipe','inherit']
})

async function main() {
  const [line] = await once(server.stdout,'data')
  const url = new URL(String(line).trim())
  console.log('Testing',url.href)
  const browser = await chromium.launch({
    executablePath:env.CHROMIUM || undefined,
    args:env.SOFTWARE==='1' ? ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] : []
  })
  try {
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if (m.type()==='error') errors.push(m.text())})
    page.on('response',r=>{if (r.status()>=400) errors.push(r.url())})
    // Control the clock only in the test page. The renderer, worker, input,
    // Wasm, shaders, HUD and asset requests all run unmodified.
    await page.addInitScript(()=>{
      let callbacks=new Map(), id=0, time=0, calls=0, triangles=0
      window.resetTime=()=>{time=0}
      window.requestAnimationFrame=cb=>{ callbacks.set(++id,cb);return id }
      window.cancelAnimationFrame=key=>callbacks.delete(key)
      const proto=WebGL2RenderingContext.prototype
      for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const draw=proto[name]
        proto[name]=function(...args) {
          calls++
          const indexed=name.startsWith('drawElements')
          if(args[0]===this.TRIANGLES) triangles+=args[indexed?1:2]/3*(name.endsWith('Instanced')?args.at(-1):1)
          return draw.apply(this,args)
        }
      }
      const pixel = new Uint8Array(4)
      window.renderStep = (capture=false) => {
        const game=document.querySelector('#world')
        const gl=game.getContext('webgl2')
        const run=callbacks
        callbacks=new Map()
        calls=triangles=0
        time=(time || performance.now())+1000/60
        const start=performance.now()
        run.forEach(cb=>cb(time))
        const submit=performance.now()-start
        // Force completion. Includes readback cost and excludes presentation.
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        const ms=performance.now()-start
        if (capture) {
          const output=document.createElement('canvas')
          output.width=game.width
          output.height=game.height
          const ctx=output.getContext('2d')
          ctx.drawImage(game,0,0)
          ctx.drawImage(document.querySelector('#hud'),0,0,output.width,output.height)
          return output.toDataURL('image/webp',.91).split(',')[1]
        }
        return {ms,submit,calls,triangles,w:game.width,h:game.height,error:gl.getError()}
      }
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>document.body.dataset.view==='intro',null,{polling:100,timeout:60000})
    const driver=await page.evaluate(mode=>{
      const gl=document.querySelector('#world').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      const quality=document.querySelector('#quality')
      quality.value=mode
      quality.dispatchEvent(new Event('change'))
      document.querySelector('#start').click()
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    },quality)
    console.log(driver)
    const step=()=>page.evaluate(()=>window.renderStep())
    if (env.FRAME_OUT) {
      await step()
      await page.keyboard.down('f')
      const frame=await page.evaluate(()=>window.renderStep(true))
      writeFileSync(env.FRAME_OUT,Buffer.from(frame,'base64'))
      assert.deepEqual(errors,[])
      return
    }
    for(let i=0;i<5;i++)await step()
    const results=[]
    await page.keyboard.down('f')
    for(let i=0;i<count;i++){
      if (i===Math.floor(count/3)) await page.keyboard.down('z')
      if (i===Math.floor(2*count/3)) await page.keyboard.up('z')
      results.push(await step())
    }
    await page.keyboard.up('f')
    const stats={}
    for (const key of ['ms','submit','calls','triangles']) {
      const values=results.map(r=>r[key]).sort((a,b)=>a-b)
      stats[key]=[.5,.95,.99].map(q=>+values[Math.ceil(q*values.length)-1].toFixed(2))
    }
    console.log(JSON.stringify({driver,quality,width,height,count,first:results[0],p50_p95_p99:stats},null,2))
    assert.ok(results.every(r=>r.error===0&&r.calls>10&&r.triangles>5000))
    assert.deepEqual(errors,[])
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
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill())
