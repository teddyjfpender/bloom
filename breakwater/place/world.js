// The place as grey boxes, from data/map.js alone: what is drawn is exactly what
// the rules collide with. BLOCKOUT: the place's owner replaces this file and
// keeps the shape: createWorld(ctx) gives { root, step(frame), hear(events) }.
import * as T from 'three'
import { blocks, doors, edges, floors, heightAt, map, shutters, spots } from '../data/map.js'
import { grey } from './surface.js'
const tones = { yard: 0x7d8583, boathouse: 0x7a6a55, mess: 0x8a7b62, generator: 0x6d7580, terrace: 0x7f8a86, court: 0x86857b, cellar: 0x7d9098, mole: 0x777d80, reef: 0x4d5650 }, rock = 0x3a4142, wood = 0x8a6a45, iron = 0x59636a, door = 0xb0793a
const deep = -7
export function builder() {
  const pos = [], col = [], idx = [], c = new T.Color()
  const face = (a, b, d, e, hue) => { const i = pos.length / 3; pos.push(...a, ...b, ...d, ...e); c.set(hue); for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
  return {
    // A box whose top may slope along x or z: tops are heights at (x0,z0) (x1,z0) (x1,z1) (x0,z1).
    slab(x0, z0, x1, z1, y0, tops, hue) { const [a, b, d, e] = Array.isArray(tops) ? tops : [tops, tops, tops, tops]
      face([x0, a, z0], [x0, e, z1], [x1, d, z1], [x1, b, z0], hue); face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hue)
      face([x0, y0, z1], [x1, y0, z1], [x1, d, z1], [x0, e, z1], hue); face([x1, y0, z0], [x0, y0, z0], [x0, a, z0], [x1, b, z0], hue); face([x1, y0, z1], [x1, y0, z0], [x1, b, z0], [x1, d, z1], hue); face([x0, y0, z0], [x0, y0, z1], [x0, e, z1], [x0, a, z0], hue) },
    drum(x, z, r0, r1, y0, y1, hue, n = 20) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, p = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r]; face(p(b, r0, y0), p(a, r0, y0), p(a, r1, y1), p(b, r1, y1), hue); face([x, y1, z], p(b, r1, y1), p(a, r1, y1), [x, y1, z], hue) } },
    beam(a, b, r, hue) { const d = new T.Vector3(...b).sub(new T.Vector3(...a)), l = d.length(), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), g = new T.BoxGeometry(r * 2, l, r * 2).translate(0, l / 2, 0).applyQuaternion(q).translate(...a), at = g.attributes.position, i0 = pos.length / 3; c.set(hue); for (let i = 0; i < at.count; i++) { pos.push(at.getX(i), at.getY(i), at.getZ(i)); col.push(c.r, c.g, c.b) } for (const i of g.index.array) idx.push(i0 + i) },
    mesh(material) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); const m = new T.Mesh(flat, material); m.castShadow = m.receiveShadow = true; return m }
  }
}
export function createWorld({ scene }) {
  const root = new T.Group(), material = grey(), b = builder(), hueOf = f => tones[f.id] ?? 0x747a76, wallHue = f => new T.Color(hueOf(f)).multiplyScalar(f.roof ? .82 : .72).getHex(); scene.add(root)
  for (const f of floors) { if (f.reach) continue; const [x0, z0, x1, z1] = f.box, t = f.axis === 0 ? f.h0 : f.axis === 1 ? [f.h0, f.h1, f.h1, f.h0] : [f.h0, f.h0, f.h1, f.h1]; b.slab(x0, z0, x1, z1, deep, t, hueOf(f)); if (f.roof) { const r = Array.isArray(t) ? t.map(v => v + f.roof) : t + f.roof, up = Array.isArray(r) ? r.map(v => v + .25) : r + .25; b.slab(x0 - .3, z0 - .3, x1 + .3, z1 + .3, Array.isArray(r) ? Math.min(...r) : r, up, 0x4b5152) } }
  // Walls stand outside their line, .3 thick, with a hole where there is a window.
  const panes = shutters.map((s, n) => { const [x, z] = s.at, e = edges.filter(e => !e.door && floors[e.floor].zone === s.zone).map(e => ({ e, d: Math.hypot(x - Math.min(e.box[2], Math.max(e.box[0], x)), z - Math.min(e.box[3], Math.max(e.box[1], z))) })).sort((a, b) => a.d - b.d)[0].e, h = heightAt(x, z); return { n, e, h, x: e.nx ? e.box[0] : x, z: e.nx ? z : e.box[1] } })
  for (const e of edges) { if (e.door) continue; const [x0, z0, x1, z1] = e.box, f = floors[e.floor], ox = -e.nx * .3, oz = -e.nz * .3, hue = wallHue(f), put = (s, t, y0, y1) => { const q = e.nx ? [x0, s, x0 + ox, t] : [s, z0, t, z0 + oz]; b.slab(Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3]), y0, y1, hue) }
    let from = e.nx ? z0 : x0; const to = e.nx ? z1 : x1; for (const p of panes.filter(p => p.e === e).sort((a, b) => e.nx ? a.z - b.z : a.x - b.x)) { const m = e.nx ? p.z : p.x; put(from, m - .62, deep, e.top); put(m - .62, m + .62, deep, p.h + .75); put(m - .62, m + .62, p.h + 2.1, e.top); from = m + .62 } put(from, to, deep, e.top) }
  for (const k of blocks) { if (k.id === 'crane' || k.id === 'tower' || k.id === 'mast' || k.id === 'wreckBow') continue; b.slab(...k.box, k.base, k.top, { longTable: wood, cradleBoat: 0x9a8c78, seaplaneWing: 0x8d959b, iceStacks: 0xa9c0c9, wirelessHut: 0x84775f }[k.id] ?? iron) }
  // What can be steered by from anywhere: the lighthouse, the lamp mast, the crane, the masts, the chimneys, the wreck.
  const at = id => blocks.find(k => k.id === id), mid = k => [(k.box[0] + k.box[2]) / 2, (k.box[1] + k.box[3]) / 2], tower = at('tower'), [tx, tz] = mid(tower)
  b.drum(tx, tz, 4, 3.1, tower.base, tower.top, 0xb9b5a6, 28); b.drum(tx, tz, 4.2, 4.2, tower.top, tower.top + .5, 0x6d6f6c, 28); b.drum(tx, tz, 1.5, 1.5, tower.top + .5, 21.5, 0x39454b, 14); b.drum(tx, tz, 2, .1, 21.5, 24, 0x5d3a34, 14); b.beam([tx, 24, tz], [tx, 28, tz], .06, iron)
  const mast = at('mast'); b.slab(...mast.box, mast.base, mast.top, 0x8b8f8a); b.drum(0, 8.5, .28, .16, mast.top, 11, wood, 10); b.beam([-1.8, 9.2, 8.5], [1.8, 9.2, 8.5], .09, wood); b.beam([0, 9, 6.8], [0, 9, 10.2], .06, wood)
  const crane = at('crane'), [cx, cz] = mid(crane); b.slab(...crane.box, crane.base, crane.base + 2.2, 0x6f5a3a); b.beam([cx, 2, cz], [cx, crane.top, cz], .35, 0x8b6b34); b.beam([cx, crane.top - 1, cz], [cx + 9, crane.top + 2.4, cz - 2], .22, 0x8b6b34); b.beam([cx + 9, crane.top + 2.4, cz - 2], [cx + 9, 4, cz - 2], .04, iron)
  for (const [x, z] of [[15.2, -20.8], [26.6, -20.8]]) { b.beam([x, 3.2, z], [x, 17, z], .11, iron); b.beam([x - .7, 14, z], [x + .7, 14, z], .05, iron) } b.beam([15.2, 16.6, -20.8], [26.6, 16.6, -20.8], .02, iron)
  for (const x of [-5, 5]) b.drum(x, -19.6, .7, .55, 5.6, 11.5, 0x59504a, 12)
  const bow = at('wreckBow'); b.slab(bow.box[0], bow.box[1], bow.box[2], bow.box[3], bow.base, [bow.base + 5, bow.base + 2.2, bow.base + 2.2, bow.base + 5], 0x5a4437); for (let i = 0; i < 5; i++) b.beam([-26 + i * 1.1, bow.base, 20.4], [-26.6 + i * 1.1, bow.base + 3.6 - i * .5, 20.4 + (i % 2 ? .4 : -.4)], .08, 0x4a382e)
  // Rock standing out of the sea, so the island is not a table.
  let n = 7; const dice = () => (n = n * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { const a = dice() * 6.28, r = 40 + dice() * 34, x = Math.cos(a) * r * 1.1, z = 5 + Math.sin(a) * r * .9, s = 1 + dice() * 3.4, h = -2.5 + dice() * 3.4; b.slab(x - s, z - s * .8, x + s, z + s * .8, deep, [h, h - dice(), h - dice() * 1.4, h - dice()], rock) }
  root.add(b.mesh(material))
  // Doors are slabs that sink into the ground when bought.
  const gates = edges.filter(e => e.door).map(e => { const g = builder(), [x0, z0, x1, z1] = e.box, w = .12; g.slab(x0 - (e.nx ? w : 0), z0 - (e.nx ? 0 : w), x1 + (e.nx ? w : 0), z1 + (e.nx ? 0 : w), e.base - .6, e.base + 3, door); const m = g.mesh(material); m.userData = { bit: e.door - 1, sunk: 0 }; root.add(m); return m })
  // Five boards a window.
  const planks = new T.InstancedMesh(new T.BoxGeometry(1.36, .2, .05), new T.MeshStandardMaterial({ color: wood, roughness: .9 }), panes.length * 5), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), nil = new T.Matrix4().makeScale(0, 0, 0); planks.castShadow = true; planks.frustumCulled = false; root.add(planks); let shown = -1
  function board(bits) { if (bits === shown) return; shown = bits; for (const p of panes) { const have = bits >> p.n * 3 & 7; for (let k = 0; k < 5; k++) { q.setFromAxisAngle(up, p.e.nx ? Math.PI / 2 : 0).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (k % 2 ? 1 : -1) * .06 * (1 + k % 3))); m4.compose(new T.Vector3(p.x + p.e.nx * .04, p.h + .88 + k * .27, p.z + p.e.nz * .04), q, new T.Vector3(1, 1, 1)); planks.setMatrixAt(p.n * 5 + k, k < have ? m4 : nil) } } planks.instanceMatrix.needsUpdate = true }
  root.add(signs())
  return { root, hear() {}, step({ dt, state }) { board(state.world.boards); for (const g of gates) { const open = state.world.open & 1 << g.userData.bit && !(state.world.shut & 1 << g.userData.bit); g.userData.sunk += ((open ? 1 : 0) - g.userData.sunk) * (1 - Math.exp(-dt * 5)); g.position.y = -3.7 * g.userData.sunk; g.visible = g.userData.sunk < .98 } } }
}
// A board with a name on it at every place something can be done, all in one mesh.
function signs() {
  const list = spots.filter(s => s.kind >= 10 && s.kind < 26), canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 1024; const g = canvas.getContext('2d'), pos = [], uv = [], idx = []; g.fillStyle = '#1b2324'; g.fillRect(0, 0, 1024, 1024); g.font = '600 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'
  list.forEach((s, i) => { const c = i % 4, r = i >> 2, [x, z] = s.at, y = heightAt(x, z) + 1.55, live = s.kind === 20 || s.kind === 10; g.fillStyle = live ? '#e9a13c' : '#5d6a6b'; g.fillRect(c * 256 + 4, r * 64 + 4, 248, 56); g.fillStyle = '#11181a'; g.fillText(s.name.replace('bench ', '').replace('gun ', ''), c * 256 + 128, r * 64 + 33, 236)
    // Turned to face the middle of its room, with its back to the wall.
    let e = null, d = 9; for (const k of edges) { if (k.door) continue; const near = Math.hypot(x - Math.min(k.box[2], Math.max(k.box[0], x)), z - Math.min(k.box[3], Math.max(k.box[1], z))); if (near < d) { d = near; e = k } } const nx = d < 1.6 ? e.nx : 0, nz = d < 1.6 ? e.nz : 1, off = d < 1.6 ? d - .04 : 0, ax = nz, az = -nx, px = x - nx * off, pz = z - nz * off, at = pos.length / 3
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(px + ax * u * .55, y + v * .14, pz + az * u * .55); uv.push((c + (u + 1) / 2) / 4, 1 - (r + (1 - v) / 2) / 16) } idx.push(at, at + 1, at + 2, at, at + 2, at + 3) })
  const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return new T.Mesh(geo, new T.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35, side: T.DoubleSide }))
}
