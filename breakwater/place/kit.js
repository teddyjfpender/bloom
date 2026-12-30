// Where every sculpted piece of Outpost 44 stands. One list, read by the page
// (world.js), by the light tracer (tools/light.mjs) and by the tests. Walls come
// from data/map.js, so what is drawn is where the rules say it is. The shapes
// are in blood/forge/{place,walls,works,props}.blood.
import { blocks, edges, floors, heightAt, map, shutters } from '../data/map.js'
// Which stone and which timber a piece is made of; see surface.js.
export const stone = { concrete: 0, lime: 1, brick: 2, plaster: 3, ice: 4 }, wood = { tar: 0, grey: 1, paint: 2, oiled: 3 }
export const codeOf = ({ lamp = 0, stone: s = 0, wood: w = 0 }) => lamp + 32 * s + 256 * w
// Paints. Red is kept for blood and warnings.
export const paint = { grey: 0x59686b, green: 0x36524a, black: 0x20262a, cream: 0xa99f84, ochre: 0x9a6a24, blue: 0x2f4a5c, white: 0xb9b8ac, rust: 0x6b3c22 }
// name: [form, { layer: voxel }, pack]. Sizes are given where a piece is put.
export const pieces = {
  // The last entry says which way the timber runs at a point: 0 along x, .5 up, 1 along z.
  bollard: [100, { 0: .05, 3: .025 }], concrete: [101, { 0: .055, 3: .02 }], pier: [102, { 0: .05 }], timber: [103, { 2: .034, 3: .02 }, , (x, y, z, [, h]) => z > -.02 && Math.abs(Math.abs(x) - 1) > .09 && (Math.abs(y - .16) < .11 || Math.abs(y - .52 * h) < .08 || y > h - .22) ? 0 : .5], plaster: [104, { 0: .055, 2: .028 }], hall: [105, { 0: .038, 1: .032 }], cellar: [106, { 6: .06, 7: .05 }], parapet: [107, { 0: .055, 3: .022, 6: .05 }], window: [108, { 2: .032, 3: .02 }, , (x, y) => Math.abs(x) > .56 && y > .75 && y < 2.08 ? .5 : 0],
  roof: [109, { 3: .034, 2: .045 }, , (x, y) => y > -.055 ? 0 : 1], truss: [110, { 2: .05, 3: .035 }, , (x, y) => Math.abs(x) < .11 && y > .15 ? .5 : 0], ceiling: [111, { 2: .038 }, , (x, y) => y > 0 ? 0 : 1], props: [112, { 2: .045, 3: .03 }], crag: [114, { 6: .085 }], boulders: [115, { 6: .06 }], tower: [116, { 0: .085, 6: .07, 2: .04, 3: .03, 7: .04 }], gallery: [117, { 0: .07, 1: .038, 3: .03, 7: .05 }], lens: [118, { 7: .03, 1: .028, 5: .04, 3: .03 }]
}
const list = [], goes = [], unit = [1, 1, 1]
// size: the numbers the sculptor is given. s: a stretch. lamp: which light shines through its glass.
export function put(name, x, y, z, { yaw = 0, pitch = 0, roll = 0, s = unit, size = [0, 0, 0], tint = 0x808080, pack = 'yard', far = 1, id, ...finish } = {}) {
  const o = { name, form: pieces[name][0], at: [x, y, z], turn: [pitch, yaw, roll], s: typeof s === 'number' ? [s, s, s] : s, size, tint, code: codeOf(finish), pack, far }; if (id) { o.id = id; goes.push(o) } else list.push(o); return o
}
let n = 7; const dice = () => (n = n * 16807 % 2147483647) / 2147483647, pick = l => l[Math.floor(dice() * l.length)], span = (a, b) => a + (b - a) * dice()
export const at = id => blocks.find(k => k.id === id), mid = k => [(k.box[0] + k.box[2]) / 2, (k.box[1] + k.box[3]) / 2]
const packOf = { yard: 'yard', boathouse: 'west', mess: 'north', generator: 'north', terrace: 'east', court: 'east', cellar: 'south', mole: 'south', reef: 'west', netSteps: 'yard', hallPassage: 'yard', bunkSteps: 'west', pipeRun: 'north', courtSteps: 'yard', cellarRamp: 'yard', aerialStairs: 'north', terraceSteps: 'east', iceStairs: 'east', moleStairs: 'south', seaGate: 'yard', slip: 'west', wreckRamp: 'west' }
// What each room's walls are built of, and the height that piece was sculpted at.
const styles = { yard: ['concrete', 3.6], courtSteps: ['concrete', 3.6], seaGate: ['concrete', 3.6], terraceSteps: ['concrete', 3.6], aerialStairs: ['hall', 5.5], pipeRun: ['hall', 3.3], hallPassage: ['hall', 3.3], generator: ['hall', 5.5], boathouse: ['timber', 5], netSteps: ['timber', 5], bunkSteps: ['timber', 5], mess: ['plaster', 3.4], terrace: ['parapet', 1.1], court: ['parapet', 1.1], mole: ['parapet', 1.1], cellar: ['cellar', 3], cellarRamp: ['cellar', 3], iceStairs: ['cellar', 3], moleStairs: ['cellar', 3] }
const ice = { stone: stone.ice }, finishes = { yard: {}, cellar: ice, cellarRamp: ice, iceStairs: ice, moleStairs: ice, generator: { stone: stone.brick, tint: paint.green }, hallPassage: { stone: stone.brick, tint: paint.green }, pipeRun: { stone: stone.brick, tint: paint.green }, aerialStairs: { stone: stone.brick, tint: paint.green }, mess: { stone: stone.lime, wood: wood.paint, tint: 0x4e6258 }, boathouse: { wood: wood.tar }, netSteps: { wood: wood.tar }, bunkSteps: { wood: wood.tar } }
// Every window in the rules, with the edge it is in.
export const panes = shutters.map((s, i) => { const [x, z] = s.at, e = edges.filter(e => !e.door && floors[e.floor].zone === s.zone).map(e => ({ e, d: Math.hypot(x - Math.min(e.box[2], Math.max(e.box[0], x)), z - Math.min(e.box[3], Math.max(e.box[1], z))) })).sort((a, b) => a.d - b.d)[0].e, h = heightAt(x, z); return { n: i, e, h, x: e.nx ? e.box[0] : x, z: e.nx ? z : e.box[1] } })

