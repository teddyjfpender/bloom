// Where every sculpted piece of Outpost 44 stands. One list, read by the page
// (world.js), by the light tracer (tools/light.mjs) and by the tests. Walls come
// from data/map.js, so what is drawn is where the rules say it is. The shapes
// are in blood/forge/{place,walls,works,props}.blood.
import { lamps } from './lamps.js'
import { wallAt } from '../data/uses.js'
import { rise } from './land.js'
import { blocks, edges, floorAt, floors, heightAt, map, shutters } from '../data/map.js'
// Which stone and which timber a piece is made of; see surface.js.
export const stone = { concrete: 0, lime: 1, brick: 2, plaster: 3, ice: 4 }, wood = { tar: 0, grey: 1, paint: 2, oiled: 3 }
export const codeOf = ({ lamp = 0, stone: s = 0, wood: w = 0 }) => lamp + 32 * s + 256 * w
// Paints. Red is kept for blood and warnings.
export const paint = { grey: 0x59686b, green: 0x36524a, black: 0x20262a, cream: 0xa99f84, ochre: 0x9a6a24, blue: 0x2f4a5c, white: 0xb9b8ac, rust: 0x6b3c22 }
// name: [form, { layer: voxel }, pack]. Sizes are given where a piece is put.
export const pieces = {
  // The last entry says which way the timber runs at a point: 0 along x, .5 up, 1 along z.
  bollard: [100, { 0: .05, 3: .025 }], concrete: [101, { 0: .055, 3: .02 }], pier: [102, { 0: .05 }], timber: [103, { 2: .034, 3: .02 }, (x, y, z, [, h]) => z > -.02 && Math.abs(Math.abs(x) - 1) > .09 && (Math.abs(y - .16) < .11 || Math.abs(y - .52 * h) < .08 || y > h - .22) ? 0 : .5], plaster: [104, { 0: .055, 2: .028 }], hall: [105, { 0: .038, 1: .032 }], cellar: [106, { 6: .06, 7: .05 }], parapet: [107, { 0: .055, 3: .022, 6: .05 }], window: [108, { 2: .032, 3: .02 }, (x, y) => Math.abs(x) > .56 && y > .75 && y < 2.08 ? .5 : 0],
  roof: [109, { 3: .034, 2: .045 }, (x, y) => y > -.055 ? 0 : 1], truss: [110, { 2: .05, 3: .035 }, (x, y) => Math.abs(x) < .11 && y > .15 ? .5 : 0], ceiling: [111, { 2: .038 }, (x, y) => y > 0 ? 0 : 1], props: [112, { 2: .045, 3: .03 }], crag: [114, { 6: .085 }], boulders: [115, { 6: .06 }], tower: [116, { 0: .085, 6: .07, 2: .04, 3: .03, 7: .04 }], gallery: [117, { 0: .09, 1: .05, 3: .06, 7: .06 }], lens: [118, { 7: .04, 1: .035, 5: .05, 3: .04 }],
  door: [113, { 1: .026, 3: .016 }], board: [119, { 2: .017, 3: .009 }, () => 0], plinth: [120, { 0: .05, 1: .022, 3: .02 }], mast: [121, { 1: .022, 3: .020 }], lamphead: [122, { 1: .020, 3: .018, 7: .014, 5: .03 }], crane: [123, { 1: .034, 3: .026, 7: .03 }], jib: [124, { 1: .030, 3: .026 }], hook: [125, { 3: .018, 1: .03 }],
  hut: [126, { 2: .044, 3: .034, 7: .024 }, (x, y, z) => y > .1 && Math.abs(x - 1.7) > .56 && Math.abs(x) > .66 ? 0 : .5], boat: [127, { 2: .030, 4: .032, 3: .03 }, (x, y, z) => Math.abs(x) > 1.3 && y < 1.6 ? .5 : 1], winch: [128, { 1: .026, 3: .018, 4: .024, 0: .06 }], stores: [129, { 2: .030, 4: .036 }, (x, y, z) => Math.abs(z % .98) > .4 ? 0 : 1], wing: [130, { 4: .024, 2: .018, 3: .012 }, () => 0], table: [131, { 2: .030, 1: .014, 3: .012 }, (x, y) => y < .68 && y > .52 || y < .42 ? .5 : 0], stove: [132, { 0: .032, 3: .020, 5: .03 }],
  turbine: [133, { 1: .032, 0: .055, 3: .022, 7: .02 }], wheel: [134, { 1: .026, 3: .026 }], tank: [135, { 1: .028, 0: .055, 3: .018 }], ice: [136, { 7: .05, 4: .045 }], moleHut: [137, { 0: .046, 2: .02, 3: .018, 1: .026 }, () => .5], wreck: [138, { 3: .042, 6: .07, 4: .04 }], chimney: [139, { 0: .034, 3: .024 }],
  bench: [140, { 2: .022, 3: .011 }, (x, y) => y < .82 ? .5 : 0], rack: [141, { 2: .020, 3: .011 }, () => 0], switches: [142, { 1: .020, 0: .03, 3: .011, 7: .012, 5: .014 }], tideboard: [143, { 2: .018, 0: .03 }, (x) => Math.abs(x) > .58 ? .5 : 0], bath: [144, { 1: .022, 3: .012, 7: .02 }], lever: [145, { 1: .015, 3: .012, 5: .014 }],
  cask: [146, { 2: .017, 1: .017, 3: .012, 4: .02 }, (x, y, z, [k]) => k ? 0 : .5], vault: [147, { 6: .065, 7: .026 }], pole: [148, { 2: .026, 3: .016, 7: .014, 5: .024 }, () => .5], bags: [149, { 4: .024 }], coil: [150, { 4: .017 }], net: [151, { 4: .015, 2: .018, 3: .014 }], ringbuoy: [152, { 1: .017, 4: .010 }], anchor: [153, { 3: .018 }], coats: [154, { 2: .016, 3: .009, 4: .017 }, () => 0], bunk: [155, { 2: .018, 4: .022 }, (x) => Math.abs(x) > .92 ? .5 : 0],
  fitting: [156, { 1: .012, 3: .008, 5: .014 }], pipes: [157, { 1: .018, 3: .013 }], steps: [158, { 3: .013 }], shelf: [159, { 2: .016, 1: .015, 3: .009, 4: .009, 7: .014 }, (x) => Math.abs(x) > .6 ? .5 : 0]
}
const list = [], goes = [], unit = [1, 1, 1]
// size: the numbers the sculptor is given. s: a stretch. lamp: which light shines through its glass.
export function put(name, x, y, z, { yaw = 0, pitch = 0, roll = 0, s = unit, size = [0, 0, 0], tint = 0x808080, pack = 'yard', far = 1, id, ...finish } = {}) {
  const o = { name, form: pieces[name][0], at: [x, y, z], turn: [pitch, yaw, roll], s: typeof s === 'number' ? [s, s, s] : s, size, tint, code: codeOf(finish), pack, far }; if (id) { o.id = id; goes.push(o) } else list.push(o); return o
}
let n = 7; const dice = () => (n = n * 16807 % 2147483647) / 2147483647, pick = l => l[Math.floor(dice() * l.length)], span = (a, b) => a + (b - a) * dice()
export const at = id => blocks.find(k => k.id === id), mid = k => [(k.box[0] + k.box[2]) / 2, (k.box[1] + k.box[3]) / 2]
export const packOf = { yard: 'yard', boathouse: 'west', mess: 'north', generator: 'north', terrace: 'east', court: 'east', cellar: 'south', mole: 'south', reef: 'west', netSteps: 'yard', hallPassage: 'yard', bunkSteps: 'west', pipeRun: 'north', courtSteps: 'yard', cellarRamp: 'yard', aerialStairs: 'north', terraceSteps: 'east', iceStairs: 'east', moleStairs: 'south', seaGate: 'yard', slip: 'west', wreckRamp: 'west' }
// What each room's walls are built of, and the height that piece was sculpted at.
const styles = { yard: ['concrete', 3.6], courtSteps: ['concrete', 3.6], seaGate: ['concrete', 3.6], terraceSteps: ['concrete', 3.6], aerialStairs: ['hall', 5.5], pipeRun: ['hall', 3.3], hallPassage: ['hall', 3.3], generator: ['hall', 5.5], boathouse: ['timber', 5], netSteps: ['timber', 5], bunkSteps: ['timber', 5], mess: ['plaster', 3.4], terrace: ['parapet', 1.1], court: ['parapet', 1.1], mole: ['parapet', 1.1], cellar: ['cellar', 3], cellarRamp: ['cellar', 3], iceStairs: ['cellar', 3], moleStairs: ['cellar', 3] }
const ice = { stone: stone.ice }, finishes = { yard: {}, cellar: ice, cellarRamp: ice, iceStairs: ice, moleStairs: ice, generator: { stone: stone.brick, tint: paint.green }, hallPassage: { stone: stone.brick, tint: paint.green }, pipeRun: { stone: stone.brick, tint: paint.green }, aerialStairs: { stone: stone.brick, tint: paint.green }, mess: { stone: stone.lime, wood: wood.paint, tint: 0x4e6258 }, boathouse: { wood: wood.tar }, netSteps: { wood: wood.tar }, bunkSteps: { wood: wood.tar } }
// Every window in the rules, with the edge it is in.
export const panes = shutters.map((s, i) => { const [x, z] = s.at, e = edges.filter(e => !e.door && floors[e.floor].zone === s.zone).map(e => ({ e, d: Math.hypot(x - Math.min(e.box[2], Math.max(e.box[0], x)), z - Math.min(e.box[3], Math.max(e.box[1], z))) })).sort((a, b) => a.d - b.d)[0].e, h = heightAt(x, z); return { n: i, e, h, x: e.nx ? e.box[0] : x, z: e.nx ? z : e.box[1] } })

