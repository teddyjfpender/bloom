// Counts whole-picture flashes in the running game, the way the safety guidance
// does: a pair of opposite changes of a tenth or more in brightness over a
// quarter of the picture. More than three in any second fails.
//   node breakwater/tools/flash.cjs [seconds] [round]      CALM=1 for comfort mode
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'); let chromium; for (const from of ['playwright', process.env.PLAYWRIGHT].filter(Boolean)) try { chromium = require(from).chromium; break } catch { } if (!chromium) throw Error('Set PLAYWRIGHT to the folder of the playwright package')
const secs = +(process.argv[2] ?? 40), round = +(process.argv[3] ?? 9), root = path.join(__dirname, '../..'), calm = !!process.env.CALM
// Runs in the page: 24 by 16 squares of the finished picture, each frame.
const watch = calm => {
  const pad = { id: 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad]; window.pad = pad; window.calm = calm
  window.look = () => { const c = document.createElement('canvas'); c.width = 24; c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }), last = new Float32Array(384), way = new Int8Array(384), turns = []; let n = 0, worst = 0; window.flashes = { turns, get frames() { return n }, get worst() { return worst } }
    const line = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
    const step = () => { requestAnimationFrame(step); if (document.body.dataset.view !== 'play') return; g.drawImage(document.getElementById('world'), 0, 0, 24, 16); const d = g.getImageData(0, 0, 24, 16).data; let up = 0, down = 0
      for (let i = 0; i < 384; i++) { const l = .2126 * line(d[i * 4]) + .7152 * line(d[i * 4 + 1]) + .0722 * line(d[i * 4 + 2]); if (!n) last[i] = l; const by = l - last[i]
        // Counted from the last turn, so a slow climb counts as one change and not as none.
        if (by >= .1 && Math.min(l, last[i]) < .8) { if (way[i] !== 1) up++; way[i] = 1; last[i] = l } else if (by <= -.1 && Math.min(l, last[i]) < .8) { if (way[i] !== -1) down++; way[i] = -1; last[i] = l } else if (way[i] === 1 && l > last[i] || way[i] === -1 && l < last[i]) last[i] = l }
      const share = Math.max(up, down) / 384; if (n > 5) { worst = Math.max(worst, share); if (share >= .25) turns.push(performance.now()) } n++ }; requestAnimationFrame(step) }
}
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: root, env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(); let browser; const stop = async code => { await browser?.close().catch(() => {}); server.kill(); process.exit(code) }; setTimeout(() => { console.log('Took too long'); stop(1) }, (secs + 90) * 1000).unref()
  try {
    const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'); browser = await chromium.launch({ ...fs.existsSync(exe) && { executablePath: exe }, args: ['--use-angle=metal'] }); const page = await browser.newPage({ viewport: { width: 1200, height: 780 } }); await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' }); await page.addInitScript(watch, calm); await page.goto(`${url}/breakwater`); await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 60000 })
    // A crowd, the fastest gun held down, blows. The view hardly turns, so that what is counted is light and not looking about.
    await page.evaluate(round => { bw.menu.press(1); const s = bw.state; s.world.open = 511; s.world.power = 1; s.arms[0].id = 4; bw.ask(3, round); look(); const keep = setInterval(() => { if (document.body.dataset.view !== 'play') return; s.me.hp = 100; s.arms[0].mag = 30; bw.controls.look.yaw += .002; pad.buttons[7] = { pressed: true, value: 1 }; if (Math.random() < .08) { pad.buttons[11] = { pressed: true, value: 1 }; setTimeout(() => { pad.buttons[11] = { pressed: false, value: 0 } }, 60) } }, 50) }, round)
    // Everything that may ask the purse, asking three times a second, which no night does.
    await page.evaluate(async () => { const { strike } = await import('/breakwater/arms/impact.js'); let n = 0; setInterval(() => { const m = bw.state.me; if (n++ % 2) strike(1, m.x + 2, 1.2, m.z + 2, n % 4 === 1 ? 1 : 0); else bw.parts.light.hear([{ tag: 63, kind: 0, x: m.x + 6, y: 0, z: m.z }]) }, 330) })
    await page.waitForTimeout(secs * 1000); const r = await page.evaluate(() => ({ turns: flashes.turns, frames: flashes.frames, worst: flashes.worst, given: bw.flash.given.length })); let most = 0; for (const t of r.turns) most = Math.max(most, r.turns.filter(u => u >= t && u < t + 1000).length)
    console.log(`${r.frames} frames in ${secs} s; whole-picture changes ${r.turns.length}, the most in one second ${most} (six would be three flashes); largest share of the picture changed at once ${(r.worst * 100).toFixed(0)}%; granted by the purse ${r.given}${calm ? ' in comfort mode' : ''}`); await stop(most > 6 || calm && r.given ? 1 : 0)
  } catch (e) { console.log(String(e)); await stop(1) }
})()
