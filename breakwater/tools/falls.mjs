// node breakwater/tools/falls.mjs [previous dead.wasm with the same DeadPack layout]
// One instance per seed and strike. Isolate all eight bodies on a flat dry floor.
import { readFileSync } from 'node:fs'
import { start } from '../tests/rig.js'
import { morgue } from '../dead/morgue.js'

const seeds = [7, 129, 650, 11698, 88, 5, 2156, 321, 496, 7752, 1103, 2585, 6789]
const deck = start().deck
const strikes = [
  // Label, running speed, impulse, hit region, from the side.
  ['standing', 0, 2.5, 0], ['walking', 2, 2.5, 0], ['running', 7, 2.5, 0],
  ['rifle', 3, 5.3, 0], ['head', 2, 2.8, 1], ['head running', 7, 2.2, 1],
  ['leg', 7, 2.7, 2], ['side', 3, 4, 0, true]
]
function trace(code, seed, [, pace, force, part, side]) {
  const { p, run } = morgue(code, deck)
  p.floors_n = 1
  p.blocks_n = 0
  p.water = -2
  p.dt = 1 / 60
  Object.assign(p.floors[0], { x0: -200, x1: 200, z0: -200, z1: 200, axis: 0, h0: 0, h1: 0, reach: 0 })
  const bodies = Array.from({length: 8}, (_, i) => {
    const f = p.foes[i]
    Object.assign(f, { on: 1, state: 1, kind: i, size: 1, seed, x: (i - 4) * 35, vz: pace, fwd: pace })
    return { i, f, drop: Infinity, down: Infinity }
  })
  for (let t = 0; t < 31; t++) {
    for (const { f } of bodies) f.z += pace / 60
    run()
  }
  for (const b of bodies) {
    const { i, f } = b
    b.start = p.rows[i * 368 + 7]
    b.scale = p.rows[i * 368 + 366]
    Object.assign(f, { state: 8, fate: part === 1 ? 4 : 1,
      blow_x: side ? force : 0, blow_z: side ? 0 : -force, blow_y: .55 + force * .17 })
    Object.assign(p.hits[i], { who: i, tag: 30, kind: part, value: 128,
      x: f.x + (seed % 3 - 1) * .2, z: f.z, y: [1.12, 1.62, .32][part] * b.scale,
      nx: side ? 1 : 0, nz: side ? 0 : -1, a: 1 })
  }
  p.hits_n = bodies.length
  for (let t = 1; t <= 120; t++) {
    run()
    for (const b of bodies) {
      const j = (32 + b.i) * 368, row = p.rows
      if (row[j + 352] !== b.i || !row[j + 354]) throw Error('Missing fallen body ' + b.i)
      const hip = row[j + 7], shoulders = (row[j + 55] + row[j + 87]) / 2
      if (b.start - hip > .08) b.drop = Math.min(b.drop, t)
      if (hip < .35 * b.scale && shoulders < .50 * b.scale) b.down = Math.min(b.down, t)
    }
  }
  return bodies.map(({drop, down}) => ({drop, down}))
}

function summary(rows) {
  const time = (key, q) => {
    const t = rows.map(row => row[key]).sort((a, b) => a - b)[Math.floor((rows.length - 1) * q)]
    return Number.isFinite(t) ? (t / 60).toFixed(3) : '>2'
  }
  return { count: rows.length, '8 cm median': time('drop', .5), 'torso median': time('down', .5),
    'torso p95': time('down', .95), 'torso max': time('down', 1) }
}
for (const path of [process.argv[2], new URL('../wasm/dead.wasm', import.meta.url)].filter(Boolean)) {
  const code = readFileSync(path), all = [], totals = {}
  for (const strike of strikes) {
    const results = seeds.flatMap(seed => trace(code, seed, strike))
    totals[strike[0]] = summary(results)
    all.push(...results)
  }
  console.log(String(path), 'seconds at 60 Hz')
  console.table({ ...totals, all: summary(all) })
}