// ---- walls ----
for (const e of edges) {
  if (e.door) continue; const f = floors[e.floor], style = styles[f.id], [x0, z0, x1, z1] = e.box, yaw = Math.atan2(e.nx, e.nz), along = e.nx ? [z0, z1] : [x0, x1], line = e.nx ? x0 : z0, spot = (m, off = 0) => e.nx ? [line + e.nx * off, m] : [m, line + e.nz * off], pack = packOf[f.id]
  if (!style) { // The reef and the slip are walled by the rock itself.
    const long = along[1] - along[0], many = Math.max(1, Math.round(long / 1.35)); for (let i = 0; i < many; i++) { const [x, z] = spot(along[0] + long * (i + .5) / many, -.72), tall = e.top - e.base; put('crag', x, Math.min(heightAt(...spot(along[0] + long * (i + .5) / many, .02)), e.base + 9) - .25, z, { yaw: Math.floor(dice() * 6) * Math.PI / 3, size: [.95, 1.75, i % 3], s: [1, span(.92, 1.12) * tall / 1.6, 1], pack, far: 1 }) } continue }
  const [name, tall] = style, own = finishes[f.id] ?? {}, high = e.top - e.base
  const run = (from, to, y, h) => { const long = to - from; if (long < .05) return; const many = Math.max(1, Math.round(long / 2)); for (let i = 0; i < many; i++) { const [x, z] = spot(from + long * (i + .5) / many); put(name, x, y, z, { yaw, size: [2, h, Math.floor(dice() * 3)], s: [long / many / 2, 1, 1], pack, ...own }) } }
  const sized = (from, to, y, h, cast) => { const at = list.length; run(from, to, y, cast); for (const o of list.slice(at)) o.s = [o.s[0], h / cast, o.s[2]] }
  let from = along[0]; for (const p of panes.filter(p => p.e === e).sort((a, b) => e.nx ? a.z - b.z : a.x - b.x)) { const m = e.nx ? p.z : p.x, [x, z] = spot(m); sized(from, m - .62, e.base, high, tall)
    put(name, x, p.h, z, { yaw, size: [1.24, .75, 0], pack, ...own }); put(name, x, p.h + 2.1, z, { yaw, size: [1.24, 1.5, 0], s: [1, (e.top - p.h - 2.1) / 1.5, 1], pack, ...own }); put('window', x, p.h, z, { yaw, pack, wood: wood.grey }); from = m + .62 }
  sized(from, along[1], e.base, high, tall)
  if (name === 'concrete' && high > 3.3) for (let m = along[0] + 2; m < along[1] - 1; m += 4) { const [x, z] = spot(m); if (panes.some(p => p.e === e && Math.abs((e.nx ? p.z : p.x) - m) < 1.2)) continue; put('pier', x, e.base, z, { yaw, size: [0, 3.6, 0], pack }) }
}

// ---- roofs ----
const gabled = (box, eave, rise, pack, { trusses = true, kind = i => 0, tint } = {}) => {
  const [x0, z0, x1, z1] = box, half = (z1 - z0) / 2, zm = (z0 + z1) / 2, slope = Math.hypot(half, rise), drop = Math.atan2(rise, half), many = Math.round((x1 - x0 + .8) / 2), wide = (x1 - x0 + .8) / many
  for (let i = 0; i < many; i++) for (const side of [0, 1]) put('roof', x0 - .4 + wide * (i + .5), eave + rise + .16, zm, { yaw: side * Math.PI, pitch: drop, size: [+(slope + .55).toFixed(2), kind(i, side), 0], s: [wide / 2, 1, 1], pack: 'yard', wood: wood.tar })
  if (trusses) for (let x = x0 + 2; x < x1; x += 4) put('truss', x, eave, zm, { yaw: Math.PI / 2, size: [2 * half, rise, 0], pack, wood: wood.tar })
}
{ const b = floors.find(f => f.id === 'boathouse'), g = floors.find(f => f.id === 'generator'), m = floors.find(f => f.id === 'mess')
  gabled(b.box, 3.8, 2.6, 'west', { kind: (i, s) => (i * 3 + s * 5) % 7 === 2 ? 2 : (i + s * 3) % 5 === 1 ? 1 : 0 }); gabled(g.box, 5.5, 2.6, 'north', { kind: (i, s) => (i + s * 2) % 6 === 1 ? 1 : 0 }); gabled(m.box, 3.55, 2.2, 'north', { trusses: false }) }

// ---- the lighthouse ----
{ const t = at('tower'), [x, z] = mid(t); put('tower', x, t.base, z, { size: [0, 0, 0], stone: stone.lime, wood: wood.paint, tint: paint.green }); put('tower', x, t.base, z, { size: [1, 0, 0], stone: stone.lime }); put('gallery', x, t.base, z, { stone: stone.lime, tint: paint.black, lamp: 31 }); put('lens', x, t.base + 16.9, z, { tint: paint.ochre, size: [1, 0, 0], lamp: 31 }) }
export const layout = list, moving = goes
