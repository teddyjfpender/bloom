// Stone and timber on the marches. Native Blood castings share their vertex
// buffers with the minster. Long runs of masonry, slag banks and forest are
// built from shorter repeated pieces, culled in groups.
import { groves } from './groves.js'
import * as T from 'three'
import { forms } from './forge.js'
import { worldCastings } from './world.js'
import { surface, parts, fast, grain } from './surface.js'
import { relief, randomStream, fleck } from './horizon.js'

const PI = Math.PI, TAU = 2 * PI
const stoneColour = { shoals: 0x626b72, caldera: 0x483e3d, pines: 0x707574 }
const requests = worldCastings()

// Separate shadow casters and distant copies into compact instance buffers.
// Matrix uploads happen when the visible subset changes.
function batches({ root, foundry, id }) {
  const groups = new Map(), stamp = new T.Object3D(), casts = new Map()
  const materials = {
    stone: parts(surface('stone', { color: stoneColour[id], roughness: .84, wear: .72 })),
    wall: parts(surface('stone', { color: stoneColour[id], roughness: .81, wear: .81, laid: 1 })),
    dress: parts(surface('stone', { color: id === 'caldera' ? 0x886c59 : 0xaca39a, roughness: .78, wear: .65 })),
    timber: parts(surface('stone', { color: 0x5c4d3a, roughness: .92, wear: .47 })),
    metal: parts(surface('trim', { color: 0x89735b, roughness: .43, metalness: .84, wear: .98 })),
    fire: new T.MeshStandardMaterial({ color: 0x160c09, emissive: 0xff5718, emissiveIntensity: 3.4 })
  }
  if (id === 'pines') settleSnow(materials.stone)
  function add(name, shape, material, x, z, { y = 0, yaw = 0, s = 1, sx = s, sy = s, sz = s, pitch = 0, roll = 0, tint = 1, limit = 320, shade = true, near = shape } = {}) {
    if (!shape) return
    let group = groups.get(name)
    if (!group) {
      if (!shape.boundingSphere) shape.computeBoundingSphere()
      group = { name, material, list: [], shade, near, shape, limit }
      groups.set(name, group)
    }
    stamp.position.set(x, y, z)
    stamp.rotation.set(pitch, yaw, roll, 'YXZ')
    stamp.scale.set(sx, sy, sz)
    stamp.updateMatrix()
    const matrix = stamp.matrix.clone()
    group.list.push({
      matrix, tint: tint.isColor ? tint : new T.Color(tint, tint, tint),
      ball: shape.boundingSphere.clone().applyMatrix4(matrix)
    })
  }
  function place(form, x, z, opts = {}, a = 0) {
    const key = form + a
    if (!casts.has(key)) {
      const pieces = []
      for (const [layer, material] of [[0, 'wall'], [1, 'dress'], [3, 'metal'], [5, 'fire']]) {
        const list = requests.filter(r => r.form === forms[form] && r.a === a && r.layer === layer)
        if (!list.length) continue
        const near = foundry.take(list[0]), far = foundry.take(list[list.length - 1])
        if (far) pieces.push({ name: key + '-' + material, shape: far, near, material: materials[material] })
      }
      casts.set(key, pieces)
    }
    for (const p of casts.get(key)) add(p.name, p.shape, p.material, x, z, { ...opts, near: p.near })
  }
  function assemble() {
    for (const g of groups.values()) {
      g.buffers = [g.near, g.shape].map((geo, i) => {
        const mesh = new T.InstancedMesh(geo, g.material, g.list.length)
        mesh.setColorAt(0, new T.Color())
        mesh.count = 0
        mesh.name = g.name
        mesh.castShadow = i === 0 && g.shade
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.instanceColor.setUsage(T.DynamicDrawUsage)
        root.add(mesh)
        return { mesh, picked: [], changed: false, n: 0 }
      })
    }
  }
  const frustum = new T.Frustum(), lens = new T.Matrix4()
  function cull(camera, subject) {
    frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const g of groups.values()) {
      for (const b of g.buffers) { b.n = 0; b.changed = false }
      for (const item of g.list) {
        const { center: c, radius: r } = item.ball
        const close = g.shade && (c.x - subject.x) ** 2 + (c.z - subject.z) ** 2 < (r + 14) ** 2
        if (!close && (!frustum.intersectsSphere(item.ball) || c.distanceToSquared(camera.position) > (g.limit + r) ** 2)) continue
        const b = g.buffers[close ? 0 : 1], n = b.n++
        if (b.picked[n] === item) continue
        b.picked[n] = item
        b.mesh.setMatrixAt(n, item.matrix)
        b.mesh.setColorAt(n, item.tint)
        b.changed = true
      }
      for (const b of g.buffers) {
        b.mesh.visible = b.n > 0
        b.mesh.count = b.n
        if (b.changed) b.mesh.instanceColor.needsUpdate = b.mesh.instanceMatrix.needsUpdate = true
      }
    }
  }
  return { place, add, assemble, cull, materials }
}

