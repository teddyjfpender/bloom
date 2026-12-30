// The Vigil's armour. Blood sculpts every part (design/forge); this file hangs
// them on the rig and dresses them. Each mesh carries the part, joint and
// settings that inspect reports.
import * as T from 'three'
import { forms, layers } from './forge.js'
import { jog, surface } from './surface.js'
const V = T.Vector3, PI = Math.PI
export const joints = ['pelvis', 'spine', 'head', 'upperL', 'lowerL', 'handL', 'upperR', 'lowerR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'gun', 'blade', 'barrels']
const HIP = { x: .19, y: -.02 }, SHOULDER = { x: .47, y: .60 }, THIGH = .475, SHIN = .475, UPPER = .43, LOWER = .44
const helms = ['lantern', 'casket', 'halo', 'grille'], backs = ['bell', 'ossuary', 'buttress', 'boiler'], shoulders = ['tower', 'headstones', 'vanes', 'anvils'], arms = ['cleaver', 'maul', 'glaive', 'fist'], guns = ['rotary', 'mortar', 'longgun']
const marks = { warden: 0, sexton: 1, vesper: 2, stoker: 3 }
export const detail = { hero: 1, line: 1.35, field: 1.5 }

// Everything a class wears, before any geometry exists.
export function outfit(doc) {
  const { body, blade, gun, kit } = doc, k = body.bulk, sh = body.shoulders, mark = marks[doc.class] ?? 0, list = []
  const B = ['body.bulk'], wide = SHOULDER.x + .10 * (k - 1) + .13 * (sh - 1), step = x => Math.round(x * 200) / 200
  const put = (part, joint, form, more = {}) => list.push({ part, joint, form: forms[form], at: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], voxel: .009, settings: B, ...more })
  const h = body.hunch, limb = [k, 1, k]
  put('breastplate', 'spine', 'torso', { a: mark, scale: [k, 1, .92 * k] })
  if (h > .05) put('carapace', 'spine', 'carapace', { scale: [k, 1, .92 * k], at: [0, -.16 * (1 - h), .02], settings: ['body.hunch', ...B] })
  put('girdle', 'pelvis', 'girdle', { a: mark, scale: [k, 1, .92 * k] })
  put('helm', 'head', 'helm', { a: helms.indexOf(kit.helm), voxel: .0050, settings: ['kit.helm', 'body.helm'] })
  put('power pack', 'bell', 'backpack', { a: backs.indexOf(kit.back), voxel: .009, settings: ['kit.back', 'body.bell'] })
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1, flip = v => [v[0] * s, v[1], v[2]]
    put('pauldron', side === 'L' ? 'tower' : 'lames', 'pauldron', { a: shoulders.indexOf(kit.shoulders), b: side === 'L' || kit.shoulders === 'headstones' ? mark : -1, scale: flip([1, 1, 1]), voxel: .0085, settings: ['kit.shoulders', 'body.shoulders'] })
    put('upper arm', 'upper' + side, 'upperArm', { scale: flip(limb) })
    put('vambrace', 'lower' + side, 'forearm', { scale: flip(limb), voxel: .0085 })
    if (side === 'L' || kit.weapon !== 'fist') put('gauntlet', 'hand' + side, 'gauntlet', { scale: flip([1.22, 1.22, 1.22]), voxel: .0065 })
    // The hand that takes hold of an enemy (grip.js). It stands in for the left fist.
    if (side === 'L') put('grasp', 'grasp', 'gauntlet', { a: 1, scale: flip([1.22, 1.22, 1.22]), voxel: .0065 })
    put('cuisse', 'thigh' + side, 'thigh', { scale: flip(limb) })
    put('greave', 'shin' + side, 'greave', { a: mark, scale: flip([k, 1, 1.02 * k]) })
    put('boot', 'foot' + side, 'boot', { scale: flip([k, 1, 1]), voxel: .009 })
  }
  put(kit.weapon, 'blade', 'weapon', { a: arms.indexOf(kit.weapon), b: step(blade.length), c: step(blade.width), voxel: kit.weapon === 'maul' ? .0095 : .0075, settings: ['kit.weapon', 'blade.length', 'blade.width'] })
  const g = { a: guns.indexOf(kit.gun), b: step(gun.length), c: Math.round(gun.bore * 1000) / 1000, settings: ['kit.gun', 'gun.length', 'gun.bore'] }
  put('receiver', 'gun', 'gun', { ...g, voxel: .0075 }); put('barrels', 'barrels', 'barrels', { ...g, voxel: .0065 })
  return { list, wide }
}
const coarse = { under: 1.6, trim: .82, bone: .72, ember: .8, steel: .85, edge: .8, glass: .9 }
const request = (p, layer, level) => ({ form: p.form, layer, voxel: Math.round(p.voxel * level * (coarse[layers[layer]] ?? 1) * 1e5) / 1e5, a: p.a ?? 0, b: p.b ?? 0, c: p.c ?? 0 })
export const castings = (doc, level = 1) => outfit(doc).list.flatMap(p => layers.map((_, i) => request(p, i, level)))

