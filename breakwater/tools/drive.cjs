// Plays the page in a real browser with a simulated PS5-style pad and the bot
// from keeper.js, and measures it. Starts its own server and browser, and stops them.
//   node breakwater/tools/drive.cjs play [seconds] [skill]    a run from round 1; pictures as it goes
//   node breakwater/tools/drive.cjs load [seconds]            crowd after warm-up, default 15 s, 1512 x 982 at scale 2
//   CROWD=1 node breakwater/tools/drive.cjs load 60          keep reinforcements and reserve ammo coming
//   node breakwater/tools/drive.cjs look                      pictures from set places, both views
//   node breakwater/tools/drive.cjs campaign                  linked decisions, save, retry and records
//   node breakwater/tools/drive.cjs graphics                  quality, idle draws, frame rate and resume
//   node breakwater/tools/drive.cjs impact                    bound the ink pass in three aspect ratios
//   node breakwater/tools/drive.cjs supply                    pin ammo by chart, keyboard and pad, buy rounds
//   node breakwater/tools/drive.cjs wakes                     trace the keeper’s wake into the sea shader
//   node breakwater/tools/drive.cjs controls                  guide, hot-plug, remap, station details and purchase
//   node breakwater/tools/drive.cjs feel                      live controls, response and shutter pixel checks
//   node breakwater/tools/drive.cjs diver                     waiting, shooting, severing and the exposed helmet
//   SIZE=800x500 SCALE=1 QUERY=share=.85 node breakwater/tools/drive.cjs focus   compare held detail
//   node breakwater/tools/drive.cjs radio                     live calls, tag archive and both inputs
//   node breakwater/tools/drive.cjs moments                   chart a real defeat, rewind and retry
//   node breakwater/tools/drive.cjs signal                    first pulse and charged boathook on pad and keyboard
//   node breakwater/tools/drive.cjs hurdle                    jump over a knocked runner by pad and keyboard
//   node breakwater/tools/drive.cjs footing                   rendered runner and Slip on the terrace
//   node breakwater/tools/drive.cjs arrival                   count visible pixels on the first real vault
//   node breakwater/tools/drive.cjs visibility                check body pixels before, during and after revival
//   node breakwater/tools/drive.cjs modern                    choose, aim, fire and verify swapped weapons on the walls
//   node breakwater/tools/drive.cjs upgrades                  buy and fit the Picket with keys and a simulated pad
//   node breakwater/tools/drive.cjs endurance 3600           sustained WebGL, visibility and frame pacing check
//   node breakwater/tools/drive.cjs shutter                   sample a window after its boards are gone
//   node breakwater/tools/drive.cjs passages                  view both faces of an open passage
//   node breakwater/tools/drive.cjs letters                   timed score attack and archive, LIVE=1 to play
//   node breakwater/tools/drive.cjs relay                     play all three pairs with a simulated controller
//   node breakwater/tools/drive.cjs oaths                     late-round oath renewals and replacements
//   node breakwater/tools/drive.cjs runs                      run list, branch, field prompts and replay
//   node breakwater/tools/drive.cjs shell                     menu, pause, map, death and start over, by pad and keys
// GUN=23 starts a normal night with the Meridian. OUT=folder keeps the pictures. VIEW=1 plays in third person. SIZE=1512x982 SCALE=2.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'); let chromium; for (const from of ['playwright', process.env.PLAYWRIGHT].filter(Boolean)) try { chromium = require(from).chromium; break } catch { } if (!chromium) throw Error('Set PLAYWRIGHT to the folder of the playwright package')
const [what = 'play', secs = what === 'load' ? 15 : what === 'focus' ? 1200 : what === 'relay' || what === 'letters' ? 245 : 40, skill = .7] = process.argv.slice(2), root = path.join(__dirname, '../..'), out = process.env.OUT, view = +(process.env.VIEW ?? 0), [w, h] = (process.env.SIZE ?? '1512x982').split('x').map(Number), scale = +(process.env.SCALE ?? 2), query = process.env.QUERY ?? ''
const inPage = ({view,weapon}) => {
  if (!localStorage.getItem('bloom.breakwater.v1')) localStorage.setItem('bloom.breakwater.v1', JSON.stringify({ settings: { view, weapon } }))
  const pad = { id: 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad]; window.pad = pad; window.press = (i, on) => { pad.buttons[i] = { pressed: !!on, value: +!!on } }
  window.long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ entryTypes: ['longtask'] }) } catch { }
  const buttons = { fire: 7, aim: 6, jump: 0, slide: 1, reload: 2, swap: 3, use: 5, gaff: 11 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  window.drive = async ({ skill, god, buys = true }) => {
    const { createKeeper } = await import('/breakwater/tools/keeper.js'), { guns } = await import('/breakwater/data/guns.js'), bot = createKeeper({ skill, buys, seed: Number(new URLSearchParams(location.search).get('seed')) || 11 }), s = bw.state; s.price = id => guns[id].price; window.note = { hurt: 0, closest: 9, hp: 100, far: [], live: 0, most: 0, fast: 0 }; let last = performance.now(), hp = s.me.hp, runs = 0; window.driving = true
    const step = () => { if (!window.driving) return; const t = performance.now(), dt = Math.min(.05, (t - last) / 1000); last = t; if (document.body.dataset.view === 'play') {
      if (god) s.me.hp = s.me.hp_max; if (s.me.hp < hp - 5) note.hurt++; hp = s.me.hp; const p = bot.think(s, dt), look = bw.controls.look, dy = wrap(p.yaw - look.yaw), dp = p.pitch - look.pitch, fast = Math.hypot(s.me.vx, s.me.vz)
      const m=s.mission
      if (m.mode===4 && !s.me.down && m.scores[s.me.slot]===m.target && m.scores[1-s.me.slot]<m.target) {
        for (const key of ['fire','aim','gaff','reload']) p.keys.delete(key)
        if (s.me.act!==3 && t%350<150) p.keys.add('swap')
        else p.keys.delete('swap')
      }
      // The thumb: harder the further off, and the page's own curve does the rest.
      const push = e => Math.sign(e) * Math.min(1, Math.sqrt(Math.abs(e)) * 1.15), c = Math.cos(look.yaw), n = Math.sin(look.yaw), [x, z] = p.move; pad.axes = [x * c - z * n, x * n + z * c, Math.abs(dy) > .004 ? -push(dy) : 0, Math.abs(dp) > .004 ? -push(dp) : 0]; for (const k in buttons) press(buttons[k], p.keys.has(k)); press(10, p.keys.has('sprint') && !(runs++ % 8))
      const near = s.foes.filter(f => f.on && f.state !== 8 && f.state !== 0); note.live = near.length; note.most = Math.max(note.most, near.length); note.fast = Math.max(note.fast, fast); for (const f of near) note.closest = Math.min(note.closest, Math.hypot(f.x - s.me.x, f.z - s.me.z)) }
      setTimeout(step, 8) }; step()
  }
}
const sum = list => { const g = list.map(o => o.gap).sort((a, b) => a - b), at = (l, q) => l[Math.min(l.length - 1, Math.floor(l.length * q))] ?? 0, t = list.map(o => o.think).sort((a, b) => a - b), j = list.map(o => o.all).sort((a, b) => a - b); return `${g.length} frames, ${(1000 * g.length / g.reduce((n, v) => n + v, 0)).toFixed(1)} a second; gap median ${at(g, .5).toFixed(1)} p95 ${at(g, .95).toFixed(1)} p99 ${at(g, .99).toFixed(1)} worst ${at(g, 1).toFixed(0)}; over 34 ms ${g.filter(v => v > 34).length}; our thinking median ${at(t, .5).toFixed(2)} p99 ${at(t, .99).toFixed(2)}, all our JavaScript median ${at(j, .5).toFixed(2)} p99 ${at(j, .99).toFixed(2)} ms` }
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: root, env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(); let browser; const errors = []
  const stop = async code => { await browser?.close().catch(() => {}); server.kill(); process.exit(code) }; setTimeout(() => { console.log('Took too long'); stop(1) }, (+secs + 90) * 1000).unref()
  try {
    const exe = process.env.CHROMIUM || path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'); browser = await chromium.launch({ ...fs.existsSync(exe) && { executablePath: exe }, args: ['--use-angle=metal'] })
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 600)) }); await page.route('**/breakwater/tools/*.js', r => r.fulfill({ path: path.join(root, new URL(r.request().url()).pathname), contentType: 'text/javascript' })); await page.addInitScript(inPage, {view, weapon: +(process.env.GUN ?? 1)})
    const shot = async name => { if (out) { fs.mkdirSync(out, { recursive: true }); await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 80, scale: 'css' }) } }, t0 = Date.now(), body = () => page.evaluate(() => document.body.dataset.view), rest = ms => page.waitForTimeout(ms), tap = async i => { await page.evaluate(i => press(i, true), i); await rest(130); await page.evaluate(i => press(i, false), i); await rest(130) }
    await page.goto(`${url}/breakwater?${query}`); await page.waitForFunction(() => document.documentElement.dataset.ready || /not start/.test(document.getElementById('start')?.textContent), null, { timeout: 60000 }); console.log(`ready ${await page.evaluate(() => document.documentElement.dataset.ready)} ms after opening (${Date.now() - t0} by the clock); load ${os.loadavg()[0].toFixed(0)}`); await shot('menu')
    console.log('renderer',await page.evaluate(()=>{
      const gl = bw.renderer.getContext()
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    }))
    console.log('startup ms', await page.evaluate(() => Object.fromEntries(performance.getEntriesByType('mark').filter(m => m.name.startsWith('island-')).map(m => [m.name.slice(7), Math.round(m.startTime)]))))
    if (what === 'focus') await require('./focus.cjs')({page,tap})
    if (what === 'endurance') await require('./endurance.cjs')({ page, tap, shot, rest, seconds:+secs, skill:+skill })
    if (what === 'oaths') await require('./oaths.cjs')({ page, tap, shot })
    if (what === 'passages') await require('./passages.cjs')({ page, tap, shot })
    if (what === 'letters') await require('./letters.cjs')({ page, tap, shot, rest })
    if (what === 'relay') await require('./relay.cjs')({ page, tap, shot, rest })
    if (what === 'campaign') await require('./campaign.cjs')({ page, tap, shot, rest })
    if (what === 'runs') await require('./runs.cjs')({ page, tap, shot, rest })
    if (what === 'graphics') await require('./graphics.cjs')({ page, tap, shot, rest })
    if (what === 'impact') await require('./impact.cjs')({ page, tap })
    if (what === 'supply') await require('./supply.cjs')({ page, tap, shot, rest })
    if (what === 'wakes') await require('./wakes.cjs')({ page, tap, shot, rest })
    if (what === 'controls') await require('./controls.cjs')({ page, tap, shot })
    if (what === 'feel') await require('./feel.cjs')({ page, tap, shot, rest })
    if (what === 'diver') await require('./diver.cjs')({ page,tap,shot })
    if (what === 'radio') await require('./radio.cjs')({ page,tap,shot,rest })
    if (what === 'moments') await require('./moments.cjs')({ page,tap,shot,rest })
    if (what === 'signal') await require('./signal.cjs')({ page,tap,shot })
    if (what === 'hurdle') await require('./hurdle.cjs')({ page,tap,shot })
    if (what === 'footing') await require('./footing.cjs')({ page, tap, shot })
    if (what === 'arrival' || what === 'shutter') await require('./arrival.cjs')({ page, tap, shot, shutter:what==='shutter' })
    if (what === 'visibility') await require('./visibility.cjs')({ page, tap, shot })
    if (what === 'modern') await require('./modern.cjs')({ page, tap, shot, rest })
    if (what === 'upgrades') await require('./upgrades.cjs')({ page, shot })
    if (what === 'play') {
      await tap(0)
      await page.evaluate(a => drive(a), { skill: +skill })
      // The client's debug buffer keeps 1,800 frames. Drain it every five
      // seconds so a long test includes the first rush and the later rounds.
      await page.evaluate(() => { bw.times.length = 0; window.playFrames = [] })
      for (let t = 0; t < secs; t += 5) {
        await rest(1000 * Math.min(5, secs-t))
        const s = await page.evaluate(record => {
          const s = bw.state
          if (record) playFrames.push(...bw.times)
          bw.times.length = 0
          return { round: s.world.round, hp: Math.round(s.me.hp), kills: s.me.kills,
            heads: s.me.heads, cash: s.me.salvage, open: s.world.open.toString(2), dead: note.live,
            x: +s.me.x.toFixed(1), z: +s.me.z.toFixed(1), view: document.body.dataset.view }
        }, t > 0 || secs <= 5)
        console.log(JSON.stringify(s))
        await shot('play' + String(Math.min(t + 5,secs)).padStart(3, '0'))
        if (s.view === 'end') break
      }
      console.log(JSON.stringify(await page.evaluate(() => note)))
      const samples = await page.evaluate(() => playFrames)
      if (!samples.length) errors.push('No play samples')
      else console.log(secs > 5 ? 'After 5 s warmup' : 'From start', sum(samples), '| load', os.loadavg()[0].toFixed(0))
    }
    if (what === 'load') {
      await tap(0)
      const crowd = process.env.CROWD==='1'
      await page.evaluate(crowd=>{
        const {state:s}=bw
        bw.deck.tally[12].alive = 28
        s.u.fill(0)
        bw.watch.boot(s.ptr, bw.deck.ptr)
        s.world.open = 0b11111
        s.me.x = -2
        s.me.z = 3
        bw.ask(3,13)
        if (crowd) {
          // Only extend the queue. Watch still uses normal entry points,
          // warnings, pressure limits, reloading, combat and movement.
          const reserve=s.arms[0].reserve
          const sustain=()=>{
            if(!window.driving) return
            s.world.left=Math.max(s.world.left,40)
            s.arms[0].reserve=reserve
            requestAnimationFrame(sustain)
          }
          return drive({ skill:.3, god:true, buys:false }).then(sustain)
        } else return drive({ skill:.3, god:true, buys:false })
      },crowd)
      await page.waitForFunction(()=>note.live>=24,null,{timeout:60000})
      console.log('dead up and walking',await page.evaluate(()=>note.live))
      await rest(5000)
      // Keep the whole measurement even when a long crowd run outlasts
      // the game's 1,800-frame timing buffer. Read it out after the run.
      const warm=await page.evaluate(() => {
        bw.times.length=0
        window.loadFrames=[]
        return {time:performance.now(), programs:bw.renderer.info.programs.length}
      })
      const n = []
      for (let t = 0; t < secs; t += 2.5) {
        await rest(1000 * Math.min(2.5, secs - t))
        n.push(await page.evaluate(() => {
          loadFrames.push(...bw.times)
          bw.times.length = 0
          return note.live
        }))
        if (t === 5) await shot('load')
      }
      console.log('equipped',await page.evaluate(() => bw.state.arms[bw.state.me.slot].id))
      console.log('dead at each look', n.join(' '), '| drawn', JSON.stringify(await page.evaluate(() => ({ ...bw.lens.frame, share: +bw.share().toFixed(2) }))), '| load', os.loadavg()[0].toFixed(0))
      const table=await page.evaluate(()=>({
        frames:loadFrames, programs:bw.renderer.info.programs.length, until:performance.now()
      }))
      console.log(sum(table.frames))
      const late=await page.evaluate(([start,end])=>long.filter(([at])=>at>=start && at<end),[warm.time,table.until])
      console.log('during measurement',JSON.stringify({crowd,programs:[warm.programs,table.programs],longTasks:late}))
      // Other programs share the graphics card, so also ask how long one frame takes from start to pixels, and how short that ever is.
      console.log(await page.evaluate(async () => { window.driving = false; bw.hold(true); const gl = bw.renderer.getContext(), s = bw.state, px = new Uint8Array(4), one = () => { const t = performance.now(); bw.draw(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t }; pad.axes = [0, 0, 0, 0]; for (let i = 0; i < 12; i++) press(i, false)
        const all = []
        for (let pass=0; pass<2; pass++) {
          // A lull may leave nobody winding up. Face a live target
          // group, or retain the last real heading in an empty yard.
          const active=s.foes.filter(o=>o.on && o.state), winding=active.filter(o=>o.state===2)
          const group=winding.length ? winding : active
          if (group.length) {
            let dx=0,dz=0
            for (const o of group) { dx+=o.x-s.me.x; dz+=o.z-s.me.z }
            if (Math.abs(dx)+Math.abs(dz)>.01) bw.controls.look.yaw=Math.atan2(-dx,-dz)
          }
          bw.controls.look.pitch=-.05
          for (let i = 0; i < 45; i++) { s.me.hp = 100; all.push(one()); await new Promise(r => setTimeout(r, 12)) } } bw.hold(false); all.sort((a, b) => a - b); return `one frame, start to pixels, at share ${bw.share().toFixed(2)}: shortest ${all[0].toFixed(1)}, quarter ${all[22].toFixed(1)}, median ${all[45].toFixed(1)}, p95 ${all[85].toFixed(1)} ms` })); await shot('load-end') }
    if (what === 'look') { await tap(0); await page.evaluate(() => { bw.state.world.open = 0x1ff }); const spots = [['start', -9, 6, -1.57, 0], ['yard', 9, 14, .9, 0], ['mast', -8, 14, -1, .1], ['boathouse', -16, 2, 1.2, 0], ['mess', -16, -10.5, 1, 0], ['hall', 0, -8, 0, 0], ['terrace', 16, -12, -2.2, 0], ['court', 17, 8, -.8, .1], ['cellar', 16, 21, -1, 0], ['mole', 6, 28, 1.2, 0], ['reef', -12, 20, 1.5, 0]]
      for (const [name, x, z, yaw, pitch] of spots) for (const v of [0, 1]) { await page.evaluate(([x, z, yaw, pitch, v]) => { const m = bw.state.me; m.x = x; m.z = z; m.hp = 100; bw.controls.look.yaw = yaw; bw.controls.look.pitch = pitch; bw.menu.setView(v); bw.state.world.phase_t = 9 }, [x, z, yaw, pitch, v]); await rest(700); await page.evaluate(([x, z]) => { const m = bw.state.me; m.x = x; m.z = z }, [x, z]); await rest(300); await shot(`${name}${v ? '-third' : ''}`) } }
    if (what === 'shell') { const say = []; const is = async (name, ok) => { if (!ok) errors.push(name); say.push((ok ? 'ok   ' : 'WRONG ') + name); }; await is('menu up', await body() === 'intro'); await tap(13); const a = await page.evaluate(() => document.activeElement.id); await tap(13); const b = await page.evaluate(() => document.activeElement.id); await is(`d-pad walks the grid: ${a}, ${b}`, a && b && a !== b); await tap(12); await tap(12); await tap(12); await tap(0); await is('cross starts', await body() === 'play'); await tap(9); await is('options pauses', await body() === 'pause'); const c0 = await page.evaluate(() => bw.state.world.clock); await rest(500); await is('time stands still', c0 === await page.evaluate(() => bw.state.world.clock)); await tap(0); await is('cross resumes', await body() === 'play'); await tap(13); await is('d-pad down opens the map', await body() === 'log'); await shot('map'); await tap(13); await is('and shuts it', await body() === 'play'); await tap(12); await is('d-pad up changes the view', await page.evaluate(v => bw.menu.view === 1 - v, view)); await rest(400); await shot('third')
      const p0 = await page.evaluate(() => bw.controls.look.pitch); await page.evaluate(() => { pad.axes[3] = -1 }); await rest(300); const p1 = await page.evaluate(() => { pad.axes[3] = 0; return bw.controls.look.pitch }); await is('stick up looks up', p1 > p0); const y0 = await page.evaluate(() => bw.controls.look.yaw); await page.evaluate(() => { pad.axes[2] = 1 }); await rest(300); await is('stick right turns right', await page.evaluate(() => { pad.axes[2] = 0; return bw.controls.look.yaw }) < y0)
      await page.evaluate(() => { bw.state.me.hp = 1 }); await page.waitForFunction(() => document.body.dataset.view === 'end', null, { timeout: 45000 }).catch(() => {}); await is('death ends the run', await body() === 'end'); await shot('end'); await tap(0); await is('and the same button starts another', await page.evaluate(() => document.body.dataset.view === 'play' && bw.state.me.hp === 100 && bw.state.world.round === 0)); await page.keyboard.press('Escape'); console.log(say.join('\n')) }
    console.log('long tasks after ready:', JSON.stringify(await page.evaluate(() => window.long.filter(l => l[0] > +document.documentElement.dataset.ready).slice(0, 12)))); console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].slice(0, 6).join('\n') : 'no errors'); await stop(errors.length ? 1 : 0)
  } catch (e) { console.log(String(e), errors.slice(0, 5).join('\n')); await stop(1) }
})()