function dressed(g) {
  const n = g.attributes.position.count, wear = new Uint8Array(n * 2)
  for (let i = 0; i < n; i++) { wear[2 * i] = 240; wear[2 * i + 1] = 152 }
  g.setAttribute('wear', new T.BufferAttribute(wear, 2, true))
  return g
}

// Irregular courses make the outcrops different from every side. The top
// breaks towards a sloping face instead of ending in a horizontal lid.
function boulder(seed) {
  const g = new T.DodecahedronGeometry(1, 1)
  const v = g.attributes.position
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i)
    const n = fleck(2 * x + seed + y, 2 * z + y), k = 1.04 + .23 * (n - .5)
    const h = .5 + .61 * y + .12 * x + .21 * (fleck(z * 3 + seed, x * 3) - .5)
    v.setXYZ(i, (x - .21 * y) * k, Math.floor(h * 7) / 10 + h * .3, z * k)
  }
  g.computeBoundingBox()
  const b = g.boundingBox
  g.scale(1 / Math.max(-b.min.x, b.max.x), 1, 1 / Math.max(-b.min.z, b.max.z))
  g.computeVertexNormals()
  const normal = g.attributes.normal, round = new T.Vector3(), face = new T.Vector3()
  for (let i = 0; i < v.count; i++) {
    round.set(v.getX(i), 2 * v.getY(i) - 1, v.getZ(i)).normalize()
    face.fromBufferAttribute(normal, i).lerp(round, .68).normalize()
    normal.setXYZ(i, face.x, face.y, face.z)
  }
  return dressed(g)
}


