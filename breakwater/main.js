// Breakwater. The rules run in Wasm at a fixed 60 a second and decide everything;
// this file hands them the controls, then shows what they say. See README.md for
// who owns which module and what each is given.
import * as T from 'three'
import { held, load, rooms, sizeOf } from './abi.js'
import { zoomFor } from './data/guns.js'
import { oaths } from './data/shop.js'
import { packDeck } from './data/deck.js'
import { createLens } from './view/lens.js'
import { createEye } from './view/eye.js'
import { createFlash } from './view/flash.js'
import { createFlares } from './view/flares.js'
import { createFoundry } from './view/foundry.js'
import { createPace, createBackdrop } from './view/pace.js'
import { createRecall } from './view/recall.js'
import { createWorld } from './place/world.js'
import { createWater } from './place/water.js'
import { createWeather } from './place/weather.js'
import { createLight } from './place/light.js'
import { createHorde } from './dead/horde.js'
import { createHands } from './arms/hands.js'
import { createSparks } from './arms/sparks.js'
import { createGore } from './arms/gore.js'
import { createImpact } from './arms/impact.js'
import { takeControls } from './loop/input.js'
import { createHud } from './loop/hud.js'
import { stationCard } from './loop/station.js'
import { createTrace } from './loop/trace.js'
import { createMenu } from './loop/menu.js'
import { createLog } from './loop/log.js'
import { createSound } from './loop/sound.js'
import { createVoice } from './loop/voice.js'
import { createTale } from './loop/tale.js'
import { createKeep } from './loop/keep.js'
import { decision } from './loop/runs.js'
import { runs } from './data/runs.js'
import { beginChapter } from './loop/voyage.js'
import { createNight } from './loop/night.js'
import { profiles } from '../afterglow/preferences.js'

const TICK = 1 / 60, canvas = document.getElementById('world'), ask = new URLSearchParams(location.search); let storage; try { storage = localStorage } catch { }
const book = profiles(storage, matchMedia('(prefers-reduced-motion: reduce)').matches), cfg = () => book.active.settings, mode = () => document.body.dataset.view, live = () => mode() === 'play', calm = () => cfg().steady
const keep = createKeep(storage), night = createNight(keep), sound = createSound(), hud = createHud(document.getElementById('hud'), { keep }), log = createLog(document.getElementById('log'), {
  keep, sound, radio:()=>parts?.voice.messages ?? [],
  chartAmmo(choice) { state.input.choice=choice; watch.ask(state.ptr,6) }
})
const trace = createTrace()
const menu = createMenu(document.getElementById('menu'), { book, keep, sound, onStart: go, onVoyage: (reset,weapon)=>go(beginChapter(keep,reset,undefined,weapon)),
  onRestart: () => { begin(undefined, night.set.day || night.set.voyage ? night.set : undefined); go() }, onLobby: () => location.assign('/'), onChange: id => { listen(); if (id === 'weapon' || id === 'mode') begin(seed); backdrop.invalidate()
  if (id === 'quality') { speed.reset(keep.settings.quality); resizeLens() }
  if (id === 'layout') { controls.clear(); menu.words(controls.labels()) } }, controller: () => controls.device, onLog: () => read('menu'), onChoose: n => { state.input.choice = n; watch.ask(state.ptr, 1); go() } })
const listen = () => { sound.volume(cfg().audio ? cfg().volume / 100 : 0); document.body.dataset.words = keep.settings.words; document.body.dataset.blood = keep.settings.blood }; listen()
const controls = takeControls(canvas, { live, settings: cfg, layout: keep.layout, onRead(e,name) {
  const action=log.key(e,name)
  if (action==='close') shut()
  return action
}, onLost: () => pause(), onPage: name => { if (name === 'details') menu.back(); else if (name === 'pause') pause(); else if (name === 'view') menu.setView(1 - menu.view); else if (mode() === 'log') shut(); else read('play') } })
menu.show('loading', { go: 'Loading', ready: false, line: 'Outpost 44, a rock with a dead lighthouse. The relief boat is late and the sea is coming up the steps.' })

