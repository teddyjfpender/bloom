// Pictures of everything that can be used, from 15, 6 and 2 metres, as a player
// comes up to it, four things to a sheet.
//   VIEW=0 node breakwater/tools/see.mjs folder [dusk|night] [part,of,names] [power 0|1] [cash]
// VIEW=1 uses over-the-shoulder. Distances are from the face of the plate.
// Close shots stand inside the actual 1.75 m purchase radius where possible.
// Starts its own server and browser and stops them. BASE=folder looks at another copy of the game.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blocks, edges, floorAt, floors, heightAt } from '../data/map.js'
import { uses } from '../data/uses.js'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const [out = 'see', when = 'dusk', only = '', power = '0', cash = '500'] = process.argv.slice(2), root = process.env.BASE ? resolve(process.env.BASE) : join(dirname(fileURLToPath(import.meta.url)), '../..')
// Somewhere to stand at about this distance with nothing between, as square on as the room lets you be.
const stands = (x, z) => { const i = floorAt(x, z); if (i < 0) return false; const far = l => Math.hypot(x - Math.min(l[2], Math.max(l[0], x)), z - Math.min(l[3], Math.max(l[1], z))); return !blocks.some(b => far(b.box) < .4) && !edges.some(e => e.floor === i && !e.door && far(e.box) < .35) }
const seen = (x, z, u) => { const n = 60; for (let i = 1; i < n; i++) { const k = i / n, px = x + (u.x + u.nx * .3 - x) * k, pz = z + (u.z + u.nz * .3 - z) * k; if (floorAt(px, pz) < 0) return false; if (blocks.some(b => b.top > heightAt(px, pz) + 1.2 && px > b.box[0] && px < b.box[2] && pz > b.box[1] && pz < b.box[3])) return false; const f = floors[floorAt(px, pz)]; if (f.door && f.door !== u.id && u.kind === 30) return false } return true }
export function standAt(u, far) {
  for (let d = far === 2 && u.kind === 30 ? 1.45 : far; d > 1; d -= .4) { let best = null; for (let a = -75; a <= 75; a += 5) { const t = Math.atan2(u.nx, u.nz) + a * Math.PI / 180, x = u.x + Math.sin(t) * d, z = u.z + Math.cos(t) * d; if (far <= 2 && Math.hypot(x - u.at[0], z - u.at[1]) > 1.68) continue; if (stands(x, z) && seen(x, z, u) && (!best || Math.abs(a) < best.a)) best = { x, z, d, a: Math.abs(a) } } if (best) return best }
  return { x: u.at[0], z: u.at[1], d: 0, a: 0 }
}
const list = uses.filter(u => !only || only.split(',').some(o => u.key.includes(o) || u.sort === o)), exe = process.env.CHROMIUM
const server = spawn(process.execPath, ['serve.js'], { cwd: root, env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(); let browser
const kill = setTimeout(() => { console.log('Took too long'); stop(1) }, 280000), stop = async code => { clearTimeout(kill); await browser?.close().catch(() => {}); server.kill(); process.exit(code) }
try {
  browser = await chromium.launch({ ...exe && existsSync(exe) && { executablePath: exe }, args: ['--use-angle=metal'] }); const page = await browser.newPage({ viewport: { width: 1120, height: 728 }, deviceScaleFactor: 1 }), errors = []; page.on('pageerror', e => { console.error(e); errors.push(String(e)) }); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 900)) })
  await page.goto(`${url}/breakwater?share=1&seed=3`); await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 90000 }); await page.evaluate(() => Promise.all([bw.parts.world.rest, bw.parts.hands.rest]))
  const status = await page.evaluate(() => ({ loading: bw.parts.world.backing.root.visible, racks: bw.parts.world.signs.racks.length, plates: bw.parts.world.signs.boards.length }))
  console.log(status)
  if (status.loading || !status.plates || !status.racks) throw Error('Station models incomplete')
  await page.evaluate(({ when, power, cash, view, round }) => { bw.keep.taught = 9; bw.go(); bw.menu.setView(view); window.spot = null; const s = bw.state; setInterval(() => { s.world.round = round || (when === 'night' ? 6 : 1); s.world.phase = 0; s.world.phase_t = 9; s.me.hp = 100; s.world.power = power; s.me.salvage = cash; if (window.spot) { const p = window.spot; s.world.open = p.open; s.me.x = p.x; s.me.y = p.h; s.me.z = p.z; s.me.vx = s.me.vy = s.me.vz = 0; bw.controls.look.yaw = p.yaw; bw.controls.look.pitch = p.pitch } }, 8) }, { when, power: +power, cash: +cash, round: Number(process.env.ROUND), view: +(process.env.VIEW ?? 0) })
  mkdirSync(out, { recursive: true }); const sheet = await browser.newPage({ viewport: { width: 1680, height: 1456 } }); let row = [], n = 0
  const flush = async () => { if (!row.length) return; await sheet.setContent(`<body style="margin:0;background:#111;color:#fff;font:15px system-ui">${row.map(r => `<div style="position:relative;height:364px;display:flex">${r.shots.map((s, i) => `<img src="data:image/jpeg;base64,${s}" style="width:560px;height:364px">`).join('')}<span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 6px">${r.name}</span></div>`).join('')}`); await sheet.screenshot({ path: join(out, `${when}-${+process.env.VIEW ? 'third' : 'first'}-${String(++n).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 82 }); row = [] }
  for (const u of list) { const shots = []; let took = []; for (const far of [15, 6, 2]) { const p = standAt(u, far), h = heightAt(p.x, p.z), aim = far < 3 ? Math.min(u.y, u.base + 1.75) : u.base + 1.5; took.push(p.d.toFixed(1)); await page.evaluate(p => { window.spot = p }, { x: p.x, h, z: p.z, yaw: Math.atan2(-(u.x - p.x), -(u.z - p.z)), pitch: Math.atan2(aim - h - 1.65, p.d || 1.2), open: u.kind === 30 ? 0x1ff & ~(1 << u.id - 1) : 0x1ff }); await page.waitForTimeout(far > 9 ? 740 : 420); shots.push((await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')) } row.push({ name: `${u.key}  ${u.name}  ${took.join(' / ')} m`, shots }); if (row.length === 4) await flush() }
  await flush(); console.log(n, 'sheets', errors.length ? [...new Set(errors)].slice(0, 5).join('\n') : 'no errors'); await stop(errors.length ? 1 : 0)
} catch (e) { console.log(String(e)); await stop(1) }
