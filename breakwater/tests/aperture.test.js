import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Ray, Vector3 } from 'three'
import { unpack } from '../../design/casts.js'
import { load, rooms } from '../abi.js'
import { assemble, build, fittings, keeper, kits } from '../arms/weapons.js'
import { acceptsMod, guns, modRows } from '../data/guns.js'

const code = new WebAssembly.Module(readFileSync(new URL('../wasm/hands.wasm', import.meta.url)))
const pieces = new Map(['hands', 'arms'].flatMap(pack =>
  unpack(gunzipSync(readFileSync(new URL('../casts/' + pack + '.bin', import.meta.url)))).casts))
const get = (form, layer) => pieces.get(`${form}:${layer}:0:0:0`)
const names = new Map(Array.from(pieces, ([name, mesh]) => [mesh, name.split(':').slice(0, 2).join(':')]))

// Cast into the actual indexed draws, including their packed skin weights
// and the scope's eye-relief projection. The camera looks down negative Z.
function draw(list) {
  const geometry = build(list), { position, rig } = geometry.attributes
  const points = new Float32Array(position.array.length), source = new Array(position.count)
  let start = 0
  for (const piece of list) {
    const end = start + piece.mesh.position.length / 3
    source.fill(names.get(piece.mesh), start, end)
    start = end
  }
  function pose(m) {
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      const a = rig.getX(i) * 12, b = rig.getY(i) * 12, w = rig.getZ(i) / 255
      for (let row = 0; row < 3; row++) {
        const j = a + row * 4, k = b + row * 4
        const p = m[j] * x + m[j + 1] * y + m[j + 2] * z + m[j + 3]
        const q = m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3]
        points[i * 3 + row] = p + (q - p) * w
      }
      if (rig.getW(i) >> 4 === 8) {
        const scale = Math.max(1, -points[i * 3 + 2] / Math.max(.07, -m[a + 11] - .044))
        points[i * 3] *= scale
        points[i * 3 + 1] *= scale
      }
    }
  }
  function trace(rays, glass = false) {
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
    const index = geometry.index.array, end = Math.min(index.length, geometry.drawRange.count)
    const slope = Math.max(...rays.map(({ ray: { direction: d } }) => Math.max(Math.abs(d.x), Math.abs(d.y))))
    for (let i = 0; i < end; i += 3) {
      a.fromArray(points, index[i] * 3)
      b.fromArray(points, index[i + 1] * 3)
      c.fromArray(points, index[i + 2] * 3)
      const extent = -Math.min(a.z, b.z, c.z) * slope
      if (Math.min(a.x, b.x, c.x) > extent || Math.max(a.x, b.x, c.x) < -extent ||
          Math.min(a.y, b.y, c.y) > extent || Math.max(a.y, b.y, c.y) < -extent) continue
      for (const r of rays) {
        if (!r.ray.intersectTriangle(a, b, c, !glass, hit) || hit.z > -.05 || -hit.z >= r.depth) continue
        r.depth = -hit.z
        r.part = source[index[i]]
      }
    }
  }
  return { geometry, pose, trace }
}
const sample = (x, y) => ({ ray: new Ray(new Vector3(), new Vector3(x, y, -1)), depth: Infinity })
const ring = (r, n) => Array.from({ length: n }, (_, i) => sample(r * Math.cos(i * 2 * Math.PI / n), r * Math.sin(i * 2 * Math.PI / n)))
const hands = draw(keeper(get).arms)

test('the packed sights stay clear of the hands, action and fittings at full aim', async () => {
  const e = await load(code), [p] = rooms(e, ['HandsPack'])
  Object.assign(p.me, { hp: 100, hp_max: 100, eye: 1.62, aim: 1 })
  p.dt = 1 / 60
  p.water = -3
  for (const id of [1, 2, 3, 4, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]) for (const refit of [0, 1]) {
    const { solid, glass } = assemble(kits[id], get, refit, true)
    const gun = draw(solid), fit = fittings(gun.geometry, solid)
    const all = modRows.flat().reduce((bits, bit) => acceptsMod(id, bit) ? bits | bit : bits, 0)
    for (const mods of [0, all]) {
      const label = `${guns[id].name} refit=${refit} mods=${mods}`
      p.parts.fill(0)
      p.eye.set([0, 0, 9, 9, 9, 0])
      Object.assign(p.arms[0], { id, refit, mods, mag: guns[id].mag, reserve: 50 })
      for (let frame = 0; frame < 30; frame++) e.hands(p.ptr)
      fit(mods)
      gun.pose(p.bones)
      hands.pose(p.bones)
      const centre = sample(0, 0)
      // Sample the field either side of and just above the front bead.
      // The scope must instead show an uninterrupted central field.
      const scope = id === 16 || id === 24
      const optic = scope || id >= 21
      const field = scope ? [centre, ...ring(.02, 16), ...ring(.04, 32)] :
        optic ? [centre, ...ring(.02, 16)] :
        [sample(-.006, 0), sample(.006, 0), sample(-.004, .005), sample(0, .005), sample(.004, .005)]
      const rays = optic ? field : [centre, ...field]
      gun.trace(rays)
      hands.trace(rays)
      for (const r of field) assert.equal(r.part, undefined, `${label} blocked at ${r.ray.direction.toArray()} by ${r.part}`)
      if (optic) {
        const lens = draw(glass)
        lens.pose(p.bones)
        lens.trace(field, true)
        for (const r of field) assert.equal(r.part, '324:0', label + ' missing reticle glass')
      } else assert.equal(centre.part, id === 1 ? '301:0' : '307:0', label + ' lost the front bead')
      if (scope) {
        const rim = ring(.11, 8)
        gun.trace(rim)
        for (const r of rim) assert.match(r.part, /^376:/, label + ' missing eyepiece rim')
      }
      if (id === 20) {
        const sides = [sample(-.022, 0), sample(.022, 0)]
        gun.trace(sides)
        for (const s of sides) assert.match(s.part, /^317:/, label + ' missing aperture rim')
      }
    }
  }
})
