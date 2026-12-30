// How much the Vigil's picture flashes, measured on real frames of a real fight.
//   node tools/flash.cjs [seconds a stage] [stages, comma separated]   CLASS=vesper plays another class
// Time is stepped by hand at sixty frames a second and every frame is read back.
// A change is a quarter of the picture getting lighter or darker by a tenth of
// full brightness, less whatever part of it turned the other way in the same
// moment: a view that swings round moves light about but does not flash. There
// may be no more than three in any second.
// In comfort mode no effect may do it even once. Turning the view is the player's
// own doing, so there the same path of the camera is flown again through the
// empty, still hall, and what that alone changes in each spot is taken off first
// (`own`: how many changes there were before it was). Fires, lamps and falling
// stone are not in that second flight, so they count like any other effect.
// `restless` is printed but not judged: the share of the picture where one spot
// turned more than three times in a second. Walking about an empty level scores
// .24 to .47, so it mostly tells how much the view moved.
const { chromium } = require('playwright'), { spawn } = require('node:child_process'), path = require('node:path')
const secs = Number(process.argv[2] ?? 20), stages = (process.argv[3] ?? '1,4,6,7').split(',').map(Number), out = process.env.OUT
const inPage = calm => {
  // The same fight every time, so a fix can be told from luck.
  let dice = 7; Math.random = () => { dice = dice + 0x6d2b79f5 | 0; let t = Math.imul(dice ^ dice >>> 15, 1 | dice); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const pad = { id: 'Pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }, press = (i, on) => { pad.buttons[i] = { pressed: on, value: +on } }; navigator.getGamepads = () => [pad]
  const queue = [], real = requestAnimationFrame.bind(window); let hand = false, now = 0; window.requestAnimationFrame = f => { if (hand) queue.push(f); else real(t => hand ? queue.push(f) : f(t)); return 1 }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), W = 32, H = 20, card = Object.assign(document.createElement('canvas'), { width: W * 4, height: H * 4 }).getContext('2d', { willReadFrequently: true }), lin = Float32Array.from({ length: 256 }, (_, i) => (i /= 255) <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4)
  function play(s, t) {
    s.health = s.full; if (s.furnace < 1 && t % 180 === 0) s.furnace = 1; let n = null; for (const f of s.foes) if (!f.out) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (!n || d < n.d) n = { f, d } }
    const aim = Math.PI - stage.view.azimuth * Math.PI / 180, e = n ? wrap(Math.atan2(s.x - n.f.x, s.z - n.f.z) - aim) : 0, cue = s.cues.find(c => c.k > .5); pad.axes = [0, n?.d > 2.6 ? -1 : 0, Math.abs(e) > .12 ? Math.max(-1, Math.min(1, -e * 1.6)) : 0, 0]
    // Every hold and every tap in turn, seven seconds round, with ordinary blows between.
    const c = t % 420, ring = c >= 20 && c < 24 || c >= 90 && c < 150, special = c >= 200 && c < 204 || c >= 270 && c < 330; press(1, ring); press(3, special); press(2, !ring && !special && (s.prey ? t % 8 < 3 : t % 90 < 60 ? true : t % 11 < 3)); press(4, !!cue && !cue.red && t % 4 < 2); press(0, !!cue?.red && t % 6 < 2); press(7, n?.d > 6)
  }
  // How bright each cell of the picture is.
  function look(world) { card.drawImage(world, 0, 0, W * 4, H * 4); const d = card.getImageData(0, 0, W * 4, H * 4).data, l = new Float32Array(W * H); for (let y = 0; y < H * 4; y++) for (let x = 0; x < W * 4; x++) { const k = (y * W * 4 + x) * 4; l[(y >> 2) * W + (x >> 2)] += (.2126 * lin[d[k]] + .7152 * lin[d[k + 1]] + .0722 * lin[d[k + 2]]) / 16 } return l }
  // The same flight through the hall with nobody in it and nothing happening.
  async function empty(n, reel, world) {
    const s = stage.play.state, G = window.GUTS, { douse } = await import('/design/flares.js'), hidden = [], bare = []; stage.play.begin(n); stage.view.playing = false; pad.axes = [0, 0, 0, 0]; for (let i = 0; i < 16; i++) press(i, false)
    G.scene.traverse(o => { let top = o; while (top.parent && top.parent !== G.scene) top = top.parent; if (top !== G.world.root && !o.isLight && o !== G.scene) { hidden.push([o, o.layers.mask]); o.layers.mask = 0 } }); const soft = G.lens.soft; G.lens.soft = null
    for (let i = 0; i < reel.length; i++) { window.REEL = reel[i]; s.x = reel[i].x; s.z = reel[i].z; douse(); now += 1000 / 60; for (const f of queue.splice(0)) f(now); bare.push(look(world)); if (i % 90 === 0) await new Promise(r => setTimeout(r)) }
    window.REEL = null; G.lens.soft = soft; for (const [o, m] of hidden) o.layers.mask = m; stage.view.playing = true; return bare
  }
  window.measure = async (n, secs) => {
    if (!hand) { document.getElementById('start').click(); hand = true; await new Promise(r => setTimeout(r, 100)); now = performance.now() }
    stage.view.calm = calm; const s = stage.play.state, world = document.getElementById('world'), rows = [], reel = [], marks = [], shots = []; stage.play.begin(n); const step = stage.play.step; let events = []
    stage.play.step = (...a) => { const r = step(...a); for (const e of s.events) if (!e.seen) { e.seen = 1; events.push(e.type + (e.lite ? ':lite' : '')) } return r }
    for (let i = 0; i < secs * 60; i++) {
      if (s.offer || s.over) stage.play.begin(n); play(s, i); now += 1000 / 60; for (const f of queue.splice(0)) f(now); marks.push(events); events = []
      const l = look(world); rows.push(l); if (calm) reel.push({ ...window.SHOT, x: s.x, z: s.z })
      const was = rows[i - 4]; if (was && i > 20 && shots.length < 12 && !(shots.at(-1)?.i > i - 12)) { let up = 0; for (let k = 0; k < l.length; k++) up += l[k] - was[k] >= .1; if (up > l.length * .2) shots.push({ i, share: +(up / l.length).toFixed(2), events: marks.slice(Math.max(0, i - 10), i + 1).flat().filter(e => !['boot', 'struck', 'windup'].includes(e)).join(), url: world.toDataURL('image/jpeg', .7) }) }
      if (i % 90 === 0) await new Promise(r => setTimeout(r))
    }
    stage.play.step = step
    // Follow each cell from one turning point to the next, then ask how much of
    // the picture turned the same way within four frames.
    const cells = W * H; function follow(rows, real = rows) {
      const spots = Array.from({ length: cells }, () => []), turns = Array.from({ length: rows.length }, () => [0, 0]); for (let c = 0; c < cells; c++) { let low = rows[0][c], high = low, way = 0, dark = real[0][c], from = dark; for (let i = 1; i < rows.length; i++) { const x = rows[i][c], y = real[i][c]; if (x < low) { low = x; dark = y } if (x > high) { high = x; from = y } if (way <= 0 && x - low >= .1 && dark < .8) { turns[i][0]++; spots[c].push(i); way = 1; high = low = x; dark = from = y } else if (way >= 0 && high - x >= .1 && y < .8) { turns[i][1]++; spots[c].push(i); way = -1; high = low = x; dark = from = y } } }
      const changes = [], told = []; for (const w of [0, 1]) for (let i = 0, last = -9; i < turns.length; i++) { let sum = 0; for (let j = Math.max(0, i - 3); j <= i; j++) sum += turns[j][w] - turns[j][1 - w]; if (sum > cells * .25 && i - last > 4) { changes.push(i); last = i; told.push(`${i}${w ? '-' : '+'}`) } } return { spots, told, changes: changes.sort((a, b) => a - b) }
    }
    const whole = follow(rows), bare = calm ? await empty(n, reel, world) : null, { changes, told } = bare ? follow(rows.map((l, i) => l.map((x, c) => x - bare[i][c])), rows) : whole, { spots } = whole
    const busiest = list => { list.sort((a, b) => a - b); let most = 0; list.forEach((a, k) => { let m = 0; for (let j = k; j < list.length && list[j] - a < 60; j++) m++; most = Math.max(most, m) }); return most }, most = busiest(changes)
    // The stricter question, with nothing netted off: how much of the picture has any one spot turn more than three times in a second.
    const busy = new Float32Array(rows.length); spots.forEach(at => { const hit = new Uint8Array(rows.length); for (let k = 3; k < at.length; k++) if (at[k] - at[k - 3] < 60) hit.fill(1, at[k], Math.min(rows.length, at[k - 3] + 60)); hit.forEach((h, i) => { busy[i] += h / cells }) }); const restless = +Math.max(...busy).toFixed(2); return { stage: n, changes: changes.length, most, ...bare && { own: whole.changes.length, drift: +(bare.reduce((a, l, i) => a + l.reduce((b, x, c) => b + Math.abs(x - rows[i][c]), 0) / cells, 0) / bare.length).toFixed(3) }, restless, told: told.sort((a, b) => parseInt(a) - parseInt(b)).join(' '), felled: s.felled, inked: marks.flat().filter(e => e === 'impact').length, shots }
  }
}
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(); let bad = 0
  const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  try {
    for (const calm of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1024, height: 660 } }); page.on('pageerror', e => { console.log(String(e)); bad++ }); await page.addInitScript(n => { if (n) localStorage.setItem('bloom.vigil.class', n) }, process.env.CLASS); await page.addInitScript(`(${inPage})(${calm})`)
      await page.route('**/design/game.js', async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'") }) })
      await page.route('**/design/stage.js', async r => { const x = await r.fetch(), text = await x.text(), mark = '    camera.updateMatrixWorld(); if (inWorld()) world.part(', body = text.replace('  function aimCamera() {', '  window.GUTS = { scene, get lens() { return lens }, get world() { return world } }; const PART = (await import("./surface.js")).parting\n  function aimCamera() {').replace(mark, '    if (window.REEL) { camera.position.copy(REEL.at); camera.quaternion.copy(REEL.turn); camera.fov = REEL.fov; camera.updateProjectionMatrix() }\n' + mark).replace('    for (const o of retired.splice(0)) o.dispose()', '$&\n    window.SHOT = { at: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, posts: PART.posts.value.map(v => v.clone()), hero: PART.hero.value.clone() }').replace('    key.target.position.set(c.x, 0, c.z);', '    if (window.REEL) { PART.hero.value.copy(REEL.hero); REEL.posts.forEach((v, i) => PART.posts.value[i].copy(v)) }\n$&'); if (!body.includes('REEL.at') || !body.includes('window.SHOT') || !body.includes('REEL.posts')) throw Error('flash.cjs no longer fits stage.js'); await r.fulfill({ response: x, body }) })
      await page.goto(url + '/vigil'); await page.waitForFunction(() => document.body.dataset.view === 'intro' && !document.getElementById('start').disabled, null, { timeout: 90000 })
      for (const n of stages) { const { shots, ...r } = await page.evaluate(a => measure(...a), [n, secs]), ok = r.most <= (calm ? 0 : 3); if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', calm ? 'comfort' : 'normal ', JSON.stringify(r)); for (const q of shots) { console.log('   frame', q.i, 'share', q.share, q.events); if (out) require('node:fs').writeFileSync(path.join(out, `flash-${calm ? 'calm' : 'full'}-${n}-${q.i}.jpg`), Buffer.from(q.url.split(',')[1], 'base64')) } }
      await page.close()
    }
  } finally { await browser.close(); server.kill() }
  process.exit(bad ? 1 : 0)
})()