// Every wall cast extends below its origin. Fit the buried foot of each
// lintel into its height above the opening so it clears doors and windows.
const foot = { concrete: .975, timber: .50, plaster: .575, hall: .38 }
// ---- walls ----
edges.forEach((e, i) => {
  const f = floors[e.floor], style = styles[f.id], [x0, z0, x1, z1] = e.box, yaw = Math.atan2(e.nx, e.nz), along = e.nx ? [z0, z1] : [x0, x1], line = e.nx ? x0 : z0, spot = (m, off = 0) => e.nx ? [line + e.nx * off, m] : [m, line + e.nz * off], pack = packOf[f.id]
  if (e.door) { // The leaf, and wall over it where the wall goes higher.
    const wide = along[1] - along[0], [x, z] = spot((along[0] + along[1]) / 2, -.12)
    // The passage normal points into the tunnel. Face the handwheel out.
    if (f.door) put('door', x, e.base, z, { yaw: yaw + Math.PI, size: [+wide.toFixed(2), 2.98, 0], tint: paint[['ochre', 'green', 'blue'][e.door % 3]], id: 'door' + i, pack })
    if (style && f.wall > 3.3) {
      const [name] = style, many = Math.round(wide / 2)
      const sy = (f.wall - 2.98) / (.75 + foot[name])
      for (let k = 0; k < many; k++) {
        // On a tunnel face the back of the cast points at the room. Tuck
        // that second header behind the outer wall and the overhead sign.
        const [x, z] = spot(along[0] + wide * (k + .5) / many, f.door ? .55 : 0)
        put(name, x, e.base + f.wall - .75 * sy, z, { yaw, size: [2, .75, 0], s: [wide / many / 2, sy, 1], pack, ...finishes[f.id] })
      }
    }
    return
  }
  if (!style) { // The reef and the slip are walled by the rock itself.
    const long = along[1] - along[0], many = Math.max(1, Math.round(long / 1.35)); for (let i = 0; i < many; i++) { const [x, z] = spot(along[0] + long * (i + .5) / many, -.59), tall = e.top - e.base; put('crag', x, Math.min(heightAt(...spot(along[0] + long * (i + .5) / many, .02)), e.base + 9) - .25, z, { yaw: Math.floor(dice() * 6) * Math.PI / 3, size: [.95, 1.75, i % 3], s: [1, span(.92, 1.12) * tall / 1.6, 1], pack, far: 1 }) } return }
  const [name, tall] = style, own = finishes[f.id] ?? {}, high = e.top - e.base
  const run = (from, to, y, h) => {
    const long = to - from
    if (long < .05) return
    const many = Math.max(1, Math.round(long / 2)), span = long / many
    // Hall beams and timber posts project beyond the nominal panel ends.
    // Keep the last post inside each tunnel, clear of the adjacent room.
    const end = f.door ? (name === 'hall' ? .15 : name === 'timber' ? .10 : 0) * span / 2 : 0
    for (let i = 0; i < many; i++) {
      const left = from + span * i + (i === 0 ? end : 0)
      const right = from + span * (i + 1) - (i === many - 1 ? end : 0)
      const [x, z] = spot((left + right) / 2)
      put(name, x, y, z, { yaw, size: [2, h, Math.floor(dice() * 3)], s: [(right - left) / 2, 1, 1], pack, ...own })
    }
  }
  const sized = (from, to, y, h, cast) => { const at = list.length; run(from, to, y, cast); for (const o of list.slice(at)) o.s = [o.s[0], h / cast, o.s[2]] }
  let from = along[0]; for (const p of panes.filter(p => p.e === e).sort((a, b) => e.nx ? a.z - b.z : a.x - b.x)) { const m = e.nx ? p.z : p.x, [x, z] = spot(m); sized(from, m - .62, e.base, high, tall)
    const sy = (e.top - p.h - 2.1) / (1.5 + foot[name])
    put(name, x, p.h, z, { yaw, size: [1.24, .75, 0], pack, ...own })
    put(name, x, e.top - 1.5 * sy, z, { yaw, size: [1.24, 1.5, 0], s: [1, sy, 1], pack, ...own })
    put('window', x, p.h, z, { yaw, pack, wood: wood.grey }); from = m + .62 }
  sized(from, along[1], e.base, high, tall)
  if (name === 'concrete' && high > 3.3) for (let m = along[0] + 2; m < along[1] - 1; m += 4) { const [x, z] = spot(m); if (panes.some(p => p.e === e && Math.abs((e.nx ? p.z : p.x) - m) < 1.2)) continue; put('pier', x, e.base, z, { yaw, size: [0, 3.6, 0], pack }) }
})

