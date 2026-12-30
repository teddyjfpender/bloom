import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { packs, sizeOf, structs, wide } from '../abi.js'
import { blood, words } from '../tools/abi.mjs'
import { start } from './rig.js'
test('abi.blood and DESIGN.md say what abi.js says', () => {
  assert.equal(readFileSync(new URL('../blood/abi.blood', import.meta.url), 'utf8'), blood(), 'run node breakwater/tools/abi.mjs, then rebuild')
  const doc = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8'); for (const block of words()) assert.ok(doc.includes(block), 'run node breakwater/tools/abi.mjs')
})
test('the rules put things where the page looks for them', () => {
  // Fields at both ends of State: a wrong size anywhere between would move the later ones.
  const r = start(5), g = r.deck.tally[0]; assert.equal(r.me.hp, 100); assert.equal(r.s.arms[0].id, 1); assert.equal(r.s.arms[0].mag, 6); assert.equal(r.me.salvage, 500); assert.ok(g.count > 0)
  const seen = r.run(60 * 12); assert.ok(seen.some(e => e.tag === 80 && e.value === 1), 'round one is announced'); assert.ok(seen.some(e => e.tag === 40), 'somebody comes in'); const f = r.foes()[0]; assert.ok(f.hp > 0 && f.size > .8 && f.size < 1.2 && Math.abs(f.x) < 40)
  assert.ok(r.e.watch_words() >= sizeOf('State')); for (const [name, list] of Object.entries(packs)) for (const [, kind] of list) assert.ok(wide(kind) > 0 && (structs[kind] || kind === 'u' || kind === 'f'), name)
})
