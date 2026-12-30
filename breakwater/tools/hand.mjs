// The keeper's hand in numbers, for the tools: the sculpted hand's own points,
// moved by the same joints as blood/hands/hands.blood, and how far any point is
// from a weapon's surface, asked of the forge itself.
import { readFileSync } from 'node:fs'
import { openForge } from '../view/cast.js'
import { keeper } from '../arms/weapons.js'
const here = new URL('../', import.meta.url)
export const forge = openForge(await WebAssembly.compile(readFileSync(new URL('wasm/forge.wasm', here))))
export const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
// A matrix is twelve numbers: three rows of a turn, then a place.
export function from([x, y, z, rx, ry, rz]) { const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz); return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx, x, y, z] }
export const go = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]]
export function mul(m, n) { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(m[i * 3] * n[j] + m[i * 3 + 1] * n[3 + j] + m[i * 3 + 2] * n[6 + j]); return [...r, ...go(m, n[9], n[10], n[11])] }
export function inv(m) { const r = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], 0, 0, 0], t = go(r, m[9], m[10], m[11]); r[9] = -t[0]; r[10] = -t[1]; r[11] = -t[2]; return r }
export function about(at, axis, a) { const [x, y, z] = unit(axis), c = Math.cos(a), s = Math.sin(a), k = 1 - c, m = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k, 0, 0, 0], t = go(m, ...at); m[9] = at[0] - t[0]; m[10] = at[1] - t[1]; m[11] = at[2] - t[2]; return m }
export const pose = m => { const rx = Math.asin(Math.max(-1, Math.min(1, -m[5]))); return [m[9], m[10], m[11], rx, Math.atan2(m[2], m[8]), Math.atan2(m[3], m[4])] }
// The joints: where each knuckle is, how long the bones are, which way each finger lies.
const knuckles = [[-.0285, .0030, -.0925], [-.0065, .0060, -.0960], [.0150, .0040, -.0910], [.0335, -.0020, -.0810]], lengths = [[.0450, .0265, -.05], [.0500, .0300, -.01], [.0465, .0285, .035], [.0365, .0215, .085]], T0 = [-.0200, -.0080, -.0180], T1 = [-.0450, -.0125, -.0480], T2 = [-.0610, -.0120, -.0760], flex = [-.30, -.90, .20]
// bend: four fingers of [fan, knuckle, middle, end], then the thumb's [across, base, middle, end]. Gives bones 0 (hand) and 1 to 15.
export function joints(bend) {
  const out = [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]]
  for (let i = 0; i < 4; i++) { const k = knuckles[i], [a, b, o] = lengths[i], [f, x, y, z] = bend[i], axis = [Math.cos(o), 0, Math.sin(o)], dir = [Math.sin(o), 0, -Math.cos(o)], m = mul(about(k, [0, 1, 0], -f), about(k, axis, -x)), j2 = k.map((v, n) => v + dir[n] * a), m2 = mul(m, about(j2, axis, -y)), j3 = j2.map((v, n) => v + dir[n] * b); out.push(m, m2, mul(m2, about(j3, axis, -z))) }
  const [o, x, y, z] = bend[4], m = mul(about(T0, [.15, 0, -1], -o), about(T0, flex, x)), m2 = mul(m, about(T1, flex, y)); out.push(m, m2, mul(m2, about(T2, flex, z))); return out
}
// The hand's skin: every point with its two bones and how much of the second.
const cast = forge({ form: 350, layer: 2, voxel: .0021 }), empty = { position: [], normal: [], wear: [], index: [] }, rig = keeper((f, l) => f === 350 && l === 2 ? cast : empty).arms[0].rig
export const skin = Array.from({ length: cast.position.length / 3 }, (_, i) => { const p = [...cast.position.slice(i * 3, i * 3 + 3)], n = [...cast.normal.slice(i * 4, i * 4 + 3)].map(v => v / 127), [a, b, w] = rig(...p), key = b => b < 2 ? 0 : b - 2; return { p, n, a: key(a), b: key(b), w: Math.min(1, Math.max(0, w)), arm: p[2] > .012 } })
export function place(v, h, j) { const [x, y, z] = v.p, a = go(j[v.a], x, y, z); if (v.w) { const b = go(j[v.b], x, y, z); for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * v.w } return go(h, ...a) }
// How far points are from a set of pieces: [{ form, m (its place), scale }]. Negative is inside.
export function feel(pieces, points) { const n = points.length / 3, out = new Float32Array(n).fill(1); for (const { form, m, scale = 1 } of pieces) { const q = new Float32Array(points.length), i = inv(m); for (let k = 0; k < n; k++) { const p = go(i, points[k * 3], points[k * 3 + 1], points[k * 3 + 2]); q.set(p.map(v => v / scale), k * 3) } for (let at = 0; at < n; at += 390000) { const d = forge.feel({ form }, q.subarray(at * 3, Math.min(n, at + 390000) * 3)); for (let k = 0; k < d.length; k++) out[at + k] = Math.min(out[at + k], d[k] * scale) } } return out }