// ---- roofs ----
const gabled = (box, eave, rise, pack, { trusses = true, kind = i => 0, torn } = {}) => {
  const [x0, z0, x1, z1] = box, half = (z1 - z0) / 2, zm = (z0 + z1) / 2, slope = Math.hypot(half, rise), drop = Math.atan2(rise, half), many = Math.round((x1 - x0 + .8) / 2), wide = (x1 - x0 + .8) / many
  for (let i = 0; i < many; i++) for (const side of [0, 1]) put('roof', x0 - .4 + wide * (i + .5), eave + rise + .16, zm, { yaw: side * Math.PI, pitch: drop, size: [+(slope + .55).toFixed(2), kind(i, side), 0], s: [wide / 2, 1, 1], pack: 'yard', wood: wood.tar, id: torn?.(i, side) })
  if (trusses) for (let x = x0 + 2; x < x1; x += 4) put('truss', x, eave, zm, { yaw: Math.PI / 2, size: [2 * half, rise, 0], pack, wood: wood.tar })
}
{ const b = floors.find(f => f.id === 'boathouse'), g = floors.find(f => f.id === 'generator'), m = floors.find(f => f.id === 'mess')
  gabled(b.box, 3.8, 2.6, 'west', { torn: (i, s) => [[4, 0], [5, 0], [5, 1]].some(([a, b]) => a === i && b === s) ? `sheet${i}.${s}` : undefined, kind: (i, s) => (i * 3 + s * 5) % 7 === 2 ? 2 : (i + s * 3) % 5 === 1 ? 1 : 0 }); gabled(g.box, 5.5, 2.6, 'north', { kind: (i, s) => (i + s * 2) % 6 === 1 ? 1 : 0 }); gabled(m.box, 3.55, 2.2, 'north', { trusses: false }) }

