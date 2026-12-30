// Watch the horde move, without the game. node tools/squad.mjs [scene|all] [folder]
// plays short scenes against a scripted player, prints measures and, when given
// a folder, draws each as a strip of top-down PNGs: bodies with a tick for their
// facing, a tail for where they have just been, and the player with its aim.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { maps } from '../afterglow/maps.js'
import { createSolids } from '../design/solids.js'
import { createSquad, gaits } from '../design/squad.js'
const code = new WebAssembly.Module(readFileSync(new URL('../afterglow/studio/studio.wasm', import.meta.url))), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot
const of = (kind, n) => Array(n).fill(kind)
// A ruined cross of blocks like the one in design/MAP.md, so that boxes and
// loops are exercised whatever map this lane happens to hold.
export const minster = { hall: [15, -27, 22], stones: [[-10.5, 16.5], [-4.5, 17], [4.2, 15.5], [10.5, 17], [-11.5, -5.8], [-11.9, .8], [11.8, 1.2], [-3.2, -7.8], [3.6, 2.6], [0, -26.6]], walls: [[-9.2, -13, 2.2, 3, 0], [9.4, -13, 2.4, 2.6, 0], [-9.4, 8, 2.4, 3, 0], [9.2, 8, 2.2, 2.6, 0], [-2.95, -13, 1, .45, 0], [2.95, -13, 1, .45, 0], [-7.05, -2.5, .8, .8, 0], [7.2, -2.5, .8, .8, 0]] }
const still = () => ({}), circle = t => ({ x: Math.cos(t * .5) * 3.4, y: Math.sin(t * .5) * 3.4, aim: t * .3 }), retreat = t => ({ y: t % 9 < 5 ? -3.2 : 2.4, x: Math.sin(t) * 1.5, aim: Math.sin(t * .4) * .8, firing: t % 3 < 1.5 })
export const scenes = {
  ring: { who: of('pilgrim', 9), act: still, play: 'ring', time: 10 },
  pincer: { who: of('pilgrim', 10), act: t => ({ aim: Math.sin(t * .3) * .3 }), play: 'pincer', time: 10, from: 'front' },
  screen: { who: [...of('warder', 3), ...of('cantor', 3), ...of('pilgrim', 6)], act: t => ({ firing: t % 2 < 1 }), play: 'screen', time: 11, from: 'front' },
  stampede: { who: of('pilgrim', 12), act: still, play: 'stampede', time: 9, from: 'front' },
  pack: { who: of('vastling', 7), act: t => ({ aim: t * .5, firing: t % 4 < 1.6 }), time: 12 },
  rout: { who: [...of('bearer', 1), ...of('pilgrim', 9)], act: still, play: 'ring', time: 11, kill: [4, 0] },
  tombs: { who: [...of('pilgrim', 10), ...of('bearer', 2), ...of('wick', 3), ...of('vastling', 4)], act: retreat, time: 14 },
  minster: { map: minster, who: [...of('pilgrim', 11), ...of('bearer', 2), ...of('warder', 2), ...of('cantor', 2), ...of('vastling', 5), ...of('wick', 2)], act: circle, time: 16, from: 'far' },
  fire: { map: minster, who: of('pilgrim', 10), act: still, play: 'ring', time: 9, from: 'front', zones: [{ x: 0, z: -4.5, r: 1.8, k: 1 }] },
  chase: { map: minster, who: [...of('pilgrim', 9), ...of('vastling', 3)], act: t => { const w = 2.2 * t / 7; return { x: Math.cos(w * 1.6) * 4.6, y: Math.sin(w * 1.6) * 4.6, aim: w * 1.6 - 1.57 } }, time: 14, from: 'far' },
  // Players who will not play fair: backed into a corner, or strolling about.
  corner: { map: minster, start: [14.6, 21.6], who: [...of('pilgrim', 9), ...of('warder', 2)], act: t => ({ aim: .8 + Math.sin(t * .5) * .5 }), time: 14, from: 'far' },
  stroll: { map: minster, start: [0, -2], who: [...of('pilgrim', 8), ...of('warder', 1), ...of('vastling', 2)], act: t => ({ x: Math.cos(t * .5) * 2.2, y: Math.sin(t * .5) * 2.2, aim: t * .5 - 1.57 }), time: 14, from: 'far' },
  prior: { map: minster, who: ['prior', ...of('pilgrim', 4), ...of('vastling', 4)], act: circle, time: 12, from: 'front' }
}
// Runs one scene. see(time, player, foes, advice, squad) is called every frame.
export function simulate({ who, act, play, time, from, kill, start = [0, 0], zones = [], map = maps.necropolis, seed = 3 }, see, strikes = true) {
  const squad = createSquad({ code, map, seed }), solids = createSolids(code, { hall: map.hall, stones: map.stones }), [half, near, end] = map.hall; let q = seed * 7919; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  const s = { x: start[0], z: start[1], vx: 0, vz: 0, aim: 0, room: .62, health: 1 }, foes = who.map(kind => ({ kind, out: false, yaw: 0, mx: 0, mz: 0, vx: 0, vz: 0, act: 'roam', rise: 0, wait: rnd(), fwd: 0, side: 0, fresh: true, x: 0, z: 0 }))
  foes.forEach((f, i) => { for (let j = 0; j < 200; j++) { const a = from === 'front' ? Math.PI + (rnd() - .5) * 1.6 : rnd() * 6.283, r = from === 'far' ? 11 + rnd() * 9 : 7 + rnd() * 5; f.x = s.x + Math.sin(a) * r; f.z = s.z + Math.cos(a) * r; if (squad.free(f.x, f.z, .7) && foes.slice(0, i).every(o => hyp(o.x - f.x, o.z - f.z) > 1.1)) break } f.yaw = Math.atan2(s.x - f.x, s.z - f.z) })
  if (play) squad.plan(play); let turn = .5; const dt = 1 / 60, box = b => { for (const [x, z, w, d, yaw = 0] of map.walls ?? []) { const c = Math.cos(yaw), n = Math.sin(yaw), u = c * (b.x - x) - n * (b.z - z), v = n * (b.x - x) + c * (b.z - z), p = Math.max(-w, Math.min(w, u)), k = Math.max(-d, Math.min(d, v)), g = hyp(u - p, v - k); if (g < 1e-4) { b.x += Math.sign(u) * .05; continue } if (g < b.room) { const e = (b.room - g) / g, eu = (u - p) * e, ev = (v - k) * e; b.x += c * eu + n * ev; b.z += -n * eu + c * ev } } }
  for (let t = 0; t < time; t += dt) {
    const a = { x: 0, y: 0, aim: 0, firing: false, ...act(t) }; s.aim = a.aim; s.firing = a.firing; s.vx += (a.x - s.vx) * .15; s.vz += (-a.y - s.vz) * .15
    if (kill && t >= kill[0] && !foes[kill[1]].out) foes[kill[1]].out = true
    const from = performance.now(), advice = squad.step(dt, { player: s, foes, bolts: [], zones }), cost = performance.now() - from
    foes.forEach((f, i) => { if (f.out) return; const v = advice[i]; f.fresh = false; f.ox = f.x; f.oz = f.z; f.wait -= dt
      // A stand-in for the rules' blows: stop, wind up, step in, recover.
      if (f.act !== 'roam') { f.t += dt; const go = f.t > .4 && f.t < .62 ? 3.5 : 0, w = hyp(s.x - f.x, s.z - f.z) > s.room + gaits[f.kind].room + .3 ? go : 0; f.mx = Math.sin(f.yaw) * w; f.mz = Math.cos(f.yaw) * w; if (f.t > 1.2) { f.act = 'roam'; f.wait = .8 + rnd() } } else { f.mx = v.vx; f.mz = v.vz; f.yaw = v.face } })
    if (strikes && (turn -= dt) < 0) { const list = foes.map((f, i) => [advice[i], f]).filter(([v, f]) => !f.out && v.wantsToAttack && f.act === 'roam' && f.wait <= 0 && hyp(f.x - s.x, f.z - s.z) < 1.02 + gaits[f.kind].room + 1.75).sort((a, b) => b[0].urge - a[0].urge); if (list[0]) { const f = list[0][1]; f.act = 'claw'; f.t = 0; f.mx = f.mz = 0; turn = .6 } }
    s.x += s.vx * dt; s.z += s.vz * dt; const bodies = [{ x: s.x, z: s.z, room: s.room, girth: 1.75, mass: 0, slip: 0, solid: 1 }, ...foes.map(f => { const g = gaits[f.kind]; f.x += f.mx * dt; f.z += f.mz * dt; return { x: f.x, z: f.z, room: g.room, girth: g.girth, mass: g.mass, slip: hyp(f.mx, f.mz) * dt, solid: f.out ? -1 : 1 } })]
    for (const b of bodies) box(b); solids(bodies, hyp(a.x, a.y) > .1, .3); s.x = bodies[0].x; s.z = bodies[0].z; foes.forEach((f, i) => { if (f.out) return; f.x = bodies[i + 1].x; f.z = bodies[i + 1].z; f.rx = (f.x - f.ox) / dt; f.rz = (f.z - f.oz) / dt })
    see?.(t, s, foes, advice, squad, cost)
  }
  return squad
}
// What would look wrong, counted. Seconds are per body.
export function measure(scene) {
  const m = { spot: 0, shove: 0, jerk: 0, crab: 0, body: 0, over: 0, gap: 0, near: 0, behind: 0, frames: 0, cost: [], plays: [], quick: 0, idle: 0, burnt: 0, unseen: 0, wants: 0 }, last = new Map(); let count = 0
  const squad = simulate(scene, (t, s, foes, advice, squad, cost) => {
    m.cost.push(cost); m.frames++; for (const e of squad.state.events.splice(0)) if (e.type === 'play' || e.type === 'push' || e.type === 'rout') m.plays.push(`${t.toFixed(1)} ${e.type === 'push' ? 'push' : e.type === 'rout' ? 'leader down' : e.play}`)
    const live = foes.map((f, i) => [f, advice[i], i]).filter(([f]) => !f.out); count = Math.max(count, live.length); const angles = []
    for (const [f, a, i] of live) {
      const g = gaits[f.kind], sent = hyp(a.vx, a.vz), went = hyp(f.rx, f.rz), sn = Math.sin(f.yaw), cs = Math.cos(f.yaw); if (f.act !== 'roam') { last.delete(i); continue } m.body++
      if (sent > .6 && went < sent * .3) m.spot++; if (sent < .1 && went > .5) m.shove++; if (sent < .1) m.idle++
      const side = Math.abs(a.vx * cs - a.vz * sn), fwd = a.vx * sn + a.vz * cs; if (sent > 1.5 && side > Math.abs(fwd)) m.crab++; if (f.kind === 'vastling' && sent > 3) m.quick++
      const o = last.get(i); if (o) { const k = hyp(a.vx - o[0], a.vz - o[1]) * 60; if (k > 32) m.jerk++; if (o[2] * a.turn < -.35) m.jerk++ } last.set(i, [a.vx, a.vz, a.turn])
      if (squad.danger(f.x, f.z)[0] > .5) m.burnt++; const d = hyp(f.x - s.x, f.z - s.z); if (a.wantsToAttack) { m.wants++; const off = Math.abs(wrap(Math.atan2(f.x - s.x, f.z - s.z) - s.aim - Math.PI)); if (off > 1.4 && d < 3 && squad.minds[i].told < .5 && squad.minds[i].seen <= 0) m.unseen++ }
      if (d < 4.5) { angles.push(Math.atan2(f.x - s.x, f.z - s.z)); m.near++ }
      for (const [b] of live) if (b !== f && hyp(b.x - f.x, b.z - f.z) < (g.room + gaits[b.kind].room) * .9) m.over++
    }
    if (angles.length > 2) { angles.sort((a, b) => a - b); m.gap += Math.max(...angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles.at(-1)))); m.behind++ }
  }); m.cost.sort((a, b) => a - b); const per = n => n / 60 / count
  return { spot: per(m.spot), shove: per(m.shove), jerk: m.jerk / m.body, crab: m.crab / m.body, idle: m.idle / m.body, over: per(m.over), burnt: per(m.burnt), unseen: per(m.unseen), wants: m.wants / m.body, near: m.near / m.frames, gap: m.behind ? m.gap / m.behind * 57.3 : NaN, mid: m.cost[m.cost.length >> 1], high: m.cost[Math.floor(m.cost.length * .98)], plays: m.plays, cost: m.cost, squad }
}
// ---- Drawing. A plain raster and a hand-made PNG, so nothing has to be installed.
const tint = { pilgrim: [222, 205, 180], wick: [255, 140, 40], warder: [120, 160, 220], cantor: [200, 110, 220], bearer: [205, 90, 70], vastling: [120, 220, 140], prior: [250, 210, 70] }
function png(w, h, px) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0 }), crc = b => { let c = ~0; for (const v of b) c = table[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0 }
  const part = (name, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(name, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, -4)), data.length + 8); return b }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(px.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))])
}
export function draw(scene, file, across = 4, down = 2, size = 380, span = 24) {
  const W = across * (size + 4), H = down * (size + 4), px = new Uint8Array(W * H * 3).fill(12), dot = (cx, cy, x, y, r, c, a = 1) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { if (i < 0 || j < 0 || i >= size || j >= size || hyp(i - x, j - y) > r) continue; const at = ((cy * (size + 4) + j) * W + cx * (size + 4) + i) * 3; for (let k = 0; k < 3; k++) px[at + k] += (c[k] - px[at + k]) * a } }
  const map = scene.map ?? maps.necropolis, tail = scene.tail ?? 75, ink = k => scene.plain ? [230, 230, 230] : tint[k], tails = scene.who.map(() => []), gapT = scene.time / (across * down); let n = 0
  simulate(scene, (t, s, foes, advice, squad) => {
    foes.forEach((f, i) => { tails[i].push([f.x, f.z]); if (tails[i].length > tail) tails[i].shift() }); if (n >= across * down || t < (n + 1) * gapT - .05) return
    const cx = n % across, cy = Math.floor(n / across), k = size / span, X = x => (x - s.x) * k + size / 2, Y = z => (z - s.z) * k + size / 2, [half, near, end] = map.hall; n++
    for (let j = 0; j < size; j += 2) for (let i = 0; i < size; i += 2) { const x = (i - size / 2) / k + s.x, z = (j - size / 2) / k + s.z, inside = Math.abs(x) < half + .4 && z > near - .4 && z < end + .4, solid = !inside || map.stones.some(([a, b]) => hyp(a - x, b - z) < 1.1) || (map.walls ?? []).some(([a, b, w, d, y = 0]) => { const c = Math.cos(y), q = Math.sin(y); return Math.abs(c * (x - a) - q * (z - b)) < w && Math.abs(q * (x - a) + c * (z - b)) < d }), h = inside ? squad.danger(x, z) : [0, 0], c = solid ? [70, 66, 74] : [26 + h[0] * 120 + h[1] * 22, 26 + h[1] * 18, 32 + h[1] * 30]; dot(cx, cy, i + .5, j + .5, 1.1, c) }
    foes.forEach((f, i) => { if (f.out) return; tails[i].forEach(([x, z], j) => dot(cx, cy, X(x), Y(z), 1.1, ink(f.kind), .15 + .6 * j / tail)); const r = gaits[f.kind].room * k; dot(cx, cy, X(f.x), Y(f.z), r + 1, advice[i].wantsToAttack ? [255, 60, 50] : [10, 10, 10]); dot(cx, cy, X(f.x), Y(f.z), r - .5, ink(f.kind)); for (let q = 0; q < 12; q++) dot(cx, cy, X(f.x + Math.sin(f.yaw) * q * .08), Y(f.z + Math.cos(f.yaw) * q * .08), 1.3, [255, 255, 255]) })
    dot(cx, cy, X(s.x), Y(s.z), .62 * k, [255, 255, 255]); for (let q = 0; q < 50; q++) dot(cx, cy, X(s.x - Math.sin(s.aim) * q * .1), Y(s.z - Math.cos(s.aim) * q * .1), 1, [255, 255, 120], .8)
  }); writeFileSync(file, png(W, H, px))
}
if (process.argv[1]?.endsWith('squad.mjs')) {
  const [only = 'all', folder] = process.argv.slice(2), n = (v, d = 2) => v.toFixed(d).padStart(6); if (folder) mkdirSync(folder, { recursive: true })
  console.log('spot, shove, over, burnt and unseen are seconds per body; jerk, crab, idle and wants are shares of the time.\nscene      spot  shove   over  burnt unseen   jerk   crab   idle  wants   near  widest gap  ms mid / 98%')
  for (const name of only === 'all' ? Object.keys(scenes) : [only]) { const m = measure(scenes[name]); console.log(name.padEnd(9), n(m.spot), n(m.shove), n(m.over), n(m.burnt), n(m.unseen), n(m.jerk, 3), n(m.crab, 3), n(m.idle), n(m.wants), n(m.near, 1), n(m.gap, 0), '    ', n(m.mid, 3), n(m.high, 3), '\n          ', m.plays.join(', ')); if (folder) draw(scenes[name], `${folder}/${name}.png`) }
}