// The sea wall, slag revetment and tumbled deer fence stand immediately
// beyond the stable rim the camera tests in lookout.js. Stones sit behind
// them at different levels so the join to the rising terrain is never bare.
function boundary({ id }, yard) {
  const { block, drum, rock, cable } = yard, dice = randomStream(5520)
  for (let side = 0; side < 4; side++) {
    const yaw = side * PI / 2, s = Math.sin(yaw), c = Math.cos(yaw)
    const edge = (u, r) => [s * r + c * u, c * r - s * u]
    const run = 22, span = 172 / run
    for (let j = 0; j < run; j++) {
      const t = -86 + j * span, [x,z] = edge(t, 86.92), [a,b] = edge(t + .5 * span, 86.92)
      if (id !== 'pines') {
        const h = 1.33 + .28 * dice()
        block(x, -.3, z, .36, h + .47, .36, yaw, 'wall')
        block(x, h - .07, z, .42, .21, .42, yaw, 'metal')
        block(x, h + .13, z, .32, .16, .32, yaw, 'dress', .7)
        if (j % 4 === 1) {
          drum(x, h + .25, z, .19, .23, 'metal')
          drum(x, h + .48, z, .14, .46, 'fire')
          drum(x, h + .93, z, .19, .14, 'metal')
        }
        cable(a, 1.24, b, yaw, span, .51)
        if (id === 'caldera') {
          block(a, -.26, b, span / 2, .91, .35, yaw, 'wall')
          block(a, .61, b, span / 2, .11, .43, yaw, 'metal')
        }
      } else if (dice() < .74) {
        block(x, -.23, z, .21, 1.89, .19, yaw, 'timber')
        block(x, 1.4, z, .23, .16, .21, yaw, 'metal')
        block(a, .91, b, span * .53, .24, .13, yaw, 'timber')
      }
      for (let k = 0; k < 5; k++) {
        const [u,v] = edge(t + span * k / 5, 87.12 + .38 * dice())
        rock(j + k, u, v, { y: -.21, sx: .98 + .35 * dice(), sy: .74 + dice() * (id === 'pines' ? 1.45 : .63), sz: 1.12, yaw: yaw + .26 * dice(), tint: .47 + .71 * dice() })
        const h = .41 + 3.88 * fleck(u * .096, v * .096) * dice(), [m,n] = edge(t + span * (k + dice()) / 5, 89.54)
        rock(k, m, n, { y: -.28, s: 1.9, sy: h, yaw: u, tint: .47 + .51 * dice() })
      }
    }
  }
}

