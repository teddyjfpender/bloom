// Sculpts everything on the lists and packs it as breakwater/casts/*.bin.
//   sh breakwater/build.sh forge && node breakwater/tools/cast.mjs [pack...]
// Each owner exports `castings` from a file of its own: a list of
// { pack, form, layer, size, voxel }. Run this again when a sculpture changes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { stampOf } from '../../design/casts.js'
import { openRelief } from './relief.mjs'
import { pack } from './pack.mjs'
import { openForge } from '../view/cast.js'
import { castings as place } from '../place/castings.js'
import { castings as dead } from '../dead/castings.js'
import { castings as arms } from '../arms/castings.js'
const root = new URL('../', import.meta.url), wasm = readFileSync(new URL('wasm/forge.wasm', root)), stamp = stampOf(wasm), forge = openForge(new WebAssembly.Module(wasm)), only = process.argv.slice(2), packs = new Map()
for (const c of [...place, ...dead, ...arms]) if (!only.length || only.includes(c.pack)) packs.set(c.pack, [...packs.get(c.pack) ?? [], c])
mkdirSync(new URL('casts/', root), { recursive: true })
let relief
for (const [name, list] of packs) {
  const t = performance.now()
  const entries = list.map(c => [[c.form, c.layer ?? 0, ...c.size ?? [0, 0, 0]].join(':'), forge(c)])
  if (name === 'hands' || name === 'arms' || name === 'dead') {
    relief ??= openRelief()
    relief(list, entries)
  }
  const bytes = gzipSync(pack(stamp, entries), { level: 9 })
  writeFileSync(new URL(`casts/${name}.bin`, root), bytes)
  console.log(name.padEnd(8), list.length, 'pieces', Math.round(bytes.length / 1024), 'KB', Math.round(performance.now() - t), 'ms')
}
