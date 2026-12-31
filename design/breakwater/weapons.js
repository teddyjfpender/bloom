// The workshop plays real Watch input through the same hands rig as the game.
// Keep simulation time independent from orbit, zoom and the renderer's clock.
import * as T from 'three'
import { held, load, rooms } from '../../breakwater/abi.js'
import { packDeck } from '../../breakwater/data/deck.js'
import { acceptsMod, capacity, guns, modDeck, RELOAD, reserveCapacity, zoomFor } from '../../breakwater/data/guns.js'
import { heightAt } from '../../breakwater/data/map.js'
import { refits } from '../../breakwater/data/shop.js'
import { createHands } from '../../breakwater/arms/hands.js'
import { createEye } from '../../breakwater/view/eye.js'
import { kinds, room } from '../../breakwater/arms/skin.js'
import { assemble, handContacts, keeper, kits } from '../../breakwater/arms/weapons.js'

const hz = 60
const hardware = [1, 2, 8, 256, 4]
function loadout(v) {
  const id = guns[v.gun]?.name ? +v.gun : 20
  let mods = 0
  for (const { bit } of modDeck) if (v.mods & bit && acceptsMod(id, bit)) mods |= bit
  return { id, refit: v.refit && refits[id] ? 1 : 0, mods }
}
function duration(v) {
  const arm = loadout(v), g = guns[arm.id]
  if (v.clip === 'reload' && g.reserve) {
    const speed = arm.mods & RELOAD ? .7 : 1
    const reload = g.single ? Math.ceil(.28 * speed * hz) + Math.ceil(g.reload * speed * hz) * capacity(arm) : Math.ceil(g.reload * speed * hz)
    return (reload + 42) / hz
  }
  return { idle: 4, inspect: 2.25, reload: 2.25, aim: 2.4, fire: 2.1, sprint: 2.4 }[v.clip] ?? 4
}
function input(clip, tick, gun) {
  if (tick < 10) return 0
  if (clip === 'reload' && gun.reserve) return tick === 10 ? held.reload : 0
  if (clip === 'inspect' || clip === 'reload') return tick === 10 ? held.inspect : 0
  if (clip === 'sprint') return tick < 108 ? held.sprint : 0
  if (clip === 'aim') return tick < 111 ? held.aim : 0
  if (clip === 'fire' && tick < 75) {
    if (gun.auto || gun.machine) return held.fire
    return (tick - 10) % 28 === 0 ? held.fire : 0
  }
  return 0
}

// Backwards seeks replay a bounded clip, including the springs' pre-roll.
// This also restores burst timers, bolt travel, grip IK and single-shell reloads.
export function weaponTimeline(watch, step, reset) {
  const [deck, state] = rooms(watch, ['Deck'], ['State', watch.watch_words() >>> 0])
  const { me, world, input: controls } = state, arm = state.arms[0]
  let previous, frame, shots
  return function seek(v) {
    const spec = loadout(v), gun = guns[spec.id]
    const key = [spec.id, spec.refit, spec.mods, v.seed, v.clip].join('/')
    const end = Math.round(Math.min(duration(v), Math.max(0, v.time || 0)) * hz)
    if (key !== previous || end < frame) {
      reset()
      state.u.fill(0)
      packDeck(deck, v.seed ?? 11)
      watch.boot(state.ptr, deck.ptr)
      Object.assign(world, { phase_t: 1e6, left: 9, power: 1 })
      Object.assign(me, { slot: 0, act: 0, x: 3, z: 14, y: heightAt(3, 14) })
      Object.assign(arm, spec, { charge: 1, mag: capacity(spec), reserve: reserveCapacity(spec) })
      controls.yaw = controls.pitch = 0
      frame = -31
      shots = 0
      previous = key
    }
    while (frame < end) {
      const down = input(v.clip, ++frame, gun)
      // Empty the chamber only after pre-roll. Watch auto-loads on empty.
      if (down & held.reload) arm.mag = 0
      controls.pressed = down & ~controls.held
      controls.held = down
      controls.move_y = down & held.sprint ? 1 : 0
      controls.seq = frame + 31
      watch.tick(state.ptr)
      const events = state.events.slice(0, state.event_count)
      for (const e of events) if (e.tag === 1 && !e.a) shots++
      step({ frame, dt: 1 / hz, me, state, events, look: { yaw: 0, pitch: 0 }, view: { body: false }, water: -3, clock: controls.seq / hz })
    }
    return { me, arm, frame, shots }
  }
}

