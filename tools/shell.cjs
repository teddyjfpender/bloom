// The parts of the Vigil's page that only a browser can show: switching class
// builds no shader once the fight starts, a lost stage can be fought again, and
// pulling the controller out pauses. Run: node tools/shell.cjs
const { chromium } = require('playwright'), { spawn } = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict')
const inPage = () => {
  const pad = window.PAD = { id: 'DualSense', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.press = (i, on) => { pad.buttons[i] = { pressed: on, value: +on } }; navigator.getGamepads = () => pad.connected ? [pad] : [null]
  const g = WebGL2RenderingContext.prototype, link = g.linkProgram; window.LINKS = 0; g.linkProgram = function (p) { window.LINKS++; return link.call(this, p) }
}
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(), errors = []
  const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 660 } }); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); await page.addInitScript(inPage)
    await page.route('**/design/game.js', async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'") }) })
    const ready = () => page.waitForFunction(() => document.body.dataset.view === 'intro' && !document.getElementById('start').disabled, null, { timeout: 90000 }), view = () => page.evaluate(() => document.body.dataset.view), tap = async i => { await page.evaluate(i => press(i, true), i); await page.waitForTimeout(150); await page.evaluate(i => press(i, false), i); await page.waitForTimeout(150) }
    await page.goto(url + '/vigil?mode=siege'); await ready()
    for (const name of ['sexton', 'vesper', 'stoker', 'warden']) {
      if (await page.locator(`#classes button[data-name=${name}]`).getAttribute('aria-pressed') !== 'true') await page.click(`#classes button[data-name=${name}]`); await page.waitForTimeout(100); await ready()
      await tap(9); await page.waitForFunction(() => document.body.dataset.view === 'play'); const before = await page.evaluate(() => LINKS)
      // A fight with everything in it: blades, gun, furnace, parry, dash, an execution and a full picture of ink.
      await page.evaluate(() => { stage.play.begin(4); const s = stage.play.state; let t = 0; window.BOT = setInterval(() => { s.health = s.full; s.furnace = Math.max(s.furnace, t % 60 ? 0 : 1); const f = s.foes.find(f => !f.out); if (f && t % 25 === 0) f.reel = 2; if (f) stage.view.azimuth = 180 - Math.atan2(s.x - f.x, s.z - f.z) * 180 / Math.PI; PAD.axes[1] = f && Math.hypot(f.x - s.x, f.z - s.z) > 2.4 ? -1 : 0; press(2, t % 4 < 2); press(7, t % 40 > 30); press(3, t % 60 === 5); press(4, t % 23 === 0); press(0, t % 31 === 0); t++ }, 50) })
      await page.waitForTimeout(9000); const [links, felled, kills] = await page.evaluate(() => { clearInterval(BOT); for (let i = 0; i < 17; i++) press(i, false); PAD.axes[1] = 0; return [LINKS, stage.play.state.felled, stage.play.state.executions] })
      assert.equal(links - before, 0, `${name}: ${links - before} shaders built in the fight`); assert.ok(kills > 0, `${name} executed nobody`); console.log('ok', name, 'fought with no new shader,', felled, 'felled,', kills, 'executed')
      await page.evaluate(() => { stage.play.state.offer = null }); await page.keyboard.press('Escape'); await page.waitForTimeout(100); assert.equal(await view(), 'pause'); await page.click('#lobby'); await ready()
    }
    await tap(9); await page.evaluate(() => { stage.play.begin(3); const s = stage.play.state; s.boons.push('ram'); s.health = 0; s.clip = 'death'; s.time = 0 }); await page.waitForFunction(() => document.body.dataset.view === 'end', null, { timeout: 15000 })
    assert.equal(await page.textContent('#start'), 'Stand up again'); assert.equal(await page.isVisible('#restart'), true); assert.equal(await page.textContent('#restart'), 'New night'); if (process.env.OUT) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(process.env.OUT, 'defeat.jpg'), type: 'jpeg', quality: 80 }) }
    await tap(0); let s = await page.evaluate(() => { const { stage: n, boons, retries, over } = stage.play.state; return { n, boons: boons.join(), retries, over } }); assert.deepEqual(s, { n: 3, boons: 'ram', retries: 1, over: null }); assert.equal(await view(), 'play'); console.log('ok a lost stage starts again with its upgrades')
    await page.evaluate(() => { PAD.connected = false }); await page.waitForTimeout(300); assert.equal(await view(), 'pause'); assert.match(await page.textContent('#device'), /Keyboard/); console.log('ok pulling the pad out pauses and shows the keyboard')
    await page.evaluate(() => { PAD.connected = true }); await page.waitForTimeout(200); await tap(9); assert.equal(await view(), 'play'); console.log('ok and it carries on when the pad is back')
    // A pilgrimage can be played without switching away from the pad.
    await tap(9); await page.click('#lobby'); await ready()
    await page.click('#journeys [data-route=pilgrimage]')
    await tap(9); await page.waitForSelector('#offer.starter')
    await page.waitForTimeout(500); await tap(15); await tap(0)
    assert.deepEqual(await page.evaluate(() => stage.play.state.boons), ['requiem'])
    // Skip the enemies, keeping completion, discovery and both doors live.
    await page.evaluate(() => { for (const f of stage.play.state.foes) f.out = true })
    await page.waitForSelector('#offer.route .redraw')
    await page.waitForTimeout(550)
    const doors = () => page.evaluate(() => stage.play.state.offer.map(o => [o.roomId, o.boon]))
    const offered = await doors()
    await tap(3)
    const rolled = await doors()
    assert.ok(rolled.every(([id, boon], i) => id === offered[i][0] && !offered.some(o => o[1] === boon)))
    await page.waitForTimeout(550); await tap(0)
    assert.equal(await page.evaluate(() => stage.play.state.arena.roomId), rolled[0][0])
    await tap(9); await page.waitForSelector('#atlas .chart')
    assert.match(await page.innerText('#atlas'), /Requiem/)
    await page.click('#lobby'); await ready()
    await page.click('#ledger'); await page.waitForSelector('#names button')
    await tap(9); assert.equal(await view(), 'intro')
    await page.click('#ledger'); await page.click('#names button'); await page.click('#closebook')
    await page.click('#start'); await page.waitForSelector('#offer.starter')
    assert.deepEqual(await page.evaluate(() => stage.play.state.boons), ['secondwind'])
    console.log('ok pilgrimage starter, reroll, threshold, map and keepsake')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.kill() }
})().catch(e => { console.error(e.message ?? e); process.exit(1) })
