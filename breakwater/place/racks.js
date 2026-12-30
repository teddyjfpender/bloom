// The same castings that go in a keeper's hands. For a wall rack the bolt,
// pump and magazine never move. Fuse nearby points within each metal or wood
// layer once, and trace that mesh onto the board for its painted silhouette.
import * as T from 'three'
import { assemble, kits } from '../arms/weapons.js'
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
