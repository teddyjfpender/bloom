// Scene assembly, camera and the diagnostics agents rely on.
import * as T from 'three'
import { castings, createWarden, detail, joints } from './warden.js'
import { createGlow, hall, unpack } from './glow.js'
import { createLens } from './lens.js'
import { createPace } from './pace.js'
import { jog, layGrain, surfaceClock } from './surface.js'
import { createWorld, worldCastings } from './world.js'
import { createVfx } from './vfx.js'
import { createWardenMotion, clips, executions, moments, attackPose } from './motion.js'
import { contactTime, resolve, shotsPerBurst, weapons } from './schema.js'
import { createEdge, createFlow, createStride, firing } from './flow.js'
import { kinds } from './foes.js'
import { createPlay } from './play.js'
import { createSeals } from './seals.js'
import { createBoonDrops } from './boon-drop.js'
import { victoryPose } from './victory.js'
import { survey, surveySize } from './survey.js'
import { heavy } from './foes.js'
import { createCinders, glare } from './cinders.js'
import { burn } from './flares.js'
import { createClash } from './clash.js'
import { openForge } from './cast.js'
import { createLibrary } from './library.js'
import { createCarriage } from '../afterglow/studio/mount.js'
import { casting, mapNames } from './casting.js'
import { acts, builds, createHorde, fates, foeCastings } from './horde.js'
import { createImpact } from './impact.js'
import { toBox } from './arena.js'
import { createArmFx } from './armfx.js'
import { maps } from '../afterglow/maps.js'
export const subjects = ['character', 'roster', 'foes', 'blade', 'gun', 'world', 'combat', 'play', 'cast', 'map']
// What an enemy can be shown doing: its moves, then the ways it can die.
export const shows = [...acts, ...fates.slice(1)], lineup = ['all', ...builds]
const castClips = [...clips, 'reload']
const V = T.Vector3, rad = Math.PI / 180, r3 = x => Math.round(x * 1000) / 1000, vec = v => [r3(v.x), r3(v.y), r3(v.z)]

