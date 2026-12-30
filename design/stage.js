// Scene assembly, camera and the diagnostics agents rely on.
import * as T from 'three'
import { castings, createWarden, detail, joints } from './warden.js'
import { createLens } from './lens.js'
import { surfaceClock } from './surface.js'
import { createWorld, worldCastings } from './world.js'
import { createVfx } from './vfx.js'
import { createWardenMotion, clips } from './motion.js'
import { contactTime, resolve, shotsPerBurst, weapons } from './schema.js'
import { createPlay, kinds, slots } from './play.js'
import { createCinders } from './cinders.js'
import { createClash } from './clash.js'
import { openForge } from './cast.js'
import { createLibrary } from './library.js'
import { casting, mapNames } from './casting.js'
import { createCinderkin, foeCastings } from './cinderkin.js'
export const subjects = ['character', 'roster', 'blade', 'gun', 'world', 'combat', 'play', 'cast', 'map']
const castClips = [...clips, 'reload']
const V = T.Vector3, rad = Math.PI / 180, r3 = x => Math.round(x * 1000) / 1000, vec = v => [r3(v.x), r3(v.y), r3(v.z)]

export async function createStage(canvas, code, doc, foundry) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, .05, 320), sample = await createWardenMotion(code)
  const key = new T.DirectionalLight(0xffffff, 1), rim = new T.DirectionalLight(0xffffff, 1), fill = new T.HemisphereLight(0xffffff, 0x1c1614, 1)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .045; Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 })
  key.shadow.camera.layers.enable(1) // the game's rigs cast from a separate hull
  const sunward = new V(0, 1, 0)
  scene.add(key, key.target, rim, rim.target, fill)
  // Metal needs something to reflect: a dim vault, one warm door, one cold slit.
  const room = new T.Scene(), panel = (color, power, w, h, x, y, z) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 1, 0); room.add(p) }
  room.background = new T.Color(0x24242b); panel(0xffe6cc, 11, 3, 9, -7, 5, -6); panel(0xa9c4ee, 9, 2, 10, 9, 5, -2); panel(0xa9c4ee, 7, 2.5, 8, -8, 5, 6); panel(0xffb070, 8, 6, 2.5, 4, 5, 8); panel(0xf4eee8, 3.2, 9, 5, 0, 10, -2); panel(0x6b5548, 1, 20, 20, 0, -6, 0)
  const pmrem = new T.PMREMGenerator(renderer); room.light = pmrem.fromScene(room, .04).texture; scene.environment = room.light
  // Outdoors the sky itself lights the metal.
  let skyKey = '', skyMap; const dome = new T.Scene()
  const skylight = () => { const key = JSON.stringify(doc.world); if (key !== skyKey) { skyKey = key; skyMap?.dispose(); const home = world.sky.parent; dome.add(world.sky); skyMap = pmrem.fromScene(dome, .01, .1, 400); home.add(world.sky) } return skyMap.texture }
  const backdrop = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d'), r = g.createRadialGradient(256, 130, 10, 256, 150, 330); r.addColorStop(0, '#5a5c66'); r.addColorStop(.45, '#33343c'); r.addColorStop(1, '#131318'); g.fillStyle = r; g.fillRect(0, 0, 512, 288); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t })()
  const plinth = new T.Mesh(new T.CylinderGeometry(1.5, 1.62, .1, 48).translate(0, -.05, 0), new T.MeshStandardMaterial({ color: 0x25232a, roughness: .8 })); plinth.receiveShadow = true
  plinth.userData = { part: 'plinth', joint: 'stage', material: 'stage', settings: [], source: 'design/stage.js' }; scene.add(plinth)
  const view = { subject: 'character', clip: 'idle', time: 0, playing: true, speed: 1, azimuth: 24, elevation: 6, distance: 6.4, focus: '', overlay: 'none', who: 'afterglow/hero', map: 'afterglow' }
  let worn, lens, warden, ghost, world, fx, skeleton, clock = 0, targets = [], selection = null, width = 1280, height = 720
  // The rig and its effects ride one carrier, so play can move them together.
  const carrier = new T.Group(); scene.add(carrier)
  const input = { x: 0, y: 0, aim: 0, fire: false, slash: false, charge: false, burst: false }, eye = new V(), heard = []; let cinders, lastStep = 1 / 60, moved = 0, eyeSet = false
  const play = createPlay({ timing: () => Object.fromEntries(clips.map(c => [c, sample(doc, c, 0).duration])), contact: () => contactTime(doc) })
  let line = []
  let shown = null, leaving = null
  // The shipped game's cast and maps load on first use.
  let library, gameMap
  const outside = subject => ['world', 'combat', 'play'].includes(subject), fine = subject => outside(subject) ? detail.field : detail.hero
  const cast = (next, subject = view.subject) => foundry.prepare([...worldCastings(), ...foeCastings(), ...castings(next, detail.hero), ...castings(next, detail.field), ...(subject === 'roster' ? Object.keys(next.classes).filter(n => n !== next.class).flatMap(n => castings(resolve(next, n), detail.line)) : [])])
  // The old design stays on screen until every new part has been cast.
  let newest = 0, settling = Promise.resolve()
  function rebuild(next) { const mine = ++newest; return settling = cast(next).then(() => { if (mine === newest) { assemble(next); foundry.trim([...worldCastings(), ...foeCastings(), ...castings(next, detail.hero), ...castings(next, detail.field)]) } }) }
  async function prepare({ subject = view.subject, who = view.who, map = view.map } = {}) {
    await settling; if (subject === 'roster') await cast(doc, subject)
    if (subject !== 'cast' && subject !== 'map') return
    library ??= createLibrary(code); const lib = await library; if (!library.ready) { library.ready = lib; scene.add(lib.root) }
    if (subject === 'map') { const next = await lib.map(map); if (!gameMap) scene.add(next.root); gameMap = next }
  }
  const inCast = () => view.subject === 'cast'
  const duration = () => inCast() ? library.ready.clips(view.who)[view.clip] : sample(doc, view.clip, 0).duration
  // A second, invisible rig answers "where was the tip at time t".
  let cache = new Map()
  function sampleAt(t) {
    const id = view.clip + Math.round(t * 2000); if (cache.has(id)) return cache.get(id)
    const p = sample(doc, view.clip, t); ghost.pose(p); ghost.root.position.z = p.rootZ * scale(); ghost.root.updateMatrixWorld(true)
    const w = o => o.getWorldPosition(new V()), out = { pose: p, muzzle: w(ghost.muzzle), tip: w(ghost.tip), hilt: w(ghost.joints.blade), aim: ghost.joints.gun.getWorldQuaternion(new T.Quaternion()), footL: w(ghost.joints.footL), footR: w(ghost.joints.footR), chimney: ghost.joints.bell.localToWorld(new V(.16, .70, .08)), head: w(ghost.joints.head) }
    out.boot = (out.footL.y <= out.footR.y ? out.footL : out.footR).clone()
    if (view.clip === 'walk') out.boot = (p.phase < .5 ? out.footL : out.footR).clone()
    if (cache.size > 900) cache.clear(); cache.set(id, out); return out
  }
  const scale = () => doc.body.height / 2.34
  const swing = () => doc.blade.windup + doc.blade.strike + doc.blade.recover
  function strikes() {
    const t = contactTime(doc), list = view.clip === 'slash' || view.clip === 'return' ? [t] : view.clip === 'combo' ? [t, t + swing()] : []
    return list.map(time => ({ time, at: sampleAt(time).tip.clone() }))
  }
  function assemble(next) {
    const swapped = next.class !== doc.class; doc = next; if (swapped) { play.reset(); shown = leaving = null; view.focus = ''; selection = null; view.time = Math.min(view.time, duration()) }
    cache = new Map()
    for (const o of [warden, ghost, world, fx, ...line.map(x => x.rig)]) if (o) { o.root.removeFromParent(); o.dispose() }
    warden = createWarden(doc, foundry, worn = fine(view.subject)); ghost = createWarden(doc); world = createWorld(doc, foundry); fx = createVfx(doc)
    carrier.add(warden.root, fx.root); scene.add(world.root); cinders?.root.removeFromParent(); cinders?.dispose(); cinders = createCinders(doc.palette.ember); scene.add(cinders.root)
    // The roster stands every class side by side at true scale.
    line = []; if (view.subject === 'roster') buildLine()
    if (skeleton) scene.remove(skeleton); skeleton = new T.Group(); skeleton.renderOrder = 10; scene.add(skeleton)
    for (const o of targets) { scene.remove(o); o.dispose() } targets = slots.map((kind, i) => { const [x, z] = [[-.45, -2.9], [.45, -3.0], [1.5, -2.5]][i] ?? [3 * (i % 2 * 2 - 1), -9 - i]; return createCinderkin(x, z, i, doc.palette.ember, foundry, kind) }); scene.add(...targets)
    const l = doc.light, dir = (az, el) => new V(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad))
    key.color.set(l.key); key.intensity = l.keyPower; sunward.copy(dir(l.azimuth, l.elevation)); fill.color.set(l.fill); fill.intensity = l.fillPower * 1.6
    rim.color.set(l.rim); rim.intensity = l.rimPower; rim.position.copy(dir(l.azimuth + 165, 28)).multiplyScalar(20); renderer.toneMappingExposure = l.exposure
    applyOverlay(); setSubject()
  }
  function buildLine() {
    const names = Object.keys(doc.classes)
    line = names.map((name, i) => { const own = name === doc.class, d = own ? doc : resolve(doc, name), rig = own ? null : createWarden(d, foundry, detail.line); return { doc: d, rig, x: (i - names.indexOf(doc.class)) * -2.5 } }).filter(o => o.rig)
    for (const o of line) { o.rig.root.position.x = o.x; scene.add(o.rig.root) }
  }
  const overlays = { clay: new T.MeshStandardMaterial({ color: 0x9a958f, roughness: .9, side: T.DoubleSide }), normals: new T.MeshNormalMaterial({ side: T.DoubleSide }), wireframe: new T.MeshBasicMaterial({ color: 0xffb27a, wireframe: true }) }
  function applyOverlay() { for (const rig of [warden, ...line.map(x => x.rig)]) rig.root.traverse(o => { if (!o.isMesh) return; o.userData.own ??= o.material; o.material = overlays[view.overlay] ?? o.userData.own }); skeleton.visible = view.overlay === 'skeleton' }
  const inWorld = () => ['world', 'combat', 'play'].includes(view.subject)
  function setSubject() {
    if (fine(view.subject) !== worn) { warden.root.removeFromParent(); warden.dispose(); warden = createWarden(doc, foundry, worn = fine(view.subject)); carrier.add(warden.root); applyOverlay() }
    const s = view.subject, old = s === 'cast' || s === 'map'; carrier.visible = !old; if (library?.ready) library.ready.root.visible = s === 'cast'; if (gameMap) gameMap.root.visible = s === 'map'
    if (s === 'roster' && !line.length) { buildLine(); applyOverlay() } for (const o of line) o.rig.root.visible = s === 'roster'; plinth.scale.set(s === 'roster' ? 3.9 : 1, 1, s === 'roster' ? 1.15 : 1); plinth.position.x = s === 'roster' ? line.reduce((a, o) => a + o.x, 0) / (line.length + 1) : 0; world.root.visible = inWorld(); plinth.visible = !inWorld(); targets.forEach((o, i) => { o.visible = s === 'combat' && i < 3 }); cinders.root.visible = s === 'play'; eyeSet = false; wait = 1.5; if (sharp < 1) { sharp = 1; resize(width, height) } if (s !== 'play') { carrier.position.set(0, 0, 0); carrier.rotation.y = 0; shown = leaving = null }
    const wide = s === 'map' ? 32 : 11; if (key.shadow.camera.right !== wide) { Object.assign(key.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, far: s === 'map' ? 110 : 60 }); key.shadow.camera.updateProjectionMatrix() }
    scene.environmentIntensity = inWorld() ? .55 : 1.15; scene.fog = null; scene.environment = inWorld() ? skylight() : room.light; scene.background = inWorld() ? null : backdrop; if (s === 'map' && gameMap) { scene.background = new T.Color(gameMap.theme.fog); scene.fog = new T.FogExp2(gameMap.theme.fog, .0107) }
    plinth.visible &&= s !== 'map'
    for (const [name, o] of Object.entries(warden.joints)) if (!['blade', 'gun', 'barrels'].includes(name)) o.traverse(x => { if (x.isMesh) x.visible = s !== 'blade' && s !== 'gun' })
    warden.joints.blade.visible = s !== 'gun'; warden.joints.gun.visible = s !== 'blade'; fx.root.visible = s !== 'blade' && s !== 'gun'
  }
  const sight = new T.Raycaster(), look = new V(), bounds = new T.Box3()
  function focusPoint() {
    if (view.subject === 'map') return look.set(0, 2, 0)
    if (inCast()) { const r = library.ready.pose(view.who, view.clip, view.time).root; return look.set(0, .92 * r.scale.x, r.position.z) }
    const f = view.focus && (warden.joints[view.focus] ?? warden.root.getObjectByName(view.focus) ?? world.root.getObjectByName(view.focus))
    if (f) return bounds.setFromObject(f).getCenter(look)
    if (view.subject === 'blade' || view.subject === 'gun') return bounds.setFromObject(warden.joints[view.subject]).getCenter(look)
    if (view.subject === 'roster') return look.set(line.reduce((a, o) => a + o.x, 0) / (line.length + 1), 1.25, 0)
    if (view.subject === 'world') return look.set(0, 4.6, -4)
    if (view.subject === 'play') return look.set(play.state.x, doc.body.height * .78, play.state.z)
    return look.set(0, doc.body.height * .51, view.subject === 'combat' ? warden.root.position.z - .7 : warden.root.position.z)
  }
  function draw() {
    if (inCast() || view.subject === 'map') return drawGame()
    const now = sampleAt(view.time), playing = view.subject === 'play'
    let p = now.pose
    // Ease out of whatever pose was on screen when play changes clip.
    if (playing) { const k = play.state.blendFrom; if (k === 1 || k > 0 && !leaving) leaving = shown; if (!k) leaving = null
      if (leaving) { const e = k * k * (3 - 2 * k), from = leaving; p = Object.fromEntries(Object.entries(p).map(([n, v]) => [n, ['rootZ', 'flash', 'trail', 'spin', 'phase', 'duration', 'fall'].includes(n) ? v : v + (from[n] - v) * e])) }
      shown = p; carrier.position.set(play.state.x, 0, play.state.z); carrier.rotation.y = play.state.yaw }
    warden.pose(p)
    if (view.subject === 'roster') for (const o of line) { const { duration: d } = sample(o.doc, view.clip, 0), q = sample(o.doc, view.clip, view.time % d); o.rig.pose(q); if (view.clip !== 'walk') o.rig.root.position.z = q.rootZ * o.doc.body.height / 2.34 }
    // In the studio a walk stays on its plinth; in the world it covers ground.
    const travel = p.rootZ * scale(), shift = (!inWorld() || playing) && view.clip === 'walk' ? -travel : 0
    warden.root.position.z = travel + shift; warden.root.updateMatrixWorld(true); fx.root.position.z = shift
    const hits = strikes(), reach = ['slash', 'return', 'combo'].includes(view.clip)
    if (playing) play.state.foes.forEach((f, i) => {
      const o = targets[i], k = Math.min(1, f.dead / .5), e = 1 - (1 - k) ** 3, pace = f.kind === 'wick' ? 13 : f.kind === 'bearer' ? 3.4 : 5, wound = f.wind / (kinds[f.kind].windup ?? 1); o.visible = !f.out; if (f.out) return
      // They climb out of the paving, and burn down into it when they fall.
      o.position.set(f.x, Math.abs(Math.sin(clock * pace + i * 2)) * .05 * (1 - e) - 1.9 * f.rise ** 2 - .9 * Math.max(0, f.dead - .7), f.z); o.rotation.set(-1.45 * e - .3 * f.jolt + (f.kind === 'wick' ? .28 : .06) * (1 - e), Math.atan2(play.state.x - f.x, play.state.z - f.z), Math.sin(clock * pace + i) * .06, 'YXZ')
      const lift = f.kind === 'bearer' ? (wound < .8 ? Math.min(1, wound * 1.6) : 1 - (wound - .8) * 7) : Math.max(0, 1 - f.wait / .45); o.userData.reach(f.dead ? 0 : lift, Math.sin(clock * pace + i * 2), Math.max(wound, f.jolt, f.kind === 'wick' ? .5 : 0) * (1 - e))
    })
    else targets.forEach((o, i) => {
      const home = o.userData.home, far = Math.hypot(home.x, home.z), struck = reach && -home.z / far > weapons[doc.kit.weapon].cone
      // Shots drop the pilgrim in the line of fire, and a blast its neighbours.
      const rounds = Math.ceil(3 / doc.combat.slug), shot = view.clip === 'fire' && rounds <= shotsPerBurst(doc) && Math.hypot(home.x - targets[0].userData.home.x, home.z - targets[0].userData.home.z) <= doc.combat.splash ? .28 + (rounds - 1) / doc.gun.rate + .04 : 99
      const t = Math.max(0, view.time - (struck ? hits[0].time : shot) - i * .03), k = Math.min(1, t / .5), e = 1 - (1 - k) ** 3
      o.position.copy(home); o.position.x -= .9 * e; o.position.z -= .5 * e; o.position.y = Math.sin(Math.min(1, k * 1.3) * Math.PI) * .25; o.rotation.set(-1.45 * e, 0, .7 * e); o.userData.reach(.35 * (1 - e), Math.sin(clock * 2 + i))
    })
    world.update(clock)
    fx.update({ pose: p, time: view.time, clock, sampleAt, strikes: view.subject === 'combat' ? hits : [], bursts: playing ? play.state.blasts.map(b => { const at = carrier.worldToLocal(new V(b.x, 0, b.z)); return { x: at.x, z: at.z - shift, age: b.age, radius: b.radius } }) : !doc.combat.splash ? [] : view.subject === 'combat' && view.clip === 'fire' && view.time > .32 ? [{ x: -.45, z: -2.9, age: view.time - .32 }] : [], px: height / (2 * Math.tan(camera.fov * rad / 2)) })
    if (view.overlay === 'skeleton') {
      skeleton.clear(); const j = warden.joints, at = n => j[n].getWorldPosition(new V())
      for (const [a, b] of [['pelvis', 'spine'], ['spine', 'head'], ['upperL', 'lowerL'], ['lowerL', 'handL'], ['upperR', 'lowerR'], ['lowerR', 'handR'], ['thighL', 'shinL'], ['shinL', 'footL'], ['thighR', 'shinR'], ['shinR', 'footR']]) skeleton.add(new T.Line(new T.BufferGeometry().setFromPoints([at(a), at(b)]), new T.LineBasicMaterial({ color: 0x69ffd0, depthTest: false, transparent: true })))
    }
    if (playing) { cinders.hear(heard, carrier.position); cinders.update(moved, clock, height / (2 * Math.tan(camera.fov * rad / 2)), { foes: play.state.foes, blasts: play.state.blasts, kinds }); heard.length = 0; moved = 0 }
    aimCamera()
  }
  function drawGame() {
    if (view.subject === 'map') { if (!gameMap) return; gameMap.update(clock) }
    aimCamera()
    if (inCast()) plinth.position.z = library.ready.pose(view.who, view.clip, view.time).root.position.z
  }
  function aimCamera() {
    if (!inCast()) plinth.position.z = 0
    const c = focusPoint(), playing = view.subject === 'play', p = play.state, az = view.azimuth * rad, el = view.elevation * rad
    camera.position.set(c.x + Math.sin(az) * Math.cos(el) * view.distance, Math.max(.12, c.y + Math.sin(el) * view.distance), c.z - Math.cos(az) * Math.cos(el) * view.distance)
    // In play the camera rides behind the right shoulder, and takes the blows.
    if (playing) { const side = .95; c.x -= Math.cos(az) * side; c.z -= Math.sin(az) * side; c.y += .6; camera.position.x -= Math.cos(az) * side; camera.position.z -= Math.sin(az) * side; camera.position.y += .6
      if (!eyeSet) { eye.copy(c); eyeSet = true } const lag = new V().subVectors(eye.lerp(c, 1 - Math.exp(-lastStep * 11)), c); c.add(lag); camera.position.add(lag) }
    // Masonry between the camera and the subject pulls the camera inside it.
    // Combat also keeps the ground either side of the fight in view.
    if (inWorld()) {
      const back = new V().subVectors(camera.position, c), walls = world.root.children.filter(o => o.isMesh && ['pier', 'buttress', 'statue', 'crag', 'tomb'].includes(o.name) && o.userData.material === 'plate'); let near = 1
      for (const side of view.subject === 'combat' ? [0, -2.4, -1.2, 1.2, 2.4] : [0]) {
        const from = new V(c.x + Math.cos(az) * side, c.y, c.z + Math.sin(az) * side), way = new V().subVectors(camera.position, from), far = way.length()
        sight.set(from, way.normalize()); sight.far = far; const wall = sight.intersectObjects(walls, false)[0]; if (wall) near = Math.min(near, (wall.distance - .35) / far)
      }
      if (near < 1) camera.position.copy(c).addScaledVector(back, Math.max(1.6 / view.distance, near))
    }
    camera.fov += ((playing ? p.clip === 'charge' ? 60 : 50 : 34) - camera.fov) * (playing ? 1 - Math.exp(-lastStep * 9) : 1); camera.aspect = width / height; camera.updateProjectionMatrix(); camera.lookAt(c)
    if (playing && p.shake > .01) { const k = p.shake ** 2; camera.rotateZ(.022 * k * Math.sin(clock * 61)); camera.rotateX(.020 * k * Math.sin(clock * 77 + 1)); camera.rotateY(.020 * k * Math.sin(clock * 69 + 2)) }
    camera.updateMatrixWorld()
    key.target.position.set(c.x, 0, c.z); key.position.copy(key.target.position).addScaledVector(sunward, view.subject === 'map' ? 55 : 26); surfaceClock.value = clock; if (inWorld()) world.cull(camera, key.target.position); lens.render(inWorld() ? .5 : .28, inWorld() ? world.veil : null, playing ? p.hurt * .8 : 0)
  }
  // Sharpness gives way before smoothness: slow frames lower the resolution.
  let sharp = 1, pace = 1 / 60, wait = 1
  function keepPace(dt) { if (dt > .09) return; pace += (dt - pace) * .06; if ((wait -= dt) < 0 && pace > 1 / 53 && sharp * Math.min(devicePixelRatio, 2) > .75) { sharp *= .85; wait = 1; pace = 1 / 60; resize(width, height) } }
  function resize(w, h, ratio = Math.min(devicePixelRatio, 2) * sharp) { width = w; height = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); lens?.resize(w, h, ratio) }
  function set(args) {
    const num = (k, lo, hi) => { if (args[k] === undefined) return; if (!Number.isFinite(args[k])) throw Error(k + ' needs a number'); view[k] = Math.min(hi, Math.max(lo, args[k])) }
    const pick = (k, list) => { if (args[k] === undefined) return; if (!list.includes(args[k])) throw Error(`${k} must be one of ${list.join(', ')}`); view[k] = args[k] }
    const before = view.subject
    pick('subject', subjects); pick('who', casting.map(c => c.id)); pick('map', mapNames); pick('clip', castClips)
    if ((inCast() || view.subject === 'map') && !library?.ready) throw Error('Still loading the game library')
    const list = inCast() ? Object.keys(library.ready.clips(view.who)) : clips
    if (!list.includes(view.clip)) { const wanted = view.clip; view.clip = 'idle'; view.time = 0; if (args.clip) throw Error(`There is no ${wanted} clip here. Choose ${list.join(', ')}.`) }
    pick('overlay', ['none', 'skeleton', 'wireframe', 'clay', 'normals'])
    if (args.clip) view.time = 0
    if (view.subject !== before) { view.focus = ''; Object.assign(view, { character: { distance: 6.4, elevation: 6, azimuth: 24 }, roster: { distance: 11.5, elevation: 5, azimuth: 8 }, blade: { distance: 3.2, elevation: 10, azimuth: 60 }, gun: { distance: 2.4, elevation: 14, azimuth: 60 }, world: { distance: 15, elevation: -7, azimuth: 176 }, combat: { distance: 8.5, elevation: 14, azimuth: 118 }, play: { distance: 5.6, elevation: 9, azimuth: 180 }, cast: { distance: 4.6, elevation: 6, azimuth: 24 }, map: { distance: 36, elevation: 24, azimuth: 160 } }[view.subject]) }
    num('time', 0, duration()); num('speed', .05, 2); num('elevation', -20, 89); num('distance', .4, 80)
    if (args.azimuth !== undefined) { if (!Number.isFinite(args.azimuth)) throw Error('azimuth needs a number'); view.azimuth = args.azimuth }
    if (args.playing !== undefined) view.playing = !!args.playing; else if (args.time !== undefined) view.playing = false
    if (args.focus !== undefined) { if (args.focus && !warden.joints[args.focus] && !warden.root.getObjectByName(args.focus) && !world.root.getObjectByName(args.focus)) throw Error(`No part "${args.focus}". Joints: ${joints.join(', ')}. Use measure_model for part names.`); view.focus = args.focus }
    applyOverlay(); setSubject(); draw(); return state()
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
    const from = subject === 'cast' ? library?.ready?.root : subject === 'map' ? gameMap?.root : subject === 'world' ? world.root : subject === 'blade' ? warden.joints.blade : subject === 'gun' ? warden.joints.gun : warden.root, parts = {}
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
    return capture(w, h, c => { draw(); return { image: c.toDataURL('image/png').split(',')[1], width: w, height: h, view: state() } })
  }
  function sheet({ clip, frames = 8, azimuth }) {
    const list = inCast() ? Object.keys(library.ready.clips(view.who)) : clips; if (!list.includes(clip)) throw Error('clip must be one of ' + list.join(', '))
    frames = Math.round(Math.min(16, Math.max(4, frames))); const saved = { ...view }; Object.assign(view, { clip, playing: false, distance: view.distance * 1.25, ...(azimuth !== undefined && { azimuth }) })
    const cols = Math.ceil(Math.sqrt(frames * 1.2)), rows = Math.ceil(frames / cols), w = 360, h = 330, out = document.createElement('canvas'); out.width = cols * w; out.height = rows * h
    const g = out.getContext('2d'), total = duration(), times = []; g.font = '600 15px ui-monospace, monospace'
    try { capture(w, h, c => { for (let i = 0; i < frames; i++) { view.time = clock = total * i / frames; times.push(r3(view.time)); draw(); const x = i % cols * w, y = Math.floor(i / cols) * h; g.drawImage(c, x, y); g.fillStyle = '#000a'; g.fillRect(x, y, 78, 24); g.fillStyle = '#ffd2a0'; g.fillText(view.time.toFixed(2) + ' s', x + 9, y + 17) } }) } finally { Object.assign(view, saved); setSubject(); draw() }
    return { image: out.toDataURL('image/png').split(',')[1], clip, duration: r3(total), times }
  }
  // Fixed steps make an agent's test drive repeatable from a reset.
  function drive({ seconds = 1, forward = 0, strafe = 0, fire = false, slash = false, charge = false, burst = false, turn = 0, reset = false } = {}) {
    if (view.subject !== 'play') set({ subject: 'play' })
    if (reset) { play.reset(); view.azimuth = 180 }
    const all = [], p = play.state, was = { felled: p.felled, health: p.health }, seen = [], told = {}
    view.azimuth -= turn; const n = Math.round(Math.min(10, Math.max(.1, seconds)) * 60)
    for (let i = 0; i < n; i++) { play.step(1 / 60, { x: strafe, y: forward, aim: Math.PI - view.azimuth * rad, fire, slash, charge, burst }, doc); clock += 1 / 60; moved += 1 / 60; for (const e of p.events.splice(0)) { told[e.type] = (told[e.type] ?? 0) + 1; heard.push(e); all.push(e) } if (seen.at(-1) !== p.clip) seen.push(p.clip) }
    view.clip = p.clip; view.time = Math.min(p.time, duration()); view.playing = false; onEvents?.(all.slice(-6), doc); draw()
    return { position: [r3(p.x), r3(p.z)], yaw: r3(p.yaw / rad), health: p.health, felled: p.felled, change: { felled: p.felled - was.felled, health: p.health - was.health }, clips: seen, events: told, vesper: p.vesper, heat: r3(p.heat), locked: p.locked, furnace: r3(p.furnace), score: p.score, foes: p.foes.filter(f => !f.out && !f.dead).map(f => ({ kind: f.kind, x: r3(f.x), z: r3(f.z), hp: f.hp, winding: f.wind > 0 })), note: 'Paused on the last frame. Use view with playing true to hand control back to the user.' }
  }
  lens = createLens(renderer, scene, camera)
  await rebuild(doc)
  let onEvents
  return { settled: () => settling, listen: f => { onEvents = f },  drive, prepare, clipList: () => inCast() ? Object.keys(library.ready.clips(view.who)) : clips, view, input, play, set, state, draw, resize, rebuild, inspect, measure, model, screenshot, sheet, duration,
    orbit(dx, dy) { view.azimuth -= dx * .4; view.elevation = Math.min(89, Math.max(-20, view.elevation + dy * .3)) }, zoom(f) { view.distance = Math.min(80, Math.max(.4, view.distance * f)) },
    tick(dt) { clock += dt; lastStep = dt; keepPace(dt); if (view.subject === 'play') { if (!view.playing) return; moved += dt; input.aim = Math.PI - view.azimuth * rad; play.step(dt * view.speed, input, doc); input.slash = input.charge = input.burst = false; const now = play.state.events.splice(0); heard.push(...now); if (now.length) onEvents?.(now, doc); view.clip = play.state.clip; view.time = Math.min(play.state.time, duration()); return } if (view.playing) view.time = (view.time + dt * view.speed) % duration() } }
}