let torch = false
let state, watch, deck, recall, eye, lens, parts, ready = false, seed = 1, carry = 0, clock = 0, last = performance.now(), before = 0, taps = 0, gone = 0, fresh = true, reader = 'play', slow = { rate: 1, left: 0 }, frames = 0, target = { on: false, slip: 0 }; const times = [], renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }), scene = new T.Scene(), camera = new T.PerspectiveCamera(57, 1.5, .05, 400), speed = createPace(keep.settings.quality), backdrop = createBackdrop(), flash = createFlash({ calm })
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NoToneMapping; renderer.toneMappingExposure = 1; renderer.info.autoReset = false; scene.background = null

// A new night: the same place, another seed, set as the player likes. day: the day's own.
function begin(n = (Math.random() * 2 ** 31 | 0) + 1, day, weapon, run) { trace.reset(); backdrop.invalidate(); seed = day?.seed ?? n; state.u.fill(0); packDeck(deck, seed, night.start(day, weapon, run)); watch.boot(state.ptr, deck.ptr); recall.keep(); before = taps = carry = gone = 0; lens?.reset(); target = { slot: 0 }; torch = false; fresh = true; slow.left = 0; controls.look.yaw = state.me.yaw; controls.look.pitch = 0; controls.clear(); parts?.hands.reset?.(); parts?.horde.reset(); parts?.gore.clear(); parts?.voice.reset(Array.isArray(night.set.voyage)); parts?.tale.reset(); hud.reset() }
const shut = () => { log.close(); if (reader === 'menu') return menu.again(); document.body.dataset.view = 'play'; controls.clear(); controls.grab() }, read = by => { reader = by; log.open(state, controls.logLabels()); document.body.dataset.view = 'log'; if (by === 'play') document.exitPointerLock?.() }
// The studio can drive a held game manually, including closing a station card.
function go(day) {
  if (!ready && mode() !== 'details' && mode() !== 'branch') return
  before = taps = 0
  if (ready) { sound.wake(); listen() }
  if (!day && mode() === 'end' && night.set.day) day = night.set
  if (mode() === 'end' || mode() === 'intro') begin(day ? undefined : Number(ask.get('seed')) || undefined, day)
  fresh = false
  document.body.dataset.view = 'play'
  document.activeElement?.blur()
  controls.clear()
  if (ready) controls.grab()
  last = performance.now()
}
function pause() { if (!live() || state.world.over) return; controls.clear(); menu.show('pause', { title: 'Paused', line: state.mission.mode ? runs[state.mission.mode].name+' · Wave '+Math.min(3,state.mission.stage) : state.world.round ? `Round ${state.world.round}` : '', words: controls.labels() }); document.exitPointerLock?.() }
function finish() { menu.show('end', { ...night.end(state, parts.tale.over(state.world.over).title), tape: state.world.over === 1 ? trace.read() : null, words: controls.labels() }); document.exitPointerLock?.() }
// Stop the clock while the player reads either reply.
function choose() {
  if (state.world.spare[1] === 3) {
    menu.show('branch',decision(state,Array.isArray(night.set.voyage)))
    document.exitPointerLock?.()
    return
  }
  const answers = night.answers(state)
  const renew = (state.world.spare[2] >>> 24) - 1
  if (answers) {
    const line = renew >= 0 ? 'Renew '+oaths[renew].name+' or replace it. Your other three oaths still hold.' : 'It binds you and them alike.'
    menu.show('oath', { title: renew >= 0 ? 'Your oldest oath' : 'Swear to one', line, answers, renew })
  } else menu.show('ending', { title: 'The light is burning', line: 'They have lain down where they stood. What now?' })
  document.exitPointerLock?.()
}

// The scene is drawn at a share of the screen's own points and rebuilt over several frames.
const ratio = () => Math.min(2, devicePixelRatio || 1), share = () => Number(ask.get('share')) || speed.scene(ratio())
function resizeLens() {
  // Keep the canvas, final grade and HUD at display resolution. Under
  // sustained pressure, scale down the two full-size temporal buffers as
  // well as scene detail. Fixed-resolution diagnostics remain native.
  const density = ratio()
  const output = ask.has('share') ? 1 : speed.output(density)
  backdrop.invalidate()
  lens?.resize(innerWidth, innerHeight, density * output, density * share())
}
function resize() {
  if (renderer.getPixelRatio() !== ratio()) renderer.setPixelRatio(ratio())
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  resizeLens()
}
addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })

