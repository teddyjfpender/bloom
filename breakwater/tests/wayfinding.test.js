import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../../design/casts.js'
import { keyOf } from '../view/foundry.js'
import { nameOf, packs } from '../place/castings.js'
import { floors } from '../data/map.js'
import { rockMesh } from '../place/land.js'
import { layout, moving, panes } from '../place/kit.js'
import { createBacking } from '../place/backing.js'
import { matrixOf, sew } from '../place/world.js'
import { iconPath, useFor, uses, ways } from '../data/uses.js'
import { mods } from '../data/shop.js'
import { pickupLights, pickupName } from '../loop/tale.js'

// The collision plan alone cannot detect a wall cast hanging into an opening.
// Test the same triangles and instance transforms that reach the renderer.
test('both detail levels leave open passages and unboarded windows clear and every sign visible', () => {
  const casts = new Map(packs.flatMap(pack =>
    unpack(gunzipSync(readFileSync(new URL('../casts/' + pack + '.bin', import.meta.url)))).casts))
  const foundry = { get: (...args) => casts.get(keyOf(...args)) }
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide }), ray = new T.Raycaster()
  const pairs = ways.filter((u, i) => ways.findIndex(v => v.id === u.id) === i)
  const point = (u, offset, h) => new T.Vector3(u.x + u.nx * .45 + u.nz * offset, u.base + h, u.z + u.nz * .45 - u.nx * offset)
  for (const level of ['index', 'far']) {
    const shapes = new Map()
    const objects = layout.map(o => {
      const key = nameOf(o)
      if (!shapes.has(key)) shapes.set(key, sew(foundry, o, level))
      const mesh = new T.Mesh(shapes.get(key), material)
      mesh.name = o.name + ' at ' + o.at
      mesh.matrixWorld.copy(matrixOf(o))
      return mesh
    })
    // The sill and upper frame surround the same 1.24 × 1.35 m aperture
    // used by Watch. Test inside the frame, without the removable boards.
    for (const { x, z, h, e: { nx, nz } } of panes) {
      for (const offset of [-.46, 0, .46]) for (const y of [.89, 1.4, 1.94]) {
        ray.set(new T.Vector3(x + nx + nz * offset, h + y, z + nz - nx * offset), new T.Vector3(-nx, 0, -nz))
        ray.far = 2
        const hit = ray.intersectObjects(objects, false)[0]
        assert.ok(!hit, level + ' window at ' + [x, z] + ' blocked at ' + y + ' m by ' + hit?.object.name)
      }
    }
    for (const from of pairs) {
      const to = ways.find(u => u.id === from.id && u !== from)
      for (const offset of [-1.3, 0, 1.3]) for (const h of [.22, 1.6, 2.1]) {
        const a = point(from, offset, h), b = point(to, -offset, h)
        ray.far = a.distanceTo(b)
        ray.set(a, b.sub(a).normalize())
        const hit = ray.intersectObjects(objects, false)[0]
        assert.ok(!hit, level + ' D' + from.id + ' blocked at ' + h + ' m by ' + hit?.object.name)
      }
    }
    for (const u of uses) {
      const direction = new T.Vector3(-u.nx, 0, -u.nz)
      ray.set(new T.Vector3(u.x, u.y, u.z).addScaledVector(direction, -1.25), direction)
      ray.far = 1.249
      const hit = ray.intersectObjects(objects, false)[0]
      assert.ok(!hit, level + ' ' + u.key + ' hidden by ' + hit?.object.name)
      if (u.kind !== 30) continue
      const eye = new T.Vector3(u.x, u.base + 1.65, u.z).addScaledVector(direction, -2.15)
      for (let i = -8; i <= 8; i++) {
        const x = u.x + u.nz * .1 * i, z = u.z - u.nx * .1 * i
        const title = new T.Vector3(x, u.y + .27, z).addScaledVector(direction, -.04)
        ray.far = title.distanceTo(eye)
        ray.set(eye, title.sub(eye).normalize())
        const obscured = ray.intersectObjects(objects, false)[0]
        assert.ok(!obscured, level + ' ' + u.key + ' label clipped by ' + obscured?.object.name)
      }
    }
  }
})

