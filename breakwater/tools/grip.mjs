// Works out how each hand holds each thing and writes blood/hands/holds.blood.
//   node breakwater/tools/grip.mjs [name ...]     all of them, or only those named
// A hold is a place for the hand, in the space of the part it holds, and a bend
// for every joint. The hand is moved about a first guess until palm and fingers
// lie on the sculpture; then each finger closes, joint by joint, until it touches.
// What it settles on is kept in tools/holds.json, so one can be done again alone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { feel, from, go, inv, joints, mul, place, skin } from './hand.mjs'
import { holds, order } from './holds.mjs'
const kept = new URL('holds.json', import.meta.url), book = existsSync(kept) ? JSON.parse(readFileSync(kept)) : {}, only = process.argv.slice(2)
let seed = 7; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, bell = () => (dice() + dice() + dice() + dice() - 2) * 1.2
const still = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], turned = m => { const r = [...m]; for (const i of [1, 2, 3, 6, 9]) r[i] = -r[i]; return r }
const inner = skin.filter(v => !v.arm), hand = inner.filter(v => v.a === 0 && !v.w), palm = hand.filter(v => v.n[1] < -.35), bony = Array.from({ length: 16 }, (_, b) => inner.filter(v => (v.a === b && v.w < .6 || v.b === b && v.w >= .6) && b))
const pads = bony.map((l, b) => l.filter(v => b >= 13 ? v.n[0] * .55 - v.n[1] * .8 > .25 : v.n[1] < -.3)), tipOf = b => { const l = pads[b], far = [...l].sort((a, c) => a.p[2] - c.p[2]); return far.slice(Math.floor(far.length * .2), Math.floor(far.length * .55)) }, tips = Object.fromEntries([3, 6, 9, 12, 15].map(b => [b, tipOf(b)]))
// The distances round a part, on a grid of 1.8 mm, so they can be asked for millions of times.
function grid(pieces, [x0, y0, z0], [x1, y1, z1], s = .0018) {
  const nx = Math.ceil((x1 - x0) / s) + 1, ny = Math.ceil((y1 - y0) / s) + 1, nz = Math.ceil((z1 - z0) / s) + 1, at = new Float32Array(nx * ny * nz * 3); let q = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { at[q++] = x0 + i * s; at[q++] = y0 + j * s; at[q++] = z0 + k * s }
  const d = feel(pieces, at), lim = (v, n) => Math.min(n - 1.001, Math.max(0, v))
  return p => { const fx = (p[0] - x0) / s, fy = (p[1] - y0) / s, fz = (p[2] - z0) / s, x = lim(fx, nx), y = lim(fy, ny), z = lim(fz, nz), out = Math.hypot(fx - x, fy - y, fz - z) * s, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, o = (k * ny + j) * nx + i, a = nx, b = nx * ny
    return ((d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + a] * (1 - u) + d[o + a + 1] * u) * v) * (1 - w) + ((d[o + b] * (1 - u) + d[o + b + 1] * u) * (1 - v) + (d[o + a + b] * (1 - u) + d[o + a + b + 1] * u) * v) * w + out }
}
function solve(name, h) {
  const side = h.left ? turned : m => m, pieces = h.on.map(([form, o = {}]) => ({ form, scale: o.scale ?? 1, m: side(o.m ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, ...o.at ?? [0, 0, 0]]) }))
  // A mirrored part: ask at mirrored points instead, which is the same thing.
  const flip = h.left, first = h.at, box = h.box ?? .115, mid = go(from(first), -.012, -.03, -.09), field0 = flip ? (() => { const q = h.on.map(([form, o = {}]) => ({ form, scale: o.scale ?? 1, m: o.m ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, ...o.at ?? [0, 0, 0]] })); const g = grid(q, [-mid[0] - box, mid[1] - box, mid[2] - box], [-mid[0] + box, mid[1] + box, mid[2] + box]); return p => g([-p[0], p[1], p[2]]) })() : grid(pieces, mid.map(v => v - box), mid.map(v => v + box))
  // The other hand is in the way too: a ball on each of its points.
  const other = h.over && book[h.over] ? (() => { const o = book[h.over], m = side(mul(from(o.at), still)), j = joints(o.bend), l = inner.map(v => { const p = place(v, from(o.at), j), b = [v.p[0] + v.n[0] * .004, v.p[1] + v.n[1] * .004, v.p[2] + v.n[2] * .004], q = place({ ...v, p: b }, from(o.at), j); return { p: flip ? [-p[0], p[1], p[2]] : p, n: [(q[0] - p[0]) * (flip ? -1 : 1), q[1] - p[1], q[2] - p[2]] } }), cell = .012, map = new Map(); void m
    for (const v of l) { const k = v.p.map(x => Math.floor(x / cell)).join(); (map.get(k) ?? map.set(k, []).get(k)).push(v) } return p => { let best = .012, sign = 1; const c = p.map(x => Math.floor(x / cell)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const v of map.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) { const d = Math.hypot(p[0] - v.p[0], p[1] - v.p[1], p[2] - v.p[2]); if (d < best) { best = d; sign = (p[0] - v.p[0]) * v.n[0] + (p[1] - v.p[1]) * v.n[1] + (p[2] - v.p[2]) * v.n[2] < 0 ? -1 : 1 } } return best * sign } })() : null
  const field = other ? p => Math.min(field0(p), other(p)) : field0
  const least = (list, H, j) => { let m = 1; for (const v of list) { const d = field(place(v, H, j)); if (d < m) m = d } return m }
  const press = h.press ?? -.0006, most = [[1.45, 1.75, 1.15], [1.45, 1.75, 1.15], [1.45, 1.75, 1.15], [1.45, 1.75, 1.15]], open = h.open ?? [.10, .15, .08]
  const fingers = h.fingers ?? ['close', 'close', 'close', 'close', 'close'], fans = h.fan ?? [-.02, 0, .03, .07]
  function close(H, thumb, coarse) {
    const bend = [0, 1, 2, 3].map(i => [fans[i], ...(Array.isArray(fingers[i]) ? fingers[i] : open)]); bend.push(Array.isArray(fingers[4]) ? [...fingers[4]] : [...thumb])
    for (let i = 0; i < 4; i++) { if (fingers[i] !== 'close') continue; const step = coarse ? .10 : .025
      // The end curls a little with the middle, as it does on a real hand.
      for (const n of [0, 1, 2]) { let was = bend[i][1 + n]; while (bend[i][1 + n] < most[i][n]) { const next = [...bend[i]]; next[1 + n] += step; if (n === 1) next[3] = Math.min(most[i][2], next[3] + step * .45); const b = [...bend]; b[i] = next; const j = joints(b); let hit = false; for (let q = n; q < 3 && !hit; q++) hit = least(bony[1 + i * 3 + q], H, j) < press; if (hit) break; bend[i] = next } void was } }
    if (fingers[4] === 'close' && !h.thumb_at) for (const n of [0, 1, 2]) { const step = coarse ? .10 : .025, top = [.9, 1.1, 1.0][n]; while (bend[4][1 + n] < top) { const next = [...bend[4]]; next[1 + n] += step; const b = [...bend]; b[4] = next; const j = joints(b); let hit = false; for (let q = n; q < 3 && !hit; q++) hit = least(bony[13 + q], H, j) < press; if (hit) break; bend[4] = next } }
    if (h.trigger) { // The first finger goes to a place, not just until it meets something.
      let best = 1e9, set = [fans[0], .5, .8, .4], span = .5; const cost = b => { const all = [...bend]; all[0] = b; const j = joints(all); let c = [0, 0, 0], l = tips[3]; for (const v of l) { const p = place(v, H, j); for (let k = 0; k < 3; k++) c[k] += p[k] / l.length } const t = h.trigger, off = Math.hypot(c[0] - (flip ? -t[0] : t[0]), c[1] - t[1], c[2] - t[2]); let pen = 0; for (const q of [1, 2, 3]) pen += Math.max(0, -.0008 - least(coarse ? pads[q] : bony[q], H, j)); return off + pen * 2.5 + Math.abs(b[3] - b[2] * .5) * .0012 + Math.abs(b[0]) * .004 + Math.max(0, .22 - b[1]) * .012 + Math.max(0, b[2] - 1.25) * .008 }
      for (let k = 0; k < (coarse ? 46 : 220); k++) { const b = set.map((v, n) => v + bell() * span * (n ? 1 : .35)); b[0] = Math.max(-.25, Math.min(.35, b[0])); for (const n of [1, 2, 3]) b[n] = Math.max(-.12, Math.min(most[0][n - 1], b[n])); const c = cost(b); if (c < best) { best = c; set = b } else span = Math.max(.03, span * .975) } bend[0] = set; bend.miss = best }
    if (h.thumb_at) { const t = h.thumb_at; let best = 1e9, set = [...bend[4]], span = .5; const cost = b => { const all = [...bend]; all[4] = b; const j = joints(all), c = [0, 0, 0], l = tips[15]; for (const v of l) { const p = place(v, H, j); for (let k = 0; k < 3; k++) c[k] += p[k] / l.length } return Math.hypot(c[0] - (flip ? -t[0] : t[0]), c[1] - t[1], c[2] - t[2]) + Math.max(0, -.001 - least(bony[15], H, j)) * 1.5 + Math.max(0, -.001 - least(bony[14], H, j)) }
      for (let k = 0; k < (coarse ? 30 : 400); k++) { const b = set.map(v => v + bell() * span); b[0] = Math.max(-.4, Math.min(1.5, b[0])); b[1] = Math.max(-.7, Math.min(.9, b[1])); b[2] = Math.max(-.5, Math.min(1.1, b[2])); b[3] = Math.max(-.6, Math.min(1, b[3])); const c = cost(b); if (c < best) { best = c; set = b } else span = Math.max(.03, span * .985) } bend[4] = set; bend.reach = best }
    return bend
  }
  const wants = h.want ?? [1, 1, 1, 1, 1], lay = h.palm ?? 1
  function judge(x, coarse) {
    const H = from(x), bend = close(H, [x[6], x[7], .08, .05], coarse), j = joints(bend); let e = 0, deep = 0, n = 0
    for (let i = 0; i < hand.length; i += coarse ? 3 : 1) { const d = field(go(H, ...hand[i].p)); if (d < -.0006) { e += (d + .0006) ** 2 * 6e5; deep = Math.min(deep, d) } n++ } e /= n / 40
    if (deep < 0) e += (-deep * 1000) ** 2 * .16
    if (lay) { const l = []; for (let i = 0; i < palm.length; i += coarse ? 3 : 1) l.push(field(go(H, ...palm[i].p))); l.sort((a, b) => a - b); const near = l.slice(0, Math.ceil(l.length * .35)); e += lay * near.reduce((s, d) => s + Math.min(.03, Math.max(0, d)) * 1000, 0) / near.length * .55 }
    for (let i = 0; i < 5; i++) { if (!wants[i] || fingers[i] !== 'close') continue; const t = i < 4 ? 3 + i * 3 : 15, d = least(tips[t], H, j); e += wants[i] * Math.min(25, Math.max(0, d * 1000 - .3)) * .5; for (const q of [t - 1, t - 2]) { const m = least(pads[q], H, j); e += wants[i] * Math.min(20, Math.max(0, m * 1000)) * .08; if (m < -.0012) e += (-m * 1000) ** 2 * .1 } const m = least(bony[t], H, j); if (m < -.0012) e += (-m * 1000) ** 2 * .15 }
    if (h.trigger) e += bend.miss * 1000 * .7
    const r = h.free ?? [.016, .22]; for (let k = 0; k < 3; k++) e += ((x[k] - first[k]) / r[0]) ** 2 * .5 + ((x[k + 3] - first[k + 3]) / r[1]) ** 2 * .5; e += (x[6] - (h.thumb ?? .8)) ** 2 * 1.2 + x[7] ** 2 * .6; return { e, bend, deep }
  }
  let x = [...first, h.thumb ?? .8, 0], best = judge(x, true), span = 1; const n = h.tries ?? 1100, scale = [.006, .006, .006, .09, .09, .09, .16, .10]
  for (let k = 0; k < n; k++) { const wide = k < n * .3 && k % 5 === 0 ? 2.4 : 1, y = x.map((v, i) => v + (dice() < .55 ? bell() * scale[i] * span * wide : 0)); y[6] = Math.max(-.1, Math.min(1.5, y[6])); y[7] = Math.max(-.35, Math.min(.5, y[7])); const r = judge(y, true); if (r.e < best.e) { best = r; x = y } if (k > n * .3) span = Math.max(.08, span * .9975) }
  best = judge(x, false); const at = x.slice(0, 6), H = from(at), j = joints(best.bend), far = i => +(least(tips[i < 4 ? 3 + i * 3 : 15], H, j) * 1000).toFixed(1), all = +(Math.min(...inner.map(v => field(place(v, H, j)))) * 1000).toFixed(1)
  // Back on the left, the place is seen in the mirror again.
  book[name] = { left: !!h.left, at: flip ? at : at, bend: best.bend.map(b => [...b]), touch: [0, 1, 2, 3, 4].map(far), palm: +(least(palm, H, j) * 1000).toFixed(1), deepest: all, ...h.thumb_at && { reach: +(best.bend.reach * 1000).toFixed(1) }, ...h.trigger && { trigger: +(best.bend.miss * 1000).toFixed(1) } }
  console.log(name.padEnd(12), 'tips', book[name].touch.join(' '), '| palm', book[name].palm, '| deepest', all, h.trigger ? '| trigger ' + book[name].trigger : '', h.thumb_at ? '| thumb ' + book[name].reach : '', '| cost', best.e.toFixed(1))
}
for (const name of Object.keys(holds)) if (!only.length || only.includes(name)) solve(name, holds[name](book))
writeFileSync(kept, JSON.stringify(book, null, 1).replace(/\n\s+(?=[-\d\]])/g, ' ') + '\n')
const f = v => (Math.round(v * 1e4) / 1e4).toFixed(4), lines = order.filter(n => book[n]).map((n, i) => { const b = book[n], s = b.left ? -1 : 1, [x, y, z, rx, ry, rz] = b.at; return `        ${i} => Grip { at: pose(${[x * s, y, z, rx, ry * s, rz * s].map(f).join(',')}), bend: [${b.bend.flat().map(f).join(',')}] }` })
writeFileSync(new URL('../blood/hands/holds.blood', import.meta.url), `/// How each hand lies on each thing it holds. Written by breakwater/tools/grip.mjs,\n/// which closes the hand on the sculpture itself: change tools/holds.mjs and run it.\n/// \`at\` is the hand in the space of the part held; \`bend\` is four fingers of fan,\n/// knuckle, middle, end, then the thumb's across, base, middle, end.\nnamespace breakwater\n\n${order.filter(n => book[n]).map((n, i) => `pub const ${n.toUpperCase()}: u32 = ${i}`).join('\n')}\n\npub fn hold_of(n: u32) -> Grip {\n    match n {\n${lines.join('\n')}\n        _ => hold_of(0)\n    }\n}\n`)