function advance(dt, input) {
  const i = state.input, events = []; taps |= input.taps ?? 0
  if (input.bits || taps || input.x || input.y) slow.left = 0
  if (slow.left > 0) { slow.left -= dt; dt *= slow.rate }
  carry += Math.min(dt, .1); let n = 0
  // Low bit is the device, the next byte is the reduction in camera shake.
  i.flags = +controls.onPad | (calm() ? 100 : 100 - keep.settings.shake) << 8
  while (carry >= TICK && n < 3) {
    carry -= TICK; n++; recall.keep()
    const now = input.bits | taps; i.pressed = now & ~before | taps; i.held = now; before = input.bits; taps = 0; i.move_x = input.x; i.move_y = input.y; i.yaw = controls.look.yaw; i.pitch = controls.look.pitch; i.view = eye.third > .5 ? 1 : 0
    // Turn the boom before firing. The previous frame's camera position
    // points a third-person shot sideways when the player flicks the stick.
    if (i.view) eye.step(0, state.me, controls.look, { open: state.world.open & ~state.world.shut })
    i.cam_x = camera.position.x; i.cam_y = camera.position.y; i.cam_z = camera.position.z; i.seq++
    if (i.pressed & held.torch) torch = !torch
    watch.tick(state.ptr); trace.step(state); for (let k = 0; k < state.event_count; k++) { const e = state.events[k]; events.push({ tag: e.tag, who: e.who, kind: e.kind, value: e.value, x: e.x, y: e.y, z: e.z, nx: e.nx, ny: e.ny, nz: e.nz, a: e.a, b: e.b }) }
  }
  if (n === 3) carry = Math.min(carry, TICK); return events
}
const recoil = { 2: [76,.62,.51], 3: [85,.72,.58], 4: [32,.08,.27], 13: [44,.29,.38], 14: [48,.42,.38], 15: [92,.8,.62], 16: [76,.62,.54], 17: [42,.26,.32], 18: [62,.31,.24], 19: [58,.52,.39], 20: [32,.15,.26],
  21: [47,.21,.30], 22: [28,.065,.22], 23: [40,.16,.29], 24: [81,.62,.51], 25: [46,.22,.31], 26: [94,.69,.54] }
const buzz = { 1: [40, .15, .45], 2: [20,0,.14], 3: [24,.05,.18], 4: [35,.09,.16], 5: [50, .1, .3], 31: [55, .3, .3], 50: [170, .8, .4], 55: [30, .1, .2], 87: [260, .4, .2], 99: [90, .32, .36] }

