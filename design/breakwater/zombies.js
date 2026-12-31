// Scrub the same Blood bodies the game draws. Only the current take is kept.
// The private springs, foot plants and ragdoll constraints advance in order,
// even when the playhead jumps backwards or steps across the killing frame.
import * as T from 'three'
import { load, rooms } from '../../breakwater/abi.js'
import { kin } from '../../breakwater/data/kin.js'
import { createHorde } from '../../breakwater/dead/horde.js'
import { groups, grainOf, layerNames } from '../../breakwater/dead/castings.js'
import { grain, layGrain } from '../../breakwater/place/surface.js'
import { open } from '../../breakwater/place/open.js'

const hz = 120, dt = 1 / hz, bones = 22, words = 368, body = 32 * words
const rad = Math.PI / 180
const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t) }
// Watch's action numbers, wind-up and recovery (watch/dead_kinds.blood).
const attacks = [
  [2, kin[0].windup, kin[0].recover, 'Lunge'], [4, .70, .95, 'Pounce'],
  [5, 1.20, .90, 'Call'], [6, .90, 1.50, 'Charge'],
  [7, 1, 1, 'Cast net'], [8, .80, .60, 'Swell'],
  [1, kin[6].windup, kin[6].recover, 'Rake'], [10, .90, 1, 'Slam']
]
// In frame_gait, stride = fixed length in body units + speed * seconds.
// Cut at a whole number of strides so neither support foot skips at the seam.
const strides = [[.66, .42, 1.1], [.70, .45, 1.1], [.74, .36, 1.27], [.76, .43, 1.30],
  [.76, .43, 1.20], null, [.74, .36, 1.34], [.86, .47, 1.86]]
function duration({ enemy, clip }) {
  if (clip === 'fall') return 2.2
  if (clip === 'revive') return 2
  if (clip === 'accelerate') return 4.25
  if (clip === 'attack') return attacks[enemy][1] + attacks[enemy][2] + .75
  if (clip === 'idle' || !strides[enemy]) return 4
  const [base, rate, scale] = strides[enemy], stride = base * scale / kin[enemy][clip] + rate
  return Math.round(stride * Math.round(3.5 / stride) * hz) / hz
}

// A stride repeats exactly, breathing and hanging gear have their own
// periods. Ease the final frames into the pre-roll, preserving bone lengths.
function joinEnds(tape, count, overlap) {
  const a = new T.Vector3(), b = new T.Vector3(), size = new T.Vector3()
  const r = new T.Quaternion(), s = new T.Quaternion(), matrix = new T.Matrix4()
  for (let i = 0; i < overlap; i++) {
    const mix = smooth((i + 1) / overlap)
    for (let j = i * words; j < i * words + bones * 16; j += 16) {
      const end = count * words + j
      matrix.fromArray(tape, j).transpose().decompose(b, s, size)
      matrix.fromArray(tape, end).transpose().decompose(a, r, size)
      matrix.compose(a.lerp(b, mix), r.slerp(s, mix), size).transpose().toArray(tape, end)
    }
  }
}

// The drive in Watch integrates muscle force, traction and mass at 60 Hz.
// Keep one scratch actor for the turntable. Neither a live game nor the
// animation solver is asked to advance when the user scrubs backwards.
function driveSampler(watch) {
  const scratch = watch.blood_alloc(4 * watch.watch_words(), 16)
  const out = watch.blood_alloc(4 * 600, 16)
  return (enemy, count) => {
    const actor = kin[enemy], grip = enemy === 0 ? 29 : enemy === 3 ? 22 : 13
    watch.drive_sample(scratch, out, count, actor.mass, actor.run, grip, 24, 150)
    return new Float32Array(watch.memory.buffer, out, count)
  }
}

