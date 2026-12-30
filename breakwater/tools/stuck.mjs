// Is what stops a body what a person sees? Holds the rules' own answer (what
// place_push does to a body stood at a point) against what is drawn there
// (tools/drawn.mjs), every five centimetres of the place.
//   node breakwater/tools/stuck.mjs            every state, a list of what is wrong
//   node breakwater/tools/stuck.mjs out.png    and a picture of the place with all doors open
// A ghost: a body is held off by something that is not there to be seen.
// A hole: a body stands inside something solid that is. Sunk: boots inside a low thing.
import { start } from '../tests/rig.js'
import { blocks, doors, heightAt, map } from '../data/map.js'
import { boatRun } from '../place/works.js'
import { D, FINE, SLOT, W, X0, Z0, drawnMoving, drawnStill, groundGrid, join } from './drawn.mjs'
export const GIRTH = .32, GHOST = .12, HOLE = .18
const slots = (a, b) => { let m = 0; for (let k = 0; k < 32; k++) if (k * SLOT >= a && (k + 1) * SLOT <= b) m |= 1 << k; return m }
export const BODY = slots(.40, 1.65), FOOT = slots(.05, .40)
// Cloth and rope give: a shoulder may brush through them.
const soft = /^(coats|net|ringbuoy)@/
// How far every square is from the nearest one that is set, in metres.
export function distance(set) {
  const far = new Float32Array(W * D).fill(1e6), line = Math.max(W, D), f = new Float64Array(line), v = new Int32Array(line), z = new Float64Array(line + 1); for (let k = 0; k < far.length; k++) if (set[k]) far[k] = 0
  const run = (from, step, n) => { for (let i = 0; i < n; i++) f[i] = far[from + i * step]; let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9
    for (let q = 1; q < n; q++) { let s; do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]) } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9 }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; far[from + q * step] = (q - v[k]) ** 2 + f[v[k]] } }
  for (let i = 0; i < W; i++) run(i, W, D); for (let j = 0; j < D; j++) run(j * W, 1, W); for (let k = 0; k < far.length; k++) far[k] = Math.sqrt(far[k]) * FINE; return far
}
let still; export const solidNow = ({ open = 511, boat = 0, fallen = false } = {}) => {
  still ??= drawnStill(); return join(still, drawnMoving(o => {
    if (/^board/.test(o.id)) return null; if (/^door/.test(o.id)) { const e = doorOf(o); return open & 1 << e.bit ? null : o }
    if (o.id === 'boat' && boat) return { ...o, at: [o.at[0], o.at[1], o.at[2] + boat] }
    if (o.id === 'aerial' && fallen) return { ...o, at: [o.at[0], o.at[1] - .1, o.at[2]], turn: [o.turn[0], o.turn[1], o.turn[2] - 1.25] }
    return o })) }