// ---- the lighthouse ----
{ const t = at('tower'), [x, z] = mid(t); put('tower', x, t.base, z, { far: 4, size: [0, 0, 0], stone: stone.lime, wood: wood.paint, tint: paint.green }); put('tower', x, t.base, z, { far: 4, size: [1, 0, 0], stone: stone.lime }); put('gallery', x, t.base, z, { far: 4, stone: stone.lime, tint: paint.black, lamp: 31 }); put('lens', x, t.base + 16.9, z, { tint: paint.ochre, size: [1, 0, 0], lamp: 31 }) }

// ---- roofs inside: boards over the rooms, rock and ice over the cellar ----
for (const f of floors) { const name = ['cellar', 'cellarRamp', 'iceStairs', 'moleStairs'].includes(f.id) && f.roof ? 'vault' : ['mess', 'hallPassage', 'bunkSteps', 'pipeRun', 'netSteps', 'aerialStairs'].includes(f.id) && (f.roof || f.id === 'aerialStairs') ? 'ceiling' : null; if (!name) continue
  const [x0, z0, x1, z1] = f.box, top = Math.max(f.h0, f.h1) + (f.roof || 4.2), step = f.id === 'mess' || f.id === 'cellar' ? 4 : 3.5, w = Math.max(1, Math.round((x1 - x0) / step)), d = Math.max(1, Math.round((z1 - z0) / step)), size = [+((x1 - x0) / w).toFixed(2), +((z1 - z0) / d).toFixed(2), 0], pack = packOf[f.id]
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) put(name, x0 + (i + .5) * size[0], top, z0 + (j + .5) * size[1], { size, yaw: (i + j) % 2 * Math.PI, pack, wood: f.id === 'mess' ? wood.paint : wood.tar, tint: 0x6d7466, stone: stone.ice })
  if (name === 'ceiling' && f.id !== 'mess') gabled(f.box, top + .12, .7, pack, { trusses: false })
}