function take(module, p, v, sampleDrive) {
  const { enemy, seed, clip } = v, actor = kin[enemy], [act, up, back] = attacks[enemy]
  const falls = clip === 'fall', rises = clip === 'revive', moving = clip === 'walk' || clip === 'run'
  const count = Math.round(hz * duration(v)), overlap = falls || rises ? 0 : 48
  const tape = new Float32Array((count + overlap) * words)
  const drive = clip === 'accelerate' ? sampleDrive(enemy, count / 2) : null
  const hit = rises ? -1.9 : .45, lift = rises ? .25 : Infinity
  const pace = moving ? actor[clip] : falls || rises ? Math.min(actor.walk, 1.7) : 0
  const f = p.foes[0], a = p.rows
  Object.assign(f, { on: 1, state: 1, kind: enemy, seed, size: 1, plate: enemy === 3 ? 1 : 0, fwd: pace, vz: pace })
  p.dt = dt
  p.water = -2
  // Run up to the first frame before recording. For a revival let a real
  // body settle, then follow the same way=6 recovery as a Crier's call.
  for (let i = rises ? -3 * hz : -hz; i < count; i++) {
    const t = i / hz, down = (falls || rises) && t >= hit && t < lift
    if (enemy === 5) f.look = (.53 + .1 * Math.sin(t * Math.PI * .5)) * (rises && t >= lift ? smooth((t - lift) / 1.3) : 1)
    if (clip === 'attack') {
      const u = t - .2
      f.state = u < 0 || u >= up + back ? 1 : u < up ? 2 : 3
      f.act = f.state === 1 ? 0 : act
      f.k = f.state === 1 ? 0 : f.state === 2 ? u / up : 1 + (u - up) / back
    }
    if (drive) {
      // The game low-passes ground velocity by .25 per tick. Split that
      // response into two pose samples while integrating actual travel.
      f.vz = i < 0 ? 0 : drive[i >> 1]
      f.fwd += (f.vz - f.fwd) * (1 - Math.sqrt(.75))
      f.z += f.vz * dt
    } else if (down) {
      f.on = f.state === 8 ? 0 : 1
      Object.assign(f, { state: 8, fate: 1, blow_x: .92, blow_y: .78, blow_z: -2.9 })
    } else if (rises && t >= lift) {
      if (!f.on) Object.assign(f, { on: 1, x: a[body + 3], z: a[body + 11], fate: 0, vz: 0, fwd: 0 })
      const gettingUp = t - lift < 1.15
      f.state = gettingUp ? 7 : 1
      f.k = gettingUp ? 1 + (t - lift) / 1.15 : 0
      f.way = gettingUp ? 6 : 0
    } else f.z = pace * (moving ? t : t - hit)
    module.dead(p.ptr)
    if (i < -overlap) continue
    const start = down ? body : 0, dst = (i + overlap) * words
    tape.set(a.subarray(start, start + words), dst)
    // Keep the body on the turntable. Feet still plant in world space
    // during simulation. The solver never reads the recentered matrices.
    if (moving || drive) for (let b = 0; b < bones; b++) tape[dst + b * 16 + 11] -= f.z
  }
  if (overlap) joinEnds(tape, count, overlap)
  if (rises) for (let i = 0; i < count; i++) for (let j = 0; j < bones; j++) {
    tape[i * words + j * 16 + 3] -= f.x
    tape[i * words + j * 16 + 11] -= f.z
  }
  return { frames: tape.subarray(overlap * words), count, hit, lift, drive }
}

// Joint order in blood/dead/bones.blood. Connect the shoulder and hip
// sockets, not the origins of the separate clothes and carried pieces.
const joints = ['Pelvis', 'Spine', 'Head', 'Right shoulder', 'Right elbow', 'Left shoulder', 'Left elbow',
  'Right hip', 'Right knee', 'Left hip', 'Left knee', 'Burden', 'Right ankle', 'Left ankle', 'Right wrist',
  'Left wrist', 'Jaw', 'Front panel', 'Back panel', 'Chest strand', 'Hair', 'Belt']
