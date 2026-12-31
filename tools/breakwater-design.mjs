// End-to-end check using a disposable Vigil document and isolated Chromium
// profile. This goes through the same stdio tools used to review a user's tab.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { startStudio } from '../design/server.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright')
const dir = mkdtempSync(join(tmpdir(), 'breakwater-review-')), docPath = join(dir, 'vigil.json')
const source = new URL('../design/vigil.json', import.meta.url)
copyFileSync(source, docPath)
const studio = await startStudio({ port:0, docPath, watching:false })
const bridge = spawn(process.execPath, [fileURLToPath(new URL('../design/mcp.mjs', import.meta.url))],
  { env:{ ...process.env, STUDIO_PORT:new URL(studio.url).port } })
const replies = new Map()
let id = 0, browser
createInterface({ input:bridge.stdout }).on('line', line => {
  const m = JSON.parse(line)
  replies.get(m.id)?.(m.result)
  replies.delete(m.id)
})
async function tool(name, args = {}) {
  const result = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('No answer to ' + name)), 60000)
    replies.set(++id, value => { clearTimeout(timer); resolve(value) })
    bridge.stdin.write(JSON.stringify({ jsonrpc:'2.0', id, method:'tools/call', params:{ name, arguments:args } }) + '\n')
  })
  if (result.isError) throw Error(name + ' ' + result.content[0].text)
  if (result.content[0].type === 'image') {
    assert.ok(result.content[0].data.length > 3000, name)
    return result.content[0].mimeType
  }
  return JSON.parse(result.content[0].text)
}
const view = args => tool('breakwater_view', { playing:false, ...args })
try {
  const exe = process.env.CHROMIUM || join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell')
  browser = await chromium.launch({ ...existsSync(exe) && { executablePath:exe }, args:process.platform === 'darwin' ? ['--use-angle=metal'] : [] })
  const page = await browser.newPage({ viewport:{ width:1280, height:800 } })
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e) })
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,240)) })
  const ready = async subject => page.waitForFunction(s => document.documentElement.dataset.ready === s, subject)
  const click = selector => page.locator(selector).first().click()
  const button = name => page.getByRole('button', { name, exact:true }).first().click()
  const game = fn => page.frameLocator('#game').locator('body').evaluate(fn)
  await page.addInitScript(() => {
    if (window.parent === window) {
      const pad = { id:'DualSense Wireless Controller', index:0, connected:true, mapping:'standard',
        axes:[0,0,0,0], buttons:Array.from({ length:18 }, () => ({ value:0, pressed:false })) }
      navigator.getGamepads = () => [pad]
      window.pad = pad
    }
  })
  await page.goto(studio.url + '/design')
  await page.waitForFunction(() => document.querySelector('#classes button'))
  await page.click('a:text-is("Breakwater")')
  await ready('weapon')
  await click('[data-name="aim"]')
  await page.keyboard.press('Space')
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play')
  const settings = await tool('list_settings')
  assert.equal(settings.guns.length, 25)
  assert.equal(settings.enemies.length, 8)
  assert.equal((await view({ clip:'fire', time:.45 })).metrics.Shots, 3)
  const fitted = await tool('change_settings', { patch:{ mods:3, grip:'held', clip:'reload', time:.66 } })
  assert.equal(fitted.mods, 3)
  assert.equal((await tool('undo')).mods, 0)
  assert.equal(await tool('screenshot', { width:640 }), 'image/png')
  assert.equal(await tool('contact_sheet', { clip:'reload', frames:4 }), 'image/png')
  assert.equal((await tool('measure_clip', { clip:'reload' })).samples.length, 13)
  for (const [gun, name] of [[21,'Kestrel'],[22,'Vectorline'],[23,'Meridian'],[24,'Osprey'],[25,'Bastion'],[26,'Barrage']]) {
    const shot = await view({ gun, clip:'fire', grip:'first', time:.45 })
    assert.equal(shot.metrics.Model, name)
    assert.ok(shot.metrics.Shots > 0, name)
  }
  console.log('Reviewed classic and modern weapons and captured reload frames')
  const launch = await view({ subject:'zombie', clip:'accelerate', enemy:0, time:.5 })
  const brake = await view({ clip:'accelerate', time:2.57 })
  assert.ok(parseFloat(launch.metrics.Acceleration) > 0)
  assert.ok(parseFloat(brake.metrics.Acceleration) < 0)
  await view({ subject:'zombie', clip:'idle', enemy:0, time:.5 })
  const picked = await tool('inspect', { x:.5, y:.5 })
  assert.match(picked.source, /^breakwater\//)
  await click('#annotate')
  await page.fill('#comment', 'Check the selected part at half a second')
  await click('#save')
  await page.waitForFunction(() => document.querySelector('#count').textContent === '1')
  const [note] = await tool('breakwater_feedback')
  assert.equal(note.part.part, picked.part)
  assert.equal(note.view.time, .5)
  assert.equal(await tool('breakwater_feedback', { id:note.id }), 'image/jpeg')
  await page.setViewportSize({ width:940, height:840 })
  await page.goto(note.url)
  await ready('zombie')
  const frameAspect = await page.locator('#bounds').evaluate(e => e.clientWidth / e.clientHeight)
  assert.ok(Math.abs(frameAspect - note.pin.aspect) < .005)
  assert.equal((await tool('inspect')).part, picked.part)
  await page.setViewportSize({ width:1280, height:800 })
  await click('#comments')
  await view({ clip:'attack', time:.19 })
  await button('Compare')
  await page.waitForFunction(() => ['original', 'current'].every(id => {
    const image = document.getElementById(id)
    return image.naturalWidth === 1100 && image.getBoundingClientRect().width > 300
  }))
  await click('#dismiss')
  assert.equal((await tool('inspect')).part, picked.part)
  await button('Resolve')
  await page.waitForFunction(() => document.querySelector('#count').textContent === '0')
  assert.equal((await tool('breakwater_feedback'))[0].resolved, true)
  await click('#close')
  console.log('Reopened, compared and resolved a marked note after a reload at a different aspect ratio')
  await view({ subject:'map', location:'yard' })
  assert.match((await tool('inspect', { x:.5, y:.5 })).source, /^breakwater\//)
  await view({ location:'island', power:true, night:true })
  assert.equal(await tool('screenshot', { width:640 }), 'image/png')
  // Live mission setup must also work in the embedded, manually clocked
  // game. A studio note should retain its route when reopened.
  const loadout=await game(()=>[bw.keep.settings.wind,bw.keep.settings.kit])
  await view({ subject:'play', gun:23, run:0, round:60, wind:2,kit:2 })
  assert.equal(await page.locator('#wind').inputValue(),'2')
  assert.equal(await page.locator('#kit').inputValue(),'2')
  assert.deepEqual(await game(()=>[bw.state.world.round,bw.deck.doors[10]&3,bw.deck.doors[9]]),[60,2,2])
  const pressure=await game(()=>bw.deck.kin[0].windup)
  await view({ subject:'play', gun:23, run:1, round:4, route:2, wind:0, kit:0 })
  assert.ok(await game(()=>bw.deck.kin[0].windup)>pressure)
  assert.equal(await page.locator('#run').inputValue(),'1')
  assert.equal(await page.locator('#route').inputValue(),'2')
  assert.deepEqual(await game(()=>[bw.state.mission.post,bw.state.world.boat,bw.state.world.boat_t]),[3,2,45])
  await view({ run:2, round:2, route:1 })
  assert.deepEqual(await game(()=>[bw.state.mission.post,bw.state.mission.secured,bw.state.world.power]),[5,1,1])
  await view({ run:3, round:3, route:2, mods:0 })
  assert.deepEqual(await game(()=>[bw.state.arms[0].refit,bw.state.arms[0].mods,bw.state.world.special]),[1,10,4])
  await view({ run:4, round:3, route:2, gun:23, mods:3 })
  assert.deepEqual(await game(()=>[...bw.state.arms.map(a=>a.id),bw.state.arms[0].mods,bw.state.mission.secured,bw.state.mission.target]),[25,22,3,4,8])
  const saveBefore=await game(()=>JSON.stringify(bw.keep.voyage))
  await view({ legacy:2, mods:0 })
  assert.equal(await page.locator('#legacy').inputValue(),'2')
  assert.deepEqual(await game(()=>[bw.state.mission.legacy,...bw.state.arms.map(a=>a.mods)]),[2,10,10])
  await view({ run:2, legacy:1, round:2 })
  assert.equal(await game(()=>bw.state.mission.legacy),1)
  await view({ run:3, legacy:2, round:3 })
  assert.equal(await game(()=>bw.state.mission.legacy),2)
  await view({run:5,gun:1,round:3,legacy:1,mods:0})
  assert.equal(await page.locator('#gun').inputValue(),'23')
  assert.equal(await page.locator('#legacy,#route,#round,#kit').count(),0)
  assert.deepEqual(await game(()=>[bw.deck.doors[10]&3,bw.deck.doors[9]]),[0,0])
  assert.deepEqual(await game(()=>[bw.keep.settings.wind,bw.keep.settings.kit]),loadout)
  assert.deepEqual(await game(()=>[bw.state.mission.mode,bw.state.mission.target,bw.state.mission.legacy,
    bw.state.arms[0].id,bw.state.arms[0].mods,bw.state.arms[0].refit]),[5,7200,0,23,3,1])
  await view({run:5,gun:26,mods:4})
  assert.deepEqual(await game(()=>[bw.state.arms[0].id,bw.state.arms[0].mods]),[26,7])
  await view({ run:1, round:1, gun:23, mods:0, wind:1 })
  assert.equal(await game(()=>bw.state.mission.legacy),0)
  assert.equal(await game(()=>JSON.stringify(bw.keep.voyage)),saveBefore)
  await click('#play')
  await game(()=>{
    const { state,watch } = bw
    for(let i=0;i<4000 && !state.world.spare[1];i++) {
      for(const f of state.foes) if(f.on&&f.state) { f.on=0; f.state=8 }
      watch.tick(state.ptr)
    }
  })
  const reply=page.frameLocator('#game').locator('#pick1')
  await reply.waitFor({state:'visible'})
  await reply.click()
  await page.waitForFunction(()=>document.querySelector('#game').contentWindow.bw.state.mission.route===2)
  assert.equal(await game(()=>document.body.dataset.view),'play')
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>document.querySelector('#play').ariaLabel==='Play')
  console.log('Staged four missions, inherited campaign rewards and a live decision without changing the checkpoint')
  await view({ subject:'play', gun:23, run:0, round:7, mods:3 })
  assert.equal(await game(() => bw.state.world.spare[6] >>> 8), 23)
  assert.equal(await game(() => bw.state.arms[0].id), 23)
  await view({ subject:'play', gun:20, round:7, mods:3 })
  assert.equal(await game(() => bw.state.world.spare[6] >>> 8), 0)
  const tick = await game(() => bw.state.input.seq)
  await click('#next')
  await page.waitForTimeout(160)
  assert.equal(await game(() => bw.state.input.seq), tick + 1)
  await click('#play')
  await page.evaluate(() => { pad.axes[1] = -1 })
  await page.waitForFunction(() => {
    const game = document.querySelector('#game').contentWindow.bw
    return game.controls.onPad && Math.hypot(game.state.me.vx, game.state.me.vz) > .5
  })
  await page.evaluate(() => { pad.axes[1] = 0 })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelector('#play').ariaLabel === 'Play')
  assert.equal(await game(() => localStorage), null)
  await click('#play')
  await page.keyboard.down('a')
  await page.waitForFunction(() => {
    const game = document.querySelector('#game').contentWindow.bw
    return !game.controls.onPad && game.state.input.move_x < -.5
  })
  await page.keyboard.up('a')
  await game(async () => {
    const { uses } = await import('/breakwater/data/uses.js')
    const u = uses.find(s => s.key === 'gun signal')
    Object.assign(bw.state.me,{x:u.x+2*u.nx,y:u.base,z:u.z+2*u.nz,vx:0,vz:0})
    bw.controls.look.yaw = Math.atan2(u.nx,u.nz)
  })
  await page.waitForFunction(() => document.querySelector('#game').contentWindow.bw.state.me.use_kind === 20)
  await page.keyboard.press('KeyI')
  await page.frameLocator('#game').locator('.details .receipt').waitFor({state:'visible',timeout:5000})
  const frozen = await game(() => bw.state.input.seq)
  await page.waitForTimeout(100)
  assert.equal(await game(() => bw.state.input.seq),frozen)
  await page.keyboard.press('Escape')
  assert.equal(await game(() => document.body.dataset.view),'play')
  await click('#play')
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play')
  assert.equal(await game(() => navigator.getGamepads().length), 0)
  await click('#comments')
  await page.fill('#comment', 'Check the live enemy draw list')
  await click('#save')
  await page.waitForFunction(() => document.querySelector('#count').textContent === '1')
  const [live] = await tool('breakwater_feedback')
  assert.deepEqual([live.playtest.kit,live.playtest.wind],['Keeper','Squall'])
  assert.equal(live.playtest.tick, await game(() => bw.state.input.seq))
  assert.equal(live.playtest.foes.length, await game(() => bw.state.foes.filter(f => f.on).length))
  assert.equal(new URL(live.url).searchParams.has('time'), false)
  await click('[data-name="weapon"]')
  await ready('weapon')
  assert.equal(await game(() => navigator.getGamepads().length), 0)
  console.log('Checked the island, single-step play, keyboard and pad controls, and a playtest note')
  await page.click('a:text-is("Ashen Vigil")')
  await page.waitForFunction(() => document.querySelector('#classes button'))
  assert.deepEqual(readFileSync(docPath), readFileSync(source))
  assert.deepEqual(errors, [])
  console.log('Returned to Ashen Vigil with its document unchanged')
} finally {
  bridge.kill()
  await browser?.close()
  await studio.close()
  rmSync(dir, { recursive:true })
}
