// The same castings that go in a keeper's hands. For a wall rack the bolt,
// pump and magazine never move. Fuse nearby points within each metal or wood
// layer once. Preserve the forge’s wear, normals and surface finish.
import * as T from 'three'
import { assemble, kits } from '../arms/weapons.js'
import { EXTENDED } from '../data/guns.js'
const rest = {
  2: { 56: [0, 0, 0], 57: [0, .0185, .01] },
  3: { 56: [0, 0, 0], 57: [0, 0, -.3] },
  4: { 56: [0, 0, 0], 57: [-.022, .0185, -.15], 58: [.016, .026, -.04] }
}
export function displayGun(id, get) {
  if (!kits[id]) return null
  const { solid, table } = assemble(kits[id], get, false)
  const pos = [], colors = [], sheen = [], normals = [], tris = [], far = []
  const v = new T.Vector3(), rotation = new T.Euler()
  for (const { mesh, bone, stuff, scale = 1, stretch = [1, 1, 1], at = [0, 0, 0], turn } of solid) {
    // No loose rounds or shells from the other hand.
    if (id < 5 && bone === 58 && id !== 4 || bone === 66 || bone === 67) continue
    const joint = rest[id]?.[bone] ?? [0, 0, 0]
    if (turn) rotation.set(...turn)
    const { position, index, normal, wear } = mesh, { hue, metal, rough } = table[stuff]
    const cells = new Map(), outline = new Map()
    const ids = new Uint32Array(position.length / 3), reduced = new Uint32Array(ids.length)
    for (let i = 0; i < position.length; i += 3) {
      v.set(position[i] * stretch[0], position[i + 1] * stretch[1], position[i + 2] * stretch[2]).multiplyScalar(scale)
      if (turn) v.applyEuler(rotation)
      const { x, y, z } = v
      const cell = Math.round(x * 252) + 1024 * Math.round(y * 252) + 1048576 * Math.round(z * 252)
      const distant = Math.round(x * 87) + 256 * Math.round(y * 87) + 65536 * Math.round(z * 87)
      if (!cells.has(cell)) {
        cells.set(cell, pos.length / 3)
        pos.push(-z - at[2] - joint[2], y + at[1] + joint[1], x + at[0] + joint[0])
        const j = i / 3, shade = .5 + .52 * wear[2 * j] / 255
        const edge = Math.max(0, wear[2 * j + 1] / 127.5 - 1.24) * .19 * metal
        colors.push(hue[0] * shade + edge, hue[1] * shade + edge, hue[2] * shade + edge)
        sheen.push(rough, metal, 0)
        v.set(normal[4 * j] / stretch[0], normal[4 * j + 1] / stretch[1], normal[4 * j + 2] / stretch[2]).normalize()
        if (turn) v.applyEuler(rotation)
        normals.push(-v.z, v.y, v.x)
      }
      const point = cells.get(cell)
      ids[i / 3] = point
      if (!outline.has(distant)) outline.set(distant, point)
      reduced[i / 3] = outline.get(distant)
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = ids[index[i]], b = ids[index[i + 1]], c = ids[index[i + 2]]
      if (a !== b && b !== c && a !== c) tris.push(a, b, c)
      const x = reduced[index[i]], y = reduced[index[i + 1]], z = reduced[index[i + 2]]
      if (x !== y && y !== z && x !== z) far.push(x, y, z)
    }
  }
  if (!tris.length) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(tris)
  g.userData.reduced = far
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('finish_', new T.Float32BufferAttribute(sheen, 3))
  g.center()
  const scale = Math.min(1.8, 1.24 / (g.boundingBox.max.x - g.boundingBox.min.x), .58 / (g.boundingBox.max.y - g.boundingBox.min.y))
  // Wide side-feeding magazines stay inside the keeper's wall clearance.
  const relief = .158 / (g.boundingBox.max.z - g.boundingBox.min.z)
  g.scale(scale, scale, Math.min(scale, relief))
  return g
}