const doorOf = o => { let best = null, far = 9; for (const d of doors) { const b = d.ramp.box, x = Math.min(b[2], Math.max(b[0], o.at[0])), z = Math.min(b[3], Math.max(b[1], o.at[2])), g = Math.hypot(o.at[0] - x, o.at[2] - z); if (g < far) { far = g; best = d } } return best }
export function survey({ open = 511, boat = 0, fallen = false, set } = {}) {
  const ground = groundGrid(), seen = solidNow({ open, boat, fallen }), r = start(1), n = W * D, held = new Uint8Array(n), px = new Float32Array(n), pz = new Float32Array(n), hard = new Uint8Array(n); r.world.open = open; r.world.phase_t = 1e6; set?.(r)
  for (let k = 0; k < n; k++) if (seen.bits[k] & BODY && !soft.test(seen.names[seen.who[k]] ?? '')) hard[k] = 1
  const inside = new Uint8Array(n), stand = r.e.stand, p = r.s.ptr
  for (let k = 0; k < n; k++) { const x = X0 + (k % W + .5) * FINE, z = Z0 + ((k / W | 0) + .5) * FINE, h = heightAt(x, z); if (Number.isNaN(h)) continue; inside[k] = 1; const a = stand(p, x, z, h, 0) - x, b = stand(p, x, z, h, 1) - z; px[k] = a; pz[k] = b; if (Math.hypot(a, b) > .001) held[k] = 1 }
  // Where the player can get to from where he starts.
  const reach = new Uint8Array(n), key = (x, z) => Math.floor((z - Z0) / FINE) * W + Math.floor((x - X0) / FINE), from = key(map.start[0], map.start[1]), list = [from]; reach[from] = 1
  while (list.length) { const k = list.pop(); for (const o of [1, -1, W, -W]) { const q = k + o; if (!reach[q] && inside[q] && !held[q]) { reach[q] = 1; list.push(q) } } }
  const far = distance(hard), ghosts = new Map(), holes = new Map(), sunk = new Map(), marks = new Uint8Array(n)
  const note = (m, id, x, z, deep) => { const o = m.get(id) ?? { id, n: 0, x: 0, z: 0, worst: 0 }; o.n++; if (deep > o.worst) { o.worst = deep; o.x = x; o.z = z } m.set(id, o) }
  for (let k = 0; k < n; k++) { if (!reach[k]) continue; const x = X0 + (k % W + .5) * FINE, z = Z0 + ((k / W | 0) + .5) * FINE, name = seen.names[seen.who[k]] ?? ''
    if (far[k] < GIRTH - HOLE) { marks[k] = 2; const near = nearest(hard, k); note(holes, seen.names[seen.who[near]] ?? 'something', x, z, GIRTH - far[k]) }
    // The way it is held off is the way to look for a reason.
    for (const o of [1, -1, W, -W]) { const q = k + o; if (!held[q] || !inside[q]) continue; const l = Math.hypot(px[q], pz[q]), a = x - px[q] / l * .2, b = z - pz[q] / l * .2, gap = Math.max(far[k] - GIRTH, far[key(a, b)] - GIRTH + .2); if (gap > GHOST + FINE) { marks[k] = 1; note(ghosts, blockName(r, x - px[q] / l * .36, z - pz[q] / l * .36), x, z, gap) } break }
    const low = seen.bits[k] & FOOT; if (low && !(seen.bits[k] & BODY)) { const top = (32 - Math.clz32(low)) * SLOT, on = stand(p, x, z, heightAt(x, z), 2) - heightAt(x, z); if (top - on > .13) note(sunk, name, x, z, top - on) } }
  const sort = m => [...m.values()].sort((a, b) => b.n - a.n)
  return { ghosts: sort(ghosts), holes: sort(holes), sunk: sort(sunk), marks, reach, held, hard, inside, seen }
}
const nearest = (set, k) => { let best = k, d = 99; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const q = k + j * W + i; if (set[q] && i * i + j * j < d) { d = i * i + j * j; best = q } } return best }
function blockName(r, x, z) { const d = r.deck; let best = 'wall', far = .12; for (let i = 0; i < d.blocks_n; i++) { const b = d.blocks[i], g = Math.hypot(x - Math.min(b.x1, Math.max(b.x0, x)), z - Math.min(b.z1, Math.max(b.z0, z))); if (g < far) { far = g; best = blocks[i].id } } if (best !== 'wall') return best; for (let i = 0; i < d.walls_n; i++) { const a = d.walls[i], g = Math.hypot(x - Math.min(a.x1, Math.max(a.x0, x)), z - Math.min(a.z1, Math.max(a.z0, z))); if (g < far) { far = g; best = `wall ${i} of floor ${a.floor}` } } return best }
// Every state that changes what is solid: each door by itself, all, none, the boat on its run, the aerial down.
export const states = [['every door open', {}], ['every door shut', { open: 0 }], ...doors.map(d => [`only ${d.id} shut`, { open: 511 & ~(1 << d.bit) }]), ['the lifeboat away down the slip', { boat: boatRun(3), set: r => { r.world.trap[2] = 1; r.world.trap_t[2] = 27; r.me.hp = 1e6; r.tick(); r.world.open = 511 } }], ['after the storm has had the aerial', { fallen: true, set: r => { r.world.round = 12; r.run(400); r.world.open = 511 } }]]
if (process.argv[1]?.endsWith('stuck.mjs')) {
  let wrong = 0; for (const [name, o] of states) { const t = performance.now(), s = survey(o); console.log(`\n${name} (${Math.round(performance.now() - t)} ms): ${s.ghosts.reduce((n, g) => n + g.n, 0)} ghost, ${s.holes.reduce((n, g) => n + g.n, 0)} hole, ${s.sunk.reduce((n, g) => n + g.n, 0)} sunk squares`); for (const k of ['ghosts', 'holes', 'sunk']) for (const g of s[k].slice(0, +(process.env.MANY ?? 60))) { if (k !== 'sunk') wrong++; console.log(`  ${k.padEnd(6)} ${g.id.padEnd(26)} ${String(g.n).padStart(5)} squares, worst ${(g.worst * 100).toFixed(0)} cm at ${g.x.toFixed(2)}, ${g.z.toFixed(2)}`) }
    if (process.argv[2] && !Object.keys(o).length) { const { writeFileSync } = await import('node:fs'), { deflateSync, crc32 } = await import('node:zlib'), raw = Buffer.alloc((W * 3 + 1) * D); for (let k = 0; k < W * D; k++) { const c = s.marks[k] === 1 ? [255, 0, 255] : s.marks[k] === 2 ? [255, 140, 0] : s.hard[k] ? [170, 40, 30] : !s.inside[k] ? [38, 38, 38] : s.held[k] ? [150, 165, 190] : s.reach[k] ? [225, 225, 215] : [120, 120, 60]; raw.set(c, (k / W | 0) * (W * 3 + 1) + 1 + k % W * 3) }
      const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([l, b, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(D, 4); head[8] = 8; head[9] = 2; writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])) } }
  process.exit(wrong ? 1 : 0)
}
