// The studio owns the clock. The iframe owns the real game's WebGL context,
// packed geometry, Wasm state and bindings. Neither review mode runs a second
// simulation or imports the game's renderer into the studio scene.
import { Raycaster } from 'three'
import { blocks, doors, floors, map } from '../../breakwater/data/map.js'
import { capacity, guns, reserveCapacity } from '../../breakwater/data/guns.js'
import { kin } from '../../breakwater/data/kin.js'
import { runs, SIX_NAMES, DEAD_LETTERS } from '../../breakwater/data/runs.js'
import { refits, winds, kits } from '../../breakwater/data/shop.js'
import { cameraHome, fits } from './review.js'

export const locations = Object.fromEntries([...map.floors.map(f => [f.id, f.name]), ['island', 'Outpost 44']])

// Subject and camera positions in the island's metre coordinates. The
// interior shots leave space under the rafters as the camera rotates.
const shots = {
  yard: [[0, 2.1, 8.5], [-7.8, 2.5, 4.9]],
  boathouse: [[-22, .43, 8], [-16, .75, 13.5]],
  mess: [[-22, .86, -14], [-28.5, 1.8, -9.6]],
  generator: [[0, 1.8, -15], [0, 2.55, -9.9]],
  terrace: [[20.75, 5.2, -16], [26.8, 5.5, -10.6]],
  court: [[26, 3.7, 3], [16.1, 3.2, -.55]],
  cellar: [[22, .4, 18.25], [15.5, .85, 14.7]],
  mole: [[-1.5, 3.3, 30], [-13.2, 3.5, 34.5]],
  reef: [[-24, .65, 20.4], [-30, 1.25, 17.5]],
  gallery: [[27, 20.4, 3], [18.6, 21.3, 8]],
  island: [[0, 3, 6], [-33, 47, 63]]
}
const allDoors = (1 << doors.length) - 1
const radians = Math.PI / 180
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
function orbit(camera, v) {
  const [[x, y, z], [a, b, c]] = shots[v.location]
  const floor = floors.find(f => f.id === v.location)
  const angle = Math.atan2(a - x, c - z) + v.azimuth * radians
  const tilt = Math.atan2(b - y, Math.hypot(a - x, c - z)) + (v.elevation - cameraHome.elevation) * radians
  const pitch = clamp(tilt, -1.48, 1.48), zoom = Math.sqrt(v.zoom)
  const r = Math.hypot(a - x, b - y, c - z) / zoom, span = r * Math.cos(pitch)
  const p = camera.position.set(x + span * Math.sin(angle), y + r * Math.sin(pitch), z + span * Math.cos(angle))
  p.y = Math.max(p.y, floor ? floor.h0 + .48 : 6)
  if (floor?.roof) {
    const [west, north, east, south] = floor.box
    p.x = clamp(p.x, west + .65, east - .65)
    p.z = clamp(p.z, north + .65, south - .65)
  }
  for (const { box: [x0, z0, x1, z1], top } of blocks) {
    if (p.x > x0 - .25 && p.x < x1 + .25 && p.z > z0 - .25 && p.z < z1 + .25) p.y = Math.max(p.y, top + .3)
  }
  if (floor?.roof) p.y = Math.min(p.y, floor.h0 + floor.roof - .55)
  camera.lookAt(x, y, z)
  camera.fov = 54
  camera.zoom = zoom
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return angle
}

