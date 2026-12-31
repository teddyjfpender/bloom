// Breakwater regression check. Count each whole-picture transition (not
// pairs) across every rolling second. Track saturated red independently.
// Samples WebGL content, not browser chrome or the CSS overlays.
//   node breakwater/tools/flash.cjs [seconds] [round]      CALM=1 for comfort mode
//   BEAM=1 pins the view by the north wall, without weapon or impact effects.
//   SEED=77 or GUN=11 to change the night or test the faster Wreck Gun
//   WALL=1 strafes at up to 3.35 m/s along the same wall, swinging the hook.
//   GUN=20 MODS=1023 for continuous bursts with all ten Picket fittings
//   GUN=23 MODS=1023 REFIT=1 for the plated Meridian. Incompatible bits are ignored.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'); let chromium; for (const from of ['playwright', process.env.PLAYWRIGHT].filter(Boolean)) try { chromium = require(from).chromium; break } catch { } if (!chromium) throw Error('Set PLAYWRIGHT to the folder of the playwright package')
const secs = +(process.argv[2] ?? 40), round = +(process.argv[3] ?? 9), root = path.join(__dirname, '../..'), calm = !!process.env.CALM
// Runs in the page: 24 by 16 squares of the finished picture, each frame.
const watch = ([calm, save]) => {
  const pad = { id: 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad]; window.pad = pad; window.calm = calm
  window.look = () => { const c = document.createElement('canvas'); c.width = 24; c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }), last = new Float32Array(384), way = new Int8Array(384), turns = [], red = new Float32Array(384), reds = []; let n = 0, worst = 0; window.flashes = { turns, reds, samples: [], pictures: [], get frames() { return n }, get worst() { return worst } }
    const line = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
    const step = () => { requestAnimationFrame(step); if (document.body.dataset.view !== 'play') return; g.drawImage(document.getElementById('world'), 0, 0, 24, 16); const d = g.getImageData(0, 0, 24, 16).data; let up = 0, down = 0, redShift = 0
      for (let i = 0; i < 384; i++) { const r = line(d[i*4]), g = line(d[i*4+1]), b = line(d[i*4+2])
        const hot = r >= .8*(r+g+b) ? r-g-b : 0
        if (Math.abs(hot-red[i]) > .03) redShift++
        red[i] = hot
        const l = .2126*r + .7152*g + .0722*b; if (!n) last[i] = l; const by = l - last[i]
        // Counted from the last turn, so a slow climb counts as one change and not as none.
        if (by >= .1 && Math.min(l, last[i]) < .8) { if (way[i] !== 1) up++; way[i] = 1; last[i] = l } else if (by <= -.1 && Math.min(l, last[i]) < .8) { if (way[i] !== -1) down++; way[i] = -1; last[i] = l } else if (way[i] === 1 && l > last[i] || way[i] === -1 && l < last[i]) last[i] = l }
      const share = Math.max(up, down) / 384; if (n > 5) { worst = Math.max(worst, share); if (share >= .25 || redShift >= 96) {
        if (save && flashes.pictures.length < 12) {
          const tile = document.createElement('canvas')
          tile.width=360; tile.height=234
          tile.getContext('2d').drawImage(document.getElementById('world'),0,0,360,234)
          flashes.pictures.push([n,tile.toDataURL('image/jpeg',.9).split(',')[1]])
        }
        const s=bw.state, m=s.me
        if (flashes.samples.length < 18) flashes.samples.push([n, up, down, redShift, m.act, Math.round(m.hp), s.arms[m.slot].mag, (+bw.parts.impact.active()), Math.round(100*bw.camera.position.y), Math.round(100*bw.controls.look.pitch)])
      }
      if (share >= .25) turns.push(performance.now()); if (redShift >= 96) reds.push(performance.now()) } n++ }; requestAnimationFrame(step) }
}
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: root, env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(); let browser; const stop = async code => { await browser?.close().catch(() => {}); server.kill(); process.exit(code) }; setTimeout(() => { console.log('Took too long'); stop(1) }, (secs + 90) * 1000).unref()
  try {
    const exe = process.env.CHROMIUM || path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'); browser = await chromium.launch({ ...fs.existsSync(exe) && { executablePath: exe }, args: ['--use-angle=metal'] }); const page = await browser.newPage({ viewport: { width: 1200, height: 780 } }); await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' }); await page.addInitScript(watch, [calm, !!process.env.OUT]); await page.goto(`${url}/breakwater?seed=${+process.env.SEED || 11}`); await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 60000 })
    // A crowd, sustained automatic fire and melee blows. The view hardly turns, so that what is counted is light and not looking about.
    await page.evaluate(async ([round, gun, mods, refit, seed, beam, wall]) => {
      const { capacity, guns, modDeck, RAPID } = await import('/breakwater/data/guns.js')
      mods &= modDeck.reduce((mask,m)=>mask | (m.fits & 1 << gun ? m.bit : 0),0)
      let rng = seed >>> 0
      const automatic = guns[gun].auto || (gun === 20 && (mods & RAPID))
      bw.menu.press(1)
      const s = bw.state, a = s.arms[0]
      s.world.open = 511
      s.world.power = 1
      Object.assign(a, { id: gun, mods, refit })
      const mag = capacity(a)
      a.mag = mag
      bw.ask(3, round)
      if (beam || wall) {
        // The searchlight illuminates the full frame from this spot. Hold
        // position through a complete sweep, independent of actor physics.
        let swings=0, lastAction=0
        const here = () => {
          const t=s.world.clock
          const x=wall ? -7.85+1.78*Math.cos(t*1.88) : -7.965
          Object.assign(s.me,{x,z:wall ? .32 : .48,y:0,vx:0,vy:0,vz:0,hp:100})
          Object.assign(bw.controls.look,{yaw:wall ? .17 : .591,pitch:0})
          if (wall) {
            pad.buttons[11]={pressed:t%.72<.065,value:+(t%.72<.065)}
            if (s.me.act===4 && lastAction!==4 && window.flashes) flashes.swings=++swings
            lastAction=s.me.act
          }
          for (const f of s.foes) if (f.on) { f.on=0; f.state=8 }
          requestAnimationFrame(here)
        }
        here()
        await new Promise(resolve=>setTimeout(resolve,1700))
        look()
        flashes.rounds = 0
        return
      }
      look()
      flashes.rounds = 0
      setInterval(() => {
        if (document.body.dataset.view !== 'play') return
        s.me.hp = 100
        flashes.rounds += Math.max(0, mag - a.mag)
        a.mag = mag
        bw.controls.look.yaw += .002
        // Release between presses for the semi-automatic pistol and marksman rifle.
        const pressed = !!automatic || !pad.buttons[7].pressed
        pad.buttons[7] = { pressed, value: +pressed }
        rng = (Math.imul(1664525,rng)+1013904223) >>> 0
        if (rng < 0x100000000 * .08) {
          pad.buttons[11] = { pressed: true, value: 1 }
          setTimeout(() => { pad.buttons[11] = { pressed: false, value: 0 } }, 60)
        }
      }, 50)
    }, [round, +process.env.GUN || 4, +process.env.MODS || 0, Number(process.env.REFIT==='1'), +process.env.SEED || 11, process.env.BEAM==='1', process.env.WALL==='1'])
    // Everything that may ask the purse, asking three times a second, which no night does.
    if (process.env.BEAM!=='1' && process.env.WALL!=='1') await page.evaluate(async () => { const { strike } = await import('/breakwater/arms/impact.js'); let n = 0; setInterval(() => { const m = bw.state.me; if (n++ % 2) strike(1, m.x + 2, 1.2, m.z + 2, n % 4 === 1 ? 1 : 0); else bw.parts.light.hear([{ tag: 63, kind: 0, x: m.x + 6, y: 0, z: m.z }]) }, 330) })
    await page.waitForTimeout(secs * 1000); const r = await page.evaluate(() => ({ swings:flashes.swings??0, rounds: flashes.rounds, samples: flashes.samples, pictures: flashes.pictures, turns: flashes.turns, red: flashes.reds.length, frames: flashes.frames, worst: flashes.worst, given: bw.flash.given.length })); let most = 0; for (const t of r.turns) most = Math.max(most, r.turns.filter(u => u >= t && u < t + 1000).length)
    if (process.env.OUT && r.pictures.length) {
      fs.mkdirSync(process.env.OUT, { recursive: true })
      for (const [frame,jpg] of r.pictures) fs.writeFileSync(path.join(process.env.OUT, 'flash-' + frame + '.jpg'),Buffer.from(jpg,'base64'))
    }
    if (most > 3 || r.red || calm && r.turns.length) console.log('Frame, rising, falling, red, action, health, ammunition, impact, camera cm, pitch × 100', JSON.stringify(r.samples))
    const wall=process.env.WALL==='1', fixed=wall || process.env.BEAM==='1'
    if (wall) console.log('Boathook swings by the north wall',r.swings)
    console.log(`${r.frames} frames in ${secs} s, ${r.rounds} shots; whole-picture changes ${r.turns.length}, the most in one second ${most} of 3 allowed, saturated red ${r.red}; largest share of the picture changed at once ${(r.worst * 100).toFixed(0)}%; granted by the purse ${r.given}${calm ? ' in comfort mode' : ''}`)
    const inactive=secs>=5 && (wall && r.swings<2 || !fixed && r.rounds<2)
    await stop(r.frames < secs*10 || inactive || most>3 || r.red || calm && (r.given || r.turns.length) || !fixed && !calm && !r.given ? 1 : 0)
  } catch (e) { console.log(String(e)); await stop(1) }
})()