const materials = Object.fromEntries(Object.entries(kinds).map(([kind, id]) => [id, kind]))
const castSource = 'breakwater/blood/forge/arms.blood'
const count = g => Math.min(g.index.count, g.drawRange.count)
// Keep per-bone extents for joint markers and casting spans for part picking.
function partsFor(mesh, list, forms) {
  const { position, rig } = mesh.geometry.attributes
  const boxes = new Map(), spans = []
  const p = new T.Vector3()
  let end = 0
  for (const item of list) {
    end += item.mesh.position.length / 3
    spans.push({ end, ...forms.get(item.mesh.source ?? item.mesh) })
  }
  for (let i = 0; i < position.count; i++) {
    const b = rig.getZ(i) > 127 ? rig.getY(i) : rig.getX(i)
    if (!boxes.has(b)) boxes.set(b, new T.Box3())
    boxes.get(b).expandByPoint(p.fromBufferAttribute(position, i))
  }
  // The game's depth shader follows the same skin matrices without the
  // material's derivative-based surface detail, which is undefined on lines.
  const wire = new T.MeshBasicMaterial({ wireframe: true, color: mesh.material.transparent ? 0xffbe74 : 0x86d3e2, transparent: true, opacity: .68, depthWrite: false })
  const backing = new T.MeshBasicMaterial({ color: 0x101b29, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  wire.onBeforeCompile = backing.onBeforeCompile = mesh.customDepthMaterial.onBeforeCompile
  const edges = new T.Mesh(mesh.geometry, wire)
  edges.renderOrder = 6
  edges.visible = edges.frustumCulled = false
  mesh.add(edges)
  return { boxes, spans, edges, backing, solid: mesh.material }
}
const labels = ['Receiver', 'Feed', 'Action', 'Mechanism', 'Mechanism', 'Mechanism', 'Mechanism', 'Mechanism', 'Mechanism', 'Mechanism', 'Ammunition', 'Ammunition', 'Trigger', 'Magazine extension', 'Rapid fire', 'Muzzle brake', 'Light stock', 'Fast reload']
const castNames = {
  301: 'Barrel', 302: 'Cylinder', 303: 'Hammer', 304: 'Trigger', 306: 'Bolt', 307: 'Front sight',
  311: 'Pump', 312: 'Rear sight', 315: 'Magazine', 316: 'Charging handle', 317: 'Aperture sight',
  319: 'Drum', 320: 'Anchor', 321: 'Crank', 323: 'Inner coil', 324: 'Dial', 325: 'Needle',
  327: 'Shutter', 328: 'Mantle', 331: 'Stake', 335: 'Lever', 339: 'Barrel', 340: 'Lead',
  347: 'Round', 348: 'Round', 349: 'Shell', 372: 'Slide', 373: 'Lever', 374: 'Breech',
  375: 'Barrel', 376: 'Scope', 377: 'Belt feed', 380: 'Magazine', 382: 'Selector'
}
function partName(b, form, tag) {
  if (tag === 9) return 'Reticle'
  if (form >= 361 && form <= 370) return 'Refit'
  if (b < 69 && castNames[form]) return castNames[form]
  if (b === 79) return 'Compass'
  if (b >= 56) return labels[b - 56] || 'Accessory'
  const i = b % 18
  const digit = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'][Math.floor((i - 3) / 3)]
  return (b < 18 ? 'Right ' : 'Left ') + (['upper arm', 'forearm', 'hand'][i] || digit?.toLowerCase() || 'sleeve')
}

function guides(scene) {
  const line = new T.BufferGeometry(), point = new T.BufferGeometry()
  for (const [g, n] of [[line, 160], [point, 80]]) g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage))
  const style = { depthTest: false, depthWrite: false, transparent: true }
  const links = new T.LineSegments(line, new T.LineBasicMaterial({ ...style, color: 0x8de6e0, opacity: .85 }))
  const dots = new T.Points(point, new T.PointsMaterial({ ...style, size: 5, sizeAttenuation: false, color: 0xffcc88 }))
  for (const [i, o] of [links, dots].entries()) {
    o.renderOrder = 10 + i
    o.frustumCulled = o.visible = false
    scene.add(o)
  }
  return (joints, show) => {
    dots.visible = links.visible = show
    if (!show) return
    let l = 0, n = 0
    for (const [b, p] of joints) {
      const digitRoot = b % 18 >= 3 && b % 3 === 0
      const parent = b === 79 ? 19 : b >= 56 ? 56 : b % 18 === 0 ? b : digitRoot ? b - b % 18 + 2 : b - 1
      p.toArray(point.attributes.position.array, 3 * n++)
      if (b !== parent && joints.has(parent)) {
        p.toArray(line.attributes.position.array, 3 * l++)
        joints.get(parent).toArray(line.attributes.position.array, 3 * l++)
      }
    }
    line.setDrawRange(0, l)
    point.setDrawRange(0, n)
    line.attributes.position.needsUpdate = point.attributes.position.needsUpdate = true
  }
}