// game.html is served by the local studio. Its prelude isolates storage,
// audio and controllers before any game module can read them. Omit ?go so
// boot never asks the browser for pointer lock or starts a night by itself.
async function loadGame(frame) {
  frame.inert = true
  frame.src = '/design/breakwater/game.html?seed=11&share=.8'
  const deadline = performance.now() + 60000
  while (performance.now() < deadline) {
    const win = frame.contentWindow, doc = frame.contentDocument
    if (!win || !doc) throw Error('Breakwater needs a same-origin studio frame.')
    if (doc.documentElement?.dataset.ready) {
      const bw = win.bw
      if (!bw) throw Error('Open the studio on localhost or 127.0.0.1 to review Breakwater.')
      bw.hold(true)
      await Promise.all([bw.parts.world.rest, bw.parts.hands.rest])
      return bw
    }
    const warning = doc.querySelector('#line')?.textContent
    if (warning?.includes('could not start')) throw Error(warning)
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw Error('Timed out loading the Breakwater scene.')
}

// A shadow mesh alone is not evidence that the renderer submitted a body.
// Count each actor once across wardrobe pieces and overlapping detail levels.
// This is a draw list, independent of occlusion by scenery.
export function submittedBodies(root) {
  const rows = new Set()
  if (root?.visible) for (const mesh of root.children) {
    if (!mesh.visible || mesh.castShadow) continue
    const { attributes, instanceCount } = mesh.geometry
    for (let i = 0; i < instanceCount; i++) rows.add(attributes.pick.getX(i))
  }
  return rows
}

export async function createIsland({ frame }) {
  const bw = await loadGame(frame)
  const win = frame.contentWindow, doc = frame.contentDocument
  const { camera, controls, renderer, scene, parts, state, lens } = bw
  const { world, light } = parts, canvas = renderer.domElement, w = state.world
  const ray = new Raycaster()
  let setup = '', shown = '', lighting = '', subject, current, active = false, locked = false
  let yaw = 0, pitch = 0, time = 0
  const hidden = []
  // Only the focused, running playtest should respond to a controller.
  if (win.navigator) Object.defineProperty(win.navigator, 'getGamepads', {
    value: () => active && doc.hasFocus() ? navigator.getGamepads?.() ?? [] : []
  })
  bw.keep.taught = 9
  bw.sound.volume(0)
  const menu = doc.getElementById('menu')
  const reading = () => doc.body.dataset.view === 'details' || doc.body.dataset.view === 'branch'
  menu.hidden = true
  doc.activeElement?.blur()

  function release() {
    active = locked = false
    menu.hidden = true
    controls.clear()
    if (doc.pointerLockElement) doc.exitPointerLock()
    frame.inert = true
    if (frame.ownerDocument.activeElement === frame) frame.blur()
  }
  function pause() {
    if (!active) return
    release()
    frame.dispatchEvent(new Event('islandpause'))
  }
  // Escape returns to the studio rather than opening a second pause menu.
  // The frame is inert while paused, so shortcuts stay in the editor.
  win.addEventListener('keydown', e => {
    if (!active || e.code === 'Escape' || e.code === 'Tab') {
      e.stopImmediatePropagation()
      if (active) {
        e.preventDefault()
        if (doc.body.dataset.view==='details') bw.menu.back()
        else pause()
      }
    }
  }, true)
  win.addEventListener('blur', e => {
    if (e.target !== win) return
    e.stopImmediatePropagation()
    pause()
  }, true)
  // The host's resize observer can fire before the iframe has resized
  // its WebGL targets. Repaint the paused image after the game's listener.
  win.addEventListener('resize', () => {
    if (current && !current.playing && !frame.hidden && win.innerWidth && win.innerHeight) pose(current, 0)
  })
  doc.addEventListener('pointerlockchange', () => {
    if (locked && !doc.pointerLockElement && !reading()) pause()
    locked = !!doc.pointerLockElement
  }, true)

  // Hide the actor, particles and effects on a location scout. Keep the
  // existing light set so switching views never rebuilds the shaders.
  function showScene(mapOnly) {
    for (const o of hidden) o.visible = true
    hidden.length = 0
    if (!mapOnly) return
    for (const o of scene.children) {
      if (!o.visible || o === world.root || o === parts.water.mesh || o.isLight ||
          ['sky', 'rain', 'splashes'].includes(o.name)) continue
      o.visible = false
      hidden.push(o)
    }
  }
  const signature = v => v.subject === 'play'
    ? [v.subject, v.seed, v.run, v.route, v.legacy, v.wind, v.kit, v.round, v.gun, v.mods, v.refit, v.open, v.power].join('/')
    : [v.subject, v.seed].join('/')
  function start(v) {
    release()
    const issue = v.subject === 'play' && guns[v.gun]?.rack ? +v.gun : 1
    const mode=v.subject==='play' ? v.run : 0
    // Only the most recent decision affects a chapter's rules. Supply
    // the preceding route slots for Watch without touching the save.
    // The same review link must start with the same pressure and gear
    // regardless of the keeper's current profile or completed stories.
    const preview = v.subject==='play' ? { mode, weapon:issue, wind:v.wind, kit:v.kit, seed:v.seed } : undefined
    if (mode>1 && mode!==DEAD_LETTERS && v.legacy) {
      const voyage=Array(mode-1).fill(1)
      voyage[mode-2]=v.legacy
      preview.voyage=voyage
    }
    bw.begin(v.seed, preview, issue, mode)
    bw.menu.setView(0)
    parts.impact.step(1, null, true)
    parts.flares.step(1)
    subject = v.subject
    setup = signature(v)
    shown = lighting = ''
    camera.zoom = 1
    doc.body.dataset.view = subject
    showScene(subject === 'map')
    if (subject !== 'play') return
    // Start equipped, skipping the normal .32 s spawn holster so even
    // the first single-step can accept a trigger press.
    Object.assign(state.me, { slot: 0, act: 0, act_t: 0, act_len: 0 })
    const arm = state.arms[0]
    if (v.run===DEAD_LETTERS) {
      // Keep the issued refit, extended magazine and rapid fire.
      arm.mods |= fits(arm.id) & v.mods
    } else if (v.run===SIX_NAMES) {
      // Watch hands out both guns and fits the active pair for this wave.
      bw.ask(5, v.round | v.route<<8)
      arm.mods |= fits(arm.id) & v.mods
      Object.assign(state.me, { slot:0, act:0, act_t:0, act_len:0 })
    } else {
      Object.assign(arm, { id:v.gun, refit:+((v.refit || v.run===3) && !!refits[v.gun]), mods:fits(v.gun) & v.mods, charge:1 })
    }
    arm.mag = capacity(arm)
    arm.reserve = reserveCapacity(arm)
    if (v.run && v.run!==SIX_NAMES && v.run!==DEAD_LETTERS) bw.ask(5, v.round | v.route<<8)
    else if (!v.run) {
      w.open = v.open ? allDoors : 0
      w.power = +v.power
      bw.ask(3, v.round)
    }
    // Snap the requested doors and their signs into place on frame zero.
    world.step({ state, camera, dt: 0, calm: true, events: [{ tag: 66 }] })
    yaw = controls.look.yaw
    pitch = controls.look.pitch
  }
  function render() {
    const play = subject === 'play'
    const hurt = play ? clamp(1 - state.me.hp / state.me.hp_max, 0, 1) * .75 : 0
    lens.render({ keyDir: light.key, clock: time, hurt, aim: play ? state.me.aim : 0 })
  }
  function scout(v, dt) {
    const yaw = orbit(camera, v)
    const p = camera.position
    const me = { x: p.x, y: p.y - 1.6, z: p.z, yaw }
    // Keep the sun's 50 m shadow box over the island in the aerial view.
    if (v.location === 'island') Object.assign(me, { x: 9 * Math.sin(me.yaw), z: 5 + 9 * Math.cos(me.yaw) })
    const key = [v.location, v.night, v.power, v.open].join('/')
    // Change the light without applying later rounds' storm damage.
    w.round = w.phase = w.shut = 0
    w.clock = time
    w.open = v.open ? allDoors : 0
    w.power = +v.power
    w.sweep = time * Math.PI / 6
    w.water = v.location === 'reef' ? map.tide.ebb : map.tide.half
    const f = { state, me, camera, dt, clock: time, real: dt, calm: true, foes: [], events: [] }
    // Mark the power change so enamel signs update even on a frozen clock.
    if (lighting !== key) f.events.push({ tag: 66 })
    world.step(f)
    // Keep close casts detailed and distant roofs intact in the aerial shot.
    // The game's visibility and shadow budgets still select the draw lists.
    for (const { kept } of world.batches) for (const { detail: d } of kept) {
      if (!d.visible) continue
      if (d.center.distanceToSquared(p) < 14 * 14 * v.zoom) d.draw = 0
      else if (d.architecture || d.high) d.draw = Math.min(d.draw, 2)
    }
    w.round = v.night ? 8 : 0
    parts.water.step(f)
    parts.weather.step(f)
    if (lighting !== key) {
      // Warm only the light integrator. Two passes refresh the alternating
      // shadow maps and the newly selected lamps without advancing a tick.
      lighting = key
      lens.reset()
      const warm = { ...f, dt: 3, real: 3 }
      w.clock = 0
      light.step(warm)
      light.step(warm)
      w.clock = time
    }
    light.step(f)
    if (!dt) light.sun.shadow.needsUpdate = true
    render()
  }
  function play(v, dt) {
    if (active && !v.playing) release()
    active = v.playing
    if (frame.inert === active) frame.inert = !active
    if (!reading() || !active && doc.body.dataset.view !== 'branch') doc.body.dataset.view = 'play'
    if (!active) {
      controls.look.yaw = yaw + v.azimuth * radians
      controls.look.pitch = clamp(pitch + (v.elevation - cameraHome.elevation) * radians, -1.45, 1.45)
    }
    camera.zoom = active ? 1 : v.zoom
    // The game consumes at most three fixed 60 Hz ticks per draw. Split
    // larger studio steps instead of silently losing time at double speed.
    while (dt > .05) { bw.draw(.05); dt -= .05 }
    bw.draw(dt)
    if (active) {
      yaw = controls.look.yaw - v.azimuth * radians
      pitch = controls.look.pitch - (v.elevation - cameraHome.elevation) * radians
    }
    // Details and mission branches suspend Watch until answered. Pausing
    // the studio mid-decision keeps the same question on resume.
    const reveal = active && reading()
    if (menu.hidden === reveal) {
      menu.hidden = !reveal
      if (reveal) menu.querySelector('#start, #pick0')?.focus({ preventScroll:true })
    }
    if (doc.body.dataset.view !== 'play' && !reading()) pause()
  }
  function pose(v, dt = 0) {
    current = v
    if (signature(v) !== setup) start(v)
    const key = [canvas.width, canvas.height, v.location, v.azimuth, v.elevation, v.zoom,
      v.open, v.power, v.night, v.playing, v.time].join('/')
    if (!dt && key === shown) return
    time = v.time
    if (subject === 'map') scout(v, dt)
    else play(v, dt)
    shown = key
  }
  const position = o => [o.x, o.y, o.z].map(n => +n.toFixed(3))
  function inspect(x, y) {
    // A ray against the static island would pick the wall *behind* a
    // first-person weapon or a running actor. Keep a playtest pin neutral.
    if (subject === 'play') return { part:'Playtest frame', position:'Player at ' + position(state.me).join(', ') + ' m' }
    ray.setFromCamera({ x: 2 * x - 1, y: 1 - 2 * y }, camera)
    // The sea is displaced in the vertex shader. Its flat CPU mesh at
    // y = 0 would pick water through the dry station floor.
    const hit = ray.intersectObject(world.root).find(({ object }) => {
      for (let o = object; o; o = o.parent) if (!o.visible) return false
      return true
    })
    const water = (w.water - camera.position.y) / ray.ray.direction.y
    const sea = water > 0 && water < (hit?.distance ?? camera.far)
    if (!hit && !sea) return null
    const point = sea ? ray.ray.at(water, camera.position.clone()) : hit.point
    const entry = sea ? null : world.batches.find(({ b }) => b === hit.object)?.kept[hit.batchId]
    const name = sea ? 'sea' : entry?.o.name ?? hit.object.name
    const form = entry?.o.form
    let source = 'place/signs.js'
    if (form) {
      const file = form >= 140 ? 'props' : form === 113 || form >= 119 ? 'works' : 'walls'
      source = 'blood/forge/' + file + '.blood'
    } else if (sea) source = 'place/water.js'
    else if (hit.object.userData.mount) source = 'place/racks.js'
    else if (name === 'floor' || name === 'rock') source = 'place/land.js'
    return { part: name || 'Station sign', source: 'breakwater/' + source,
      position: point.toArray().map(x => +x.toFixed(2)).join(', ') + ' m',
      ...(entry && { pack: entry.o.pack, form }) }
  }
  return {
    pose, inspect,
    snapshot() {
      if (subject !== 'play') return
      const bodies = submittedBodies(parts.horde.mesh)
      return {
        ...(state.mission.mode ? { run:runs[state.mission.mode].name, route:state.mission.route, legacy:state.mission.legacy, wave:w.round, post:state.mission.post } : {}),
        wind:winds[current.wind].name, kit:kits[current.kit].name, round:w.round,
        ...(state.mission.mode===DEAD_LETTERS ? { score:state.mission.scores[0], marks:state.mission.secured, bell:state.mission.stage, ticks:state.mission.progress, opportunity:!!state.mission.inside } : {}),
        tick:state.input.seq, player:position(state.me), yaw:controls.look.yaw, pitch:controls.look.pitch,
        foes:state.foes.flatMap((f, row) => f.on ? [{ row, name:kin[f.kind]?.name, seed:f.seed,
          state:f.state, position:position(f), hp:f.hp, submitted:bodies.has(row) }] : [])
      }
    },
    reset(v) { start(v); pose(v, 0) },
    sleep() { current = null; release(); setup = shown = '' },
    metrics() {
      const view = subject === 'map' ? { Light: w.round ? 'Night' : 'Dusk', Power: w.power ? 'On' : 'Off', Doors: w.open ? 'Open' : 'Closed' }
        : { ...(state.mission.mode ? { Run:runs[state.mission.mode].name } : {}), Wind:winds[current.wind].name,
            ...(state.mission.mode===DEAD_LETTERS ? { Bell:state.mission.stage, Score:state.mission.scores[0], Marks:state.mission.secured } : { Round:w.round }), Health: Math.max(0, Math.ceil(state.me.hp)), Weapon: guns[state.arms[state.me.slot].id]?.name,
            Ammo: state.arms[state.me.slot].mag, Enemies: state.foes.filter(o => o.on && o.state !== 8).length,
            'Body rows': submittedBodies(parts.horde?.mesh).size }
      return { ...view, Draws: lens.frame.calls, Triangles: lens.frame.triangles }
    },
    capture(width = canvas.width) {
      // A WebGL canvas may be cleared after composition. Redraw only its
      // lens, never the rules, then copy synchronously inside this frame.
      render()
      const copy = doc.createElement('canvas')
      copy.width = width
      copy.height = Math.max(1, Math.round(width * canvas.height / canvas.width))
      const ctx = copy.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(canvas, 0, 0, copy.width, copy.height)
      return copy
    }
  }
}
