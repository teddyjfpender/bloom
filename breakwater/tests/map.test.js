import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { blocks, edges, floorAt, floors, map, shutters } from '../data/map.js'
import { layout, moving, panes, pieces } from '../place/kit.js'
import { castings, nameOf, packs, wanted } from '../place/castings.js'
test('every piece that is placed is one that can be cast, in a pack that is kept', () => {
  const have = new Map(wanted.map(w => [nameOf(w), packs.indexOf(w.pack)]))
  for (const o of [...layout, ...moving]) { assert.ok(pieces[o.name], o.name); assert.ok(packs.includes(o.pack), o.name + ' ' + o.pack); assert.ok(have.get(nameOf(o)) <= packs.indexOf(o.pack), o.name); for (const v of [...o.at, ...o.turn, ...o.s]) assert.ok(Number.isFinite(v), o.name) }
  for (const p of packs) assert.ok(existsSync(new URL(`../casts/${p}.bin`, import.meta.url)), p); assert.ok(castings.length > 100)
})
test('what moves has one name each, and every door and board is there', () => {
  const ids = moving.map(o => o.id); assert.equal(new Set(ids).size, ids.length)
  for (const id of ['harbour', 'jib', 'hook', 'wheel0', 'wheel1', 'boat', 'stack', 'aerial']) assert.ok(ids.includes(id), id)
  const hung = edges.map((e, i) => e.door && floors[e.floor].door ? i : -1).filter(i => i >= 0); assert.ok(hung.length >= 5); for (const i of hung) assert.ok(ids.includes('door' + i), 'door ' + i); assert.equal(panes.length, shutters.length); for (const p of panes) assert.ok(ids.includes(`board${p.n}.0`), 'board ' + p.n)
})
test('nothing to buy, use or open stands inside something solid, and all of it can be stood at', () => {
  for (const p of map.places) { const [x, z] = p.at; assert.ok(floorAt(x, z) >= 0, p.id + ' is off the map'); let ok = false; for (let a = 0; a < 16 && !ok; a++) { const px = x + 1.1 * Math.cos(a * Math.PI / 8), pz = z + 1.1 * Math.sin(a * Math.PI / 8); ok = floorAt(px, pz) >= 0 && !blocks.some(b => px > b.box[0] - .35 && px < b.box[2] + .35 && pz > b.box[1] - .35 && pz < b.box[3] + .35) } assert.ok(ok, p.id + ' cannot be reached') }
})