// A game stage only ever shows play, so it casts and draws for that alone.
export async function createStage(canvas, code, doc, foundry, { game = false, front = null } = {}) {
  const map = front || maps.necropolis
  // Outdoor assets stay off the studio and minster loading paths.
  const [outdoor, signals, surveyCode] = front ? await Promise.all([
    import('./wilds.js'), import('./beacons.js'),
    WebAssembly.compileStreaming(fetch(new URL('./survey/survey.wasm', import.meta.url)))
  ]) : []
  let shade
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  renderer.debug.checkShaderErrors = !game; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, .05, 320), sample = await createWardenMotion(code)
  const key = new T.DirectionalLight(0xffffff, 1), rim = new T.DirectionalLight(0xffffff, 1), fill = new T.HemisphereLight(0xffffff, 0x1c1614, 1)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .045; Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 })
  key.shadow.camera.layers.enable(1) // the game's rigs cast from a separate hull
  const sunward = new V(0, 1, 0)
  scene.add(key, key.target, rim, rim.target, fill)
  // Metal needs something to reflect: a dim vault, one warm door, one cold slit.
  const room = new T.Scene(), panel = (color, power, w, h, x, y, z) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 1, 0); room.add(p) }
  room.background = new T.Color(0x24242b); panel(0xffe6cc, 11, 3, 9, -7, 5, -6); panel(0xa9c4ee, 9, 2, 10, 9, 5, -2); panel(0xa9c4ee, 7, 2.5, 8, -8, 5, 6); panel(0xffb070, 8, 6, 2.5, 4, 5, 8); panel(0xf4eee8, 3.2, 9, 5, 0, 10, -2); panel(0x6b5548, 1, 20, 20, 0, -6, 0)
  const daylight = front ? null : fetch(new URL('./light.bin', import.meta.url)).then(unpack), glow = createGlow(renderer), pmrem = new T.PMREMGenerator(renderer); if (!game) scene.environment = room.light = pmrem.fromScene(room, .04).texture
  // Outdoors the sky itself lights the metal.
  let skyKey = '', skyMap; const dome = new T.Scene()
  const skylight = () => { const key = JSON.stringify([world.id, doc.world]); if (key !== skyKey) { skyKey = key; skyMap?.dispose(); const home = world.sky.parent; dome.add(world.sky); skyMap = pmrem.fromScene(dome, .01, .1, 400); home.add(world.sky) } return skyMap.texture }
  const backdrop = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d'), r = g.createRadialGradient(256, 130, 10, 256, 150, 330); r.addColorStop(0, '#5a5c66'); r.addColorStop(.45, '#33343c'); r.addColorStop(1, '#131318'); g.fillStyle = r; g.fillRect(0, 0, 512, 288); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t })()
  const plinth = new T.Mesh(new T.CylinderGeometry(1.5, 1.62, .1, 48).translate(0, -.05, 0), new T.MeshStandardMaterial({ color: 0x25232a, roughness: .8 })); plinth.receiveShadow = true
  plinth.userData = { part: 'plinth', joint: 'stage', material: 'stage', settings: [], source: 'design/stage.js' }; if (!game) scene.add(plinth)
  const view = { subject: game ? 'play' : 'character', clip: 'idle', time: 0, playing: true, speed: 1, azimuth: 24, elevation: 6, distance: 6.4, calm: false, focus: '', overlay: 'none', who: 'afterglow/hero', map: 'afterglow', foe: 'all', act: 'roam', shoulder: 1.3 }
  let worn, lens, warden, ghost, world, fx, skeleton, clock = 0, horde, selection = null, width = 1280, height = 720
  // The rig and its effects ride one carrier, so play can move them together.
  const seals = front ? signals.createBeacons() : createSeals()
  const drops = createBoonDrops()
  const carrier = new T.Group(); scene.add(carrier, seals.root, drops.root)
  const spot = new V(), input = { x: 0, y: 0, aim: 0, hold: false, sprint: false, fire: false, slash: false, charge: false, special: false, cast: false, burst: false, parry: false }, eye = new V(), heard = []; let cinders, armfx, dazzle = 0, lastStep = 1 / 60, moved = 0, eyeSet = false
  const play = createPlay({ code, map, night: () => ({ class: doc.class, ...view.night }), timing: () => Object.fromEntries(clips.map(c => [c, sample(doc, c, 0).duration])), contact: clip => contactTime(doc, clip), moments: () => moments(doc), travel: (d, clip, t) => -sample(d, clip, t).rootZ * scale() })
  // A fresh run must not inherit the last one's dead.
  const impact = createImpact(code), renew = play.reset; let frame = null, ended = 0
  const wipe = () => { eyeSet = false; horde?.kin.clear(); replayed.id = ''; ended = 0; frame = null; punch = 0; grip.x = grip.y = 0; armfx?.clear(); seals.clear?.(); drops.clear(); impact.clear() }, again = play.retry
  play.reset = () => { renew(); flow.reset(); drawn.clear(); shown = null; wipe() }; play.retry = () => { const yes = again(); if (yes) wipe(); return yes }
  // Blows, shots and footfalls reach the camera through the same Bloodshot
  // carriage as the other worlds: sideways, lift, push (m), bank (degrees),
  // frequency (Hz) and half-life (s).
  const mount = createCarriage(code), still = mount.pose.slice(), feels = {
    landed: e => e.heavy ? [.04, -.07, .15 + .02 * Math.min(4, e.hits), 1.3, 4.4, .085] : [.02, -.02, .06 + .015 * Math.min(4, e.hits), .5, 5.2, .05], wounded: e => [-.05, -.04, -.07, e.n > 15 ? -1.8 : -1, 3.6, .09], slam: () => [0, .09, -.05, .5, 4.2, .09],
    execute: () => [.02, -.06, .10, .8, 3.4, .11], severed: () => [.05, -.05, .13, 1.6, 4, .10], parried: () => [-.03, .03, -.10, -1.1, 6, .07], guard: () => [.02, -.02, .07, .6, 5, .06], blocked: () => [-.02, .01, -.05, -.4, 7, .04], rammed: () => [0, -.03, .08, .5, 5, .06], wallhit: () => [.02, -.03, .04, .5, 5, .06], howl: e => e.show ? [.03, .13, -.10, 1.1, 2.4, .26] : e.kind === 'prior' ? [0, .05, -.05, .3, 2.2, .22] : [0, 0, 0, 0, 3, .05],
    // A footfall is felt low and to one side, and only while the suit is running.
    release: e => { const k = { medium: .5, big: 1, final: 1.4 }[e.size] ?? 0; return [.02 * k, .07 * k, -.24 * k, 1.5 * k, 3.2, .13] },
    boot: e => { const n = Math.max(0, (e.n ?? 0) - .5); return [.010 * n * (e.side ?? 1), -.034 * n, .010 * n, .30 * n * (e.side ?? 1), 6, .05] },
    crash: () => [.03, .10, -.06, .9, 3.4, .14], doorshut: () => [0, .12, -.05, .5, 2.4, .2], pound: () => [0, .09, 0, .4, 3, .2], tombcrack: () => [.02, .05, 0, .5, 4, .1], toll: () => [.02, .02, -.04, .4, 2.6, .16], breach: () => [.02, .05, 0, .4, 3.2, .14],
    blast: () => [.03, .06, -.09, .8, 4.4, .08], burst: () => [0, .10, -.28, 0, 2.9, .12], charge: () => [0, -.04, .12, 0, 3, .08], shot: () => [-.004, .008, -.02 - .02 * doc.combat.slug, .14 + .1 * doc.combat.slug, 8, .03] }
  const jolt = events => { for (const e of events) { const far = e.x === undefined || e.type === 'wounded' ? 1 : Math.max(0, 1 - Math.hypot(e.x - play.state.x, e.z - play.state.z) / 14), k = feels[e.type]?.(e); if (k && far) mount.impact(k[0] * far, k[1] * far, k[2] * far, k[3] * far * (Math.sin(clock * 9) < 0 ? -1 : 1), k[4], k[5])
    if (e.type === 'landed') felt.landed = Math.max(felt.landed, e.heavy ? 1.4 : 1); if (e.type === 'shot') felt.shot = 1 + .5 * doc.combat.slug; if (e.type === 'boot') felt.boot = Math.min(1.4, .5 + .6 * (e.n ?? .8)); if (e.type === 'wounded') felt.wounded = e
    // The view tightens on a small blow, and springs back as a great one lets go.
    if (e.type === 'impact') { impact.hit(e); if (e.size === 'small') punch = Math.max(punch, .5) } if (e.type === 'release') punch = e.size === 'medium' ? -.5 : -1.3 } }
  // While a great blow is held the camera stands still too. Whatever the hand on it
  // asked for meanwhile is paid back smoothly as the fight goes on.
  const grip = { az: 0, el: 0, x: 0, y: 0 }
  function steadyHand(real) {
    if (play.state.staged) { grip.x = T.MathUtils.clamp(grip.x + view.azimuth - grip.az, -35, 35); grip.y = T.MathUtils.clamp(grip.y + view.elevation - grip.el, -12, 12); view.azimuth = grip.az; view.elevation = grip.el; return }
    if (!grip.x && !grip.y) return; const k = Math.abs(grip.x) + Math.abs(grip.y) < .05 ? 1 : 1 - Math.exp(-real * 9); view.azimuth += grip.x * k; view.elevation = Math.min(38, Math.max(-20, view.elevation + grip.y * k)); grip.x -= grip.x * k; grip.y -= grip.y * k
  }
  let punch = 0, stood = -1
  // In play the legs turn over at the speed the body is really going.
  const roaming = () => view.clip === 'walk' || view.clip === 'run', geared = () => view.subject === 'play' && play.state.gait ? { ...doc, gait: { ...doc.gait, ...play.state.gait } } : doc
  let line = []
  // The pose on screen, and what happened to the suit since it was solved.
  let shown = null; const flow = createFlow(code), stride = createStride(), felt = { landed: 0, shot: 0, boot: 0, wounded: null }
  // Where the blade was actually drawn, so its trail leaves the edge on screen
  // and not the edge of a clip the body has not caught up with.
  const drawn = createEdge()
  // The shipped game's cast and maps load on first use.
  let library, gameMap
  const outside = subject => ['world', 'combat', 'play'].includes(subject), fine = subject => outside(subject) ? detail.field : detail.hero
  const cast = (next, subject = view.subject) => foundry.prepare([...worldCastings(), ...(horde ? [] : foeCastings()), ...(game ? [] : castings(next, detail.hero)), ...castings(next, detail.field), ...(subject === 'roster' ? Object.keys(next.classes).filter(n => n !== next.class).flatMap(n => castings(resolve(next, n), detail.line)) : [])])
  // The old design stays on screen until every new part has been cast.
  let newest = 0, settling = Promise.resolve()
  function rebuild(next) { const mine = ++newest; return settling = cast(next).then(() => { if (mine === newest) { assemble(next); foundry.trim([...worldCastings(), ...castings(next, detail.hero), ...castings(next, detail.field)]); if (warmed) return warm() } }) }
  async function prepare({ subject = view.subject, who = view.who, map = view.map } = {}) {
    await settling; if (subject === 'roster') await cast(doc, subject)
    if (subject !== 'cast' && subject !== 'map') return
    library ??= createLibrary(code); const lib = await library; if (!library.ready) { library.ready = lib; scene.add(lib.root) }
    if (subject === 'map') { const next = await lib.map(map); if (!gameMap) scene.add(next.root); gameMap = next }
  }
  const inCast = () => view.subject === 'cast'
  const duration = () => view.subject === 'foes' ? 2.4 : inCast() ? library.ready.clips(view.who)[view.clip] : sample(roaming() ? geared() : doc, view.clip, 0).duration
  // A second, invisible rig answers "where was the tip at time t".
  let cache = new Map()
  function sampleAt(t) {
    const own = roaming() ? geared() : doc, id = view.clip + Math.round(t * 2000) + (own === doc ? '' : own.gait.stride.toFixed(3) + own.gait.cadence.toFixed(3)); if (cache.has(id)) return cache.get(id)
    const p = sample(own, view.clip, t); ghost.pose(p); ghost.root.position.z = p.rootZ * scale(); ghost.root.updateMatrixWorld(true)
    const w = o => o.getWorldPosition(new V()), out = { pose: p, muzzle: w(ghost.muzzle), tip: w(ghost.tip), hilt: w(ghost.joints.blade), aim: ghost.joints.gun.getWorldQuaternion(new T.Quaternion()), footL: w(ghost.joints.footL), footR: w(ghost.joints.footR), chimney: ghost.joints.bell.localToWorld(new V(.16, .70, .08)), head: w(ghost.joints.head) }
    out.boot = (out.footL.y <= out.footR.y ? out.footL : out.footR).clone()
    if (roaming()) out.boot = (p.phase < .5 ? out.footL : out.footR).clone()
    if (cache.size > 900) cache.clear(); cache.set(id, out); return out
  }
  const scale = () => doc.body.height / 2.34
  const swing = () => doc.blade.windup + doc.blade.strike + doc.blade.recover
  function strikes() {
    const t = contactTime(doc), m = moments(doc), list = { slash: [t], return: [contactTime(doc, 'return')], combo: [t, t + swing()], cleave: [m.cleave], whirl: [(m.whirl[0] + m.whirl[1]) / 2], rend: m.rend, crush: m.crush, reap: m.reap, skewer: m.skewer }[view.clip] ?? []
    return list.map(time => ({ time, at: sampleAt(time).tip.clone() }))
  }
  let landKey = ''; const retired = []
  function assemble(next) {
    const swapped = next.class !== doc.class; doc = next; if (swapped) { play.reset(); shown = null; view.focus = ''; selection = null; view.time = Math.min(view.time, duration()) }
    cache = new Map()
    // The old parts keep their shaders alive until the new ones have been drawn.
    const land = JSON.stringify([doc.world, doc.palette.ember]), sameLand = world && land === landKey; landKey = land
    for (const o of [warden, ghost, sameLand ? null : world, fx, ...line.map(x => x.rig)]) if (o) { o.root.removeFromParent(); retired.push(o) }
    warden = createWarden(doc, foundry, worn = fine(view.subject)); ghost = createWarden(doc); if (!sameLand) {
      world = front ? outdoor.createWilds(doc, foundry, front) : createWorld(doc, foundry)
      if (front) {
        if (!shade) {
          shade = new T.DataTexture(survey(surveyCode, map, world.lighting.dir), surveySize, surveySize, T.RedFormat)
          shade.magFilter = shade.minFilter = T.LinearFilter
          shade.needsUpdate = true
        }
        world.setShade(shade)
      }
    }
    fx = createVfx(doc)
    carrier.add(warden.root, fx.root); scene.add(world.root); if (cinders?.ember !== doc.palette.ember) { if (cinders) { cinders.root.removeFromParent(); retired.push(cinders) } cinders = createCinders(doc.palette.ember, code, map); scene.add(cinders.root); lens.soft = cinders.smoke
    if (armfx) { armfx.root.removeFromParent(); retired.push(armfx) } armfx = createArmFx({ doc, code, map: { field: map.field, hall: map.hall, get stones() { return play.state.arena.stones }, get walls() { return play.state.arena.walls } } }); armfx.dress(warden); scene.add(armfx.root) }
    // The roster stands every class side by side at true scale.
    line = []; if (view.subject === 'roster') buildLine()
    if (skeleton) scene.remove(skeleton); skeleton = new T.Group(); skeleton.renderOrder = 10; scene.add(skeleton)
    // The enemy looks the same whoever fights it, so it is sewn once.
    if (!horde) { horde = createHorde(code, foundry, { half: map.hall[0], stones: map.stones, walls: map.walls }); scene.add(horde.root); horde.bare(); if (lens) lens.relic = horde.relic }
    const l = doc.light, dir = (az, el) => new V(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad))
    key.color.set(l.key); key.intensity = l.keyPower; sunward.copy(dir(l.azimuth, l.elevation)); fill.color.set(l.fill); fill.intensity = l.fillPower * 1.6
    rim.color.set(l.rim); rim.intensity = l.rimPower; rim.position.copy(dir(l.azimuth + 165, 28)).multiplyScalar(20); renderer.toneMappingExposure = l.exposure
    if (front) {
      const sky = world.lighting
      key.color.set(sky.key)
      key.intensity = sky.keyPower
      sunward.copy(sky.dir)
      fill.color.set(sky.fill)
      fill.groundColor.set(sky.ground)
      fill.intensity = sky.fillPower
      rim.color.set(sky.rim)
      rim.intensity = sky.rimPower
      rim.position.set(-sunward.x, .48, -sunward.z).normalize().multiplyScalar(20)
    }
    applyOverlay(); setSubject()
  }
  function buildLine() {
    const names = Object.keys(doc.classes)
    line = names.map((name, i) => { const own = name === doc.class, d = own ? doc : resolve(doc, name), rig = own ? null : createWarden(d, foundry, detail.line); return { doc: d, rig, x: (i - names.indexOf(doc.class)) * -2.5 } }).filter(o => o.rig)
    for (const o of line) { o.rig.root.position.x = o.x; scene.add(o.rig.root) }
  }
  const overlays = { clay: new T.MeshStandardMaterial({ color: 0x9a958f, roughness: .9, side: T.DoubleSide }), normals: new T.MeshNormalMaterial({ side: T.DoubleSide }), wireframe: new T.MeshBasicMaterial({ color: 0xffb27a, wireframe: true }) }
  function applyOverlay() { for (const rig of [warden, ...line.map(x => x.rig)]) rig.root.traverse(o => { if (!o.isMesh) return; o.userData.own ??= o.material; o.material = overlays[view.overlay] ?? o.userData.own }); skeleton.visible = view.overlay === 'skeleton' }
  let staged = ''
  const inWorld = () => ['world', 'combat', 'play'].includes(view.subject)
  function setSubject() {
    if (fine(view.subject) !== worn) { warden.root.removeFromParent(); warden.dispose(); warden = createWarden(doc, foundry, worn = fine(view.subject)); carrier.add(warden.root); applyOverlay() }
    const s = view.subject, old = s === 'cast' || s === 'map'; carrier.visible = !old; if (library?.ready) library.ready.root.visible = s === 'cast'; if (gameMap) gameMap.root.visible = s === 'map'
    if (s === 'roster' && !line.length) { buildLine(); applyOverlay() } for (const o of line) o.rig.root.visible = s === 'roster'; const rows = s === 'foes' && view.foe === 'all'; carrier.visible &&= s !== 'foes'; plinth.scale.set(s === 'roster' ? 3.9 : rows ? 6.4 : 1, 1, s === 'roster' ? 1.15 : rows ? 1.4 : 1); plinth.position.x = s === 'roster' ? line.reduce((a, o) => a + o.x, 0) / (line.length + 1) : 0; world.root.visible = inWorld(); plinth.visible = !inWorld(); if (s !== staged) { staged = s; horde.kin.clear(); replayed.id = ''; frame = null; for (const f of play.state.foes) f.fresh = !f.out } horde.root.visible = ['play', 'combat', 'foes'].includes(s); cinders.root.visible = s === 'play'; eyeSet = false; if (inWorld() !== outdoors) { outdoors = inWorld(); speed.reset(); resize(width, height) } if (s !== 'play') { carrier.position.set(0, 0, 0); carrier.rotation.y = 0; shown = null }
    const wide = s === 'map' ? 32 : 11; if (key.shadow.camera.right !== wide) { Object.assign(key.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, far: s === 'map' ? 110 : 60 }); key.shadow.camera.updateProjectionMatrix() }
    scene.environmentIntensity = inWorld() ? (world.lighting?.env ?? .55) : 1.15; scene.fog = null; scene.environment = inWorld() ? skylight() : room.light; scene.background = inWorld() ? null : backdrop; if (s === 'map' && gameMap) { scene.background = new T.Color(gameMap.theme.fog); scene.fog = new T.FogExp2(gameMap.theme.fog, .0107) }
    plinth.visible &&= s !== 'map'
    for (const [name, o] of Object.entries(warden.joints)) if (!['blade', 'gun', 'barrels'].includes(name)) o.traverse(x => { if (x.isMesh) x.visible = s !== 'blade' && s !== 'gun' })
    warden.joints.blade.visible = s !== 'gun'; warden.joints.gun.visible = s !== 'blade'; fx.root.visible = s !== 'blade' && s !== 'gun'
  }
  const look = new V(), bounds = new T.Box3()
  function focusPoint() {
    if (view.subject === 'map') return look.set(0, 2, 0)
    if (inCast()) { const r = library.ready.pose(view.who, view.clip, view.time).root; return look.set(0, .92 * r.scale.x, r.position.z) }
    const f = view.focus && (warden.joints[view.focus] ?? warden.root.getObjectByName(view.focus) ?? world.root.getObjectByName(view.focus))
    if (f) return bounds.setFromObject(f).getCenter(look)
    if (view.subject === 'blade' || view.subject === 'gun') return bounds.setFromObject(warden.joints[view.subject]).getCenter(look)
    if (view.subject === 'roster') return look.set(line.reduce((a, o) => a + o.x, 0) / (line.length + 1), 1.25, 0)
    if (view.subject === 'foes') return look.set(0, view.foe === 'prior' ? 1.5 : 1.1, 0)
    if (view.subject === 'world') return look.set(0, 4.6, -4)
    if (view.subject === 'play') return look.set(play.state.x, doc.body.height * .78, play.state.z)
    return look.set(0, doc.body.height * .51, view.subject === 'combat' ? warden.root.position.z - .7 : warden.root.position.z)
  }
  function draw() {
    if (inCast() || view.subject === 'map') return drawGame()
    if (view.subject === 'play' && view.playing && frame?.still && lens.held) return lens.hold(frame)
    if (view.subject === 'foes') { parade(); horde.light(height / (2 * Math.tan(camera.fov * rad / 2)), [], []); return aimCamera() }
    const now = sampleAt(view.time), playing = view.subject === 'play'
    let p = now.pose
    if (playing) { if (shown?.clip === view.clip && shown.time === view.time) p = shown.pose; carrier.position.set(play.state.x, 0, play.state.z); carrier.rotation.y = play.state.yaw }
    warden.pose(p)
    if (view.subject === 'roster') for (const o of line) { const { duration: d } = sample(o.doc, view.clip, 0), q = sample(o.doc, view.clip, view.time % d); o.rig.pose(q); if (!roaming()) o.rig.root.position.z = q.rootZ * o.doc.body.height / 2.34 }
    // In the studio a walk stays on its plinth; in the world it covers ground.
    const travel = p.rootZ * scale(), shift = playing ? carried.includes(view.clip) ? -travel : 0 : !inWorld() && roaming() ? -travel : 0
    warden.root.position.z = travel + shift; warden.root.updateMatrixWorld(true); fx.root.position.z = shift
    const hits = view.subject === 'combat' ? strikes() : [], px = height / (2 * Math.tan(camera.fov * rad / 2))
    if (view.subject === 'combat') spar(hits)
    if (horde.root.visible) horde.light(px, playing ? play.state.bolts ?? [] : [], playing ? play.state.cues ?? [] : [])
    world.update(clock, play.state.arena, view.subject === 'play' ? play.state.tale : null); if (inWorld()) key.intensity = (world.lighting?.keyPower ?? doc.light.keyPower) * (.55 + .45 * world.mood.sun)
    fx.update({ pose: playing ? { ...p, flash: 0 } : p, time: view.time, clock, sampleAt, edgeAt: playing ? drawn.reader(fx.root, sampleAt) : sampleAt, strikes: hits, bursts: playing ? play.state.blasts.map(b => { const at = carrier.worldToLocal(new V(b.x, 0, b.z)); return { x: at.x, z: at.z - shift, age: b.age, radius: b.radius } }) : !doc.combat.splash ? [] : view.subject === 'combat' && view.clip === 'fire' && view.time > .32 ? [{ x: -.45, z: -2.9, age: view.time - .32 }] : [], px })
    if (view.overlay === 'skeleton') {
      skeleton.clear(); const j = warden.joints, at = n => j[n].getWorldPosition(new V())
      for (const [a, b] of [['pelvis', 'spine'], ['spine', 'head'], ['upperL', 'lowerL'], ['lowerL', 'handL'], ['upperR', 'lowerR'], ['lowerR', 'handR'], ['thighL', 'shinL'], ['shinL', 'footL'], ['thighR', 'shinR'], ['shinR', 'footR']]) skeleton.add(new T.Line(new T.BufferGeometry().setFromPoints([at(a), at(b)]), new T.LineBasicMaterial({ color: 0x69ffd0, depthTest: false, transparent: true })))
    }
    seals.update(playing ? play.state : null, view.calm)
    drops.update(playing ? play.state : null, view.calm)
    armfx.root.visible = playing
    if (playing) { armfx.hear(heard); const { clink } = armfx.update(moved, { warden, p: play.state, arms: play.state.arms, clock, px, foes: play.state.foes, calm: view.calm }); if (clink > 1 && view.playing) onEvents?.([{ type: 'clink', power: clink }], doc); cinders.hear(heard, carrier.position); cinders.update(moved, clock, px, { rings: play.state.rings ?? [], goal: front || play.state.journey?.seals.length ? null : play.state.goal ?? null, bolts: play.state.bolts, boss: play.state.boss, calm: view.calm }); heard.length = 0; moved = 0 } else burn(lastStep, 0, 0)
    aimCamera()
  }
  // The dead tumble, so a scrubbed moment is played up to from the start.
  const replayed = { id: '', t: 0, foes: [] }
  function replay(id, t, cast, pose) {
    if (id !== replayed.id || t < replayed.t - 1e-4 || t > replayed.t + .3) { horde.kin.clear(); Object.assign(replayed, { id, t: -.4, foes: cast() }) }
    while (replayed.t < t - 1e-4) { const h = Math.min(1 / 60, t - replayed.t), was = replayed.t; replayed.t += h; replayed.foes.forEach((f, i) => pose(f, i, replayed.t, was)); horde.step(h, replayed.foes) }
  }
  const recruit = (kind, x, z, yaw, seed) => ({ kind, x, z, yaw, seed, out: false, act: 'roam', u: 0, fwd: 0, side: 0, heat: .4, fresh: true, blow: [0, 0, 0], fell: null })
  const deaths = { slash: [.55, .8, .2], return: [-.55, .8, .2], combo: [.5, .84, .2], cleave: [.98, .1, .16], whirl: [.08, .99, .1], rend: [.6, .78, .2], crush: [.98, .1, .16], reap: [.05, .99, .1], skewer: [.92, .36, .1] }
  function spar(hits) {
    const at = [[-.45, -2.9], [.45, -3.0], [1.5, -2.5]], fist = doc.kit.weapon === 'fist', near = executions.includes(view.clip), rounds = Math.ceil(3 / doc.combat.slug)
    replay([doc.class, view.clip].join(), view.time, () => at.map(([x, z], i) => recruit('pilgrim', x, near && !i ? -1.9 : z, Math.atan2(-x, -z), i + 1)), (f, i, t, was) => {
      if (f.out) return; const far = Math.hypot(f.x, f.z), cut = hits.at(-1)?.time, cone = near ? !i : view.clip === 'whirl' || view.clip === 'cleave' || -f.z / far > weapons[doc.kit.weapon].cone
      // Shots drop the pilgrim in the line of fire, and a blast its neighbours.
      const shot = view.clip === 'fire' && rounds <= shotsPerBurst(doc) && Math.hypot(f.x - at[0][0], f.z - at[0][1]) <= doc.combat.splash ? .28 + (rounds - 1) / doc.gun.rate + .04 : 99, when = cut !== undefined && cone ? cut + i * .03 : view.clip === 'burst' ? .45 : view.clip === 'charge' && i < 2 ? .16 : shot
      Object.assign(f, near && !i ? { act: 'gripped', u: Math.max(0, Math.min(1, t / when)) } : { act: 'claw', u: Math.max(0, Math.min(.8, t / Math.min(1.2, when) * .8)) })
      if (was < when && t >= when) { f.out = true; const away = [f.x / far * 3, 1.8, f.z / far * 3]; f.fell = cut !== undefined ? fist ? { fate: 'burst', blow: away } : { fate: 'part', blow: away, plane: [...deaths[view.clip], 1.25] } : { fate: view.clip === 'burst' || doc.combat.splash ? 'burst' : 'fall', blow: away } }
    })
  }
  function parade() {
    const list = view.foe === 'all' ? builds : [view.foe], dies = fates.indexOf(view.act)
    replay([view.foe, view.act].join(), view.time, () => list.map((kind, i) => recruit(kind, (i - (list.length - 1) / 2) * 2.4, 0, Math.PI, i + 1)), (f, i, t, was) => {
      if (f.out) return; if (dies < 1) return Object.assign(f, { act: view.act, u: view.act === 'roam' ? 0 : Math.max(0, t) / 1.2, heat: .4 + .5 * Math.max(0, 1 - Math.abs(t - 1.2) * 2) })
      if (was < .3 && t >= .3) { f.out = true; f.fell = { fate: view.act, blow: [1.6, 1.8, 2.4], plane: [.35, .9, .2, 1.2] } }
    })
  }
  const carried = ['walk', 'run', 'slash', 'return', 'cleave', 'whirl', 'rend', 'crush', 'reap', 'skewer'], bound = (x, k) => Math.max(-k, Math.min(k, x))
  // The weight between clips. Solved once a frame of play, even one never drawn.
  function carry(dt) {
    const s = play.state, g = geared(), fire = view.clip === 'fire', b = s.beats ?? {}, foe = s.victim ?? s.mark, kind = foe && kinds[foe.kind]; let p = sampleAt(view.time).pose
    // Legs follow the travel, whatever the arms are doing.
    if (['walk', 'run', 'fire'].includes(view.clip) && s.speed > .4) p = stride(p, { walk: (c, u) => sample(g, c, u / g.gait.cadence), clip: fire ? firing(s.speed) : view.clip, girth: doc.body.bulk - 1, phase: s.phase, aside: s.course - s.yaw, share: fire ? Math.min(1, s.speed / 1.6) : 1 })
    p = attackPose(p, s, g, sample)
    const land = { slash: contactTime(doc), return: contactTime(doc), cleave: b.cleave, whirl: b.whirl?.[0], rend: b.rend?.[0], crush: b.crush?.[0], reap: b.reap?.[0], skewer: b.skewer?.[0] }[view.clip] ?? 0
    p = flow.blend(p, { clip: view.clip, time: view.time, dt, x: s.x, z: s.z, yaw: s.yaw, scale: scale(), doc, ...felt, land, foe: foe && !foe.out ? { x: foe.x, y: 1.05 * (kind?.tall ?? 1), z: foe.z, room: kind?.body ?? .4 } : null })
    p = victoryPose(p, s, doc, warden.joints.blade)
    if (s.arms) p.spin = s.arms.turn // The arms lane's barrels turn at the speed the rules say.
    ghost.pose(p); ghost.root.position.z = 0; ghost.root.updateMatrixWorld(true); drawn.add(view.clip, view.time, ghost.tip, ghost.joints.blade, p.trail, s)
    shown = { clip: view.clip, time: view.time, pose: p }; Object.assign(felt, { landed: 0, shot: 0, boot: 0, wounded: null })
  }
  // When the fighting stops the view turns, unasked, to what has just changed: a
  // lamp catching, the great door, the way on. A hand on the camera or a step
  // taken calls it off, and it never moves in a fight.
  const glance = { at: null, was: 0, off: true }
  function attend(p, real) {
    const at = view.calm || p.over ? null : p.tale.look; if (at !== glance.at) Object.assign(glance, { at, was: view.azimuth, off: !at })
    if (glance.off) return; if (Math.abs(view.azimuth - glance.was) > .05 || p.tale.phase !== 'rest' && p.speed > 1.2) { glance.off = true; return }
    const d = 180 - Math.atan2(p.x - at[0], p.z - at[1]) / rad - view.azimuth, turn = d - 360 * Math.round(d / 360)
    view.azimuth += T.MathUtils.clamp(turn * (1 - Math.exp(-real * 3)), -150 * real, 150 * real); glance.was = view.azimuth
  }
  // One rendered frame of a fight, after the rules have moved.
  // own: how much of it was the suit's own time, over every step since.
  let knelt = 0; const SALUTE = -138, SLAB = 112
  // turned: how far the world moved on in it.
  function follow(real, own = play.state.own, turned = real * (play.state.slow ?? 1)) {
    const p = play.state, h = p.staged && !turned ? 0 : p.over ? real * .5 : p.offer ? real * .35 : turned; clock += h; moved += h; impact.calm = view.calm; frame = impact.step(real)
    // A blow is being held: nothing moves, not even the fires.
    if (!h) { dazzle = 1; glare.value = view.calm ? .16 : .28; return }
    // The rules stop at the end of a run, but the last blow plays out.
    if (p.over) { ended += real; for (const f of p.foes) f.fwd = f.side = 0 }
    // The thrown fetch up against whatever stands now.
    if (p.arena.turn !== stood) { stood = p.arena.turn; horde.kin.lay(p.arena.stones, p.arena.walls) }
    horde.step(Math.min(.05, h), p.foes); if (frame?.blaze) horde.bare(frame.at); horde.press(Math.min(.05, h), p.tale.phase === 'fight' && !p.over); dazzle = frame?.amount ? 1 : Math.max(executions.includes(p.clip) ? .5 : 0, dazzle - real * 1.5)
    // An inked picture is a flash of its own, so the lights around it come back slowly instead of making a second one.
    glare.value = view.calm ? .16 : 1 - .72 * dazzle; punch = punch > 0 ? Math.max(0, punch - real * 5) : Math.min(0, punch + real * 4)
    attend(p, real)
    // Once the Warden kneels the view draws back to the right, far enough for the
    // sun to come clear of the gate house, with the altar and the lamps below it.
    // First it goes round to the weapon side, where what this class does when it
    // has won can be seen. Calm mode leaves that out.
    knelt = p.clip === 'kneel' ? knelt + real : 0
    // Before that, as the slab moves and the first light climbs out, from the side.
    if (p.tale.phase === 'dawn' && !knelt && !view.calm) { const k = 1 - Math.exp(-real * 1.5); view.azimuth += T.MathUtils.clamp(degrees(SLAB - view.azimuth) * k, -80 * real, 80 * real); view.elevation += (17 - view.elevation) * k; view.distance += (6.2 - view.distance) * k }
    if (knelt) {
      const show = !view.calm && knelt < 4.2, k = 1 - Math.exp(-real * (show ? 2.1 : 1.25)), to = 180 - Math.asin(T.MathUtils.clamp((2.1 - p.x) / 6.6, -.2, .6)) / rad + (show ? SALUTE : 0)
      const way = Math.atan2(Math.sin((to - view.azimuth) * rad), Math.cos((to - view.azimuth) * rad)) / rad * k; view.azimuth += T.MathUtils.clamp(way, -95 * real, 95 * real); view.elevation += ((show ? 3 : -1) - view.elevation) * k; view.distance += ((show ? 5.6 : 6.6) - view.distance) * k
    }
    view.clip = p.clip; view.time = Math.min(p.time + (p.over && ['death', 'kneel'].includes(p.clip) && p.time < duration() ? ended : 0), duration())
    carry(p.over ? real : own)
  }
  function drawGame() {
    if (view.subject === 'map') { if (!gameMap) return; gameMap.update(clock) }
    aimCamera()
    if (inCast()) plinth.position.z = library.ready.pose(view.who, view.clip, view.time).root.position.z
  }
  // Metres from a point to the first stone along a unit direction, or `far`.
  const clearance = (from, way, far) => world.reach(from, way, far, view.subject !== 'play')
  // What the camera does about the fight: close and low for an execution, wide
  // for a boss or a crowd. A hand on the camera calls the swing off.
  const shot = { aside: 0, seat: null, prey: null, rise: 0, dawn: 0, gun: 0, near: 1, close: 0, wide: 0, turn: 0, turned: 0, lift: 0, hidden: [] }, ease = rate => 1 - Math.exp(-lastStep * rate)
  // How far to one side of the suit a body shows on the glass, in radians, seen
  // with the view turned by `turn` degrees; and whether it is the further of the two.
  function apart(p, f, turn, side, dist) {
    const a = (view.azimuth + turn) * rad, sn = Math.sin(a), cs = Math.cos(a), x = sn * dist - cs * side, z = -cs * dist - sn * side, gx = f.x - p.x - x, gz = f.z - p.z - z
    return { off: Math.abs(Math.atan2(gx * -z + gz * x, gx * -x + gz * -z)), behind: Math.hypot(gx, gz) > Math.hypot(x, z) - .1 }
  }
  // The smallest turn of the view that brings every body in the list out from
  // behind the suit, starting from the one already chosen so it never dithers.
  function clearer(p, list, { room, limit, step, side }) {
    const dist = view.distance * Math.cos(view.elevation * rad) * shot.near, wide = Math.atan(room * scale() / dist), good = turn => list.every(f => { const { off, behind } = apart(p, f, turn, side, dist); return off > wide || !behind })
    const sign = shot.turned < 0 ? -1 : 1, all = [shot.turned, 0]; for (let t = step; t <= limit; t += step) all.push(t * sign, -t * sign)
    return all.find(t => Math.abs(t) <= limit && good(t)) ?? null
  }
  // An execution is watched from one seat, picked as it starts and kept: side on
  // to the two of them, with clear air all the way back, and the shorter way round
  // where there is a choice. In the tightest corners it looks down from higher.
  const degrees = a => a - 360 * Math.round(a / 360)
  function sit(p, f) {
    const axis = Math.atan2(f.x - p.x, p.z - f.z) / rad, x = (p.x + f.x) / 2, z = (p.z + f.z) / 2, now = view.azimuth + shot.turn; let best = null, most = -1e9
    for (const side of [1, -1]) for (const off of [98, 82, 114, 66, 130, 148]) {
      const az = axis + side * off, a = az * rad, depth = clearance(new V(x, 1.6, z), new V(Math.sin(a), .10, -Math.cos(a)).normalize(), 6.5), worth = (depth < 4.4 ? depth * 4 - 26 : 0) + depth * .35 - Math.abs(off - 96) * .035 - Math.abs(degrees(az - now)) * .012
      if (worth > most) { most = worth; best = { az, depth } }
    }
    shot.rise = best.depth < 4.2 ? 30 : 0; return best.az
  }
  function direct(p, c) {
    const killing = executions.includes(p.clip) && !p.over, prey = killing && p.foes.find(f => f.act === 'gripped' && !f.out) || null, near = f => Math.hypot(f.x - p.x, f.z - p.z)
    shot.gun += ((p.clip === 'fire' ? 1 : 0) - shot.gun) * ease(p.clip === 'fire' ? 5 : 2.2); shot.close += ((killing ? 1 : 0) - shot.close) * ease(killing ? 12 : 3.2)
    const alive = p.foes.reduce((n, f) => n + !f.out, 0); shot.wide += ((p.boss && !p.boss.out ? 1 : alive > 9 ? .4 : 0) - shot.wide) * ease(1.6)
    // Who the player has to see: whoever is winding up, else whoever a great blow is falling on.
    const due = killing ? [] : p.foes.filter(f => !f.out && f.move && !f.landed && !f.move.far && !f.move.call && near(f) < 6.5 && f.move.wind * f.pace + (f.move.air ?? 0) - f.t < .95).sort((a, b) => near(a) - near(b)).slice(0, 2)
    // The Prior's great calls are worth standing out of the way of.
    const herald = !killing && p.boss && !p.boss.out && (p.boss.rise > 0 || p.boss.move?.show && !p.boss.landed)
    const watch = due.length ? due : herald ? [p.boss] : !killing && p.clip === 'cleave' && p.mark && !p.mark.out ? [p.mark] : []
    let lift = 0; const flat = { room: 1.12, limit: view.calm ? 12 : 40, step: 5, side: view.shoulder }
    // Side on for an execution, on whichever side is the shorter way round and has room.
    if (killing) { if (prey && prey !== shot.prey) { shot.prey = prey; shot.seat = view.calm ? null : sit(p, prey) } shot.turned = shot.seat === null ? 0 : degrees(shot.seat - view.azimuth) }
    else if (watch.length) { const t = clearer(p, watch, herald && !due.length ? { ...flat, limit: view.calm ? 12 : 75 } : flat) ?? clearer(p, watch.slice(0, 1), flat); if (t === null) lift = 8; else { shot.turned = t; if (t) lift = 4 } }
    else shot.turned = 0
    if (!killing) { shot.prey = shot.seat = null }
    // Whoever is locked on, or next to be struck, is kept clear of the suit's shoulder.
    const beside = !killing && (p.boss && !p.boss.out && near(p.boss) < 7 ? p.boss : p.prey ?? due[0] ?? p.mark); shot.aside += ((beside && !beside.out && near(beside) < 7 ? .45 : 0) - shot.aside) * ease(2.4)
    // Fast, but never a jump: past seven degrees a frame the eye loses the room.
    const most = 420 * lastStep; shot.turn += T.MathUtils.clamp((shot.turned - shot.turn) * ease(killing ? 30 : watch.length ? 8 : 2.4), -most, most)
    // Two great bodies in front of the lens: look over them.
    const a = view.azimuth * rad, wall = p.foes.reduce((n, f) => { if (f.out || !heavy(f)) return n; const dx = f.x - p.x, dz = f.z - p.z, d = dx * Math.sin(a) - dz * Math.cos(a); return n + (d > .8 && d < view.distance + 1 && Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < 1.7) }, 0); if (!killing && wall > 1) lift = 14
    if (!killing && alive && p.tale?.phase === 'fight') lift = Math.max(lift, 3)
    shot.lift += ((view.calm ? lift * .5 : lift) - shot.lift) * ease(3.5)
    // Whatever still cannot be seen is drawn through the suit.
    shot.hidden.length = 0; if (prey && shot.seat === null) shot.hidden.push({ i: prey.i, k: .5, red: false })
    for (const f of due) { const cue = p.cues.find(q => q.i === f.i); shot.hidden.push({ i: f.i, k: cue ? .6 + .6 * cue.k : .28, red: !!f.move.red }) }
    // An execution frames both of them.
    if (prey) Object.assign(shot, { px: (prey.x - p.x) * .45, pz: (prey.z - p.z) * .45 })
    c.x += (shot.px ?? 0) * shot.close; c.z += (shot.pz ?? 0) * shot.close; c.y -= doc.body.height * .16 * shot.close
    // As the last lamp catches, the picture is of the slab as much as the suit.
    shot.dawn += ((p.tale?.phase === 'dawn' && !knelt && !view.calm ? 1 : 0) - shot.dawn) * ease(1.4); c.z -= 1.7 * shot.dawn; c.y -= .45 * shot.dawn
  }
  // Each stage has its own film: moonlight at the great door, candles in the choir,
  // ash for the ringers. When the Prior puts lamps out the colour goes with them,
  // and red is the last to leave. It turns over a few seconds, on the walk there.
  let ticks = 0; const tone = { cast: [1, 1, 1], pale: 0 }, films = [[1, 1, 1], [1, 1, 1, 0], [.95, 1.02, 1.0, .04], [.92, .985, 1.09, .06], [1.065, 1.0, .89, 0], [1.0, .985, .96, .30], [1.05, .985, .93, 0], [.985, .985, 1.02, .10]]
  function tint(dt) {
    const p = play.state, on = view.subject === 'play', f = !on || p.tale?.phase === 'dawn' || p.over === 'won' ? films[1] : films[p.tale?.phase === 'walk' ? Math.min(7, p.stage + 1) : p.stage] ?? films[1], out = on && p.stage === 7 && p.tale?.phase !== 'dawn' ? p.tale?.snuffed?.length ?? 0 : 0, k = eyeSet ? 1 - Math.exp(-dt * .6) : 1
    for (let i = 0; i < 3; i++) tone.cast[i] += (f[i] - tone.cast[i]) * k; tone.pale += (Math.min(.62, f[3] + .10 * out) - tone.pale) * k
  }
  function aimCamera() {
    if (!inCast()) plinth.position.z = 0
    const c = focusPoint(), playing = view.subject === 'play', p = play.state; if (playing) direct(p, c)
    // The shot swings and drops round the player's own view, which it never changes.
    const az = (view.azimuth - (playing ? -shot.turn : 0)) * rad, el = (view.elevation + (playing ? ((shot.rise || 7) - view.elevation) * .9 * shot.close + shot.lift * (1 - shot.close) : 0)) * rad
    // Aiming brings the camera in over the shoulder.
    const distance = view.distance * (playing ? (1 - .36 * p.aiming * (1 - shot.close)) * (1 + .30 * shot.wide * (1 - shot.close)) : 1) * (1 - shot.close) + (playing ? 5.1 * shot.close : 0)
    camera.position.set(c.x + Math.sin(az) * Math.cos(el) * distance, Math.max(.12, c.y + Math.sin(el) * distance), c.z - Math.cos(az) * Math.cos(el) * distance)
    const snap = !eyeSet
    // In play the camera rides behind the right shoulder (view.shoulder metres across), and takes the blows.
    if (playing) { const side = (view.shoulder + Math.sign(view.shoulder) * shot.aside) * (1 - .92 * shot.close) * (1 + .45 * shot.gun), lift = side > 0 ? .85 - .75 * shot.close + .25 * shot.wide + .30 * shot.gun : 0; c.x -= Math.cos(az) * side; c.z -= Math.sin(az) * side; c.y += lift; camera.position.x -= Math.cos(az) * side; camera.position.z -= Math.sin(az) * side; camera.position.y += lift
      if (!eyeSet) { eye.copy(c); eyeSet = true } const lag = new V().subVectors(eye.lerp(c, 1 - Math.exp(-lastStep * 11)), c); c.add(lag); camera.position.add(lag) }
    // The camera stays out of the stone and keeps the fighter in the picture; see
    // design/lookout.js. Combat also keeps the ground either side in view.
    let gaze = c, tight = 0, posts
    if (playing) { const s = world.seat({ body: [p.x, p.z], pivot: [c.x, c.y, c.z], eye: [camera.position.x, camera.position.y, camera.position.z], dt: lastStep, snap }); c.set(...s.pivot); camera.position.set(...s.eye); gaze = new V(...s.look); tight = s.tight; posts = s.posts }
    else if (inWorld()) {
      const back = new V().subVectors(camera.position, c); let near = 1
      for (const side of view.subject === 'combat' ? [0, -2.4, -1.2, 1.2, 2.4] : [0]) {
        const from = new V(c.x + Math.cos(az) * side, c.y, c.z + Math.sin(az) * side), way = new V().subVectors(camera.position, from), far = way.length()
        const open = clearance(from, way.normalize(), far); if (open < far) near = Math.min(near, open / far)
      }
      if (near < 1) camera.position.copy(c).addScaledVector(back, near)
    }
    // Open up the lift and skyline for Black Keel without moving the reticle.
    const wider = playing && p.field?.blockade && !view.calm ? 11 * (1 - p.aiming) * (1 - shot.close) : 0
    camera.fov += ((playing ? p.clip === 'charge' ? Math.max(62, 54 + wider) : 54 + wider + Math.max(0, p.speed - doc.gait.run) * 3 - 12 * p.aiming * (1 - shot.close) - (shot.rise ? 0 : 5) * shot.close + 16 * tight - (view.calm ? 0 : 5 * punch) : 34) - camera.fov) * (playing && !snap ? 1 - Math.exp(-lastStep * 9) : 1); camera.aspect = width / height; camera.updateProjectionMatrix(); camera.lookAt(gaze)
    if (playing) {
      const k = mount.step({ sprint: Math.min(1, Math.max(0, p.speed / doc.gait.run - 1) * 3), dash: p.clip === 'charge' ? Math.min(1, p.time / .3) : 0, vx: p.vx, vz: p.vz, crouch: 0, slide: 0 }, { aim: false, side: 1, yaw: input.aim }, lastStep, view.calm ? 0 : 1)
      camera.translateX(k[0] - still[0]); camera.translateY(k[1] - still[1]); camera.translateZ(k[3] - still[3]); camera.rotateZ(k[4] * rad)
    }
    ticks++; jog.value.set(ticks & 3, ticks >> 2 & 3); tint(lastStep)
    camera.updateMatrixWorld(); if (inWorld()) world.part(camera, playing ? spot.set(p.x, doc.body.height * .55, p.z) : null, posts); if (horde.root.visible) { horde.clear(camera, playing ? spot.set(p.x, doc.body.height * .55, p.z) : null); horde.shade(playing ? shot.hidden : [], p.foes) }
    key.target.position.set(c.x, 0, c.z); key.position.copy(key.target.position).addScaledVector(sunward, view.subject === 'map' ? 55 : 26); surfaceClock.value = clock; hall.hallOn.value = inWorld() && !front ? 1 : 0
    if (inWorld()) {
      world.cull(camera, key.target.position)
      if (!front) {
        glow.render(world.hues, world.held)
        glow.tread(playing ? walkers() : [], c.x, c.z)
      }
    }
    lens.render((inWorld() ? .5 : .28) * (view.calm ? .3 : 1), inWorld() ? world.veil : null, playing ? p.hurt * .8 : 0, playing && view.playing ? frame : null, { bodies: playing ? walkers() : [], keyDir: sunward, clock, ...tone, fallen: playing && frame?.size !== 'small' && frame ? play.state.foes.flatMap((f, i) => f.out && f.idle < .8 ? [{ id: 'gone' + i, x: f.x, z: f.z, r: .75, h: 2.2 * kinds[f.kind].tall }] : []) : [] })
    for (const o of retired.splice(0)) o.dispose()
  }
  // The line through the middle of the picture, for the gun to follow. Not while an
  // execution has the camera: that view is not the player's.
  function middle() {
    if (!eyeSet || shot.close > .3) return null
    const p = play.state, o = camera.position, d = camera.getWorldDirection(new V()), from = Math.max(0, (p.x - o.x) * d.x + (1.2 - o.y) * d.y + (p.z - o.z) * d.z), start = new V().copy(o).addScaledVector(d, from), floor = d.y < -1e-3 ? -start.y / d.y : 40
    const far = Math.max(2.5, Math.min(40, floor)); return { x: o.x, y: o.y, z: o.z, dx: d.x, dy: d.y, dz: d.z, from, to: from + Math.max(2.5, inWorld() ? world.reach(start, d, far, true, .02) : far) }
  }
  // How far the suit's own shape can reach before the nearest stone begins, so an
  // impact frame never inks a pillar in as part of it.
  function elbow({ x, z, arena: { stones, walls } }) {
    let d = 1.7; for (const [a, b] of stones) d = Math.min(d, Math.hypot(a - x, b - z) - .95)
    for (const w of walls) d = Math.min(d, toBox(x, z, w))
    return Math.max(1.05, d)
  }
  const walkers = () => [{ id: 'you', x: play.state.x, z: play.state.z, r: .9, h: 2.3, room: elbow(play.state) }, ...play.state.foes.flatMap((f, i) => f.out ? [] : [{ id: i, x: f.x, z: f.z, r: kinds[f.kind].body, h: kinds[f.kind].tall * 1.6 }])]
  // Outdoors has a fixed budget of pixels, whatever the screen. Past that,
  // pace.js makes the picture coarser when frames run late.
  let outdoors = null, warming = false; const speed = createPace()
  // The scene is drawn small and rebuilt from the last few frames into a picture
  // with more than twice the pixels; `fine_` is that picture's ratio, `ideal` the scene's.
  const within = most => Math.min(devicePixelRatio, 2, outdoors ? Math.sqrt(most / (width * height)) : 2), ideal = () => within(1.4e6), fine_ = () => within(3e6) * Math.min(1, speed.share * 1.2)
  function keepPace(dt) { if (!warming && speed.step(dt, view.subject === 'play' && (!view.playing || !!play.state.offer), Math.min(1, Math.sqrt(.5e6 / (width * height)) / ideal()))) resize(width, height) }
  function resize(w, h, ratio) { width = w; height = h; const inner = ratio ? ratio * 1.4 : ideal() * speed.share; ratio ??= fine_(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); lens?.resize(w, h, ratio, inner) }
  // Draw everything once, seen or not, so nothing is built in the middle of a
  // fight. Shaders are built side by side first, then drawn with a few at a time,
  // waiting for the graphics card in between, so the page never stops answering.
  // What the menu shows goes first; the enemies and effects follow behind it.
  let cold = game, warmed = 0, rest = Promise.resolve(); const known = new WeakMap()
  const drawn_ = o => o.isMesh || o.isPoints || o.isLine, within_ = (o, roots) => { for (; o; o = o.parent) if (roots.includes(o)) return true; return false }
  // Shows only the things listed, whatever hides them, until the function it returns is called.
  function reveal(list) {
    const was = [], shy = [], shown = new Set(list); scene.traverse(o => { was.push([o, o.visible, o.frustumCulled, o.count]); o.visible = !drawn_(o) || shown.has(o); o.frustumCulled = false; if (!shown.has(o)) return; if (o.isInstancedMesh) o.count = Math.max(1, o.count)
      const g = o.geometry; if (g.isInstancedBufferGeometry && !g.instanceCount) { shy.push(() => { g.instanceCount = 0 }); g.instanceCount = 1 } if (o.isPoints && !g.drawRange.count) { shy.push(() => g.setDrawRange(0, 0)); g.setDrawRange(0, 1) } })
    return () => { shy.forEach(f => f()); for (const [o, v, f, n] of was) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = n } }
  }
  const rehearse = list => { const hide = reveal(list); try { lens.rehearse() } finally { hide() } }
  const caughtUp = () => { const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return new Promise(ok => { const look = () => { if (sync && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return setTimeout(look, 2); gl.deleteSync(sync); ok() }; setTimeout(look) }) }
  // Each kind of thing is drawn with once, as soon as its shader is built: known
  // remembers which have been. Returns once every build has been asked for.
  function prime(list, mine, told) {
    const built = [], fresh = list.filter(o => { const id = [o.isInstancedMesh, !!o.instanceColor, ...Object.keys(o.geometry.attributes)].join(), had = known.get(o.material) ?? new Set(); if (had.has(id)) return false; known.set(o.material, had.add(id)); return true })
    let left = fresh.length, ring = () => {}; const jobs = Promise.all([lens.glaze(), ...fresh.map(o => lens.compile([o]).then(() => { built.push(o); ring() }))]); jobs.catch(() => {})
    return { async done() {
      for (let n = 2; left && mine === warmed;) {
        if (!built.length) { await Promise.race([jobs, new Promise(r => { ring = r })]); if (!built.length) continue }
        const t = performance.now(), some = built.splice(0, n); left -= some.length; some.forEach(wake); rehearse(some); await caughtUp(); n = performance.now() - t < 14 ? n * 2 : Math.max(1, n >> 1); told?.(1 - left / fresh.length)
      }
      await jobs; if (mine === warmed) list.forEach(wake)
    } }
  }
  // Whatever is not ready sleeps on a layer no camera sees. Hiding it would also
  // put out the lights beside it, and every shader is built for a number of lights.
  const asleep = new Map(), sleep = o => { if (!asleep.has(o)) { asleep.set(o, o.layers.mask); o.layers.mask = 0 } }, wake = o => { if (asleep.has(o)) { o.layers.mask = asleep.get(o); asleep.delete(o) } }
  // Settles once the menu can be drawn. When rest() settles, so can a fight.
  async function warm(told) {
    const mine = ++warmed, first = [], later = []; warming = true; scene.traverse(o => { if (drawn_(o)) (within_(o, [world.root, warden.root]) ? first : later).push(o) }); later.forEach(sleep)
    const front = prime(first, mine, told), behind = prime(later, mine); await front.done(); if (mine !== warmed) return
    cold = false; draw(); await caughtUp()
    rest = (async () => { await behind.done(); if (mine !== warmed) return; rehearse([...first, ...later]); await caughtUp(); if (mine === warmed) { asleep.clear(); warming = false } })()
  }
  function set(args) {
    const num = (k, lo, hi) => { if (args[k] === undefined) return; if (!Number.isFinite(args[k])) throw Error(k + ' needs a number'); view[k] = Math.min(hi, Math.max(lo, args[k])) }
    const pick = (k, list) => { if (args[k] === undefined) return; if (!list.includes(args[k])) throw Error(`${k} must be one of ${list.join(', ')}`); view[k] = args[k] }
    const before = view.subject, was = view.foe
    pick('subject', subjects); pick('who', casting.map(c => c.id)); pick('map', mapNames); pick('foe', lineup); pick('act', shows); pick('clip', castClips)
    if ((inCast() || view.subject === 'map') && !library?.ready) throw Error('Still loading the game library')
    const list = inCast() ? Object.keys(library.ready.clips(view.who)) : clips
    if (!list.includes(view.clip)) { const wanted = view.clip; view.clip = 'idle'; view.time = 0; if (args.clip) throw Error(`There is no ${wanted} clip here. Choose ${list.join(', ')}.`) }
    pick('overlay', ['none', 'skeleton', 'wireframe', 'clay', 'normals'])
    if (args.clip) view.time = 0
    if (view.subject !== before) { view.focus = ''; Object.assign(view, { character: { distance: 6.4, elevation: 6, azimuth: 24 }, roster: { distance: 11.5, elevation: 5, azimuth: 8 }, foes: { distance: 19, elevation: 6, azimuth: 12 }, blade: { distance: 3.2, elevation: 10, azimuth: 60 }, gun: { distance: 2.4, elevation: 14, azimuth: 60 }, world: { distance: 15, elevation: -7, azimuth: 176 }, combat: { distance: 8.5, elevation: 14, azimuth: 118 }, play: { distance: 5.6, elevation: 12, azimuth: 180, shoulder: 1.3 }, cast: { distance: 4.6, elevation: 6, azimuth: 24 }, map: { distance: 36, elevation: 24, azimuth: 160 } }[view.subject]) }
    if (view.subject === 'foes' && args.distance === undefined && args.foe && args.foe !== was) view.distance = args.foe === 'all' ? 19 : args.foe === 'prior' ? 10 : 6
    num('time', 0, duration()); num('speed', .05, 2); num('elevation', -20, 89); num('distance', .4, 80)
    if (args.azimuth !== undefined) { if (!Number.isFinite(args.azimuth)) throw Error('azimuth needs a number'); view.azimuth = args.azimuth }
    if (args.playing !== undefined) view.playing = !!args.playing; else if (args.time !== undefined) view.playing = false
    if (args.focus !== undefined) { if (args.focus && !warden.joints[args.focus] && !warden.root.getObjectByName(args.focus) && !world.root.getObjectByName(args.focus)) throw Error(`No part "${args.focus}". Joints: ${joints.join(', ')}. Use measure_model for part names.`); view.focus = args.focus }
    applyOverlay(); setSubject(); if (!cold) draw(); return state()
  }
  const state = () => ({ class: doc.class, ...view, time: r3(view.time), duration: r3(duration()), selection })
  const ray = new T.Raycaster()
  function inspect({ x, y } = {}) {
    if (x === undefined || y === undefined) { if (!selection) throw Error('Nothing is selected. Pass x and y, or ask the user to click the part.'); return selection }
    draw(); ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), camera)
    const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
    const hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.userData.part && shown(h.object) && h.object.userData.joint !== 'effects')
    if (!hit) return selection = { part: 'background', settings: inWorld() ? ['world.sky', 'world.sun', 'world.fog'] : [], source: 'design/world.js' }
    const { part, joint, material, settings, source } = hit.object.userData; let owner = hit.object; while (owner && !owner.userData.class) owner = owner.parent
    const from = owner ? resolve(doc, owner.userData.class) : doc
    return selection = { ...(owner && { class: from.class }), part, joint, material: material ?? 'game', position: vec(hit.point), distance: r3(hit.distance), clip: view.clip, time: r3(view.time), source, settings: Object.fromEntries(settings.map(s => [s, s.split('.').reduce((o, k) => o[k], from)])), motion: joint in warden.joints ? 'afterglow/studio/vigil.blood' : undefined }
  }
  let feeler
  async function measure(clip) {
    if (inCast()) { const r = library.ready.measure(view.who, clip); draw(); return r }
    if (!clips.includes(clip)) throw Error('clip must be one of ' + clips.join(', '))
    const saved = view.clip; view.clip = clip; cache.clear()
    const total = duration(), dt = 1 / 120, out = { clip, duration: r3(total), events: [], footSlide: 0, tip: { peakSpeed: 0, at: 0, reach: 0 }, muzzleTravel: 0, lowestBoot: 9, lowestBlade: 9, biggestJoint: { step: 0 } }
    let last, box3 = new T.Box3(), wasFlash = 0, wasDust = 0
    for (let t = 0; t <= total - 1e-4; t += dt) {
      const s = sampleAt(t), p = s.pose; box3.expandByPoint(s.muzzle)
      if (p.flash > .5 && wasFlash <= .5) out.events.push({ event: 'shot', time: r3(t) }); if (p.dust > .6 && wasDust <= .6) out.events.push({ event: 'boot impact', time: r3(t) }); wasFlash = p.flash; wasDust = p.dust
      out.tip.reach = Math.max(out.tip.reach, Math.hypot(s.tip.x, s.tip.z - p.rootZ * scale())); out.lowestBlade = Math.min(out.lowestBlade, s.tip.y); out.lowestBoot = Math.min(out.lowestBoot, s.footL.y - .15 * scale(), s.footR.y - .15 * scale())
      if (last) {
        const v = s.tip.distanceTo(last.tip) / dt; if (v > out.tip.peakSpeed) Object.assign(out.tip, { peakSpeed: v, at: r3(t) })
        for (const [f, k] of [['footL', 'ly'], ['footR', 'ry']]) { if (p[k] < .1502 && last.pose[k] < .1502) out.footSlide += Math.hypot(s[f].x - last[f].x, s[f].z - last[f].z); const step = s[f].distanceTo(last[f]); if (step > out.biggestJoint.step) out.biggestJoint = { joint: f, step, time: r3(t) } }
        const step = s.head.distanceTo(last.head); if (step > out.biggestJoint.step) out.biggestJoint = { joint: 'head', step, time: r3(t) }
      }
      last = s
    }
    if (clip === 'slash' || clip === 'combo') for (const hit of strikes()) out.events.push({ event: 'blade contact', time: r3(hit.time), at: vec(hit.at) })
    // Armour passing through armour, felt on the Blood solids themselves.
    feeler ??= fetch(new URL('./forge/forge.wasm', import.meta.url)).then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b)).then(openForge)
    const forge = await feeler, touch = createClash(warden, forge.feel), worst = new Map()
    for (let i = 0; i < 24; i++) { const time = total * i / 24; warden.pose(sample(doc, clip, time)); for (const h of touch(.015)) { const k = h.part + h.into; if (!(worst.get(k)?.depth > h.depth)) worst.set(k, { part: h.part, into: h.into, depth: r3(h.depth), time: r3(time) }) } }
    out.overlaps = [...worst.values()].sort((a, b) => b.depth - a.depth).slice(0, 8); draw()
    view.clip = saved; out.events.sort((a, b) => a.time - b.time); out.muzzleTravel = r3(box3.getSize(new V()).length())
    for (const k of ['footSlide', 'lowestBoot', 'lowestBlade']) out[k] = r3(out[k]); out.tip.peakSpeed = r3(out.tip.peakSpeed); out.tip.reach = r3(out.tip.reach); out.biggestJoint.step = r3(out.biggestJoint.step)
    return { ...out, units: 'metres, seconds, m/s. Heights are relative to the floor; joint step is per 1/120 s. Overlaps list the deepest armour-through-armour contact for each pair; under .05 reads as plates touching.' }
  }
  function model(subject = view.subject) {
    if (!subjects.includes(subject)) throw Error('subject must be one of ' + subjects.join(', '))
    const from = subject === 'cast' ? library?.ready?.root : subject === 'map' ? gameMap?.root : subject === 'foes' ? horde.root : subject === 'world' ? world.root : subject === 'blade' ? warden.joints.blade : subject === 'gun' ? warden.joints.gun : warden.root, parts = {}
    if (!from) throw Error('Open that subject with view first')
    let triangles = 0, meshes = 0
    from.traverse(o => { if (!o.isMesh || !o.userData.part) return; const n = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, q = parts[o.userData.part + (subject === 'world' ? '' : ' @ ' + o.userData.joint)] ??= { count: 0, triangles: 0, box: new T.Box3() }; q.count++; q.triangles += n; q.box.expandByObject(o); triangles += n; meshes++ })
    draw(); const calls = lens.frame
    return { subject, meshes, triangles, size: vec(bounds.setFromObject(from).getSize(new V())), frame: { drawCalls: calls.calls, triangles: calls.triangles }, parts: Object.fromEntries(Object.entries(parts).map(([k, q]) => [k, { count: q.count, triangles: q.triangles, size: vec(q.box.getSize(new V())) }])) }
  }
  // Render off the live size, then restore it before the browser paints.
  function capture(w, h, run) { const old = [width, height]; resize(w, h, 1); try { return run(renderer.domElement) } finally { resize(...old); draw() } }
  function screenshot({ width: w = 960 } = {}) {
    w = Math.round(Math.min(1600, Math.max(256, w))); const h = Math.round(w * height / width)
    return capture(w, h, c => { for (let i = 0; i < 6; i++) draw(); return { image: c.toDataURL('image/png').split(',')[1], width: w, height: h, view: state() } })
  }
  function sheet({ clip, frames = 8, azimuth }) {
    const list = inCast() ? Object.keys(library.ready.clips(view.who)) : clips; if (!list.includes(clip)) throw Error('clip must be one of ' + list.join(', '))
    frames = Math.round(Math.min(16, Math.max(4, frames))); const saved = { ...view }; Object.assign(view, { clip, playing: false, distance: view.distance * 1.25, ...(azimuth !== undefined && { azimuth }) })
    const cols = Math.ceil(Math.sqrt(frames * 1.2)), rows = Math.ceil(frames / cols), w = 360, h = 330, out = document.createElement('canvas'); out.width = cols * w; out.height = rows * h
    const g = out.getContext('2d'), total = duration(), times = []; g.font = '600 15px ui-monospace, monospace'
    try { capture(w, h, c => { for (let i = 0; i < frames; i++) { view.time = clock = total * i / frames; times.push(r3(view.time)); draw(); const x = i % cols * w, y = Math.floor(i / cols) * h; g.drawImage(c, x, y); g.fillStyle = '#000a'; g.fillRect(x, y, 78, 24); g.fillStyle = '#ffd2a0'; g.fillText(view.time.toFixed(2) + ' s', x + 9, y + 17) } }) } finally { Object.assign(view, saved); setSubject(); draw() }
    return { image: out.toDataURL('image/png').split(',')[1], clip, duration: r3(total), times }
  }
  // Fixed steps make an agent's test drive repeatable from a reset. A held cut
  // is a tap every third of a second; cleave holds the button down.
  function drive({ seconds = 1, forward = 0, strafe = 0, fire = false, slash = false, cleave = false, charge = false, special = false, cast = false, burst = false, parry = false, choose, stage, sprint = false, aim: hold = false, turn = 0, reset = false } = {}) {
    if (view.subject !== 'play') set({ subject: 'play' })
    if (reset) { play.reset(); view.azimuth = 180 }
    if (stage !== undefined) { if (!Number.isInteger(stage) || stage < 1 || stage > play.state.stages) throw Error(`stage must be 1 to ${play.state.stages}`); play.reset(); play.begin(stage) }
    if (choose !== undefined) { if (!play.state.offer) throw Error('No upgrade is on offer'); if (!(Number.isInteger(choose) && play.state.offer[choose - 1])) throw Error(`choose must be 1 to ${play.state.offer.length}`); play.choose(choose - 1) }
    const p = play.state, was = { felled: p.felled, health: p.health }, all = [], seen = [], told = {}
    view.azimuth += turn; const n = Math.round(Math.min(10, Math.max(.1, seconds)) * 60)
    for (let i = 0; i < n && !p.offer && !p.over; i++) { play.step(1 / 60, { x: strafe, y: forward, aim: Math.PI - view.azimuth * rad, fire, slash: cleave || slash && i % 20 === 0, charge: charge && !i, special: special && !i, cast: cast && !i, burst: burst && !i, parry: parry && !i, sprint, hold }, doc); lastStep = 1 / 60; const now = p.events.splice(0); for (const e of now) { told[e.type] = (told[e.type] ?? 0) + 1; heard.push(e); all.push(e) } jolt(now); follow(1 / 60); if (seen.at(-1) !== p.clip) seen.push(p.clip) }
    view.playing = false; onEvents?.(all.slice(-6), doc); draw(); const { type, title, line, progress } = p.goal ?? {}
    return { position: [r3(p.x), r3(p.z)], yaw: r3(p.yaw / rad), health: p.health, felled: p.felled, change: { felled: p.felled - was.felled, health: p.health - was.health }, clips: seen, events: told, stage: p.stage, stages: p.stages, goal: p.goal && { type, title, line, progress: r3(progress ?? 0) }, boss: p.boss && { kind: p.boss.kind, hp: p.boss.hp, max: p.boss.max, phase: p.boss.phase }, left: play.left(), heat: r3(p.heat), locked: p.locked, furnace: r3(p.furnace), combo: p.combo, prey: p.prey?.kind ?? null, score: p.score, clock: r3(p.clock ?? 0), boons: p.boons, lesson: p.lesson?.text ?? null, night: { phase: p.tale.phase, lamps: p.tale.lamps, said: p.tale.say?.text ?? null, hint: p.tale.hint }, offer: p.offer?.map((o, i) => ({ choose: i + 1, name: o.name, line: o.line })) ?? null, over: p.over ?? null, rank: p.rank ?? null,
      foes: p.foes.filter(f => !f.out).map(f => ({ kind: f.kind, x: r3(f.x), z: r3(f.z), hp: f.hp, act: f.act, u: r3(f.u ?? 0), ...(f.reel > 0 && { staggered: true }), ...(f.mark && { target: true }) })), note: p.offer ? `Waiting for an upgrade: call drive with choose 1 to ${p.offer.length}.` : p.over ? 'The run is over: call drive with reset.' : 'Paused on the last frame. Use view with playing true to hand control back to the user.' }
  }
  lens = createLens(renderer, scene, camera)
  await Promise.all([rebuild(doc), foundry.grain().then(layGrain), daylight?.then(glow.load)])
  let onEvents
  // Where a point lands on the screen, as fractions, for labels in the HUD.
  const project = (x, y, z) => { spot.set(x, y, z).project(camera); return { x: spot.x * .5 + .5, y: .5 - spot.y * .5, ahead: spot.z < 1 } }
  return { settled: () => settling, warm, rest: () => rest, listen: f => { onEvents = f }, drive, project, prepare, clipList: () => inCast() ? Object.keys(library.ready.clips(view.who)) : clips, view, input, play, set, state, draw, resize, rebuild, inspect, measure, model, screenshot, sheet, duration,
    orbit(dx, dy) { view.azimuth -= dx * .4; view.elevation = Math.min(89, Math.max(-20, view.elevation + dy * .3)) }, zoom(f) { view.distance = Math.min(80, Math.max(.4, view.distance * f)) },
    tick(dt) {
      lastStep = dt; keepPace(dt); if (view.subject !== 'play') { clock += dt; if (view.playing) view.time = (view.time + dt * view.speed) % duration(); return }
      if (!view.playing) { clock += dt; return }
      // Cut the camera with the gate. A player can be facing any direction
      // when a room ends and the next doorstep can be forty metres away.
      if (play.state.events.some(e => e.type === 'vesper' && e.roomId)) {
        wipe(); flow.reset(); drawn.clear(); shown = null
        Object.assign(shot, { turn: 0, turned: 0, close: 0, wide: 0, aside: 0, gun: 0, seat: null, prey: null })
        view.azimuth = 180; view.elevation = 12
      }
      const real = Math.min(.1, dt * view.speed); steadyHand(real); input.aim = Math.PI - view.azimuth * rad; input.look = middle()
      let own = 0, turned = 0; for (let left = real; left > 1e-6;) { const h = Math.min(left, 1 / 60 + 1e-4); play.step(h, input, doc); own += play.state.own; turned += h * play.state.slow; input.charge = input.burst = input.parry = input.special = input.cast = false; left -= h }
      input.slash = false; const now = play.state.events.splice(0); heard.push(...now); jolt(now); if (play.state.staged) lastStep = turned; follow(real, own, turned); grip.az = view.azimuth; grip.el = view.elevation; if (now.length) onEvents?.(now, doc)
    } }
}