// An event-locked muzzle cue for frame stepping. The game's full effects
// system also spawns world-space debris with a non-replayable random stream.
function muzzleCue(scene, camera, actor) {
  const fade = { value: 0 }, turn = { value: 0 }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    uniforms: { fade, turn },
    vertexShader: `varying vec2 p;
      void main() {
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 p;
      uniform float fade,turn;
      void main() {
        float r=length(p), a=atan(p.y,p.x)+turn;
        float spike=pow(abs(cos(3.*a)),12.)*(.65+.35*sin(a*5.));
        float hot=exp(-4.2*r/(.26+spike));
        vec3 rgb=vec3(1.,.48,.12)*.64*exp(-5.*r)+vec3(1.,.84,.5)*hot*2.5;
        gl_FragColor=vec4(rgb,fade*(1.-smoothstep(.76,1.,r)));
      }`
  }))
  plane.visible = false
  plane.renderOrder = 5
  scene.add(plane)
  const dir = new T.Vector3(), origin = new T.Vector3()
  return (v, age, arm, shots) => {
    const broad = guns[arm.id].pellets > 1, life = broad ? .055 : .033
    plane.visible = !reduced.matches && (v.intensity ?? 1) >= .75 && v.light !== 'dusk' && v.clip === 'fire' && shots > 0 && age < life && (!v.overlay || v.overlay === 'none')
    if (!plane.visible) return
    actor.place(56, dir.set(0, 0, -1)).sub(actor.place(56, origin.set(0, 0, 0))).normalize()
    plane.position.copy(actor.muzzle).addScaledVector(dir, .006)
    plane.quaternion.copy(camera.quaternion)
    plane.scale.setScalar((broad ? .07 : .048) * (1 - .3 * age / life))
    fade.value = .44 * (1 - age / life)
    turn.value = (v.seed || 0) + shots * 2.4
  }
}

async function wasm(name) {
  const r = await fetch(new URL('../../breakwater/wasm/' + name + '.wasm', import.meta.url))
  if (!r.ok) throw Error('Cannot load ' + name + ' (' + r.status + ')')
  return load(await r.arrayBuffer())
}

