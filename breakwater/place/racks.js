// The same castings that go in a keeper's hands. For a wall rack the bolt,
// pump and magazine never move. Fuse nearby points within each metal or wood
// layer once, and trace that mesh onto the board for its painted silhouette.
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
  const pos = [], colors = [], tris = []
  const v = new T.Vector3(), rotation = new T.Euler()
  for (const { mesh, bone, stuff, scale = 1, stretch = [1, 1, 1], at = [0, 0, 0], turn } of solid) {
    // No loose rounds or shells from the other hand.
    if (id < 5 && bone === 58 && id !== 4 || bone === 66 || bone === 67) continue
    const joint = rest[id]?.[bone] ?? [0, 0, 0]
    if (turn) rotation.set(...turn)
    const { position, index } = mesh, { hue } = table[stuff], cells = new Map(), ids = new Uint32Array(position.length / 3)
    for (let i = 0; i < position.length; i += 3) {
      v.set(position[i] * stretch[0], position[i + 1] * stretch[1], position[i + 2] * stretch[2]).multiplyScalar(scale)
      if (turn) v.applyEuler(rotation)
      const { x, y, z } = v
      const cell = Math.round(x * 115) + 256 * Math.round(y * 115) + 65536 * Math.round(z * 115)
      if (!cells.has(cell)) {
        cells.set(cell, pos.length / 3)
        pos.push(-z - at[2] - joint[2], y + at[1] + joint[1], x + at[0] + joint[0])
        colors.push(...hue)
      }
      ids[i / 3] = cells.get(cell)
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = ids[index[i]], b = ids[index[i + 1]], c = ids[index[i + 2]]
      if (a !== b && b !== c && a !== c) tris.push(a, b, c)
    }
  }
  if (!tris.length) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  g.center()
  const scale = Math.min(1.8, 1.24 / (g.boundingBox.max.x - g.boundingBox.min.x), .58 / (g.boundingBox.max.y - g.boundingBox.min.y))
  g.scale(scale, scale, 1)
  return g
}

function trace(g) {
  const w = 512, h = 240, scale = w / 1.54
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d'), p = g.attributes.position, ids = g.index.array
  c.translate(w / 2, h / 2)
  c.scale(scale, -scale)
  c.fillStyle = '#cfb780'
  c.strokeStyle = '#ffe9a2'
  c.lineWidth = .042
  c.lineJoin = 'round'
  c.beginPath()
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i], b = ids[i + 1], d = ids[i + 2]
    if ((p.getX(b) - p.getX(a)) * (p.getY(d) - p.getY(a)) <= (p.getY(b) - p.getY(a)) * (p.getX(d) - p.getX(a))) continue
    c.moveTo(p.getX(a), p.getY(a))
    c.lineTo(p.getX(b), p.getY(b))
    c.lineTo(p.getX(d), p.getY(d))
    c.closePath()
  }
  c.stroke()
  c.fill()
  return canvas
}

export function hangGun(root, u, foundry) {
  const g = displayGun(u.id, foundry.get)
  if (!g) return null
  const map = new T.CanvasTexture(trace(g))
  map.colorSpace = T.SRGBColorSpace
  const outline = new T.Mesh(new T.PlaneGeometry(1.54, .72), new T.MeshBasicMaterial({ map, alphaTest: .4 }))
  const gun = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .53, emissive: 0x1d1917 }))
  const rack = new T.Group()
  rack.position.set(u.x - u.nx * .045, u.base + 1.45, u.z - u.nz * .045)
  rack.rotation.y = Math.atan2(u.nx, u.nz)
  gun.position.z = Math.max(.085, .01 - g.boundingBox.min.z)
  rack.add(gun, outline)
  root.add(rack)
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
