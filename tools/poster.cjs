// Takes the menu's pictures of each class (design/posters), shown while the
// world loads. Run it after changing how the menu's view looks:
//   node tools/poster.cjs
// CHROMIUM names another browser, ANGLE another graphics backend.
const { chromium } = require('playwright'), { spawn } = require('node:child_process'), { mkdirSync } = require('node:fs'), path = require('node:path')
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(), out = path.join(__dirname, '../design/posters'); mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    for (const name of ['warden', 'sexton', 'vesper', 'stoker']) {
      const page = await browser.newPage({ viewport: { width: 2100, height: 980 } }); await page.addInitScript(n => localStorage.setItem('bloom.vigil.class', n), name); await page.goto(url + '/vigil')
      await page.waitForFunction(() => document.body.dataset.view === 'intro' && !document.getElementById('start').disabled, null, { timeout: 90000 }); await page.addStyleTag({ content: '#menu,#hud,#poster{display:none!important}' })
      await page.waitForTimeout(900); await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 78 }); await page.close(); console.log(name)
    }
  } finally { await browser.close(); server.kill() }
})().catch(e => { console.error(e.message ?? e); process.exit(1) })