// The timber board sits behind a galvanised channel. Two sliding hooks
// touch the actual lower contour of the barrel and stock. In particular,
// their spacing follows the weapon, so even a pistol sits on both hooks.
export function restsFor(g) {
  const p = g.attributes.position.array, index = g.index.array
  return [-.74, .56].map(fraction => {
    const x = fraction * g.boundingBox.max.x
    let y = Infinity, front = -Infinity
    for (let i = 0; i < index.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = 3 * index[i + j], b = 3 * index[i + (j + 1) % 3]
        const left = p[a] - x, right = p[b] - x
        if (left * right > 0 || left === right) continue
        const t = left / (left - right)
        y = Math.min(y, p[a + 1] + (p[b + 1] - p[a + 1]) * t)
        front = Math.max(front, p[a + 2] + (p[b + 2] - p[a + 2]) * t)
      }
    }
    return { x, y, front }
  })
}

const iron = [0x485358, .62, .58], rubber = [0x262820, .82, 0], bronze = [0xb38d55, .43, .72]
const blued = [0x263338, .51, .48], bulb = [0xffe4b5, .45, 0, 1.6]
// Stock, mounting hardware and the lamp under the hood share one draw.
// Add the short-range contribution from this lamp only to its own rack.
const finish = new T.MeshStandardMaterial({ vertexColors: true })
finish.onBeforeCompile = s => {
  s.vertexShader = 'attribute vec3 finish_; varying vec3 surface_; varying vec3 lampDir_;\n' + s.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nsurface_=finish_; lampDir_=normalMatrix * (vec3(clamp(position.x,-.5,.5), .37, .305) - position);')
  s.fragmentShader = 'varying vec3 surface_; varying vec3 lampDir_;\n' + s.fragmentShader
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surface_.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surface_.y;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 lamp = lampDir_;
      vec3 l = normalize(lamp);
      float falloff = .21 / (.19 + dot(lamp,lamp));
      float beam = max(dot(normal,l),0.);
      float glint = pow(max(dot(normal,normalize(l + normalize(vViewPosition))),0.), mix(62.,8.,surface_.x));
      vec3 warm = vec3(1.,.83,.62);
      totalEmissiveRadiance += diffuseColor.rgb * (surface_.z + .105 + warm * falloff * beam)
        + warm * falloff * glint * beam * (.10 + surface_.y * .35);
    `)
}
const box = new T.BoxGeometry(), pin = new T.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2)
export function mountGun(g, post) {
  const pos = [], colour = [], normals = [], surface = [], tris = []
  const temp = new T.Color()
  function part(shape, paint, x, y, z, w, h, d) {
    const { position, normal } = shape.attributes, n = pos.length / 3
    const [hex, rough, metal, glow = 0] = paint
    temp.set(hex)
    for (let i = 0; i < position.count; i++) {
      pos.push(x + w * position.getX(i), y + h * position.getY(i), z + d * position.getZ(i))
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      colour.push(temp.r, temp.g, temp.b)
      surface.push(rough, metal, glow)
    }
    for (const i of shape.index.array) tris.push(n + i)
  }
  const plate = (paint, ...dims) => part(box, paint, ...dims)
  const bolt = (x, y, z, radius = .014) => part(pin, bronze, x, y, z, radius, radius, .012)
  const depth = .166 - g.boundingBox.min.z
  const { position, normal, color, finish_ } = g.attributes
  for (let i = 0; i < position.count; i++) {
    pos.push(position.getX(i), position.getY(i), position.getZ(i) + depth)
    normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
    colour.push(color.getX(i), color.getY(i), color.getZ(i))
    surface.push(finish_.getX(i), finish_.getY(i), 0)
  }
  for (const i of g.index.array) tris.push(i)
  // The sign is the enamel face of this shallow metal case. Extend the
  // uprights through to the ground where a kerb takes the place of a wall.
  plate(blued, 0, .82, .094, 1.425, .569, .14)
  for (const side of [-1, 1]) {
    const bottom = post ? -1.435 : -.49
    plate(iron, side * .626, (.98 + bottom) / 2, .04, .065, .98 - bottom, .072)
    plate(blued, side * .707, -.01, .092, .052, .898, .056)
    for (const y of [-.39, 0, .39]) bolt(side * .707, y, .123)
  }
  plate(iron, 0, .006, .101, 1.356, .124, .083)
  plate(blued, 0, .006, .143, 1.35, .064, .005)
  for (const x of [-.637, .637]) bolt(x, .006, .151)
  plate(blued, 0, .419, .176, 1.486, .083, .272)
  plate(bronze, 0, .401, .312, 1.458, .014, .009)
  plate(bulb, 0, .372, .268, .98, .019, .044)
  for (const { x, y, front } of restsFor(g)) {
    const low = y - .017, lip = depth + front + .015
    plate(iron, x, low / 2, .149, .038, .082 + Math.abs(low), .024)
    plate(rubber, x, low, (.134 + lip) / 2, .045, .036, lip - .134)
    plate(bronze, x, low + .019, lip, .033, .076, .021)
    bolt(x, low + .02, lip + .014, .009)
  }
  const mounted = new T.BufferGeometry()
  for (const [key, data] of Object.entries({ position: pos, normal: normals, color: colour, finish_: surface })) {
    mounted.setAttribute(key, new T.Float32BufferAttribute(data, 3))
  }
  // One set of vertices. Either side of the fixture indices is a range
  // for the weapon, finely traced close up and reduced at a distance.
  const near = tris.length, start = g.index.count
  for (const i of g.userData.reduced) tris.push(i)
  mounted.setIndex(tris)
  mounted.userData.ranges = { near, start, far: tris.length - start }
  mounted.setDrawRange(start, tris.length - start)
  return mounted
}

export function hangGun(root, u, foundry) {
  const g = displayGun(u.id, foundry.get)
  if (!g) return null
  const rack = new T.Mesh(mountGun(g, u.post), finish)
  rack.name = 'Rack · ' + u.name
  rack.receiveShadow = true
  rack.position.set(u.x - u.nx * u.off, u.base + 1.43, u.z - u.nz * u.off)
  rack.rotation.y = Math.atan2(u.nx, u.nz)
  rack.userData.mount = u
  rack.userData.close = false
  root.add(rack)
  g.dispose()
  return rack
}

// The two armourer's racks use the spare corner of the enamel atlas. Their
// raised cases, rails and magazines are part of the plates' one static draw.
const gauge = [800, 1680, 320, 320], magazine = [1130, 1680, 142, 320]
const slider = [1284, 1680, 124, 320], lever = [1420, 1680, 116, 68]
const rail = [1548, 1680, 448, 48], trim = [1548, 1740, 448, 44]
export function paintFittings(c, rect, dot, family) {
  c.save()
  const steel = '#363e3d', edge = '#8d8c78', amber = '#ddad5e', cream = '#e3d6b8', ink = '#141b1c'
  const screw = (x, y) => {
    dot(x, y, 7, ink); dot(x, y, 5, edge)
    rect(x - 3, y - 1, 6, 2, ink)
  }
  function tool(area, paint) {
    c.save()
    c.translate(area[0], area[1])
    const w = area[2], h = area[3]
    rect(-1, -1, w + 2, h + 2, ink)
    paint(w, h)
    // Worn and pitted faces, especially close to the cut edges.
    for (let i = 0; i < w * h / 44; i++) {
      const x = (Math.sin(i * 9.63) * .5 + .5) * (w - 6), y = (Math.cos(i * 6.81) * .5 + .5) * (h - 2)
      rect(x, y, i % 5 + 1, 1 + i % 2, i % 4 ? '#06070640' : '#fffac242')
    }
    c.restore()
  }
  for (const area of [rail, trim]) tool(area, (w, h) => {
    rect(1, 3, w - 2, h - 10, area === rail ? steel : '#83613a')
    rect(1, 3, w - 2, 4, area === rail ? edge : amber)
    rect(4, h - 12, w - 8, 3, '#161813')
    for (const x of [16, w - 16]) screw(x, h * .45)
  })
  tool(magazine, (w, h) => {
    rect(4, 4, w - 8, h - 8, steel)
    rect(6, 5, w - 12, 5, edge)
    // Brass showing at the lips, pressed ribs and round-count windows.
    rect(20, 2, w - 36, 26, '#91612d')
    rect(20, 9, w - 36, 9, '#efbb65')
    rect(23, 10, w - 44, 2, cream)
    rect(26, 0, 4, 26, '#60371e')
    for (let x = 16; x < 100; x += 26) {
      rect(x - 3, 36, 18, h - 64, ink)
      rect(x, 39, 15, h - 67, '#495454')
      rect(x + 11, 42, 4, h - 69, edge)
    }
    for (let i = 0; i < 6; i++) {
      dot(122, 56 + i * 42, 8, ink)
      dot(122, 57 + i * 42, 4.4, i > 1 ? amber : '#484438')
    }
    rect(3, h - 21, w - 6, 6, ink)
    rect(3, h - 15, w - 6, 3, edge)
  })
  tool(slider, (w, h) => {
    rect(3, 3, w - 6, h - 6, '#344143')
    rect(4, 4, w - 8, 3, edge)
    rect(w / 2 - 12, 38, 24, h - 76, ink)
    for (let i = 0; i < 11; i++) {
      const tick = i % 5 ? 12 : 22
      rect(40 - tick, 52 + 21 * i, tick, 4, i === 0 ? amber : cream)
      rect(w - 40, 52 + 21 * i, tick, 4, i === 0 ? amber : cream)
    }
    screw(w / 2, 18); screw(w / 2, h - 18)
  })
  tool(lever, (w, h) => {
    rect(4, 4, w - 8, h - 8, '#b8652e')
    rect(4, 4, w - 8, 8, amber)
    for (let i = 20; i < h - 8; i += 9) rect(8, i, w - 16, 4, '#773b20')
  })
  tool(gauge, () => {
    c.translate(160, 160)
    for (const [r, color] of [[156, '#91652e'], [151, amber], [144, steel], [131, ink], [126, cream]]) dot(0, 0, r, color)
    for (const x of [-140, 140]) {
      screw(x, 0); screw(0, x)
    }
    c.fillStyle = ink
    c.font = '800 28px ' + family
    c.fillText('RATE', 0, 67)
    c.font = 'bold 16px ' + family
    c.fillText('SLOW', -79, 42)
    c.fillText('FAST', 79, 42)
    for (let i = 0; i <= 36; i++) {
      c.save()
      c.rotate((i - 18) * Math.PI / 30)
      rect(-2, -117, 4, i % 6 ? 11 : 22, i >= 29 ? '#a03c1e' : ink)
      c.restore()
    }
    c.rotate(.94)
    c.fillStyle = '#ad3514'
    c.fill(new Path2D('M-8 29L0 -112L8 29Z'))
    dot(0, 0, 17, ink); dot(0, 0, 11, '#b57838'); dot(-2, -2, 6, amber)
  })
  c.restore()
}

export function fittings(u, tile, metal) {
  // Keep each surface inside the wall clearance. Side faces run from
  // the rack's timber back to the front lip so it reads at an angle.
  const y = u.base - u.y
  function panel(x, h, z, w, height, depth, area) {
    tile(u, x, y + h, z, w, height, area)
    const back = z - depth / 2
    tile(u, x, y + h + height / 2, back, w, depth, metal, true)
    for (const s of [-1, 1]) {
      const right = x + s * w / 2
      const side = { x: u.x + right * u.nz + back * u.nx, y: u.y, z: u.z - right * u.nx + back * u.nz, nx: s * u.nz, nz: -s * u.nx }
      tile(side, 0, y + h, 0, depth, height, metal)
    }
  }
  panel(0, .96, .14, 1.59, .09, .24, trim)
  panel(0, 1.76, .005, 1.48, .07, .065, rail)
  if (u.id === EXTENDED) {
    panel(0, 1.26, .015, 1.48, .11, .08, rail)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * .282, h = .39 + i * .075
      panel(x, 1.03 + h / 2, .098, .207, h, .13, magazine)
      panel(x, 1.043, .11, .238, .043, .15, rail)
    }
  } else {
    panel(0, 1.393, .085, .704, .704, .15, gauge)
    for (const s of [-1, 1]) {
      panel(s * .526, 1.39, .064, .25, .65, .123, slider)
      panel(s * .526, 1.39 + s * .158, .127, .204, .113, .067, lever)
    }
  }
}