function frame(now) {
  requestAnimationFrame(frame); const raw = Math.max(0, Math.min(.25, (now - last) / 1000)); last = now; if (ready) draw(raw, false)
}
function draw(raw, manual = true) {
  const dt = Math.min(raw, .1), input = controls.sample(dt, target, keep.settings.help / 50)
  if (live() && !state.world.over && input.taps & held.inspect) {
    const card = stationCard(state,controls.labels())
    if (card) {
      controls.clear()
      menu.show('details',card)
      document.exitPointerLock?.()
      input.edge = 0
    }
  }
  const on = live()
  if (mode() === 'log') { if (log.press(input.edge)) shut() }
  else menu.press(input.edge,input.raw)
  sound.rest(!on, mode())
  // labels() reuses the same object until the device or a binding changes.
  menu.words(controls.labels())
  if (!backdrop.draw(dt,on || live(),manual)) return
  const events = on ? advance(dt, input) : [], shown = recall.blend(on ? Math.min(1, carry / TICK) : 1, on), me = shown.me, w = state.world, step = on ? dt : 0; clock += step; flash.step(dt)
  eye.step(dt || .001, me, controls.look, { over: w.over === 1, asked: menu.view === 1 && !w.over, open: w.open & ~w.shut, lean: keep.settings.shake / 100, surge: keep.settings.surge / 100, fov: 2 * Math.atan(Math.tan(cfg().fov * Math.PI / 360) * 1.54) * 180 / Math.PI, zoom: 1 + zoomFor(state.arms[me.slot].id) * me.aim, calm: calm() }); if (w.over > 1) parts.tale.camera(camera, w.over, w, clock, state.mission.route)
  const foes = shown.foes.filter(f => f.on && f.state !== 8), hits = events.filter(e => e.tag >= 30 && e.tag <= 32), f = { dt: step, real: dt, clock, state, shown, me, foes, events, look: controls.look, camera, view: eye, water: w.water, torch, calm: calm(), bob: calm() ? 0 : keep.settings.bob / 100, height: renderer.domElement.height * share(), words: controls.labels(), slow: (rate, time) => { slow = { rate, left: time } } }
  // Slow the stick over the hose too. Tracking the suit's velocity at
  // a nearby coil's distance would pull the sight off a stationary line.
  const t = state.me.target_foe < 32 && state.me.target > 1 ? state.foes[state.me.target_foe] : null, d = t ? Math.max(1, state.me.target_far) : 1
  target = { slot: state.me.slot, slack: w.phase === 0 && w.round > 0, on: !!t, slip: t && state.me.target !== 4 ? -((t.vx - me.vx) * Math.cos(f.look.yaw) - (t.vz - me.vz) * Math.sin(f.look.yaw)) / d : 0 }
  const p = parts, marks = performance.now(); if (step || frames < 4) { p.horde.step({ ...f, foes: { u: shown.u.subarray(shown.at.foes, shown.at.things) }, hits }) }
  p.hands.step({ ...f, dt: step || .001, ...w.over > 1 && { view: { body: true, third: 1 } } }); p.sparks.step({ ...f, muzzle: p.hands.muzzle, lineHook: p.hands.lineHook, port: p.hands.port, ports: p.hands.ports, impact: p.impact }); if (step) p.gore.step({ ...f, gore: p.horde.gore() }); if (on) p.tale.step(f); p.world.step(f); p.water.step(f); p.weather.step(f); p.light.hear(events); p.light.step(f); if (w.over > 1) p.tale.dawn(w.over); p.flares.step(dt)
  const thought = performance.now(); const hurt = Math.min(1, Math.max(0, 1 - state.me.hp / state.me.hp_max) * .75 + (w.over === 1 ? .5 : 0))
  lens.render({ hurt, calm: f.calm, clock: performance.now() / 1000, keyDir: p.light.key, dt: step, aim: me.aim, grip: p.hands.motion, blur: f.calm ? 0 : cfg().blur / 100 })
  if (on) { hud.step(f); sound.step(f); p.voice.step(f); night.hear(events, state); for (const e of events) { const b = e.tag === 1 ? recoil[e.kind] ?? buzz[1] : buzz[e.tag]; if (b && (e.tag !== 1 || !e.a)) controls.rumble(...b) } if (w.over) { gone += dt; if (gone > p.tale.hold(w.over) || gone > 2.4 && input.bits & (held.use | held.jump)) finish() } else if (w.spare[1]) choose() }
  frames++; const quiet = !on || !foes.some(o => Math.hypot(o.x - me.x, o.z - me.z) < 14); if (on && !manual && !ask.has('share') && speed.step(raw,quiet)) resizeLens()
  times.push({ gap: raw * 1000, think: thought - marks, all: performance.now() - marks }); if (times.length > 1800) times.shift()
  const debug=cfg().debug || ask.has('debug')
  hud.fps.hidden=!(debug || keep.settings.fps)
  if (debug) { if (frames % 20 === 0) { const l = times.slice(-60), mean = k => l.reduce((n, o) => n + o[k], 0) / l.length; hud.fps.textContent = `${(1000 / mean('gap')).toFixed(0)} fps  think ${mean('think').toFixed(1)}  js ${mean('all').toFixed(1)} ms\n${lens.frame.calls} calls ${(lens.frame.triangles / 1000).toFixed(0)}k  share ${share().toFixed(2)}\n${foes.length} dead` } }
  else if (keep.settings.fps && (frames%20===0 || !hud.fps.textContent)) {
    const n=Math.min(times.length,60)
    let span=0
    for (let i=times.length-n;i<times.length;i++) span+=times[i].gap
    hud.fps.textContent=Math.round(1000*n/Math.max(1,span))+' FPS'
  }
}