const links = [[0, 1], [1, 2], [2, 16], [3, 5], [3, 4], [4, 14], [5, 6], [6, 15], [7, 9], [7, 8], [8, 12], [9, 10], [10, 13]]
function skeleton(scene) {
  const points = Array.from({ length: bones }, () => new T.Vector3())
  const group = new T.Group()
  group.name = 'Joint overlay'
  const rods = new T.InstancedMesh(new T.CylinderGeometry(.006, .006, 1, 8),
    new T.MeshBasicMaterial({ color: 0x7bf7e3, depthTest: false, depthWrite: false, transparent: true, opacity: .9 }), 20)
  const hubs = new T.InstancedMesh(new T.SphereGeometry(.018, 10, 8),
    new T.MeshBasicMaterial({ color: 0xffc866, depthTest: false, depthWrite: false, transparent: true }), bones)
  rods.frustumCulled = hubs.frustumCulled = false
  rods.renderOrder = 20
  hubs.renderOrder = 21
  group.add(rods, hubs)
  scene.add(group)
  const up = new T.Vector3(0, 1, 0), axis = new T.Vector3(), part = new T.Object3D()
  return (show, row, kind) => {
    group.visible = show
    if (!show) return
    const scale = row[366]
    points.forEach((p, i) => p.set(row[i * 16 + 3], row[i * 16 + 7], row[i * 16 + 11]))
    const edges = [...links]
    if (kind === 1) edges.push([0, 11], [11, 17], [17, 18], [2, 19])
    if (kind === 4) edges.push([14, 11])
    if (kind === 6) edges.push([2, 11])
    rods.count = hubs.count = 0
    for (const [i, j] of edges) {
      axis.subVectors(points[j], points[i])
      part.scale.set(scale, axis.length(), scale)
      part.position.lerpVectors(points[i], points[j], .5)
      part.quaternion.setFromUnitVectors(up, axis.normalize())
      part.updateMatrix()
      rods.setMatrixAt(rods.count++, part.matrix)
    }
    part.scale.setScalar(scale)
    for (const i of new Set(edges.flat())) {
      part.position.copy(points[i])
      part.updateMatrix()
      hubs.setMatrixAt(hubs.count++, part.matrix)
    }
    rods.instanceMatrix.needsUpdate = hubs.instanceMatrix.needsUpdate = true
  }
}

const forms = ['Head', 'Jaw', 'Headwear', 'Chest', 'Outerwear', 'Pelvis', 'Coat panel', 'Upper arm', 'Forearm',
  'Thigh', 'Lower leg', 'Growth', 'Strand']
const piecesByForm = {
  213: ['Breastplate', 'Shield', 'Collar', 'Bundled net', 'Net floats', 'Lantern'],
  214: ['Trunk', 'Haunch', 'Skull', 'Jaw', 'Foreleg', 'Hind leg', 'Forearm', 'Shin', 'Webbed hand', 'Tail base', 'Tail', 'Tail fin'],
  215: ['Bladder', 'Underside', 'Face'],
  216: ['Helmet', 'Corselet', 'Lead belt', 'Upper arm', 'Forearm', 'Gauntlet', 'Thigh', 'Shin', 'Lead boot', 'Hose coupling']
}
const sculpt = ['head', 'jaw', 'cap', 'trunk', 'wrap', 'hips', 'skirt', 'arm', 'fore', 'thigh', 'shin',
  'growth', 'strand', 'burden', 'slip', 'buoy', 'diver']
const actorSource = clip => 'breakwater/blood/dead/' +
  ({ attack: 'acts', fall: 'doll', revive: 'hurt', accelerate: 'live' }[clip] ?? 'walk') + '.blood'

