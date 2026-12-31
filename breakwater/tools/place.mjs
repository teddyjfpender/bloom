// Measure actual WebGL submissions for the station alone. Include water, sky,
// weather and the light's shadow passes. Separate player and enemy geometry.
// CHROMIUM=... node breakwater/tools/place.mjs [/tmp/pictures]
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { heightAt } from '../data/map.js'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const poses = [
  ['yard', -8, 5.4, 1.2, 5.4], ['rifle', -4, 10.2, -10, 12], ['dock', -17, 5, -15, 13.5],
  ['bench', -15.8, 13.45, -14.1, 13.5], ['mess', -28, -10, -16, -17],
  ['turbines', 0, -8.4, 0, -20], ['terrace', 26, -19, 14, -10], ['court', 17, 1, 24, 2],
  ['cellar', 16, 14.6, 29, 15.2], ['mole', -27, 28, 29, 29], ['reef', -30, 19, -20, 20.4]
]
const out = process.argv[2]
if (out) mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['serve.js'], { cwd: join(dirname(fileURLToPath(import.meta.url)), '../..'), env: { ...process.env, PORT: 0 } })
let browser
try {
  const url = String(await new Promise(resolve => server.stdout.once('data', resolve))).trim()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=metal'] })
  const page = await browser.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 })
  page.on('pageerror', e => console.error(e))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 400)) })
  await page.goto(url + '/breakwater?go&seed=3&share=.55')
  await page.waitForFunction(() => document.documentElement.dataset.ready)
  const ready = await page.evaluate(async view => {
    await Promise.all([bw.parts.world.rest, bw.parts.hands.rest])
    const { renderer, parts, camera } = bw, draw = renderer.renderBufferDirect
    bw.hold(true)
    bw.keep.taught = 9
    bw.menu.setView(view)
    const placed = new Set()
    parts.world.root.traverse(o => placed.add(o))
    const names = ['sky', 'rain', 'splashes', 'sea']
    renderer.renderBufferDirect = function (cam, scene, geometry, mat, object, group) {
      const before = this.info.render, a = before.calls, n = before.triangles
      draw.call(this, cam, scene, geometry, mat, object, group)
      if (!placed.has(object) && !names.includes(object.name)) return
      const tag = cam === camera ? 'main' : 'shadow', t = before.triangles - n
      window.budget[tag] += t
      window.budget.calls += before.calls - a
      const name = tag + '/' + (object.name || object.type)
      window.budget.detail[name] = (window.budget.detail[name] ?? 0) + t
    }
    return document.documentElement.dataset.ready
  }, Number(process.env.VIEW ?? 0))
  console.log('ready', ready)
  let worst = 0, peak = 0
  for (const [name, x, z, tx, tz] of poses) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue
    const samples = await page.evaluate(({ x, z, h, yaw, name, round, power, reference }) => {
      const { state: s, controls } = bw
      const list = []
      // FULL requests full-resolution geometry across the scene for a
      // reference picture. Keep the same shader and lighting in both runs.
      if (reference) for (const { b } of bw.parts.world.batches) {
        if (b.userData.full) continue
        b.userData.full = true
        const normal = b.customSort
        b.setCustomSort(function (items, camera) {
          if (camera !== bw.camera) normal.call(this, items, camera)
          else items.sort((a, b) => a.z - b.z)
        })
      }
      controls.look.yaw = yaw
      controls.look.pitch = name === 'court' ? .2 : -.04
      for (let i = 0; i < 10; i++) {
        s.world.open = name === 'yard' || name === 'rifle' ? 0 : 511
        s.world.round = round; s.world.phase = 0; s.world.phase_t = 30
        s.world.water = s.world.water_to = -2.4
        s.world.power = power
        Object.assign(s.me, { x, y: h, z, vx: 0, vy: 0, vz: 0 })
        window.budget = { main: 0, shadow: 0, calls: 0, detail: {} }
        bw.draw(i < 5 ? .09 : 1 / 60)
        if (i >= 8) list.push(window.budget)
      }
      return list
    }, { x, z, h: heightAt(x, z), round: Number(process.env.ROUND ?? 8), power: Number(process.env.POWER ?? 0), reference: !!process.env.FULL, yaw: Math.atan2(x - tx, z - tz), name })
    const peakAt = samples.sort((a, b) => b.shadow + b.main - a.shadow - a.main)[0]
    const { main, shadow, calls, detail } = peakAt
    console.log(name, main, '+', shadow, '=', main + shadow, calls, 'draws', process.env.DETAIL ? JSON.stringify(detail) : '')
    worst = Math.max(worst, main + shadow)
    peak = Math.max(peak, ...samples.map(s => s.calls))
    if (out) await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 87, scale: 'css' })
  }
  console.log('peak triangles', worst, 'peak calls', peak)
} finally {
  await browser?.close()
  server.kill()
}
