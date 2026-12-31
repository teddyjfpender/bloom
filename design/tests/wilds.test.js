import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { fronts } from '../fronts.js'
import { createWilds, fieldMap } from '../wilds.js'
import { relief } from '../horizon.js'
import { createFoundry, keyOf } from '../forge.js'
import { worldCastings } from '../world.js'
import { unpack } from '../casts.js'

const all = Object.values(fronts)
const bundle = gunzipSync(readFileSync(new URL('../casts/world.bin', import.meta.url)))
const packed = new Map(unpack(bundle).casts), foundry = createFoundry(r => packed.get(keyOf(r)))
await foundry.prepare(worldCastings())

test('the low ground follows the rotated water, slag and ice ellipses and keeps objective pads clear', () => {
  for (const front of all) {
    const { texture, sample } = fieldMap(front)
    for (const [x,z,w,d,yaw] of front.pools) {
      const c = Math.cos(yaw), s = Math.sin(yaw)
      for (let i = 0; i < 32; i++) {
        const u = w * Math.sin(i), v = d * Math.cos(i)
        const world = t => [x + (c * u + s * v) * t, z + (c * v - s * u) * t]
        assert.ok(sample(...world(.9), 1) < .5)
        assert.ok(sample(...world(1.1), 1) > .5, front.name + ' edge at ' + [x,z])
      }
    }
    for (const pad of [...front.sites, ...front.sites.flatMap(s => s.pads ?? []), ...front.caches, front.exit]) {
      assert.equal(sample(pad.x, pad.z, 3), 0)
    }
    assert.ok(sample(...front.start, 0) < .08, front.name + ' approach')
    for (let x = -86; x <= 86; x += 2) for (let z = -86; z <= 86; z += 2) assert.equal(relief(front.id, x, z), 0)
    texture.dispose()
  }
})

// A stone fence, root or machine below head height should never reach far
// enough beyond its Blood solid to enter a moving suit.
function checkShell(front, mesh) {
  const walls = front.walls.map(([x,z,w,d,a]) => [x,z,w,d,Math.cos(a),Math.sin(a)])
  const p = new T.Vector3(), m = new T.Matrix4(), v = mesh.geometry.attributes.position
  for (let k = 0; k < mesh.count; k++) {
    mesh.getMatrixAt(k, m)
    for (let i = 0; i < v.count; i++) {
      p.fromBufferAttribute(v, i).applyMatrix4(m)
      const { x,y,z } = p
      if (y < .21 || y > 3.1 || Math.max(Math.abs(x), Math.abs(z)) >= 85.8) continue
      if (front.stones.some(([a,b]) => (x - a) ** 2 + (z - b) ** 2 < 1.30 ** 2)) continue
      const covered = walls.some(([a,b,w,d,c,s]) => {
        const u = Math.abs(c * (x - a) - s * (z - b)) - w, v = Math.abs(s * (x - a) + c * (z - b)) - d
        return Math.max(0,u) ** 2 + Math.max(0,v) ** 2 < .20 ** 2
      })
      if (!covered) assert.fail(front.name + ' ' + mesh.name + ' outside collision at ' + p.toArray())
    }
  }
}

for (const front of all) test(front.name + ' agrees with combat, leaves room for the camera and reuses its native castings', t => {
  const world = createWilds({}, foundry, front)
  t.after(() => world.dispose())
  const camera = new T.PerspectiveCamera(92, 1, .05, 320)
  camera.position.set(0, 115, 0)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  world.cull(camera, new T.Vector3())
  const raw = new Set()
  world.root.traverseVisible(o => {
    if (o.geometry && !raw.has(o.geometry)) {
      raw.add(o.geometry)
      o.geometry.computeBoundingSphere()
      assert.ok(Number.isFinite(o.geometry.boundingSphere.radius), o.name)
      if (o.geometry.userData.shared) o.geometry.addEventListener('dispose', () => assert.fail('released shared geometry ' + o.name))
    }
    if (o.isInstancedMesh && !['gravel','rushes'].includes(o.name)) checkShell(front, o)
  })
  assert.ok([...raw].some(g => g.userData.shared))
  const [x,z] = front.start
  const pose = world.seat({ body: [x,z], pivot: [x + 1.6,2.7,z], eye: [x + 1.6,4.03,z + 6.26], snap: true })
  assert.ok(pose.eye[2] - z > 5.9)
  camera.fov = 54
  camera.aspect = 16 / 9
  camera.position.set(...pose.eye)
  camera.lookAt(...pose.look)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  world.update(1)
  world.part(camera, new T.Vector3(x, 1.25, z), pose.posts)
  world.cull(camera, new T.Vector3(x, 0, z))
  let calls = 0, triangles = 0
  world.root.traverseVisible(o => {
    if (!o.isMesh) return
    calls++
    triangles += (o.count ?? o.geometry.instanceCount ?? 1) * (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
  })
  assert.ok(calls < 70 && triangles < 1050000, calls + ' draws and ' + triangles + ' triangles')
  const plan = front.walls[0], [wx,wz,w,d,yaw] = plan, u = Math.sin(yaw), v = Math.cos(yaw)
  const end = world.reach([wx + u * (d + 2),2,wz + v * (d + 2)], [-u,0,-v], 8, true, 0)
  assert.ok(Math.abs(end - 2) < .001)
})