// Both passes share the game's vertex shader, including its cloth folds,
// body proportions and hidden wardrobe bits. A CPU raycast against the
// stored positions would hit every limb in its unposed location.
function overlayPasses(horde, renderer, scene, foundry) {
  const skin = horde.mesh.children[0].material
  const wires = new T.Group(), picking = new T.Scene(), proxies = [], parts = [null]
  const clock = { value: 0 }, compile = skin.onBeforeCompile
  skin.onBeforeCompile = shader => { compile(shader); shader.uniforms.clock = clock }
  scene.add(wires)
  wires.name = 'Wire overlay'
  const variant = wire => {
    const m = new T.MeshStandardMaterial({ side: T.DoubleSide, wireframe: wire, transparent: wire, depthWrite: !wire })
    m.customProgramCacheKey = () => wire ? 'studio-body-wire' : 'studio-body-id'
    m.onBeforeCompile = s => {
      compile(s)
      s.vertexShader = 'attribute float studioId; flat varying float castId;\n' +
        s.vertexShader.replace('#include <project_vertex>', 'castId=studioId;\n#include <project_vertex>')
      s.fragmentShader = 'varying float vCut; flat varying float castId; void main(){ if(vCut<0.) discard; gl_FragColor=' +
        (wire ? 'vec4(.29,.92,.86,.38)' : 'vec4(mod(castId,256.),floor(castId/256.),0.,255.)/255.') + '; }'
    }
    return m
  }
  const wire = variant(true), ids = variant(false)
  // The highest-detail mesh is sewn in cast and layer order. A small
  // per-vertex ID lets inspection resolve the exact sculpt and material.
  for (const [name, list] of Object.entries(groups)) for (const { on, pieces } of list) {
    const mesh = horde.mesh.getObjectByName(name + (on ?? '') + '0'), g = mesh.geometry
    const tags = new Uint16Array(g.attributes.position.count)
    let start = 0
    for (const [form, size, bone] of pieces) for (const layer of Object.keys(grainOf(form, size))) {
      const cast = foundry.get(form, layerNames.indexOf(layer), [0, 1, 2].map(i => size[i] ?? 0))
      if (!cast) continue
      const end = start + cast.position.length / 3
      const joint = name === 'slip' ? ({ 11: 'Tail base', 17: 'Tail', 18: 'Tail tip', 19: 'Left jaw' }[bone] ?? joints[bone]) : joints[bone]
      const part = piecesByForm[form]?.[size[0]] ?? (bone === 14 || bone === 15 ? 'Hand'
        : bone === 12 || bone === 13 ? 'Foot' : forms[form - 200])
      const id = parts.push({ part, joint, material: layer, layer: layerNames.indexOf(layer), form, variant: size.join('.'),
        source: 'breakwater/blood/forge/dead.blood', sculpt: 'foe_' + sculpt[form - 200] }) - 1
      tags.fill(id, start, end)
      start = end
    }
    if (start !== tags.length) throw Error('Casting layout mismatch in ' + mesh.name)
    g.setAttribute('studioId', new T.BufferAttribute(tags, 1))
    const lines = new T.Mesh(g, wire), pick = new T.Mesh(g, ids)
    lines.frustumCulled = pick.frustumCulled = false
    lines.renderOrder = 8
    wires.add(lines)
    picking.add(pick)
    proxies.push({ mesh, lines, pick })
  }
  const target = new T.WebGLRenderTarget(1, 1), pixel = new Uint8Array(4), lens = new T.PerspectiveCamera()
  const size = new T.Vector2()
  picking.background = new T.Color(0)
  return {
    sync(enabled, seconds) {
      wires.visible = enabled
      clock.value = seconds
      for (const { mesh, lines, pick } of proxies) lines.visible = pick.visible = mesh.visible
    },
    inspect(camera, x, y) {
      if (!renderer || !(x >= 0 && y >= 0 && x < 1 && y < 1)) return null
      renderer.getDrawingBufferSize(size)
      lens.copy(camera).setViewOffset(size.x, size.y, Math.floor(x * size.x), Math.floor(y * size.y), 1, 1)
      const previous = renderer.getRenderTarget()
      try {
        renderer.setRenderTarget(target)
        renderer.render(picking, lens)
        renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel)
        return parts[pixel[0] + 256 * pixel[1]] ?? null
      } finally { renderer.setRenderTarget(previous) }
    }
  }
}