// Heavy cloth: pleats deepen toward a torn hem.
function banner(w, h, seed) {
  const nx = 28, ny = 44, g = new T.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, wear = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = .5 - p.getY(i), torn = v > .97 ? .05 * Math.sin(u * 17 + seed) + .035 * Math.sin(u * 41 + seed * 3) : 0, fold = Math.sin(u * 5.2 + seed + v * 1.3) * .6 + Math.sin(u * 11 + v * 2.1 + seed) * .25
    p.setXYZ(i, u * w * (.82 + .24 * v), -v * h + torn, fold * .028 * (.15 + v)); wear[i * 2] = .72 + .28 * (fold * .5 + .5); wear[i * 2 + 1] = v > .95 ? .6 : fold * .35
  }
  g.setAttribute('wear', new T.BufferAttribute(wear, 2)); g.computeVertexNormals(); return g
}

// A white-hot blade drawn back past the lens would fill the picture with light
// for a few frames, which is a flash. So whatever comes that near stops glowing,
// and then thins away.
function coolNear(m) {
  const first = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { first.call(m, s, r); s.uniforms.jog = jog; s.fragmentShader = 'uniform vec2 jog;\n' + s.fragmentShader
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.04+.96*smoothstep(1.1,2.8,vViewPosition.z);')
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float gone=smoothstep(1.7,1.,vViewPosition.z); if(gone>0.){ vec2 c=floor(mod(gl_FragCoord.xy+jog,4.)),d=floor(c*.5),e=mod(c,2.); if((4.*mod(2.*e.x+3.*e.y,4.)+mod(2.*d.x+3.*d.y,4.)+.5)/16.<gone) discard; } }') }
  m.customProgramCacheKey = () => 'near ' + m.type + key
}