async function open() {
  performance.mark('island-start')
  const get = async name => WebAssembly.compile(await (await fetch(new URL(`./wasm/${name}.wasm`, import.meta.url))).arrayBuffer()), [rules, ...codes] = await Promise.all(['watch', 'dead', 'hands', 'spray', 'sea'].map(async n => load(await get(n))))
  performance.mark('island-wasm')
  watch = rules; [deck, state] = rooms(rules, ['Deck'], ['State', rules.watch_words() >>> 0])
  // Each drawing module as { pack, run }.
  const kit = Object.fromEntries([['dead', 'DeadPack'], ['hands', 'HandsPack'], ['spray', 'SprayPack'], ['sea', 'SeaPack']].map(([name, pack], i) => { const more = codes[i][name + '_words'], [p] = rooms(codes[i], more ? [pack, more() >>> 0] : [pack]); return [name, { pack: p, run: () => codes[i][name](p.ptr),
    ...name === 'sea' && { pilot: (gap, t, clock, storm) => codes[i].pilot(p.ptr, gap, t, clock, storm) } }] }))
  recall = createRecall(state, watch.stand); eye = createEye(camera); lens = createLens(renderer, scene, camera); const flares = createFlares(scene, calm), foundry = createFoundry(), ctx = { T, scene, camera, renderer, lens, flash, flares, foundry, calm, state, deck, sound, hud, keep, blood: () => keep.settings.blood, ...kit }
  parts = { flares, foundry, world: createWorld(ctx), light: createLight(ctx), water: createWater(ctx), weather: createWeather(ctx), horde: createHorde(ctx), hands: createHands(ctx), sparks: createSparks(ctx), gore: createGore(ctx), impact: createImpact(ctx), voice: createVoice(ctx), tale: createTale(ctx) }; lens.after.push(parts.impact)
  sound.prepare(); begin(Number(ask.get('seed')) || undefined); resize()
  performance.mark('island-kit')
  await Promise.all([
    Promise.all([lens.compile(), lens.glaze()]).then(() => performance.mark('island-compiled')),
    Promise.all([parts.world.ready, parts.horde.ready, parts.hands.ready, parts.light.ready]).then(() => performance.mark('island-yard'))
  ])
  // The island, cast and arsenal share forge workers. Any of the three may
  // finish last on a slow connection. Let both background streams finish.
  Promise.allSettled([parts.world.rest, parts.hands.rest]).then(() => {
    backdrop.invalidate()
    foundry.rest()
  })
  // Draw a few frames behind the menu, so that nothing is made for the first time in a fight.
  for (let i = 0; i < 3; i++) { draw(1 / 60); await new Promise(r => setTimeout(r)) }
  performance.mark('island-drawn')
  last = performance.now(); ready = true; times.length = 0; document.documentElement.dataset.ready = Math.round(performance.now())
  menu.show('intro', { words: controls.labels() }); if (ask.has('go')) go()
}
requestAnimationFrame(frame)
// For the tools that drive the page; nothing in the game reads it.
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.bw = { get state() { return state }, get watch() { return watch }, get deck() { return deck }, get parts() { return parts }, get eye() { return eye }, get lens() { return lens }, controls, camera, scene, renderer, menu, log, hud, sound, keep, flash, times, begin, go, draw, share, speed, ask(what, n) { state.input.choice = n; watch.ask(state.ptr, what) }, hold(on) { ready = !on; last = performance.now() } }
open().catch(e => { console.error(e); menu.show('loading', { go: 'Could not start', ready: false, line: 'Breakwater could not start: ' + (e.message ?? e) }) })