export async function createWeapons({ scene, camera, renderer, foundry }) {
  const [watch, hands] = await Promise.all([wasm('watch'), wasm('hands')])
  const [pack] = rooms(hands, ['HandsPack'])
  const player = new T.PerspectiveCamera()
  // Picking spans, wireframes and joint guides use each variant's exact vertex order.
  const actor = createHands({ scene, camera: player, foundry, separateRefits: true, hands: { pack, run: () => hands.hands(pack.ptr) } })
  await actor.rest
  const forms = new Map(), parts = new WeakMap(), joints = new Map(), overlay = guides(scene)
  const get = (form, layer) => {
    const mesh = foundry.get(form, layer)
    if (mesh) forms.set(mesh, { form, layer })
    return mesh
  }
  parts.set(actor.arms, partsFor(actor.arms, keeper(get).arms, forms))
  let eye, rest, skeleton, metrics = {}, active = []
  const keyLight = scene.children.find(o => o.isDirectionalLight), cue = muzzleCue(scene, camera, actor)
  let take, recording
  const live = []
  function sample(meshes, points, stride = 73) {
    let n = 0
    for (const mesh of meshes) {
      const g = mesh.geometry, { position, rig } = g.attributes
      const m = pack.bones
      for (let i = 0, end = count(g); i < end; i += stride) {
        const j = g.index.getX(i), b = rig.getZ(j) > 127 ? rig.getY(j) : rig.getX(j), k = b * 12
        if (!(m[k] || m[k + 1] || m[k + 2])) continue
        const p = points[n++] ??= new T.Vector3()
        actor.place(b, p.fromBufferAttribute(position, j))
      }
    }
    points.length = n
    return points
  }
  const seek = weaponTimeline(watch, args => {
    const { me, state, dt, look } = args
    eye.step(dt, me, look, { zoom: 1 + zoomFor(state.arms[0].id) * me.aim })
    // Anchor the eye to the studio plinth during a run.
    player.position.set(0, 1.6, 0)
    player.updateMatrixWorld()
    actor.step(args)
    if (recording && args.frame > 0 && args.frame % 6 === 0) {
      const meshes = current(state.arms[0]).all
      take.points.push(...sample([...meshes, actor.arms], [], 839))
    }
    if (args.frame === 0) {
      const gun = state.arms[0], set = current(gun)
      const points = sample(set.all, [])
      // All fittings, magazines and moving subassemblies contribute to framing.
      // Holding the rest fit through a take keeps the camera out of the recoil.
      rest = { weapon: points, held: points.concat(sample([actor.arms], [])) }
    }
  }, () => {
    actor.reset()
    eye = createEye(player)
  })

  function current(arm) {
    return actor.sets.get(arm.id + ':' + arm.refit) ?? actor.sets.get(arm.id + ':0')
  }
  function frame(v, arm) {
    camera.near = .008
    camera.zoom = v.zoom || 1
    if (v.grip === 'first') {
      camera.position.copy(player.position)
      camera.quaternion.copy(player.quaternion)
      camera.fov = 2 * Math.atan(Math.tan(eye.wide * Math.PI / 360) / camera.aspect) * 180 / Math.PI
    } else {
      camera.fov = 31
      const heldView = v.grip === 'held'
      const az = ((v.azimuth || 0) + (heldView ? 117 : -121)) * Math.PI / 180
      const el = (10 + (v.elevation ?? 8) * .9) * Math.PI / 180
      const radial = new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - el, az)
      const aim = new T.Vector3(), tan = Math.tan(camera.fov * Math.PI / 360)
      let distance
      if (v.focus && v.focus !== 'weapon') {
        if (v.focus === 'muzzle') {
          aim.copy(actor.muzzle)
        } else {
          if (v.focus === 'grip') aim.set(0, -.04, 0)
          else {
            const rear = { 2: -.122, 3: .019, 4: .06, 16: .05, 20: .094 }
            const sight = { 16: .08, 20: .08, 21: .055, 22: .072, 23: .096, 24: .081, 25: .082, 26: .073 }
            aim.set(0, sight[arm.id] ?? .05, rear[arm.id] ?? 0)
          }
          actor.place(56, aim)
        }
        distance = Math.max(.27 / camera.aspect, v.focus === 'grip' ? .22 : .15) * .64 / tan
      } else {
        const key = [az, el, camera.aspect, heldView].join('/')
        const fitView = points => {
          const right = new T.Vector3().crossVectors(camera.up, radial).normalize()
          const up = new T.Vector3().crossVectors(radial, right)
          const mid = new T.Box3().setFromPoints(points).getCenter(new T.Vector3())
          // Fit the two pairs of perspective frustum planes independently.
          const fit = (axis, slope) => {
            let lo = Infinity, hi = -Infinity
            const z = radial.dot(mid)
            for (const p of points) {
              const d = (p.dot(radial) - z) * slope, x = p.dot(axis)
              lo = Math.min(lo, x - d)
              hi = Math.max(hi, x + d)
            }
            return { shift: (hi + lo) * .5 - mid.dot(axis), range: (hi - lo) / (2 * slope) }
          }
          const x = fit(right, tan * camera.aspect * .82), y = fit(up, tan * .76)
          return { target: mid.addScaledVector(right, x.shift).addScaledVector(up, y.shift), distance: Math.max(x.range, y.range) }
        }
        if (rest.key !== key) {
          rest.fit = fitView(heldView ? rest.held : rest.weapon)
          rest.key = key
        }
        const follow = ['inspect', 'aim', 'sprint', 'reload'].includes(v.clip)
        let fit = rest.fit
        if (follow && heldView) {
          if (take.view !== key) {
            take.fit = fitView(take.points)
            take.view = key
          }
          fit = take.fit
        } else if (follow) fit = fitView(sample(active, live))
        // Don't push in as a long barrel turns towards the camera.
        distance = Math.max(rest.fit.distance, fit.distance)
        aim.copy(fit.target)
      }
      camera.position.copy(radial).multiplyScalar(distance).add(aim)
      camera.lookAt(aim)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  function pose(v) {
    // Fit the held take once. Reframing around each pose makes a planted
    // shoulder swing when the other hand reaches down for a magazine.
    if (v.grip === 'held' && ['inspect', 'aim', 'sprint', 'reload'].includes(v.clip)) {
      const key = [v.gun, v.mods, v.refit, v.seed, v.clip].join('/')
      if (take?.key !== key) {
        seek({ ...v, time: 0 })
        take = { key, points: rest.held.slice() }
        recording = true
        seek({ ...v, time: duration(v) })
        recording = false
      }
    }
    const { arm, me, shots, frame: tick } = seek(v)
    const kit = current(arm)
    if (!parts.has(kit.all[0])) {
      const { solid, glass } = assemble(kits[arm.id], get, !!arm.refit, true)
      kit.all.forEach((m, i) => parts.set(m, partsFor(m, i ? glass : solid, forms)))
    }
    actor.arms.visible = v.grip !== 'weapon'
    active = actor.arms.visible ? [...kit.all, actor.arms] : kit.all
    if (actor.arms.visible) handContacts(pack.bones, room.contacts.value)
    else room.contacts.value.fill(0)
    // Lighting controls can change while the simulation is paused.
    if (keyLight) room.moonHue.value.copy(keyLight.color).multiplyScalar(keyLight.intensity * .5)
    room.skyHue.value.setRGB(.32, .41, .55).multiplyScalar(v.intensity ?? 1)
    room.landHue.value.setRGB(.13, .105, .08).multiplyScalar(v.intensity ?? 1)
    room.inside.value = 0
    room.wet.value = .13
    joints.clear()
    let triangles = 0
    for (const mesh of active) {
      const part = parts.get(mesh)
      part.edges.visible = v.overlay === 'wireframe'
      mesh.material = part.edges.visible ? part.backing : part.solid
      mesh.skin.own.held.value = v.grip === 'first' ? 1 : 0
      triangles += count(mesh.geometry) / 3
      for (const [b, box] of parts.get(mesh).boxes) {
        const i = 12 * b, m = pack.bones
        if (!(m[i] || m[i + 1] || m[i + 2])) continue
        if (b >= 69 && b <= 73 && !(arm.mods & hardware[b - 69])) continue
        if (!joints.has(b)) joints.set(b, actor.place(b, box.getCenter(new T.Vector3())))
      }
    }
    frame(v, arm)
    cue(v, pack.eye[2], arm, shots)
    skeleton = v.overlay === 'skeleton'
    overlay(joints, skeleton)
    metrics = {
      Model: arm.refit ? refits[arm.id] : guns[arm.id].name,
      Loaded: arm.mag + ' / ' + capacity(arm),
      ...(v.clip === 'fire' && !guns[arm.id].machine ? { Shots: shots }
        : v.clip === 'sprint' ? { Speed: Math.hypot(me.vx, me.vz).toFixed(1) + ' m/s' }
        : v.clip === 'reload' ? { Reserve: arm.reserve }
        : { Aim: Math.round(me.aim * 100) + '%' }),
      Tick: tick, Joints: joints.size, Triangles: Math.round(triangles)
    }
  }

  function inspect(x, y) {
    const cursor = new T.Vector2(2 * x - 1, 1 - 2 * y), ray = new T.Raycaster()
    ray.setFromCamera(cursor, camera)
    let closest = Infinity, result = null
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3()
    let near = 21
    for (const [joint, point] of joints) {
      p.copy(point).project(camera)
      if (Math.abs(p.z) > 1) continue
      const d = .5 * Math.hypot((p.x - cursor.x) * renderer.domElement.clientWidth, (p.y - cursor.y) * renderer.domElement.clientHeight)
      if (d < near) {
        near = d
        result = { part: partName(joint), joint, source: 'breakwater/blood/hands/hands.blood' }
      }
    }
    if (skeleton && near < 10) return result
    for (const mesh of active) {
      // A stock Three raycast sees bind space. Resolve the same two matrices
      // that the skin shader uses, on clicks only, over the live fitted index.
      const g = mesh.geometry, { position, rig } = g.attributes
      const vertex = (i, out) => {
        const blend = rig.getZ(i) / 255
        actor.place(rig.getX(i), out.fromBufferAttribute(position, i))
        if (blend) out.lerp(actor.place(rig.getY(i), q.fromBufferAttribute(position, i)), blend)
        return out
      }
      const indices = g.index.array
      for (let n = 0, end = count(g); n < end; n += 3) {
        const i = indices[n]
        if (!ray.ray.intersectTriangle(vertex(i, a), vertex(indices[n + 1], b), vertex(indices[n + 2], c), false, p)) continue
        const d = ray.ray.origin.distanceTo(p)
        if (d >= closest || d < camera.near) continue
        closest = d
        const joint = rig.getZ(i) > 127 ? rig.getY(i) : rig.getX(i)
        const k = mesh.skin.own.way.value[rig.getW(i) % 16].y
        const { form, layer } = parts.get(mesh).spans.find(s => s.end > i)
        result = { part: partName(joint, form, rig.getW(i) >> 4), joint, material: materials[k], form, layer, source: castSource }
      }
    }
    return result
  }
  return { pose, duration, inspect, metrics: () => metrics }
}
