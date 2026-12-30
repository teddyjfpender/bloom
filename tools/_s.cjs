// How much of the picture near stone and the suit take up, over many minutes of
// fights played by a bot, and how smoothly the camera keeps its distance.
//   node tools/view.cjs [seconds a stage] [classes, comma separated] [stages]
// Nothing is waited for: the rules, the poses and the camera run as in play, and
// eight times a second the scene is drawn small, for its depths alone. Stone
// counts when it is nearer the lens than the suit is, less what has been thinned
// away; `against the lens` is stone within 2.6 metres of it. `hidden` is the share of the suit that stone covers. `pull` is how fast
// the camera comes in or goes out, in metres a second. `jump` is how fast it moves
// through the room between two frames, first in all, then less the turn the
// player's own thumb asked for. `warned` looks at everybody within eight metres
// whose blow is being announced: how often less than two fifths of that body can
// be seen, because of the suit, stone or the edge of the picture.
const { chromium } = require('playwright'), { spawn } = require('node:child_process'), path = require('node:path')
const secs = Number(process.argv[2] ?? 20), names = (process.argv[3] ?? 'warden,sexton,vesper,stoker').split(','), stages = (process.argv[4] ?? '1,2,3,4,5,6,7').split(',').map(Number), out = process.env.OUT
const inPage = () => {
  let dice = 11; Math.random = () => { dice = dice + 0x6d2b79f5 | 0; let t = Math.imul(dice ^ dice >>> 15, 1 | dice); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const pad = { id: 'Pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }, press = (i, on) => { pad.buttons[i] = { pressed: on, value: +on } }; navigator.getGamepads = () => [pad]
  const queue = [], real = requestAnimationFrame.bind(window), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let hand = false, now = 0; window.requestAnimationFrame = f => { if (hand) queue.push(f); else real(t => hand ? queue.push(f) : f(t)); return 1 }
  // Fights whoever is nearest, circles, turns the view the way a thumb does and walks to the goal when it is quiet.
  function play(s, t) {
    s.health = s.full; let n = null; for (const f of s.foes) if (!f.out) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (!n || d < n.d) n = { f, d } }
    const aim = Math.PI - stage.view.azimuth * Math.PI / 180, goal = s.tale?.phase !== 'fight' && s.goal?.x !== undefined ? s.goal : null, at = goal ?? n?.f, e = at ? wrap(Math.atan2(s.x - at.x, s.z - at.z) - aim) : 0, cue = s.cues.find(c => c.k > .5), swing = Math.floor(t / 200) % 3 - 1
    const far = goal ? Math.hypot(goal.x - s.x, goal.z - s.z) : n?.d ?? 0; pad.axes = [far < 5 ? swing * .8 : 0, far > 2.6 ? -1 : 0, Math.abs(e) > .12 ? Math.max(-1, Math.min(1, -e * 1.6)) : 0, 0]
    press(2, s.prey ? t % 8 < 3 : t % 90 < 34 ? true : t % 11 < 3); press(4, !!cue && !cue.red && t % 4 < 2); press(0, !!cue?.red && t % 6 < 2); press(3, s.furnace >= 1 && n?.d < 4); press(7, n?.d > 6 && t % 120 < 60)
  }
  window.measure = async (n, secs) => {
    const KINDS = (await import('/design/foes.js')).kinds, T = await import('three'), { FullScreenQuad } = await import('three/addons/postprocessing/Pass.js').catch(() => import('/three/postprocessing/Pass.js')), G = window.GUTS, W = 192, H = 124
    if (!hand) { document.getElementById('start').click(); hand = true; await new Promise(r => setTimeout(r, 1500)); now = performance.now() }
    const shoot = !!window.SHOOT, draw = G.lens.render; if (!shoot) G.lens.render = () => {}
    const rt = new T.WebGLRenderTarget(W, H, { depthTexture: new T.DepthTexture(W, H, T.FloatType) }), flat = new T.WebGLRenderTarget(W, H, { type: T.FloatType }), quad = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { d: { value: rt.depthTexture }, near: { value: 0 }, far: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D d; uniform float near,far; varying vec2 v; void main(){ float z=texture2D(d,v).r; gl_FragColor=vec4(z>=1.?1e4:near*far/(far-z*(far-near)),0.,0.,1.); }', depthTest: false, depthWrite: false }))
    const depths = only => { const { scene, camera, renderer } = G, was = []; scene.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine)) return; was.push([o, o.layers.mask]); if (!only(o)) o.layers.mask = 0 })
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); for (const [o, m] of was) o.layers.mask = m; quad.material.uniforms.near.value = camera.near; quad.material.uniforms.far.value = camera.far; renderer.setRenderTarget(flat); quad.render(renderer); const px = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(flat, 0, 0, W, H, px); renderer.setRenderTarget(null); return px }
    const under = root => o => { for (; o; o = o.parent) if (o === root) return true; return false }
    const s = stage.play.state, rows = [], pulls = [], jumps = [], swings = [], warned = [], shots = [], tops = [], seen = new T.Vector3(); stage.play.begin(n); let was = null, old = null
    for (let i = 0; i < secs * 60; i++) {
      if (s.offer) stage.play.choose(0); if (s.over || s.stage !== n) { stage.play.begin(n); was = old = null } play(s, i); now += 1000 / 60; for (const f of queue.splice(0)) f(now)
      const c = G.camera.position, reach = Math.hypot(c.x - s.x, c.z - s.z); if (was !== null) pulls.push(Math.abs(reach - was) * 60); was = reach
      if (old) { const a = (stage.view.azimuth - old.az) * Math.PI / 180, x = old.x - old.bx, z = old.z - old.bz, own = Math.hypot(c.x - (old.bx + x * Math.cos(a) - z * Math.sin(a)), c.y - old.y, c.z - (old.bz + x * Math.sin(a) + z * Math.cos(a))) * 60, all = Math.hypot(c.x - old.x, c.y - old.y, c.z - old.z) * 60; jumps.push(all); swings.push(own); if (own > 25) tops.push({ i, own, clip: s.clip, x: s.x, z: s.z, phase: s.tale.phase }) }
      old = { x: c.x, y: c.y, z: c.z, bx: s.x, bz: s.z, az: stage.view.azimuth }
      if (i > 60 && i % 8 === 0) {
        const suit = depths(under(G.warden.root)), inWorld = under(G.world.root), stone = depths(o => inWorld(o) && o.name !== 'floor' && o.name !== 'sky' && !o.material.transparent), v = new T.Vector3(s.x, 1.4, s.z).applyMatrix4(G.camera.matrixWorldInverse), line = -v.z - .8
        let a = 0, b = 0, h = 0, w = 0; for (let k = 0; k < W * H * 4; k += 4) { const q = suit[k] < 9e3, front = stone[k] < suit[k]; if (stone[k] < line) b++; if (stone[k] < Math.min(line, 2.6)) w++; if (q) { if (front) h++; else a++ } }
        for (const cue of s.cues) { const f = s.foes[cue.i]; if (!f || f.out || Math.hypot(f.x - s.x, f.z - s.z) > 8) continue; const tall = (KINDS[f.kind]?.tall ?? 1) * 1.6, body = KINDS[f.kind]?.body ?? .4, e = G.camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]); let open = 0, off = 0, bySuit = 0, byStone = 0
          for (const [u, h] of [[0, .3], [0, .55], [0, .8], [0, .95], [-.8, .7], [.8, .7]]) { seen.set(f.x + e[0] / l * u * body, h * tall, f.z + e[2] / l * u * body).applyMatrix4(G.camera.matrixWorldInverse); const far = -seen.z; seen.applyMatrix4(G.camera.projectionMatrix); if (far < .1 || Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1) { off++; continue } const k = (Math.min(H - 1, Math.floor((seen.y * .5 + .5) * H)) * W + Math.min(W - 1, Math.floor((seen.x * .5 + .5) * W))) * 4; if (stone[k] < far - body - .1) byStone++; else if (suit[k] < far - .2) bySuit++; else open++ }
          warned.push({ t: i, open: open / 6, off: off / 6, suit: bySuit / 6, stone: byStone / 6, kind: f.kind, clip: s.clip }) }
        const row = { t: i, stone: b / W / H, wall: w / W / H, suit: a / W / H, hidden: h / Math.max(1, a + h), reach, clip: s.clip, x: s.x, z: s.z, stage: n }; rows.push(row)
      }
      { const M = [[-6.9,-13],[6.9,-13],[-6.9,8],[6.9,8]]; window.BL ??= (await import('/afterglow/maps.js')).maps.necropolis.walls.slice(0,4); const c = Math.min(...BL.map(b => { const cs = Math.cos(b[4]), e = Math.sin(b[4]), x = s.x - b[0], z = s.z - b[1]; return Math.hypot(Math.max(0, Math.abs(cs*x - e*z) - b[2]), Math.max(0, Math.abs(e*x + cs*z) - b[3])) })); if (window.WIN === undefined || i < window.LASTI) window.WIN = -900; window.LASTI = i; if (c < 1.4 && i > 100 && i - window.WIN > 500) window.WIN = i; const q = i - window.WIN; if (q < 88 && q % 8 === 0) shots.push({ i, stone: 0, wall: 0, suit: 0, hidden: 0, clip: s.clip, url: document.getElementById('world').toDataURL('image/jpeg', .7) }) }
      if (i % 60 === 0) await new Promise(r => setTimeout(r))
    }
    G.lens.render = draw; rt.dispose(); flat.dispose(); return { rows, pulls, jumps, swings, warned, tops, shots }
  }
}
;(async () => {
  const server = spawn(process.execPath, ['serve.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: 0 } }), url = String(await new Promise(r => server.stdout.once('data', r))).trim(), blank = () => ({ rows: [], pulls: [], jumps: [], swings: [], warned: [], tops: [] }), all = blank()
  const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-angle=' + (process.env.ANGLE ?? 'metal')] })
  const say = (name, { rows, pulls, jumps, swings, warned, tops }) => {
    const q = (k, p) => { const l = rows.map(r => r[k]).sort((a, b) => a - b); return Math.round(l[Math.min(l.length - 1, Math.floor(l.length * p))] * 100) + '%' }, over = (k, x) => (rows.filter(r => r[k] > x).length / rows.length * 100).toFixed(1) + '%', p = pulls.toSorted((a, b) => a - b), f = x => p[Math.min(p.length - 1, Math.floor(p.length * x))].toFixed(1)
    console.log(name.padEnd(9), `${(pulls.length / 3600).toFixed(1)} min  stone p95 ${q('stone', .95)} p99 ${q('stone', .99)} most ${q('stone', 1)}, over a fifth ${over('stone', .2)}  against the lens p99 ${q('wall', .99)} most ${q('wall', 1)}, over a tenth ${over('wall', .1)}  suit p50 ${q('suit', .5)} p95 ${q('suit', .95)} p99 ${q('suit', .99)}, over a quarter ${over('suit', .25)}  both over 40% ${(rows.filter(r => r.stone + r.suit > .4).length / rows.length * 100).toFixed(1)}%  hidden p95 ${q('hidden', .95)} p99 ${q('hidden', .99)}, over half ${over('hidden', .5)}  pull p99 ${f(.99)} most ${f(1)} m/s`)
    const line = l => { const v = l.toSorted((a, b) => a - b), at = x => v[Math.min(v.length - 1, Math.floor(v.length * x))]?.toFixed(1); return `p99 ${at(.99)} p99.9 ${at(.999)} most ${at(1)}, over 25 ${v.filter(x => x > 25).length} of ${v.length}` }, part = t => (warned.filter(t).length / Math.max(1, warned.length) * 100).toFixed(1) + '%'
    console.log(' '.repeat(9), `jump ${line(jumps)}; less the thumb ${line(swings)} m/s  warned ${warned.length}: lost ${part(w => w.open < .4)}, off the edge ${part(w => w.open < .4 && w.off >= .5)}, behind the suit ${part(w => w.open < .4 && w.suit >= .34)}, behind stone ${part(w => w.open < .4 && w.stone >= .34)}`)
    if (process.env.TOPS) { for (const n of stages) { const l = rows.filter(r => r.stage === n); console.log('   stage', n, 'stone over a fifth', (l.filter(r => r.stone > .2).length / l.length * 100).toFixed(1) + '%') } for (const t of tops.sort((a, b) => b.own - a.own).slice(0, 12)) console.log('   ', JSON.stringify(t)) } }
  try {
    for (const name of names) {
      const page = await browser.newPage({ viewport: { width: 1240, height: 800 } }); page.on('pageerror', e => console.log(String(e))); await page.addInitScript(`(${inPage})()`); await page.addInitScript(n => localStorage.setItem('bloom.vigil.class', n), name); if (out) await page.addInitScript(() => { window.SHOOT = true })
      await page.route('**/design/game.js', async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace("stage.set({ subject: 'play'", "window.stage = stage; stage.set({ subject: 'play'") }) })
      await page.route('**/design/stage.js', async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('  function aimCamera() {', '  window.GUTS = { scene, camera, renderer, get lens() { return lens }, get world() { return world }, get warden() { return warden } }\n  function aimCamera() {') }) })
      await page.goto(url + '/vigil'); await page.waitForFunction(() => document.body.dataset.view === 'intro' && !document.getElementById('start').disabled, null, { timeout: 90000 }); const own = blank()
      for (const n of stages) { const r = await page.evaluate(a => measure(...a), [n, secs]); for (const k in own) for (const x of r[k]) own[k].push(x); for (const q of r.shots) { console.log('  ', name, 'stage', n, 'frame', q.i, 'stone', q.stone.toFixed(2), 'near', q.wall.toFixed(2), 'suit', q.suit.toFixed(2), 'hidden', q.hidden.toFixed(2), q.clip); require('node:fs').writeFileSync(path.join(out, `view-${name}-${n}-${q.i}.jpg`), Buffer.from(q.url.split(',')[1], 'base64')) } }
      say(name, own); for (const k in all) for (const x of own[k]) all[k].push(x); await page.close()
    }
    if (names.length > 1) say('all', all)
  } finally { await browser.close(); server.kill() }
})().catch(e => { console.error(e.stack ?? e); process.exit(1) })
