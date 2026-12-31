// Run an actual parent game in an isolated browser. The test shell exists
// only inside this page. All navigation uses the production frame adapter.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const assert = require('node:assert/strict')
const base = process.env.VIGIL_URL || 'http://127.0.0.1:47945/vigil'

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(65000)
    const errors = []
    page.on('pageerror', e => errors.push(e.stack))
    await page.route(base + '/parent-test', route => route.fulfill({
      contentType: 'text/html', body: '<iframe id="sortie" title="Vigil" style="position:fixed;inset:0;border:0;width:100%;height:100%"></iframe>'
    }))
    await page.route('**/design/game.js', async route => {
      const response = await route.fetch()
      const body = (await response.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'")
      await route.fulfill({ response, body })
    })
    await page.goto(base + '/parent-test')
    await page.evaluate(async () => {
      const { initialWar, mountCampaign } = await import('/design/war.js')
      let w = { ...initialWar(), turn: 11, victories: 4, ships: { shoals: 1, caldera: 0, pines: 1 } }
      const frame = document.querySelector('iframe')
      window.outcomes = []
      window.bridge = mountCampaign(frame, {
        read: () => w,
        seedFor: ({ turn }) => 300 + turn,
        async commit({ expectedTurn, next }) {
          await new Promise(resolve => { window.deliver = resolve })
          if (expectedTurn !== w.turn) return false
          w = next
          return true
        }
      }, { frontId: 'pines', ship: 'shoals', moon: true })
      window.update = () => { w = { ...w, turn: w.turn + 1 }; bridge.refresh() }
      frame.addEventListener('vigil:report', e => outcomes.push([e.detail.mode, e.detail.outcome, e.detail.seed]))
      frame.addEventListener('vigil:war', e => outcomes.push(['turn', e.detail.turn]))
      frame.addEventListener('vigil:exit', e => {
        e.preventDefault()
        outcomes.push(['exit', e.detail.turn])
        bridge.close()
      })
    })
    const child = await page.locator('iframe').elementHandle()
    const frame = await child.contentFrame()
    const board = async turn => {
      await frame.waitForFunction(t => document.getElementById('turn')?.textContent === String(t), turn)
      assert.equal(await frame.textContent('#name'), 'Crownwood')
    }
    await board(11)
    await page.evaluate(() => update())
    await board(12)
    for (const mode of ['minster','field']) {
      await frame.click(mode === 'minster' ? '#minster' : '#brief .deploy')
      await frame.waitForFunction(() => window.stage && !document.getElementById('start').disabled)
      await frame.evaluate(() => stage.rest())
      await frame.click('#start')
      await frame.waitForSelector('#offer.starter')
      // Isolate the host contract. Skip to an actual death or extraction.
      const plan = await frame.evaluate(() => {
        const p = stage.play, s = p.state
        p.choose(0)
        const op = (s.field ?? s.journey).deployment
        if (s.field) {
          const sites = s.field.sites.slice(0,3), lift = s.field.exit
          for (const site of sites) site.status = 'cleared'
          s.journey.path.push(...sites)
          s.journey.cleared = 3
          lift.open = true
          lift.progress = .97
          p.pin('exit')
          Object.assign(s, { x: lift.x, z: lift.z, grace: 20 })
        } else Object.assign(s, { health: 0, clip: 'death', time: 2.5 })
        return [op.frontId, op.ship, op.moon]
      })
      assert.deepEqual(plan, ['pines','shoals',true])
      await frame.waitForFunction(() => document.body.dataset.view === 'end')
      assert.equal(await frame.isDisabled('#restart'), true)
      assert.equal(await page.evaluate(() => outcomes.length), mode === 'minster' ? 0 : 2)
      await page.evaluate(() => deliver())
      await frame.locator('#sortie').waitFor()
      await frame.click('#start')
      await board(mode === 'minster' ? 13 : 14)
    }
    await frame.click('#back')
    await page.waitForFunction(() => document.querySelector('iframe').src === 'about:blank')
    assert.deepEqual(await page.evaluate(() => outcomes), [
      ['minster','fallen',312], ['turn',13], ['field','extracted',313], ['turn',14], ['exit',14]
    ])
    assert.equal(await page.evaluate(() => localStorage.getItem('bloom.vigil.coast.v1')), null)
    assert.deepEqual(errors, [])
    console.log('Parent refresh, missions, seed, loadout, delayed saves, receipts, exit and solo isolation passed.')
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
