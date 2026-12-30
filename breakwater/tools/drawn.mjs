// What is really drawn, read from the castings and the list of where they stand,
// as a fine grid: for every five centimetres of the place, which heights over the
// floor hold something. The checks for what stops a body are made against this and
// never against data/map.js, so that a wall nobody can see cannot hide in both.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../design/casts.js'
import { floors, heightAt } from '../data/map.js'
import { layout, moving, pieces } from '../place/kit.js'
import { packs } from '../place/castings.js'
import { floorMesh, rockMesh } from '../place/land.js'
import * as T from 'three'
export const FINE = .05, X0 = -37, Z0 = -25, W = 1480, D = 1200, SLOT = .0625
const root = new URL('../', import.meta.url), keyOf = (form, layer, size) => [form, layer, ...size].join(':')
let made; const casts = () => { if (!made) { made = new Map(); for (const p of packs) for (const [id, m] of unpack(gunzipSync(readFileSync(new URL(`casts/${p}.bin`, root)))).casts) if (m) made.set(id, m) } return made }
// The floor under every square; a little way outside a room counts as that room's level.
let ground; export function groundGrid() {
  if (ground) return ground; ground = new Float32Array(W * D).fill(NaN)
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + .5) * FINE, z = Z0 + (j + .5) * FINE; let h = heightAt(x, z); if (Number.isNaN(h)) { let best = .75; for (const f of floors) { if (f.reach) continue; const cx = Math.min(f.box[2], Math.max(f.box[0], x)), cz = Math.min(f.box[3], Math.max(f.box[1], z)), d = Math.hypot(x - cx, z - cz); if (d < best) { best = d; h = heightAt(cx, cz) } } } ground[j * W + i] = h }
  return ground
}
const at = new T.Object3D(), matrixOf = o => { at.position.set(...o.at); at.rotation.set(...o.turn, 'YXZ'); at.scale.set(...o.s); at.updateMatrix(); return at.matrix.clone() }
// Marks every slot a triangle passes through. who: which piece got there first.
export function createGrid() { return { bits: new Uint32Array(W * D), who: new Int16Array(W * D).fill(-1), names: [] } }
function mark(grid, x, y, z, n) { const i = Math.floor((x - X0) / FINE), j = Math.floor((z - Z0) / FINE); if (i < 0 || j < 0 || i >= W || j >= D) return; const k = j * W + i, h = y - ground[k]; if (!(h > .02 && h < 2)) return; grid.bits[k] |= 1 << (h / SLOT | 0); if (grid.who[k] < 0 || h > .3 && h < 1.7) grid.who[k] = n }
export function addMesh(grid, position, index, matrix, name, flat) {
  groundGrid(); const n = grid.names.push(name) - 1, p = new Float32Array(position.length), v = new T.Vector3(), step = FINE * .7
  for (let i = 0; i < p.length; i += 3) { v.set(position[i], flat ? Math.max(0, position[i + 1]) : position[i + 1], position[i + 2]); if (matrix) v.applyMatrix4(matrix); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z }
  for (let i = 0; i < index.length; i += 3) { const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, long = Math.max(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1], p[c + 2] - p[b + 2]), Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1], p[a + 2] - p[c + 2])), m = Math.max(1, Math.ceil(long / step))
    for (let u = 0; u <= m; u++) for (let w = 0; w <= m - u; w++) { const s = u / m, t = w / m, r = 1 - s - t; mark(grid, p[a] * r + p[b] * s + p[c] * t, p[a + 1] * r + p[b + 1] * s + p[c + 1] * t, p[a + 2] * r + p[b + 2] * s + p[c + 2] * t, n) } }
}
export const nameOfPiece = o => o.id ?? o.name
export function addPiece(grid, o) { if (o.s.some(v => v === 0)) return; const m = matrixOf(o), all = casts(); for (const l of Object.keys(pieces[o.name][1])) { const c = all.get(keyOf(o.form, l, o.size)); if (c) addMesh(grid, c.position, c.index, m, `${nameOfPiece(o)}@${o.at[0].toFixed(1)},${o.at[2].toFixed(1)}`, o.flat) } }
// The pieces that never move, the ground among them.
export function drawnStill() { const g = createGrid(); for (const o of layout) addPiece(g, o); for (const [m, n] of [[floorMesh(), 'floor'], [rockMesh(), 'rock']]) addMesh(g, m.attributes.position.array, m.index.array, null, n); return g }
export const drawnMoving = change => { const g = createGrid(); for (const o of moving) { const c = change(o); if (c) addPiece(g, c) } return g }
export function join(a, b) { const out = { bits: a.bits.slice(), who: a.who.slice(), names: [...a.names, ...b.names] }; for (let k = 0; k < out.bits.length; k++) if (b.bits[k]) { out.bits[k] |= b.bits[k]; if (b.who[k] >= 0) out.who[k] = b.who[k] + a.names.length } return out }
