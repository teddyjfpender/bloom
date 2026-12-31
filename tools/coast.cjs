// Playwright release smoke test for the campaign board and both mission types.
// The browser uses an isolated profile. Button presses go through the live pad
// sampler. Skips between fights are confined to this intercepted test page.
const { collectDrop } = require('./rewards.cjs')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const base = process.env.VIGIL_URL || 'http://127.0.0.1:47945/vigil'
const errors = []

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(75000)
    page.on('pageerror', e => errors.push(e.stack))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]) })
    await page.addInitScript(() => {
      const pad = { id: 'DualSense', connected: true, index: 0, mapping: 'standard', axes: [0,0,0,0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
      navigator.getGamepads = () => [pad]
      window.holdButton = (n, down) => { pad.buttons[n] = { pressed: down, value: +down } }
      window.reports = []
      addEventListener('vigil:report', e => reports.push(e.detail))
      const gl = WebGL2RenderingContext.prototype, compile = gl.linkProgram
      window.links = 0
      gl.linkProgram = function (...args) { window.links++; return compile.apply(this, args) }
    })
    await page.route('**/design/game.js', async r => {
      const response = await r.fetch()
      const body = (await response.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'")
      await r.fulfill({ response, body })
    })
    const frames = n => page.evaluate(async count => {
      for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame)
    }, n)
    async function pad(n) {
      await page.evaluate(n => holdButton(n,true), n)
      await frames(3)
      await page.evaluate(n => holdButton(n,false), n)
      await frames(3)
    }
    // Navigation discards the whole old document, including its pad state.
    async function navigate(n, location) {
      const arrived = page.waitForURL(base + location)
      await page.evaluate(n => holdButton(n,true), n)
      await arrived
      await frames(8)
    }
    const shot = async name => {
      if (process.env.OUT) await page.screenshot({ path: path.join(process.env.OUT, name + '.jpg'), type: 'jpeg', quality: 86 })
    }
    const ready = async () => {
      await page.waitForFunction(() => window.stage && !document.getElementById('start').disabled)
      await page.evaluate(() => stage.rest())
      await frames(5)
    }
    const play = async () => {
      await pad(9)
      await page.waitForSelector('#offer.starter')
      await page.waitForTimeout(520)
      await shot('starter')
      await pad(0)
      await page.waitForFunction(() => !stage.play.state.offer)
    }
    const end = async outcome => {
      await page.waitForFunction(() => document.body.dataset.view === 'end')
      const reports = await page.evaluate(() => window.reports)
      assert.equal(reports.length, 1)
      assert.equal(reports[0].outcome, outcome)
      assert.equal(await page.textContent('#start'), 'War map')
      return reports[0]
    }
    await page.goto(base + '/war')
    await page.waitForSelector('.front')
    await frames(6)
    await shot('war')
    await pad(2)
    await page.waitForSelector('#survey[open]')
    await pad(1)
    await navigate(0, '?front=shoals')
    await ready()
    await shot('brief')
    await play()
    const links = await page.evaluate(() => window.links)
    await pad(15)
    assert.equal(await page.evaluate(() => stage.play.state.field.pin), 'hunt')
    await pad(12)
    assert.equal(await page.evaluate(() => stage.play.state.field.signals), 0)
    const dims = await page.locator('#survey canvas').boundingBox()
    assert.ok(Math.abs(dims.height - dims.width) < 1 && dims.x > 800)
    await shot('salvo')
    await pad(9)
    await page.waitForSelector('.field-chart')
    assert.equal(await page.locator('.field-chart em').count(), 5)
    assert.match(await page.textContent('.field-chart'), /High Noon → Solstice/)
    await page.click('.field-caches button:nth-child(2)')
    assert.equal(await page.evaluate(() => stage.play.state.field.pin), 'cache-1')
    assert.match(await page.textContent('#description'), /furnace fuel/)
    await page.click('.field-chart button:nth-child(3)')
    assert.equal(await page.evaluate(() => stage.play.state.field.pin), 'convoy')
    assert.match(await page.textContent('#description'), /guards/)
    await shot('chart')
    await pad(1)
    // Test the actual starter-to-reward handoff on the relay.
    async function place(index) {
      await page.evaluate(index => {
        const s = stage.play.state
        const point = s.field.sites[0].pads[index]
        Object.assign(s, { x: point.x, z: point.z, vx: 0, vz: 0, grace: 20 })
      }, index)
      await page.waitForFunction(index => stage.play.state.field.sites[0].pads[index].lit, index)
    }
    await place(0)
    await place(1)
    await collectDrop(page, 'boon', () => page.keyboard.press('KeyH'))
    await page.waitForSelector('#offer.reward')
    await page.waitForTimeout(520)
    await shot('boons')
    await pad(3)
    assert.equal(await page.evaluate(() => stage.play.state.journey.redraws), 0)
    await page.waitForTimeout(480)
    await pad(0)
    await page.waitForFunction(() => !stage.play.state.offer)
    // Fast-forward two sites and the quiet part of the nine second hold.
    await page.evaluate(() => {
      const s = stage.play.state, field = s.field
      for (const site of field.sites.slice(1,3)) {
        site.status = 'cleared'
        s.journey.path.push({ id: site.id, name: site.name })
      }
      s.journey.cleared = 3
      field.exit.open = true
      field.exit.progress = .71
      Object.assign(s, { x: field.exit.x, z: field.exit.z, vx: 0, vz: 0, grace: 20 })
    })
    await page.waitForFunction(() => stage.play.state.field.exit.hot)
    await shot('lift')
    const report = await end('extracted')
    assert.equal(report.sites.length, 3)
    assert.equal(report.mode, 'field')
    assert.equal(report.feats.salvos, 1)
    assert.equal(await page.getAttribute('#sortie', 'data-front'), 'caldera')
    assert.match(await page.textContent('.receipt'), /42%\s*→\s*68%/)
    assert.match(await page.textContent('.trail'), /Shipbreaker Pier.*Old Customs.*The Lifeboats/)
    assert.equal(await page.evaluate(() => window.links), links, 'compiled a shader on first use')
    await shot('result')
    await navigate(0, '/war?front=shoals')
    await page.waitForSelector('.front')
    assert.match(await page.textContent('#outcome'), /Extracted/)
    assert.match(await page.textContent('#done'), /1\s*\/\s*2/)
    await pad(15)
    const normalGain = await page.textContent('#gain')
    await pad(7)
    assert.equal(await page.getAttribute('#moon', 'aria-pressed'), 'true')
    assert.notEqual(await page.textContent('#gain'), normalGain)
    await shot('moon')
    await navigate(3, '?minster=caldera&moon=1')
    await ready()
    await shot('minster')
    await play()
    assert.ok(await page.evaluate(() => stage.play.state.boons.includes('secondwind')))
    // A defeat also generates one receipt, and cannot be retried for extra credit.
    await page.evaluate(() => Object.assign(stage.play.state, { health: 0, clip: 'death', time: 2.5 }))
    const loss = await end('fallen')
    assert.equal(loss.mode, 'minster')
    assert.equal(loss.frontId, 'caldera')
    assert.equal(loss.moon, true)
    assert.equal(await page.locator('#sortie').count(), 1)
    await shot('loss')
    await navigate(0, '/war?front=caldera&moon=1')
    await page.waitForSelector('.front')
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('bloom.vigil.coast.v1')))
    assert.equal(persisted.turn, 3)
    assert.equal(persisted.victories, 1)
    assert.equal(persisted.last.mode, 'minster')
    assert.equal(persisted.last.moon, true)
    await page.keyboard.press('h')
    assert.equal(await page.getAttribute('#moon', 'aria-pressed'), 'false')
    await pad(6)
    await page.waitForSelector('#fleet-book[open]')
    assert.equal(await page.locator('#ships button:enabled').count(), 1)
    await pad(1)
    // Stage an advanced saved campaign in this disposable profile. Its last
    // sortie failed, so the selected boon has to come from a rescued ship.
    await page.evaluate(async () => {
      const { initialWar, settleWar, planOperation, warKey } = await import('/design/war.js')
      const { fronts } = await import('/design/fronts.js')
      let w = initialWar()
      for (const id of ['shoals','shoals','pines','pines','pines','caldera']) {
        const won = id !== 'caldera'
        w = settleWar(w, { ...planOperation(w, id, w.turn), sites: won ? fronts[id].sites.map(p => p.id) : [],
          caches: [], rooms: [], risks: 0, outcome: won ? 'extracted' : 'fallen' })
      }
      localStorage.setItem(warKey, JSON.stringify(w))
      dispatchEvent(new Event('vigil:war'))
    })
    await pad(6)
    assert.equal(await page.locator('#ships button:enabled').count(), 3)
    await pad(13)
    await shot('fleet')
    await pad(0)
    assert.equal(await page.locator('#fleet-book[open]').count(), 0)
    assert.ok((await page.getAttribute('#minster', 'href')).endsWith('&ship=shoals'))
    await shot('fleet-equipped')
    await pad(7)
    // The map shares its width with the briefing in landscape. A narrow
    // theatre can also occur inside a wider parent game's side panel.
    for (const [width, height] of [[390, 844], [568, 320], [960, 540], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await frames(2)
      const fits = await page.evaluate(() => {
        const rect = s => document.querySelector(s).getBoundingClientRect()
        return rect('#scout').right <= rect('.theatre').right + 1 &&
          rect('#fleet').top >= rect('#victories').bottom &&
          rect('#priority').bottom <= rect('.arrows').top + 1
      })
      assert.ok(fits, 'Map shortcuts fit at ' + width + '×' + height)
    }
    await navigate(0, '?front=caldera&ship=shoals&moon=1')
    await ready()
    await play()
    assert.ok(await page.evaluate(() => stage.play.state.boons.includes('secondwind')))
    assert.equal(await page.evaluate(() => stage.play.state.field.deployment.ship), 'shoals')
    assert.ok(await page.evaluate(() => stage.play.state.field.deployment.moon))

    // Isolate a marked keeper in the starting lane, then use the actual
    // dash and strike buttons. The ordinary execution should own the blow.
    await page.evaluate(() => {
      const s = stage.play.state
      stage.view.azimuth = 180
      const guard = window.keeper = s.foes.find(f => !f.out)
      Object.assign(guard, { kind: 'bearer', mark: true, vow: true, rise: 0, x: s.x, z: s.z - 4.6,
        reel: 4, hp: 1, max: 85, move: null, vx: 0, vz: 0, mx: 0, mz: 0 })
    })
    await page.waitForSelector('#marks i.open')
    assert.match(await page.textContent('#marks i.open'), /×|✕|X|Cross/i)
    await shot('opening')
    await page.evaluate(() => { holdButton(0, true); holdButton(2, true) })
    await frames(4)
    await page.evaluate(() => { holdButton(0, false); holdButton(2, false) })
    await page.waitForFunction(() => stage.play.state.victim === keeper, null, { timeout: 3500 })
    await page.waitForFunction(() => keeper.out, null, { timeout: 3500 })
    assert.equal(await page.evaluate(() => stage.play.state.executions), 1)
    await frames(45)

    // Use an independently owned snapshot. Let a result reach the screen
    // before acknowledging it, and fail the first delivery deliberately.
    async function delayedHost(mode) {
      await page.evaluate(() => {
        const key = 'bloom.vigil.coast.v1'
        let snapshot = JSON.parse(localStorage.getItem(key))
        window.fleetMessages = []
        window.vigilCampaign = {
          read: () => snapshot,
          async commit({ expectedTurn, report, next }) {
            fleetMessages.push(report.key)
            const accept = await new Promise(resolve => { window.answerFleet = resolve })
            if (!accept) throw Error('lost connection')
            if (snapshot.turn !== expectedTurn) return false
            snapshot = next
            return true
          }
        }
        Object.assign(stage.play.state, { health: 0, clip: 'death', time: 2.5 })
      })
      await page.waitForFunction(() => document.body.dataset.view === 'end')
      const panel = mode === 'field' ? '#description' : '#how'
      assert.match(await page.textContent(panel), /Sending the mission/)
      assert.equal(await page.isDisabled('#restart'), true)
      assert.equal(await page.locator('#sortie').count(), 0)
      assert.equal(await page.evaluate(() => reports.length), 0)
      await page.evaluate(() => answerFleet(false))
      await page.waitForFunction(() => document.getElementById('restart').textContent === 'Retry report')
      assert.equal(await page.evaluate(() => reports.length), 0)
      await pad(0)
      await page.waitForFunction(() => fleetMessages.length === 2)
      await page.evaluate(() => answerFleet(true))
      await page.waitForFunction(() => reports.length === 1)
      assert.equal(await page.textContent('#restart'), 'Deploy again')
      assert.equal(await page.locator('#sortie').count(), 1)
      assert.equal(await page.evaluate(() => reports[0].mode), mode)
      assert.equal(await page.evaluate(() => fleetMessages[0] === fleetMessages[1]), true)
      assert.equal(await page.evaluate(() => vigilCampaign.read().turn - JSON.parse(localStorage.getItem('bloom.vigil.coast.v1')).turn), 1)
    }
    await delayedHost('field')
    const next = await page.getAttribute('#sortie', 'data-front')
    await navigate(3, '?front=' + next + '&ship=shoals&moon=1')
    await ready()
    await page.goto(base + '?minster=pines')
    await ready()
    await play()
    await delayedHost('minster')
    const again = await page.getAttribute('#sortie', 'data-front')
    await page.keyboard.press('n')
    await page.waitForURL(base + '?front=' + again)
    await ready()

    // Jump to the last crossing, hold the lift and return the first shell
    // with the pad. The projectile clock and contact checks run normally.
    await page.evaluate(async () => {
      const { initialWar, warKey } = await import('/design/war.js')
      localStorage.setItem(warKey, JSON.stringify({ ...initialWar(), turn: 8, chapter: 3 }))
    })
    await page.goto(base + '?front=shoals')
    await ready()
    await play()
    // Give Bellfall its pair and trigger the free return with normal inputs.
    await page.evaluate(async () => {
      const s = stage.play.state
      // Leave enough clear road to finish the dash without starting the
      // relay. Otherwise the jump to the lift abandons the active site.
      s.z += 6
      const { spellBoons, spellFusions } = await import('/design/powers.js')
      for (const boon of [...spellBoons, ...spellFusions].filter(b => ['sundial','solstice'].includes(b.id))) {
        s.boons.push(boon.id)
        s.journey.loadout.push(boon)
      }
    })
    await pad(3)
    await pad(0)
    await page.locator('#fusionCue').waitFor({ timeout: 5000 })
    assert.match(await page.textContent('#fusionCue'), /Solstice/)
    await shot('fusion')
    const compiled = await page.evaluate(() => {
      const s = stage.play.state, field = s.field
      if (field.active) throw Error('Unexpected encounter before the final crossing')
      for (const site of field.sites) site.status = 'cleared'
      s.journey.cleared = 5
      s.journey.path.push(...field.sites)
      field.exit.open = true
      stage.play.pin('exit')
      Object.assign(s, { x: field.exit.x, z: field.exit.z, vx: 0, vz: 0, grace: 30 })
      function returnFire() {
        const b = field.blockade
        if (b?.shot && b.shot.due - s.clock < .16) holdButton(4, true)
        else holdButton(4, false)
        if (!s.over && !b?.hitAt) requestAnimationFrame(returnFire)
      }
      requestAnimationFrame(returnFire)
      return window.links
    })
    await page.locator('#lesson.shell').waitFor()
    await page.waitForTimeout(490)
    await shot('black-keel')
    await page.waitForFunction(() => !!stage.play.state.field.blockade?.returning, null, { timeout: 5000 })
    await shot('returned')
    await page.waitForFunction(() => !!stage.play.state.field.blockade?.hitAt)
    await page.waitForTimeout(300)
    await shot('burning')
    const crossing = await end('extracted')
    assert.equal(crossing.blockade, true)
    assert.equal(crossing.activations.solstice, 1)
    assert.match(await page.textContent('.trail'), /Solstice ×1/)
    assert.equal(await page.evaluate(() => window.links), compiled)
    assert.match(await page.textContent('.trail'), /Blockade broken/)
    await shot('crossing')
    assert.deepEqual(errors, [])
    console.log('Passed board, field, controller, reward, extraction, transfer, minster, return, fleet support, Blood Moon and delayed host retries.')
  } finally {
    await browser.close()
    if (errors.length) console.error(errors.slice(0, 12))
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