export function createWarden(doc, foundry, level = 1) {
  const { body, blade, gun: cannon, palette, finish } = doc, root = new T.Group(), j = {}, k = body.bulk, { list, wide } = outfit(doc), w = finish.wear
  root.name = doc.class; root.userData.class = doc.class
  const glow = power => ({ emissive: palette.ember, emissiveIntensity: power })
  const m = {
    plate: surface('plate', { color: palette.plate, roughness: finish.plateRoughness, metalness: finish.plateMetal * .55, wear: w, dust: .8 }), trim: surface('trim', { color: palette.trim, roughness: .40, metalness: .95, wear: w, dust: .6 }),
    cloth: surface('cloth', { color: palette.cloth, roughness: .95, wear: w, dust: .7, side: T.DoubleSide }), bone: surface('bone', { color: palette.bone, roughness: .72, wear: w, dust: .3 }), under: surface('under', { color: palette.under, roughness: .68, metalness: .35, wear: w, dust: .7 }),
    // Smoked glass: almost black, with a hard reflection and a breath of fire behind it.
    glass: new T.MeshPhysicalMaterial({ color: 0x07080a, roughness: .10, metalness: .25, clearcoat: 1, clearcoatRoughness: .04, emissive: palette.ember, emissiveIntensity: .035 }),
    steel: surface('steel', { color: '#8f9094', roughness: .36, metalness: 1, wear: w, dust: .3 }), ember: new T.MeshStandardMaterial({ color: 0x120906, roughness: .5, ...glow(finish.emberGlow) }), edge: new T.MeshStandardMaterial({ color: 0x1a0e08, roughness: .35, metalness: .4, ...glow(finish.emberGlow * .6) })
  }
  for (const it of Object.values(m)) coolNear(it)
  const joint = (name, parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return j[name] = g }
  joint('pelvis', root); joint('spine', j.pelvis, 0, .12, 0); joint('head', j.spine, 0, .725 - .045 * body.hunch, -.07 - .17 * body.hunch).scale.setScalar(body.helm)
  const bell = joint('bell', j.spine, 0, .40, .34 * k); bell.scale.setScalar(body.bell)
  joint('tower', j.spine, -wide - .02, SHOULDER.y + .05, 0).scale.setScalar(body.shoulders); joint('lames', j.spine, wide + .02, SHOULDER.y + .05, 0).scale.setScalar(body.shoulders)
  for (const side of ['L', 'R']) for (const name of ['upper', 'lower', 'hand', 'thigh', 'shin', 'foot']) joint(name + side, root)
  joint('grasp', root).scale.setScalar(.001); joint('blade', root); joint('gun', root); joint('barrels', j.gun, 0, .05, 0)
  const tag = (mesh, part, name, material, settings) => { mesh.castShadow = mesh.receiveShadow = true; mesh.name = part; mesh.userData = { part, joint: name, material, settings: [...settings, ...(['steel', 'glass'].includes(material) ? [] : ['palette.' + (material === 'edge' ? 'ember' : material)]), ...(material === 'glass' ? [] : ['ember', 'edge'].includes(material) ? ['finish.emberGlow'] : ['finish.wear'])], source: 'design/forge' }; j[name].add(mesh); return mesh }
  const pieces = new Map()
  if (foundry) {
    for (const p of list) layers.forEach((name, i) => {
      const g = foundry.take(request(p, i, level)); if (!g) return
      const mesh = tag(new T.Mesh(g, m[name]), p.part, p.joint, name, p.settings); mesh.position.set(...p.at); mesh.rotation.set(...p.rot); mesh.scale.set(...p.scale)
      if (name === 'ember' || name === 'edge') mesh.castShadow = false
      const q = pieces.get(p) ?? { part: p.part, joint: p.joint, cast: { form: p.form, a: p.a ?? 0, b: p.b ?? 0, c: p.c ?? 0 }, meshes: [] }; q.meshes.push(mesh); pieces.set(p, q)
    })
  }
  // The split tabard hangs from the belt and lags behind each step.
  const flags = [[-1, .3], [1, 2.1]].map(([s, seed]) => { const f = joint(s < 0 ? 'tabardF' : 'tabardB', j.pelvis, 0, .01, s * .262 * k); f.rotation.y = s < 0 ? PI : 0; if (foundry) tag(new T.Mesh(banner(.145 * k, .66, seed), m.cloth), 'tabard', f.name, 'cloth', ['body.bulk']); return f })
  const G = cannon.length, L = blade.length
  const muzzle = new T.Object3D(); muzzle.position.z = -G; j.barrels.add(muzzle)
  const tip = new T.Object3D(); tip.position.z = -L; j.blade.add(tip)
  const heart = new T.PointLight(palette.ember, 0, 3.5, 2); heart.position.set(0, -.30, .25); bell.add(heart)
  root.scale.setScalar(body.height / 2.34)

  // Two-bone reach in root space. The pole keeps elbows out and knees forward.
  const a = new V(), axis = new V(), pole = new V(), mid = new V(), X = new V(), Y = new V(), Z = new V(), basis = new T.Matrix4()
  function aim(bone, from, to, hint) {
    Y.subVectors(from, to).normalize(); Z.copy(hint).negate().addScaledVector(Y, Y.dot(hint)).normalize(); X.crossVectors(Y, Z)
    bone.position.copy(from); bone.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z))
  }
  function reach(upper, lower, from, to, l1, l2, hint) {
    axis.subVectors(to, from); const d = T.MathUtils.clamp(axis.length(), .12, (l1 + l2) * .999); axis.normalize()
    const x = (d * d + l1 * l1 - l2 * l2) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    pole.copy(hint).addScaledVector(axis, -axis.dot(hint)).normalize()
    mid.copy(from).addScaledVector(axis, x).addScaledVector(pole, y)
    aim(upper, from, mid, hint); a.copy(from).addScaledVector(axis, d); aim(lower, mid, a, hint)
    return a
  }
  // A shoulder plate rides part of the way with the arm beneath it.
  const rest = new V(0, -1, 0), lift = new V(), whole = new T.Quaternion(), chest = new T.Quaternion()
  function shoulder(name, upper, share) {
    lift.copy(rest).applyQuaternion(upper.quaternion).applyQuaternion(chest); const s = name === 'tower' ? -1 : 1
    lift.x = s * Math.max(s * lift.x, .12); lift.normalize(); j[name].quaternion.identity().slerp(whole.setFromUnitVectors(lift.clone().set(s * .35, -.94, 0).normalize(), lift), share)
  }
  const up = new V(0, 1, 0), start = new V(), goal = new V(), hint = new V(), toRoot = new T.Matrix4()
  // Taking hold: the gun swings out of the way on its strap, clear of the forearm,
  // and the open hand closes on whatever p.palm points along.
  const palm = new T.Quaternion(), slung = new T.Quaternion().setFromUnitVectors(new V(0, 0, -1), new V(-.55, -.82, .12).normalize()), aside = new V()
  function seize(p) {
    const k = p.sling ?? p.grasp ?? 0, open = k > .5; j.grasp.scale.setScalar(open ? 1 : .001); j.handL.scale.setScalar(open ? .001 : 1); if (!(k > 0)) return
    Y.fromArray(p.palm).negate(); Z.set(0, -1, 0).addScaledVector(Y, Y.y).normalize(); X.crossVectors(Y, Z); palm.setFromRotationMatrix(basis.makeBasis(X, Y, Z))
    j.grasp.position.copy(j.handL.position); j.grasp.quaternion.copy(j.gun.quaternion).slerp(palm, Math.min(1, (p.grasp ?? 0) * 1.5)); j.handL.quaternion.copy(j.grasp.quaternion)
    j.gun.quaternion.slerp(slung, k); j.gun.position.add(aside.copy(X).multiplyScalar(-.42).addScaledVector(Y, .22).addScaledVector(up, -.34).multiplyScalar(k))
  }
  function pose(p) {
    root.rotation.y = p.rootYaw ?? 0
    j.pelvis.position.set(p.px, p.py, p.pz); j.pelvis.rotation.set(p.ppitch, p.pyaw, p.proll, 'YXZ')
    j.spine.rotation.set(p.spitch, p.syaw, p.sroll, 'YXZ'); j.head.rotation.set(p.hpitch, p.hyaw - p.syaw * .6, 0, 'YXZ')
    j.pelvis.updateMatrix(); j.spine.updateMatrix(); toRoot.multiplyMatrices(j.pelvis.matrix, j.spine.matrix)
    j.blade.rotation.set(p.bpitch, p.byaw, p.broll, 'YXZ'); j.gun.rotation.set(p.gpitch, p.gyaw, 0, 'YXZ')
    j.barrels.rotation.z = p.spin
    for (const [side, s, x, y, z, tool] of [['R', 1, p.bx, p.by, p.bz, j.blade], ['L', -1, p.gx, p.gy, p.gz, j.gun]]) {
      start.set(s * (SHOULDER.x + .10 * (k - 1)), SHOULDER.y, 0).applyMatrix4(toRoot)
      // A hand never leaves its weapon: the weapon follows the reachable wrist.
      const wrist = reach(j['upper' + side], j['lower' + side], start, goal.set(x, y, z), UPPER, LOWER, hint.set(s * 1.1, -.55, .40))
      j['hand' + side].position.copy(wrist); tool.position.copy(wrist); j['hand' + side].quaternion.copy(tool.quaternion)
    }
    seize(p); chest.setFromRotationMatrix(toRoot).invert(); shoulder('lames', j.upperR, .42); shoulder('tower', j.upperL, .42)
    for (const [side, s, x, y, z, pitch, toe] of [['L', -1, p.lx, p.ly, p.lz, p.lp, p.lyaw ?? 0], ['R', 1, p.rx, p.ry, p.rz, p.rp, p.ryaw ?? 0]]) {
      start.set(s * HIP.x, HIP.y, 0).applyMatrix4(j.pelvis.matrix)
      const ankle = reach(j['thigh' + side], j['shin' + side], start, goal.set(x, y, z), THIGH, SHIN, hint.set(s * .22, .1, -1).applyAxisAngle(up, toe * .5))
      j['foot' + side].position.copy(ankle); j['foot' + side].rotation.set(pitch, toe - s * .16, 0, 'YXZ')
    }
    const heat = finish.emberGlow * (.55 + .9 * p.heat)
    m.ember.emissiveIntensity = heat; m.edge.emissiveIntensity = heat * (.35 + p.heat); heart.intensity = .45 * heat * p.heat
    const step = Math.sin(p.phase * 2 * PI)
    flags[0].rotation.x = .10 + p.ppitch + .07 * step + .05 * p.hpitch; flags[1].rotation.x = .10 - p.ppitch + .07 * step
    root.updateMatrixWorld(true)
  }
  const dispose = () => { root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose() }); Object.values(m).forEach(x => x.dispose()) }
  return { root, pieces: [...pieces.values()], joints: j, pose, muzzle, tip, materials: m, dispose }
}