// ---- what stands on the floors ----
{ const on = (name, id, o = {}) => { const k = at(id), [x, z] = mid(k); return put(name, x + (o.dx ?? 0), k.base + (o.up ?? 0), z + (o.dz ?? 0), o) }
  on('plinth', 'mast', { tint: paint.black }); on('mast', 'mast', { up: 1.33, size: [8.95, 0, 0], tint: paint.cream, far: 2 }); on('lamphead', 'mast', { up: 11.05, tint: paint.black, lamp: 30, id: 'harbour', far: 2 })
  on('winch', 'boatWinch', { tint: paint.green }); on('stores', 'stores', { tint: 0x4d5138, wood: wood.grey }); on('wing', 'seaplaneWing', { tint: 0x8c8872, wood: wood.oiled, yaw: .04 })
  on('boat', 'cradleBoat', { pack: 'west', size: [1, 0, 0], tint: 0xa7a798, wood: wood.paint, id: 'boat' }); on('boat', 'cradleBoat', { pack: 'west', size: [2, 0, 0], wood: wood.tar }); on('table', 'longTable', { pack: 'north', tint: 0xb9b6a6, wood: wood.oiled }); on('stove', 'stove', { pack: 'north', yaw: Math.PI / 2, stone: stone.brick, lamp: 9 })
  for (const [id, n] of [['turbineWest', 0], ['turbineEast', 1]]) { on('turbine', id, { pack: 'north', tint: paint.green, yaw: n ? Math.PI : 0 }); on('wheel', id, { pack: 'north', tint: 0x7a2f1c, up: 1.42, dz: n ? -1.27 : 1.27, yaw: Math.PI / 2, s: .84, id: 'wheel' + n }) }
  on('hut', 'wirelessHut', { pack: 'east', wood: wood.tar, lamp: 14 }); on('tank', 'oilTank', { pack: 'east', tint: 0x5c2a1a, stone: 0 }); for (let i = 0; i < 4; i++) on('ice', 'iceStacks', { dx: i * 2 - 3, size: [i % 2, 0, 0], yaw: i > 1 ? Math.PI : 0, pack: 'south', stone: stone.ice, tint: 0x6a5b40 })
  on('crane', 'crane', { pack: 'south', tint: paint.ochre, lamp: 21, far: 2 }); on('jib', 'crane', { pack: 'south', up: 4.12, tint: paint.ochre, id: 'jib', far: 3 }); on('hook', 'crane', { pack: 'south', up: 4.97, dz: 9.05, tint: paint.black, id: 'hook', far: 2 })
  on('moleHut', 'moleHutWest', { pack: 'south', yaw: Math.PI, wood: wood.paint, tint: paint.green }); on('moleHut', 'moleHutEast', { pack: 'south', yaw: Math.PI, size: [1, 0, 0], wood: wood.paint, tint: 0xa8792c }); on('wreck', 'wreckBow', { pack: 'west', tint: 0x3a3526, far: 2 })
  for (const x of [-5.2, 5.2]) put('chimney', x, 0, -21.95, { s: [1.1, 1.32, 1.1], stone: stone.brick, far: 3, id: x < 0 ? 'stack' : undefined }) }

// ---- lamps ----
lamps.forEach((l, i) => { const kind = ['pendant', 'wall', 'post'].indexOf(l.fitting); if (kind < 0) return; const f = floors[floorAt(l.x, l.z)]; put('fitting', l.x, l.y, l.z, { yaw: l.yaw, size: [kind, 0, 0], tint: kind ? paint.black : paint.green, lamp: Math.min(29, i + 1), pack: packOf[f?.id] ?? 'yard' }) })