test('the shoreline and cellar roof clear every path between rooms, including open stairs', () => {
  const rock = new T.Mesh(rockMesh(), new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  for (const f of floors) {
    if (!f.axis || f.reach) continue
    const [x0, z0, x1, z1] = f.box
    for (const h of [.15, .85, 1.6, 2.1]) for (const t of [.12, .33, .5, .67, .88]) {
      const x = x0 + t * (x1 - x0), z = z0 + t * (z1 - z0)
      const a = new T.Vector3(f.axis === 1 ? x0 - .5 : x, f.h0 + h, f.axis === 1 ? z : z0 - .5)
      const b = new T.Vector3(f.axis === 1 ? x1 + .5 : x, f.h1 + h, f.axis === 1 ? z : z1 + .5)
      ray.far = a.distanceTo(b)
      ray.set(a, b.sub(a).normalize())
      assert.equal(ray.intersectObject(rock).length, 0, f.id + ' blocked at ' + h + ' m')
    }
  }
})

test('every steel handwheel faces the room and the destination is mounted above head height', () => {
  for (const u of ways) {
    const leaf = moving.find(o => o.id === u.key)
    const front = new T.Vector3(0, 0, 1).transformDirection(matrixOf(leaf))
    assert.ok(front.x * u.nx + front.z * u.nz > .999, u.key)
    assert.ok(u.y - u.base - (u.low ? .33 : .39) > 2.1, u.key)
  }
})

test('station details match their pictograms, selected upgrades and loose objects', () => {
  const sorts = new Set([...uses.map(u => u.sort), 'lever', 'pickup', 'page', 'key', 'prism'])
  const marks = new Set([...sorts].map(iconPath))
  assert.equal(marks.size, sorts.size)
  for (const path of marks) assert.match(path, /^[Mm][MmLlQqCcAaHhVvZzTtSs\d. -]+$/)
  const rack = uses.find(u => u.kind === 28 && u.id === 1)
  const me = { x: rack.at[0], z: rack.at[1], yaw: 0, use_kind: 28, use_id: 4 }
  const fitting = useFor({ me })
  assert.equal(fitting.sort, 'mod')
  assert.equal(fitting.id, rack.id)
  assert.equal(fitting.name, mods[4].name)
  assert.equal(rack.name, mods[1].name)
  me.use_kind = 50
  me.use_id = 12
  const things = []
  things[87] = { on: 1, kind: 13, x: me.x, y: 1, z: me.z - .3 }
  const key = useFor({ me, things })
  assert.equal(key.name, 'Tower key')
  assert.equal(key.sort, 'key')
  assert.equal(key.slot, 87)
})

test('pickup glints share one draw and never remain on projectiles or carried items', () => {
  const t = { x: 2, y: .2, z: -4, kind: 13, on: 1, state: 1 }
  assert.equal(pickupName(88, t), 'net')
  assert.equal(pickupName(88, { ...t, kind: 11 }), null)
  assert.equal(pickupName(84, { ...t, kind: 14, link: 1 }), null)
  assert.equal(pickupName(80, { ...t, on: 0 }), null)
  assert.equal(pickupName(92, t), 'left1')
  const batch = pickupLights(), { mesh } = batch
  assert.equal(mesh.material.depthWrite, false)
  assert.equal(mesh.material.depthTest, true)
  assert.ok(mesh.geometry.isInstancedBufferGeometry)
  for (let i = 0; i < 20; i++) batch.add(t, .24, 0xffdeb2, .8)
  batch.finish()
  assert.equal(mesh.geometry.instanceCount, 20)
  assert.equal(mesh.visible, true)
  batch.finish()
  assert.equal(mesh.geometry.instanceCount, 0)
  assert.equal(mesh.visible, false)
})

test('pending packs keep the frame and each remaining shutter board in place', () => {
  const backing = createBacking(), ray = new T.Raycaster()
  const world = { open: 0, shut: 0, boards: 0 }
  for (const { x, z, h, n, e: { nx, nz } } of panes) {
    function blocked(y) {
      ray.set(new T.Vector3(x + nx, h + y, z + nz), new T.Vector3(-nx, 0, -nz))
      ray.far = 2
      return ray.intersectObject(backing.root, true).length > 0
    }
    for (const left of [5, 3, 0, 1]) {
      world.boards = left << (n * 3)
      backing.step(world)
      assert.ok(blocked(.6) && blocked(2.3))
      for (let i = 0; i < 5; i++) assert.equal(blocked(.87 + i * .272), i < left)
    }
  }
})
