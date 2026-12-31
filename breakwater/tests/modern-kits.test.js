import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../design/casts.js'
import { assemble, build, fittings, kits, staticKit } from '../arms/weapons.js'
import { guns, modern } from '../data/guns.js'

const pieces = new Map(['hands','arms'].flatMap(name =>
  unpack(gunzipSync(readFileSync(new URL('../casts/' + name + '.bin', import.meta.url)))).casts))
const get = (f,l) => pieces.get([f,l,0,0,0].join(':'))
const faces = list => list.reduce((sum,o) => sum + o.mesh.index.length, 0)

test('the modern rack and carried mesh share their castings and an aligned optical window', () => {
  const ends = [-171,-462,-453,-750,-556,-515]
  const axes = [55,72,96,81,82,73]
  assert.deepEqual(modern, [21,22,23,24,25,26])
  for (const id of modern) {
    const name = guns[id].name
    const { solid, glass, table } = staticKit(id,get)
    assert.equal(glass.length, 1, name)
    const lens = build(glass), gun = build(solid)
    gun.computeBoundingBox()
    lens.computeBoundingBox()
    const { min, max } = lens.boundingBox
    assert.ok(Math.abs(min.x + max.x) < .0008, name)
    assert.ok(Math.abs((min.y + max.y) * 500 - axes[id-21]) < .5, name)
    assert.ok(Math.abs(gun.boundingBox.min.z * 1000 - ends[id-21]) < 1, name)
    assert.ok(solid.every(p => p.bone !== 66 && p.bone !== 67 && p.bone < 69), name)
    assert.equal(table.filter(m => m.stamp).length,1,name)
    const held = assemble(kits[id],get,false,true)
    assert.ok(held.table.length <= 16,name)
    const g = build(held.solid), fit = fittings(g,held.solid)
    assert.ok(g.index.array instanceof Uint16Array,name)
    fit(0)
    const carriedClip = held.solid.filter(o => o.bone === 66)
    assert.equal(g.drawRange.count,faces(solid) + faces(carriedClip),name)
    fit(0x3ff)
    assert.equal(g.drawRange.count,g.index.count,name)
    assert.ok([...held.solid,...held.glass].every(o => o.mesh.index.length > 0),name)
  }
})

test('a wall display seats the side magazine and rounds without altering the live rig', () => {
  for (const id of [22,26]) {
    const { solid } = staticKit(id,get), box = solid.find(o => o.mesh === get(315,3))
    assert.deepEqual(box.at,[-.022,.0185,-.15])
    assert.equal(assemble(kits[id],get,false,true).solid.find(o => o.mesh === get(315,3)).at,undefined)
  }
  const { solid } = staticKit(1,get)
  const rounds = solid.filter(o => o.mesh === get(347,1))
  assert.equal(rounds.length,6)
  assert.equal(new Set(rounds.map(o => o.at.join(','))).size,6)
  for (const { at:[x,y] } of rounds) assert.ok(Math.abs(Math.hypot(x,y-.0053)-.0132) < 1e-6)
})

test('the Osprey extension seats against the fixed box and projects below its base', () => {
  const { solid } = assemble(kits[24], get, true, true)
  const bounds = piece => {
    const shape = build([piece])
    shape.computeBoundingBox()
    return shape.boundingBox
  }
  const box = bounds(solid.find(o => o.bone === 56 && o.mesh === get(315, 3)))
  const extension = bounds(solid.find(o => o.bone === 69 && o.mesh === get(315, 3)))
  assert.ok(box.intersectsBox(extension))
  assert.ok(box.min.y - extension.min.y > .03)
  assert.ok(Math.abs(box.min.z + box.max.z - extension.min.z - extension.max.z) < .001)
})