// ---- against the walls ----
// Puts a piece with its back to the nearest wall of the room that (x, z) is in.
function wall(name, x, z, o = {}) {
  const w = wallAt(x, z), off = o.off ?? .06
  return put(name, w.x + w.nx * off, w.floor.h0 + (o.up ?? 0), w.z + w.nz * off, { yaw: Math.atan2(w.nx, w.nz), pack: packOf[w.floor.id], ...o })
}
const benchTint = { capstan: 0, stormjar: 1, lamplighter: 2, lodestone: 0, fathom: 1, foghorn: 2 }
for (const p of map.places) { const [x, z] = p.at, [what, which] = p.id.split(' ')
  if (what === 'bench') { if (which === 'foghorn') put('bench', 14, .6, 28.35, { yaw: Math.PI, wood: wood.grey, pack: 'south' }); else wall('bench', x, z, { size: [benchTint[which], 0, 0], wood: wood.oiled }) }
  if (p.mod) wall('rack', x, z, { wood: wood.oiled })
  if (what === 'gun') wall('rack', x, z, { wood: wood.grey, s: [1, 1, .42] }); if (what === 'ink') wall('shelf', x, z, { size: [2, 0, 0], wood: wood.oiled, tint: 0x9b8f70 }); if (what === 'shop' && which === 'line') wall('rack', x, z, { wood: wood.oiled }); if (which === 'tins') wall('shelf', x, z, { tint: 0x7a6a48, wood: wood.grey })
  if (p.id === 'power') wall('switches', x, z, { tint: paint.black, stone: 0, lamp: 13 }); if (p.id === 'tideBoard') wall('tideboard', x, z, { wood: wood.oiled }); if (p.id === 'tank') wall('bath', x, z, { tint: paint.blue, stone: stone.ice })
  if (what === 'trap') { const free = { glass: [2.12, 8.5, Math.PI / 2, 0], crane: [.12, 30, Math.PI / 2, .6] }[which]; if (free) put('lever', free[0], free[3], free[1], { yaw: free[2], tint: paint.ochre, lamp: 30 }); else if (which === 'ice' || which === 'wave') wall('lever', x, z, { tint: paint.ochre, lamp: 30 }); else put('lever', x, heightAt(x, z), z, { tint: paint.ochre, lamp: 30, yaw: which === 'cradle' ? Math.PI / 2 : 0 }) }
  if (what === 'haul') wall('steps', x, z, { up: .3 }) }
for (const s of map.spawns) { const [x, z] = s.at; if (s.kind === 'climb') { wall('steps', x, z, { up: heightAt(x, z) > 1 ? .1 : -.2, off: -.06 }) } }
for (const p of panes) for (let k = 0; k < 5; k++) put('board', p.x + p.e.nx * (.10 + .012 * (k % 2)), p.h + .87 + k * .272, p.z + p.e.nz * (.10 + .012 * (k % 2)), { yaw: Math.atan2(p.e.nx, p.e.nz), size: [k % 3, 0, 0], wood: wood.grey, pack: packOf[floors[p.e.floor].id], id: `board${p.n}.${k}` })

