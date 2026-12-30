import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createDetailView, detailOf, detailRanges } from '../place/detail.js'
import { patches } from '../place/patches.js'
import { createSight } from '../place/sight.js'

test('head bob on a detail boundary retains the previous shape in either direction', () => {
  const eye = new T.PerspectiveCamera(65, 1.5, .05, 200)
  eye.updateMatrixWorld()
  const detail = detailOf({ name: 'bench', far: 1, s: [1, 1, 1] },
    { start: 0, count: 300 }, [180, 90, 45, 27, 12].map(count => ({ start: 0, count })), new T.Sphere(new T.Vector3(), 1))
  const choose = createDetailView(eye, createSight())
  const batches = [{ b: { getVisibleAt: () => true }, kept: [{ id: 0, detail }] }]
  function at(z) {
    detail.center.z = -z
    choose(batches)
    return detail.draw
  }
  for (const d of [3, 3.42, 3.39, 3.43, 3.35]) assert.equal(at(d), 0)
  for (const d of [4, 3.39, 3.41]) assert.equal(at(d), 1)
  assert.equal(at(3.1), 0)
  assert.equal(at(15.5), 3)
  assert.equal(at(12), 1)
})

test('a large object just outside the view cannot flip the skyline on every small turn', () => {
  const eye = new T.PerspectiveCamera(65, 1.5, .05, 200)
  eye.updateMatrixWorld()
  const make = (z, n) => detailOf({ name:'hall', far:1, s:[1,1,1] },
    { start:0, count:n }, [1,.60,.30,.20,.10].map(scale=>({ start:0, count:n * scale })),
    new T.Sphere(new T.Vector3(0,0,-z),1))
  const wall=make(22,650000), edge=make(2,300000)
  const select=createDetailView(eye,createSight())
  const batches=[{b:{getVisibleAt:()=>true},kept:[wall,edge].map((detail,id)=>({id,detail}))}]
  const frame=inside=>{
    edge.center.x=inside?0:10
    select(batches)
    assert.equal(edge.visible,inside)
    return wall.draw
  }
  const wanted=frame(false), reduced=frame(true)
  assert.ok(reduced>wanted)
  for(let i=0;i<80;i++) assert.equal(frame(i%2===1),reduced)
  for(let i=0;i<24;i++) frame(false)
  assert.equal(wall.draw,wanted)
  frame(true)
  wall.center.z=-2
  assert.equal(frame(true),0,'close walls recover on the approach')
})

test('a closed shutter blocks the view until opened, including when resealed', () => {
  const sight = createSight(), eye = new T.Vector3(0, 1.65, 3)
  const box = new T.Box3().setFromCenterAndSize(new T.Vector3(0, 1.3, -2), new T.Vector3(.4, .5, .5))
  for (const [open, shut, hidden] of [[0, 0, true], [2, 0, false], [2, 2, true]]) {
    sight.update(eye, { open, shut })
    assert.equal(sight.hidden(eye, box), hidden)
  }
  sight.update(eye, { open: 2, shut: 2 }, 2)
  assert.equal(sight.hidden(eye, box), false)
  eye.set(-7, 1.6, 14.8)
  sight.update(eye, { open: 0, shut: 0 })
  box.setFromCenterAndSize(new T.Vector3(-11, 1.2, 14.8), new T.Vector3(.4, .5, .5))
  assert.equal(sight.hidden(eye, box), false, 'window opening')
})

test('detail ranges preserve the original and contain only complete, indexed triangles', () => {
  const geometry = new T.BoxGeometry(2, 2, 2, 8, 8, 8)
  geometry.setAttribute('wear', new T.Uint8BufferAttribute(new Uint8Array(geometry.attributes.position.count * 4), 4))
  const original = geometry.index.array
  const levels = detailRanges(geometry, 'door')
  const index = geometry.index.array
  assert.deepEqual(index.slice(0, original.length), original)
  assert.ok(levels.at(-1).count < original.length)
  for (const { start, count } of levels) {
    assert.ok(count >= 3 && count % 3 === 0 && start + count <= index.length)
    for (const vertex of index.subarray(start, start + count)) assert.ok(vertex < geometry.attributes.position.count)
  }
})

test('terrain patches preserve every triangle and exact seam coordinates', () => {
  const plane = new T.PlaneGeometry(24, 24, 18, 18).rotateX(-Math.PI / 2)
  const mesh = patches(plane, new T.MeshBasicMaterial(), 4, 4.5)
  assert.ok(mesh.instanceCount > 1)
  const triangles = g => {
    const result = [], p = g.attributes.position.array
    for (let i = 0; i < g.index.count; i += 3) {
      const xyz = []
      for (let j = i; j < i + 3; j++) {
        const k = g.index.array[j] * 3
        xyz.push(p[k], p[k + 1], p[k + 2])
      }
      result.push(xyz.join(','))
    }
    return result.sort()
  }
  assert.deepEqual(triangles(mesh.geometry), triangles(plane))
})