function settleSnow(m) {
  const before = m.onBeforeCompile, program = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb=colour;', `
      float sheltered=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz).y;
      float drift=smoothstep(.24,.57,sheltered+.48*(fbm(q*2.8)-.5));
      colour=mix(colour,vec3(.52,.61,.75)*(.62+.72*fbm(q*3.)),drift);
      rough=mix(rough,.89,drift); slope*=1.-.79*drift;
      diffuseColor.rgb=colour;`)
  }
  m.customProgramCacheKey = () => 'frozen-' + program
  return m
}



// Woven, salt-frayed standards. The head is fixed shut around a bronze
// pole, the folds below it move with the same gusts as the rain.
function standard(clock) {
  const cloth = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .94, color: 0xffffff })
  cloth.customProgramCacheKey = () => 'storm flag'
  cloth.onBeforeCompile = s => {
    s.uniforms.clock = clock
    Object.assign(s.uniforms, grain)
    s.vertexShader = 'varying vec2 pennon; uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      pennon=uv;
      float t=clock*2.83+instanceMatrix[3].x+position.y*5.;
      transformed.x+=position.y*(.063*sin(t)+.25);
      transformed.y+=position.y*position.y*(.04*sin(t*1.24+position.x*3.)+.033);
      transformed.z+=position.y*(.31*sin(t+.72*position.x)+.12*sin(t*.41-position.x*14.));
    `)
    s.fragmentShader = 'varying vec2 pennon;\n' + fast + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=pennon-.5;
      float wear=fbm(vec3(q.x*68.,q.y*32.,8.));
      if(pennon.y<.06+.31*abs(q.x)+.23*(wear-.59)) discard;
      float border=abs(abs(q.x)-.43);
      float icon=min(abs(abs(q.x)+abs(q.y-.17)*2.2-.26),max(abs(q.x),abs(q.y-.088)*.13));
      float gold=(1.-smoothstep(.011,.03,min(border,icon)))*smoothstep(.12,.48,wear);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.35,.092),gold)*(.48+wear);
    `)
  }
  return cloth
}

function wheel(clock) {
  // All teeth, spokes, axle and both flanges are one moving cast. The
  // animation happens before the instance transform, in the wheel plane.
  const points = [], normals = [], indices = []
  function weld(g) {
    const base = points.length / 3
    points.push(...g.attributes.position.array)
    normals.push(...g.attributes.normal.array)
    for (const i of g.index.array) indices.push(base + i)
    g.dispose()
  }
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32
    weld(new T.BoxGeometry(.096,.132,.17).translate(0, .933, 0).rotateZ(a))
    if (i % 4 === 0) weld(new T.BoxGeometry(.082,.84,.13).translate(0, .46, 0).rotateZ(a))
  }
  for (const k of [-1, 1]) weld(new T.TorusGeometry(.838, .061, 7, 40).translate(0, 0, k * .063))
  weld(new T.CylinderGeometry(.214, .214, .44, 16).rotateX(PI / 2))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  const m = surface('trim', { color: 0xbb855e, metalness: .81, roughness: .44, wear: .73 })
  const before = m.onBeforeCompile
  m.customProgramCacheKey = () => 'iron wheel'
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.uniforms.clock = clock
    s.vertexShader = 'uniform float clock;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float a_=clock*.13+instanceMatrix[3].x;
        mat2 spin_=mat2(cos(a_),-sin(a_),sin(a_),cos(a_));
        objectNormal.xy=spin_*objectNormal.xy;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy=spin_*transformed.xy;')
  }
  return { g: dressed(g), m }
}

// A bridge spans the two piers, leaving a full-height gate into the bay.
function tidegate(yard) {
  const { place, drum, block, cable, banner, hoop } = yard
  const ax = -8, az = 25.62, bx = 14.3, bz = 15.2
  const length = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(az - bz, bx - ax)
  const u = (ax + bx) * .5, v = (az + bz) * .5
  for (const [x,z,a] of [[ax,az,yaw + PI],[bx,bz,yaw]]) {
    place('pier', x, z, { y: 2.84, sy: .592, s: 1.27, yaw })
    place('rib', x, z, { y: 9.72, sy: 1.12, sx: length / 14.8, sz: 2.21, yaw: a })
    drum(x, 10, z, 1.16, 5.64, 'wall')
    drum(x, 14.8, z, 1.28, .53, 'dress')
    place('statue', x, z, { y: 15.33, s: .94, yaw })
    for (const k of [-1,1]) banner(x + k * 1.53 * Math.sin(yaw), 13.18, z + k * 1.53 * Math.cos(yaw), yaw, 1.93, 7.11, 0xa32a15)
  }
  block(u, 18.81, v, 1.45, 1.78, 1.17, yaw, 'dress')
  drum(u, 20.51, v, 1.31, 1.82, 'metal')
  drum(u, 21.94, v, 1.47, .42, 'fire')
  for (const k of [-1,1]) {
    const x = u + k * 1.04 * Math.sin(yaw), z = v + k * 1.04 * Math.cos(yaw)
    cable(x, 14.82, z, yaw, length, 1.5)
    hoop(x, 13.31, z, yaw, 1.82)
  }
  place('bell', u, v, { y: 14.48, yaw, s: 1.32 })
  drum(u, 14.35, v, .076, 4.67)
}

// The foundry chain bridge. Its crucible hangs over clear ground between
// the first furnace courts, high above sword and camera.
function hoist(yard) {
  const { block, drum, rod, cable, gear } = yard
  for (const x of [-18, 8]) {
    drum(x, 3, 23, 1.31, 13.7, 'wall')
    for (const h of [7, 12.6, 15.9]) drum(x, h, 23, 1.57, .62)
    drum(x, 16.61, 23, .91, .31, 'fire')
    gear(x, 14, 24.7, 0, 3.53)
  }
  for (const k of [-1,1]) {
    const z = 23 + k * .92
    for (const h of [11.75, 13.67]) block(-5, h, z, 13.4, .34, .13, 0, 'metal')
    for (let j = 0; j < 13; j++) rod(-18 + j * 2, j % 2 ? 13.81 : 11.95, z, -16 + j * 2, j % 2 ? 11.95 : 13.81, z, .09)
    cable(-5, 16.2, z, 0, 26, .89)
    rod(-5 + k * 2.1, 12, 23, -5 + k * 1.6, 8.5, 23, .095)
  }
  drum(-5, 6.84, 23, 1.68, 1.98, 'wall')
  for (const y of [6.84, 8.71]) drum(-5, y, 23, 1.89, .31)
  drum(-5, 8.44, 23, 1.71, .26, 'fire')
}


function crafts(ctx, yard) {
  const { add, materials } = yard, cubes = dressed(new T.BoxGeometry(2, 1, 2).translate(0, .5, 0))
  const drums = dressed(new T.CylinderGeometry(1, 1, 1, 14).translate(0, .5, 0))
  const rocks = [boulder(7), boulder(32), boulder(177)]
  function block(x, y, z, sx, sy, sz, yaw, mat = 'wall', tint = 1) {
    add('bed-' + mat, cubes, materials[mat], x, z, { y, sx, sy, sz, yaw, tint })
  }
  function drum(x, y, z, s, sy, mat = 'metal', tint = 1) {
    add('ring-' + mat, drums, materials[mat], x, z, { y, s, sy, tint })
  }
  function rock(i, x, z, options) {
    add('rock-' + i % 3, rocks[i % 3], materials.stone, x, z, options)
  }
  const chain = dressed(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-4,0,0),new T.Vector3(0,-1,0),new T.Vector3(4,0,0)]), 16, .046, 5))
  function cable(x, y, z, yaw, span, drop) {
    add('hawser', chain, materials.metal, x, z, { y, yaw, sx: span / 8, sy: drop })
  }
  function rod(x, y, z, u, v, w, r, mat = 'metal') {
    const length = Math.hypot(u - x, v - y, w - z)
    add('rod-' + mat, drums, materials[mat], x, z, { y, s: r, sy: length, pitch: Math.acos((v - y) / length), yaw: Math.atan2(u - x, w - z) })
  }
  const flag = new T.PlaneGeometry(1, 1, 7, 13).translate(0, -.5, 0), cloth = standard(ctx.clock)
  function banner(x, y, z, yaw, sx, sy, tint) {
    const a = .64 * sx, u = a * Math.cos(yaw), v = a * Math.sin(yaw)
    rod(x - u, y, z + v, x + u, y, z - v, .066)
    add('standard', flag, cloth, x, z, { y, yaw, sx, sy, tint: new T.Color(tint) })
  }
  const torus = dressed(new T.TorusGeometry(1, .062, 6, 34))
  function hoop(x, y, z, yaw, s) {
    add('hoop', torus, materials.metal, x, z, { y, yaw, s })
  }
  const gears = ctx.id === 'caldera' && wheel(ctx.clock)
  function gear(x, y, z, yaw, s) {
    add('drives', gears.g, gears.m, x, z, { y, yaw, s, shade: false })
  }
  return { block, drum, rock, cable, banner, rod, hoop, gear }
}

function ramparts(ctx, yard) {
  const { id, front } = ctx, { place, block, drum, rock, banner, gear, rod } = yard
  const dice = randomStream(519)
  for (const [i, wall] of front.walls.entries()) {
    const [cx, cz, a, b, face] = wall, span = Math.max(a, b), depth = Math.min(a, b)
    const yaw = face + (b > a ? PI / 2 : 0), c = Math.cos(yaw), s = Math.sin(yaw)
    const at = (u, v = 0) => [cx + c * u + s * v, cz - s * u + c * v]
    const bed = (u, v, y, w, h, d, mat, tone) => {
      const [x,z] = at(u,v)
      block(x, y, z, w, h, d, yaw, mat, tone)
    }
    if (id === 'pines') {
      const sections = Math.ceil(span / depth * 1.35)
      for (let j = 0; j < sections; j++) {
        const sx = span / sections * 1.38, [x,z] = at((2 * j / (sections - 1) - 1) * (span - sx))
        rock(i + j, x, z, { y: -.16, sx, sy: 1.9 + 2.2 * dice(), sz: depth, yaw, tint: .58 + .74 * dice() })
      }
      continue
    }
    const h = id === 'caldera' ? 3.3 + dice() * 2 : i === 2 || i === 3 ? 3 : 1.4 + dice() * 1.8
    bed(0, 0, -.12, span, h, depth, 'wall', .89)
    bed(0, 0, h - .42, span + .08, .39, depth + .09, 'dress', .5)
    const count = Math.round(span / 2)
    for (let j = 0; j < count; j++) {
      const at_ = (2 * j + 1 - count) * span / count
      const [x, z] = at(at_, .12 * depth)
      if (id === 'shoals') {
        if ([0, 1, 4, 6, 9, 10, 13].includes(i)) place('rampart', x, z, { y: h - .25, sx: span / (count * 2), sy: .73 + dice() * .67, sz: depth * .96, yaw }, dice() < .5 ? 0 : 1)
        for (const k of [-1, 1]) {
          bed(at_, k * (depth - .15), 0, .49, h + .37, .32, 'wall', .65)
          bed(at_, k * (depth - .15), h - .4, .58, .27, .32, 'dress', .7)
        }
      } else {
        bed(at_, 0, h - .19, .45, .41, depth + .16, 'metal', 1.1)
        for (const k of [-1, 1]) {
          bed(at_, k * depth, 0, .41, h, .12, 'metal', .7)
          const m = at_ + (j + 1 < count ? span / count : 0)
          if (j + 1 === count) continue
          if ((i + j) % 3) {
            bed(m, k * depth, .48, 1.22, h - 1.03, .028, 'metal', .42)
            for (let d = -2; d <= 2; d++) bed(m + d * .36, k * depth, .7, .061, h - 1.56 - Math.abs(d) * .22, .047, 'fire')
            for (const y of [h * .38, h * .61]) bed(m, k * depth, y, 1.26, .078, .12, 'metal')
          } else {
            bed(m, k * depth, .18, 1.13, h - .87, .11, 'wall', .54)
            for (let q = -1; q <= 1; q++) bed(m + .62 * q, k * depth, .14, .11, h - .28, .22, 'metal')
          }
        }
      }
    }
    if (id === 'shoals') {
      if ([0, 5, 7, 14].includes(i)) {
        const reach = span * .67
        for (const k of [-1, 1]) {
          const [x,z] = at(reach * k)
          place('pier', x, z, { y: h - .05, yaw, s: 1.18, sy: .58 })
          place('rib', x, z, { y: h + 6.73, yaw: yaw + (k > 0 ? 0 : PI), sx: reach / 7.4, sy: .72, sz: 1.4 }, i === 0 || i === 5 && k < 0 ? 1 : 0)
        }
      } else if ([1, 6, 8, 10, 11, 12, 13, 15].includes(i)) {
        const [x,z] = at(span * .17)
        const wide = depth * .173, kind = i === 11 || i === 12 ? 'statue' : i === 8 || i === 13 ? 'window' : 'keep'
        const size = kind === 'keep' ? wide : kind === 'statue' ? 1.78 : 1
        if (kind === 'statue') block(x, h - .2, z, 2.86, 3.49 - h, depth * .95, yaw)
        place(kind, x, z, { y: kind === 'statue' ? 3.25 : h - .13, yaw, s: size, sy: kind === 'keep' ? .42 + .18 * dice() : size }, kind === 'window' ? 1 : 0)
        if (kind === 'keep') {
          for (const k of [-1,1]) {
            const [u,v] = at(span * .17 + .43 * depth * k, .88 * depth)
            banner(u, h + 8, v, yaw, 1.3, 5.93, 0x8f2717)
          }
        }
      }
    } else {
      const [x,z] = at(-span * .34)
      if (![2, 3, 6, 7, 10, 14].includes(i)) place('kiln', x, z, { y: h - .23, s: depth / 2.58, sy: .8 + dice(), yaw })
      if ([0, 1, 5, 6, 7, 10, 11, 14].includes(i)) {
        const [a,b] = at(-span * .21, depth + .19)
        gear(a, h + 3, b, yaw, 3.15)
        rod(x, h + 2, z, a, h + 3, b, .31)
        drum(x, h - .04, z, .97, 3, 'wall')
      }
      for (let k = 0; k < (i % 3 ? 2 : 1); k++) {
        const [a,b] = at(span * (.27 + .36 * k)), height = 5.7 + dice() * 11
        ctx.chimneys.push([a, h + height - .25, b])
        drum(a, h - .1, b, 1.13, height, 'wall')
        for (const t of [0, .13, .64, .72, .94]) drum(a, h + t * height, b, 1.28, .36, 'metal')
        drum(a, h + height - .57, b, 1.15, .16, 'fire')
      }
    }
  }
  for (let i = front.sites.length; i < front.stones.length; i++) {
    const [x,z] = front.stones[i], yaw = dice() * TAU
    if (id === 'pines') continue
    if (i % 5 === 4) {
      rock(i, x, z, { yaw, s: 1.08, sy: 1.92 + dice() * 1.3 })
    } else if (id === 'caldera') {
      const h = 2.3 + dice() * 4.4
      drum(x, -.09, z, 1.05, h, 'wall')
      for (const f of [.02,.15,.71,.92]) drum(x, h * f, z, 1.13, .18)
      drum(x, .82 * h, z, 1.065, .22, 'fire')
      place('grate', x, z, { yaw, y: h - .11, s: 1.28 })
    } else if (i % 3 === 0) {
      place('tomb', x, z, { yaw, s: 1.02, y: -.065 })
    } else {
      place('pillar', x, z, { yaw })
      place('pillar', x, z, { yaw, y: .83, s: 1.02, sy: .42 + dice() * .79 }, 1)
    }
  }
}

function skyline(ctx, yard) {
  const { id } = ctx, { place, rock } = yard, dice = randomStream(8513)
  // Headlands and near outcrops at the breaks in the tree line.
  for (let j = 0; j < 345; j++) {
    const yaw = (j % 4) * .5 * PI, r = 92 + dice() * 39, u = 218 * dice() - 109
    const x = Math.sin(yaw) * r + Math.cos(yaw) * u, z = Math.cos(yaw) * r - Math.sin(yaw) * u
    const height = relief(id, x, z)
    if (id === 'shoals' && height < -1 && dice() < .91) continue
    const s = 2 + dice() * 5.4
    rock(j, x, z, { y: height - 3, s, sy: s * (.65 + dice() * 2.9), yaw: dice() * TAU, tint: .61 + .59 * dice() })
  }
  if (id !== 'caldera') {
    const [x,z] = id === 'shoals' ? [66,-111] : [-42,-111]
    const y = relief(id, x, z)
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 10, b = z - i * 2
      place('keep', a, b, { y: y - 9, s: 1.15, sy: 1.27 - Math.abs(i) * .17, yaw: .21 })
    }
    place('front', x, z + 12, { y: y - 4, yaw: .22, s: 1.5 })
  }
  for (let j = 0; j < 23; j++) {
    const angle = j * TAU / 23, r = 144 + 32 * dice(), x = Math.cos(angle) * r, z = Math.sin(angle) * r
    if (id === 'shoals' && x < -12) continue
    place(id === 'caldera' ? 'kiln' : 'keep', x, z, { y: relief(id, x, z) - 6, s: id === 'caldera' ? 2.9 : .73, yaw: angle })
  }
}

export function wilderness(ctx) {
  const yard = batches(ctx)
  Object.assign(yard, crafts(ctx, yard))
  ramparts(ctx, yard)
  if (ctx.id === 'shoals') tidegate(yard)
  if (ctx.id === 'caldera') hoist(yard)
  skyline(ctx, yard)
  boundary(ctx, yard)
  const dispose = groves(ctx, yard)
  yard.assemble()
  return { cull: yard.cull, dispose }
}