// ---- what people left ----
const set = (name, x, z, yaw = 0, o = {}) => put(name, x, heightAt(x, z) + (o.up ?? 0), z, { yaw, pack: packOf[floors[floorAt(x, z)].id], ...o })
const cask = (x, z, kind, yaw = 0, o = {}) => set('cask', x, z, yaw, { size: [kind, 0, 0], tint: kind === 1 ? pick([paint.green, 0x5a3420, paint.blue, 0x4d5138]) : 0x8a7a55, wood: kind ? wood.grey : wood.oiled, ...o })
// Yard: the way it looked when the order came.
wall('net', -9.9, 3.2); wall('ringbuoy', -9.9, 8.9 - .3, { up: 1.5, tint: 0x9c3d22 }); wall('ringbuoy', 9.9, 6.78, { up: 1.5, tint: 0x9c3d22 }); wall('pipes', 6.2, .1, { up: 2.7, size: [4, 0, 0], tint: paint.green }); wall('pipes', -5, .1, { up: 2.7, size: [4, 0, 0], tint: paint.green }); wall('coats', -4, -20.9, { tint: 0x7d6a2c, wood: wood.oiled, pack: 'yard' })
cask(-9.6, 15.9, 1); cask(-9.55, 16.55, 1, 1); cask(-8.95, 16.6, 0, .4); cask(9.6, .45, 2, .1); cask(8.75, .4, 3, -.06, { tint: 0x7f7752 }); cask(9.6, .45, 2, .25, { up: .59 }); set('coil', -9.45, 14.0, .4, { tint: 0x7f6a42 }); set('coil', 2.5, 10.9, 2, { tint: 0x7f6a42 }); set('anchor', 9.72, 1.35, Math.PI / 2, { pitch: 0, roll: .12 }); set('bags', -4.9, 16.55, 0, { tint: 0x7d7354 }); set('bags', 4.4, 16.6, .04, { tint: 0x7d7354 }); set('bags', 7.2, 16.55, -.03, { tint: 0x7d7354 }); set('bollard', 3.4, 16.6); wall('steps', 9.9, 6.05, { up: 1.4 })
// Boathouse.
wall('net', -20.5, 1.1, { up: .5 }); wall('net', -26.6, 14.9, { up: .4 }); wall('anchor', -25.2, 14.8, { off: .30 }); wall('ringbuoy', -29.9, 10.9, { up: 2, tint: 0x9c3d22 }); wall('ringbuoy', -29.9, 5.0, { up: 2, tint: 0x9c3d22 }); wall('shelf', -18.6, 14.9, { tint: 0x7a6a48, wood: wood.oiled }); cask(-29.55, 3.6, 0); cask(-29.55, 4.35, 0, 1); cask(-14.5, 1.5, 2, .05); cask(-14.5, 1.5, 2, -.12, { up: .59 }); cask(-15.4, 1.45, 3); cask(-14.4, 10.4, 1); cask(-14.4, 11.1, 1, 1); set('coil', -18.9, 11.6, 1, { tint: 0x7f6a42 }); set('coil', -29.4, 9.4, 1, { tint: 0x7f6a42 }); wall('bench', -28.0, 1.1, { wood: wood.oiled, size: [1, 0, 0] })
// Mess: five beds, one stripped; six hooks and five coats.
for (const x of [-16.0, -21.3, -27.3]) wall('bunk', x, -8.1, { tint: 0x5b5e52, wood: wood.oiled }); wall('bunk', -14.1, -18.0, { tint: 0x5b5e52, wood: wood.oiled }); wall('coats', -17.0, -19.9, { off: .05, dx: 0, tint: 0x7d6a2c, wood: wood.oiled }); wall('shelf', -29.9, -14.1, { tint: 0x7a6a48, wood: wood.oiled }); wall('shelf', -29.9, -15.6, { tint: 0x7a6a48, wood: wood.oiled }); wall('shelf', -14.1, -11.4 + .3, { size: [1, 0, 0], tint: paint.green }); wall('shelf', -14.1, -9.6, { size: [2, 0, 0], tint: 0x9b8f70, wood: wood.oiled }); cask(-29.5, -9.0, 0); cask(-20.8, -19.5, 2, .1)
// Hall.
wall('pipes', -7.9, -10.2, { up: 3.3, size: [4, 0, 0], tint: 0x7a2f1c }); wall('pipes', 7.9, -11.2, { up: 3.3, size: [4, 0, 0], tint: 0x7a2f1c }); wall('pipes', -4.4, -20.9, { up: 3.3, size: [4, 0, 0], tint: 0x7a2f1c }); wall('pipes', 4.4, -20.9, { up: 3.3, size: [4, 0, 0], tint: 0x7a2f1c }); wall('shelf', -7.9, -17.6, { size: [1, 0, 0], tint: paint.green }); wall('shelf', 7.9, -11.6, { tint: 0x7a6a48, wood: wood.oiled }); cask(7.6, -7.45, 1); cask(-5.5, -20.5, 1); cask(-7.55, -7.5, 1, 2)
// Terrace, court, cellar and mole.
set('pole', 26.9, -14.6, .3, { size: [7.5, 0, 0], lamp: 30, far: 2, id: 'aerial' }); set('pole', 15.0, -16.2 - 4.6, .3, { size: [9, 0, 0], lamp: 30, far: 2 }); set('pole', 27.3, -21.4, .3, { size: [9, 0, 0], lamp: 30, far: 2 }); set('bags', 17.2, -21.6, 0, { tint: 0x7d7354 }); set('bags', 24.9, -21.6, 0, { tint: 0x7d7354 }); set('bags', 27.6, -17, Math.PI / 2, { tint: 0x7d7354 }); cask(24.1, -13.9, 2, .2); cask(14.45, -12.4, 1)
cask(15.5, 9.55, 1); cask(16.15, 9.5, 1, 1); cask(19.4, 9.5, 0); wall('ringbuoy', 34.9, 5.4, { up: .55, tint: 0x9c3d22 }); set('coil', 34.4, -.9, 0, { tint: 0x7f6a42 }); set('anchor', 32.4, 9.65, 0, {}); cask(34.5, 3.6, 2, .1); set('bags', 29.6, -3.6, 0, { tint: 0x7d7354 })
for (const x of [17.5, 26.6]) set('props', x, 15.5, Math.PI / 2, { size: [4.4, 2.9, 0], pack: 'south', wood: wood.tar, s: [.8, 1, 1] }); cask(14.5, 19.8, 0); cask(14.5, 20.5, 0, 1); cask(29.4, 15.9, 2, .1); cask(29.4, 15.9, 3, -.1, { up: .59 }); wall('shelf', 19.4, 13.6, { tint: 0x7a6a48, wood: wood.grey })
for (let x = -30; x <= 30; x += 7.5) { set('bollard', x, 32.55); if (Math.abs(x) > 4 && Math.abs(x + 18) > 3) set('bollard', x, 27.45) } wall('ringbuoy', -8, 32.9, { up: .55, tint: 0x9c3d22 }); wall('ringbuoy', 22, 32.9, { up: .55, tint: 0x9c3d22 }); cask(-20.5, 32.4, 1); cask(-19.9, 32.5, 1, 1); cask(10.8, 32.45, 2); set('coil', 19, 32.4, 0, { tint: 0x7f6a42 }); set('coil', -29.5, 27.7, 0, { tint: 0x7f6a42 }); wall('net', -14, 32.95, { up: -1.2 })