export async function createZombies({ scene, camera, renderer, foundry }) {
  const wasm = async name => {
    const response = await fetch(new URL('../../breakwater/wasm/' + name + '.wasm', import.meta.url))
    if (!response.ok) throw Error('Could not load Breakwater ' + name + ' (' + response.status + ')')
    return load(await response.arrayBuffer())
  }
  const [module, watch] = await Promise.all([wasm('dead'), wasm('watch')])
  const sampleDrive = driveSampler(watch)
  const [deck, pack] = rooms(module, ['Deck'], ['DeadPack', module.dead_words()])
  deck.floors_n = 1
  Object.assign(deck.floors[0], { x0: -100, x1: 100, z0: -100, z1: 100 })
  let row, clip, key, info = {}
  const foes = { u: pack.u.subarray(pack.at.foes, pack.at.hits_n) }
  const dead = { pack, run() {
    pack.rows[354] = pack.rows[body + 354] = 0
    pack.rows.set(row, row[367] ? body : 0)
  } }
  const horde = createHorde({ scene, dead, foundry, deck })
  const sheets = renderer && grain.leaves.value.image.width === 1 &&
    open('../../design/casts/grain.bin').then(layGrain).catch(e => console.warn('No grain sheets', e))
  await Promise.all([horde.ready, sheets])
  horde.tackle.root.visible = false
  const overlay = overlayPasses(horde, renderer, scene, foundry), rig = skeleton(scene)
  const focus = new T.Vector3(), orbit = new T.Vector3()
  // Keep the sculpt at full resolution at all inspection distances.
  // The selector faces the same way as the viewing camera for lighting.
  const detail = new T.PerspectiveCamera(14, 1, .05, 40)
  let poseSource
  return {
    duration,
    pose(v) {
      const { enemy, seed, time, azimuth, elevation, zoom } = v
      const next = [enemy, seed, v.clip].join('/')
      if (key !== next) {
        horde.reset()
        clip = take(module, pack, v, sampleDrive)
        key = next
        poseSource = actorSource(v.clip)
      }
      const tick = Math.floor(Math.max(0, time) * hz + 1e-6)
      const frame = v.playing === false && tick === clip.count ? tick - 1 : tick % clip.count, t = frame / hz
      row = clip.frames.subarray(frame * words, (frame + 1) * words)
      const a = azimuth * rad, e = elevation * rad, name = kin[enemy].name
      const prone = v.clip === 'fall' ? smooth((t - clip.hit) / .62) : v.clip === 'revive' ? 1 - smooth((t - clip.lift) / 1.08) : 0
      const height = [1.89, 1.21, 2.27, 2.28, 2.16, 2.55, 2.72, 3.32][enemy]
      const rear = enemy === 1 ? Math.max(0, -Math.cos(a)) : 0
      const width = enemy === 1 ? 1.28 + 1.40 * Math.abs(Math.sin(a)) + .70 * rear : height * (.82 + .58 * prone)
      const span = Math.max(height + .55 * rear, width / camera.aspect, enemy === 1 && v.clip === 'attack' ? 1.95 : 0,
        enemy === 1 && (v.clip === 'fall' || v.clip === 'revive') ? 1.65 : 0)
      // Leave room for the raised net, gauntlets and the Slip's forked fin.
      const overhead = v.clip === 'attack' ? (enemy === 4 ? .62 : enemy === 7 ? .22 : 0) : 0
      const distance = (span + overhead) * .63 / Math.tan(16 * rad)
      focus.set(row[3] * prone, height * (.5 - .34 * prone) + .5 * overhead,
        row[11] * prone + (enemy === 1 ? -.20 : .09) * (1 - prone))
      // Keep an orbit outside the actor even at 500%. Move the optical
      // centre up towards the skull as the field narrows.
      const face = smooth((zoom - 1) / 2.3)
      for (let i = 0; i < 3; i++) {
        const j = 32 + i * 4
        const target = row[j + 3] + .135 * row[j + 1] + .055 * row[j + 2]
        focus.setComponent(i, T.MathUtils.lerp(focus.getComponent(i), target, face))
      }
      orbit.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
      camera.fov = 32
      camera.zoom = zoom
      camera.position.copy(focus).addScaledVector(orbit, distance)
      camera.lookAt(focus)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      detail.position.copy(focus).addScaledVector(orbit, 1.75)
      detail.lookAt(focus)
      horde.step({ dt: 0, water: -2, foes, hits: [], camera: detail })
      rig(v.overlay === 'skeleton', row, enemy)
      overlay.sync(v.overlay === 'wireframe', t)
      let triangles = 0
      for (const mesh of horde.mesh.children) if (mesh.visible && !mesh.castShadow) triangles += mesh.geometry.index.count / 3
      info = { Actor: name, Action: v.clip === 'attack' ? attacks[enemy][3] : v.clip,
        Triangles: triangles, Joints: bones, 'Hip height': row[7].toFixed(2) + ' m', Tick: Math.floor(frame / 2) }
      if (clip.drive) {
        const speed = clip.drive[info.Tick], previous = clip.drive[info.Tick - 1] ?? 0
        info.Speed = speed.toFixed(2) + ' m/s'
        info.Acceleration = ((speed - previous) * 60).toFixed(2) + ' m/s²'
      }
    },
    inspect(x, y) {
      const hit = overlay.inspect(camera, x, y)
      return hit && { ...hit, pose: poseSource }
    },
    metrics: () => info
  }
}