// ---- rock round about, set so that the shore is never a smooth slope ----
for (const [x, z, a, b, c, yaw] of [[-12.4, 17.6, 1.3, 2.6, 0, .3], [-9, 24.6, 1.3, 2.2, 1, 1], [-7, 19.6, 1.3, 2.6, 2, 2], [5.6, 19.4, 1.3, 2.2, 0, 1.4], [8.4, 23.4, 1.3, 2.6, 1, 2], [12.4, 9.2, 1.3, 2.6, 2, .5], [12.6, -1.6, 1.3, 2.6, 0, 2.2], [-12.2, -3.2, 1.3, 2.6, 1, .9], [-19.2, -3.4, 1.3, 2.6, 2, .1], [-31.8, -3, 1.3, 2.6, 0, 1], [-32, -21, 1.3, 2.6, 1, 0], [29.4, -8.4, 1.3, 2.6, 2, 0], [32.2, 12.6, 1.3, 2.6, 0, 1], [31.8, 24.8, 1.3, 2.2, 1, 1], [17.6, 25.4, 1.3, 2.2, 2, 1], [36.6, 3, 1.3, 2.2, 0, 0], [30.4, -21, 1.3, 2.6, 1, 0], [11.2, -8.6, 1.3, 2.6, 2, 0], [-10.8, -10.4, 1.3, 2.2, 0, 2], [16.6, -7.2, 1.3, 2.6, 1, 0]]) put('crag', x, Math.min(rise(x, z), 3) - .9, z, { yaw, size: [a, b, c], s: 1.25, pack: 'yard' })
for (const [x, z, c] of [[-28.5, 24.4, 0], [-13.8, 24.8, 1], [12.4, 24.8, 0], [20, 25.6, 1], [29.5, 25.4, 0], [36.4, 9, 1], [37, -2, 0], [-33.6, 5, 0], [-33.4, 13, 1], [-11, 21.4, 1], [6.4, 25.2, 1], [-4.4, 21.4, 0]]) put('boulders', x, rise(x, z) - .15, z, { yaw: x, size: [c, 0, 0], s: 1.3, pack: 'yard' })
// Substantial runners, seat boards and retaining timbers show the full
// footprint of machines with overhangs. The cradle remains when the boat runs.
for (const id of ['boatWinch', 'cradleBoat', 'longTable', 'stove', 'oilTank']) {
  const b = at(id), [x0, z0, x1, z1] = b.box, [x, z] = mid(b)
  const bench = id === 'longTable', cradle = id === 'cradleBoat'
  const rail = (cx, cz, length, yaw) => {
    const count = Math.max(1, Math.round(length / 2)), span = length / count
    for (let i = 0; i < count; i++) {
      const d = (i + .5) * span - length / 2
      put('board', cx + d * Math.cos(yaw), b.base + (bench ? .43 : .33), cz - d * Math.sin(yaw), {
        yaw, size: [i % 3, 0, 0], wood: bench ? wood.oiled : wood.tar,
        s: [span / 1.5, bench ? .87 : cradle ? 2.4 : 1.85, bench ? 6 : 4]
      })
    }
  }
  for (const k of [-1, 1]) {
    rail(x, z + k * ((z1 - z0) / 2 - .15), x1 - x0 - .1, k === 1 ? 0 : Math.PI)
    rail(x + k * ((x1 - x0) / 2 - .15), z, z1 - z0 - .16, k * Math.PI / 2)
  }
}
// The tower service entrance and the two store sheds are permanently sealed.
// Reuse bolted timbers from the same pack. The wireless hut still has a real
// lock and the tower controls stand beside the braced hatch.
for (const id of ['tower', 'moleHutWest', 'moleHutEast']) {
  const b = at(id), [x, z] = mid(b), tower = id === 'tower', yaw = tower ? -Math.PI / 2 : Math.PI
  for (const side of [-1, 1]) {
    const out = (tower ? 4.19 : 1.05) + side * .034
    put('board', x - (tower ? out : .9), b.base + (tower ? 1.14 : .99), z - (tower ? 0 : out), {
      size: [side + 1, 0, 0], wood: wood.grey, yaw, roll: .79 * side,
      s: [tower ? 1.35 : 1.16, 1.18, 1.1], pack: tower ? 'yard' : 'south'
    })
  }
}
export const layout = list, moving = goes
