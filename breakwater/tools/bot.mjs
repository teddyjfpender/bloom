// Plays whole nights by the rules alone, as four sorts of player, to balance the
// game by numbers. The bot sees what a person would, turns and reacts no faster
// than one, and finds its way by a map it works out for itself.
//   node breakwater/tools/bot.mjs [novice|ordinary|skilled|quest|all] [runs] [most minutes] [from seed]
// WIND=0..2 sets how hard, OUT=file.json keeps every run.
import { writeFileSync } from 'node:fs'
import { start } from '../tests/rig.js'
import { blocks, doors, edges, floors, floorAt, heightAt, map, spots } from '../data/map.js'
import { guns } from '../data/guns.js'
import { kin } from '../data/kin.js'
import { names } from '../data/shop.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), far = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz), clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const people = {
  // see: seconds before a new face is acted on. turn: radians a second. shake: aim error in radians.
  novice: { see: .45, turn: 3.2, shake: .055, head: .1, look: 1.1, kite: .35, sprint: .5, slide: 0, plan: ['gun2', 'D2', 'gun4', 'D5', 'pig'], greed: .5, mend: .3, gaff: .5, rest: 1.6 },
  ordinary: { see: .28, turn: 4.6, shake: .030, head: .55, look: 1.5, kite: .7, sprint: .85, slide: .3, plan: ['gun2', 'D5', 'D2', 'power', 'gun4', 'pig', 'D7', 'star', 'D6', 'holdfast', 'tank', 'rope', 'anchor', 'D9'], greed: .75, mend: .6, gaff: .7, rest: .8 },
  skilled: { see: .18, turn: 6.5, shake: .014, head: .92, look: 1.9, kite: 1, sprint: 1, slide: .8, plan: ['gun2', 'D5', 'gun4', 'pig', 'D2', 'power', 'D6', 'holdfast', 'tank', 'D7', 'anchor', 'star', 'D1', 'swallow', 'tank', 'D9', 'pig', 'D3', 'D8', 'D4'], greed: 1, mend: .8, gaff: .85, rest: .3 }
}
people.quest = { ...people.skilled, plan: ['gun2', 'D5', 'gun4', 'pig', 'D2', 'power', 'D6', 'D1', 'D3', 'holdfast', 'tank', 'anchor', 'pages', 'D7', 'star', 'tank', 'D9', 'pig', 'story'], story: true }
// Way-finding on half-metre squares: distance to a place through whatever is open.
const W = 144, H = 116, X = -36, Z = -24, cell = (x, z) => { const c = Math.floor((x - X) * 2), r = Math.floor((z - Z) * 2); return c < 0 || r < 0 || c >= W || r >= H ? -1 : r * W + c }, grids = new Map()
export function gridOf(open, water) {
  const key = open + '|' + Math.round(water * 5); let g = grids.get(key); if (g) return g; g = new Uint8Array(W * H); if (grids.size > 60) grids.clear(); grids.set(key, g)
  for (let i = 0; i < g.length; i++) { const x = X + (i % W + .5) / 2, z = Z + ((i / W | 0) + .5) / 2, f = floorAt(x, z); if (f < 0 || floors[f].door && !(open & 1 << floors[f].door - 1) || water - heightAt(x, z) > .8) continue; let ok = true
    for (const b of blocks) { if (b.round) { const r = (b.box[2] - b.box[0]) / 2; if (Math.hypot(x - b.box[0] - r, z - b.box[1] - r) < r + .42) ok = false } else if (x > b.box[0] - .42 && x < b.box[2] + .42 && z > b.box[1] - .42 && z < b.box[3] + .42) ok = false }
    if (ok) for (const e of edges) { if (e.door && open & 1 << e.door - 1) continue; if (Math.hypot(x - clamp(x, e.box[0], e.box[2]), z - clamp(z, e.box[1], e.box[3])) < .42) { ok = false; break } } g[i] = ok ? 1 : 0 } return g
}
const ways = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]]
export function field(grid, x, z) {
  const d = new Float32Array(W * H).fill(1e6); let from = cell(x, z), best = 9; if (from < 0 || !grid[from]) { from = -1; for (let i = 0; i < grid.length; i++) if (grid[i]) { const g = far(X + (i % W + .5) / 2, Z + ((i / W | 0) + .5) / 2, x, z); if (g < best) { best = g; from = i } } } if (from < 0) return d
  // Steps of 1 and 1.41 in two queues are near enough to shortest for a bot.
  let edge = [from]; d[from] = 0; while (edge.length) { const next = []; for (const i of edge) { const c = i % W, r = i / W | 0; for (const [a, b, s] of ways) { const n = (r + b) * W + c + a; if (c + a < 0 || c + a >= W || r + b < 0 || r + b >= H || !grid[n] || s > 1 && !(grid[r * W + c + a] && grid[(r + b) * W + c]) || d[n] <= d[i] + s * .5 + 1e-4) continue; d[n] = d[i] + s * .5; next.push(n) } } edge = next } return d
}
const at = (d, x, z) => { const i = cell(x, z); return i < 0 ? 1e6 : d[i] }
export function sees(ax, az, bx, bz, open) { const d = far(ax, az, bx, bz), n = Math.ceil(d / .5); for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = floorAt(x, z); if (f < 0 || floors[f].door && !(open & 1 << floors[f].door - 1)) return false; for (const b of blocks) if (b.top - b.base > 1.4 && x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3]) return false } return true }
const ringOf = [['D5D6', [[13, 3.7], [18, 0], [22, 7.5], [22.7, 12], [19.5, 15], [12, 15.2], [3.5, 12.5], [6, 4]]], ['D5D7D2', [[13, 3.7], [18, 0], [21.7, -6.5], [17, -11.5], [11, -15.2], [6.5, -9], [0, -4], [4, 3]]], ['D1D3D4D2', [[-12, 6.7], [-17, 3], [-24, -3], [-20, -10.5], [-11, -14.2], [-6.5, -9], [0, -4], [-5, 5.5]]], ['D9D8D6', [[0, 22], [8, 28.4], [24.7, 25], [22, 21], [16, 15.5], [12, 15.2], [3.5, 14.5]]], ['', [[-8, 7], [-3.4, 12.2], [3, 14.5], [8, 9], [3.4, 5], [-3, 5]]]]

// How far each machine is any use, and what a player does with it; false is "put it away".
const span = { 5: 16, 6: 9, 7: 20, 8: 10, 9: 6, 10: 16 }
function work(arm, s, press, d, keys, held) {
  const near = r => press.filter(p => p.d < r).length, me = s.me
  if (arm.id === 5) { const on = s.cables[0].on; if (!on) { if (!arm.mag) return false; if (near(9) > 2) keys.add('fire') } else if (arm.c >= 3 || arm.a > .92 || held > 7) keys.add('fire'); return true }
  if (arm.id === 6) { if (arm.mag > 7 && d < 8) keys.add('fire'); else keys.add('aim'); return arm.mag > 3 || held < 2.5 }
  if (arm.id === 7) { if (arm.charge < (arm.state === 1 ? .04 : .35)) return false; if (d > 9) keys.add('aim'); keys.add('fire'); return true }
  if (arm.id === 8) { if (arm.mag) { if (d < 9) keys.add('fire'); return true } return false }
  if (arm.id === 9) { if (!arm.mag) return false; if (near(4.5) > 1) keys.add('fire'); return true }
  if (!arm.mag) return false; const pack = press.filter(p => p.d > 4 && p.d < 15).length; if (pack > 2 && d > 4) keys.add('fire'); return pack > 1
}
export function createBot(kind = 'ordinary', dice = Math.random) {
  const who = people[kind]; let t = 0, wait = 0, last = null, head = 0, mark = -1, since = 0, shake = [0, 0], lap = 0, dir = 1, turned = 0, plan = [...who.plan], goalKey = '', dist = null, gridKey = '', held = 0, home = null, stuck = 0, px = 0, pz = 0, tapT = 0, tapAt = 0, idle = 0, bored = 0, skip = new Map(), inHand = 0, handled = 0, slid = 0
  const spotOf = name => spots.find(s => s.name === name)
  // What to walk to next, or nothing: { x, z, lx, lz, use }.
  function errand(s, calm) {
    const { me, world: w } = s, open = w.open, own = id => [...s.arms].find(a => a.id === id), go = (x, z, extra = {}) => ({ x, z, lx: x, lz: z, ...extra })
    const doorway = name => { const d = doors.find(d => d.id === name); if (open & 1 << d.bit) return null; const e = edges.filter(e => e.door === d.bit + 1).map(e => ({ x: (e.box[0] + e.box[2]) / 2 + e.nx, z: (e.box[1] + e.box[3]) / 2 + e.nz, lx: (e.box[0] + e.box[2]) / 2, lz: (e.box[1] + e.box[3]) / 2, use: true, name })).filter(e => reach(s, e.x, e.z)).sort((a, b) => far(a.x, a.z, me.x, me.z) - far(b.x, b.z, me.x, me.z))[0]; return me.salvage >= d.price ? e : undefined }
    if (w.phase === 4 || w.boat === 3) return w.boat === 3 ? go(-32.2, 28.5, { lx: -33, lz: 28.5, use: true, name: 'boat' }) : null
    // The Diver's hose: everybody has been told, over the set, to go for it.
    const hose = s.cables[1], her = w.boss ? s.foes[w.boss - 1] : null; if (her && hose.on && hose.state === 0 && kind !== 'novice') { let best = null, d = 1e9; for (let k = 4; k < hose.count; k++) { const x = hose.node[k * 3], z = hose.node[k * 3 + 2], away = far(x, z, her.x, her.z), v = far(x, z, me.x, me.z) + (away < 5 ? 12 : 0); if (v < d && reach(s, x, z)) { d = v; best = go(x, z, { name: 'hose', cut: true }) } } if (best) return best }
    // The story, for the bot that follows it.
    if (who.story) { const th = k => s.things[k], b = w.quest_bits
      if (w.phase === 3) { const boss = w.boss ? s.foes[w.boss - 1] : null; return boss && w.quest_t >= 130 && far(boss.x, boss.z, 27, 3) < 9 ? go(30.5, 8.3, { use: true, name: 'bell' }) : null }
      if (w.spare[5] === 1) return go(0, -18.8, { name: 'turbines' })
      if (w.spare[5] === 2) return go(-15, 20.5, { name: 'winch' })
      if (me.carry) return go(21.6, .4, { lx: 22, lz: .5, use: true, name: 'lamp' })
      for (const k of [87, 80, 81, 82, 83]) if (th(k).on && calm && reach(s, th(k).x, th(k).z)) return go(th(k).x, th(k).z, { use: true, name: 'page' })
      if (b & 128 && !(b & 2048) && w.tide === 0) { if (!(b & 1 << 18)) return reach(s, -4.2, 30) ? go(-4.2, 30, { lx: -3.7, use: true, name: 'crane' }) : null; const sh = [[-28, 20.4], [-24, 19.2], [-20, 20.4]].findIndex((_, i) => !(b & 1 << 8 + i)); if (sh >= 0) { const [x, z] = [[-28.3, 20.6], [-24, 18.9], [-19.7, 20.6]][sh]; return go(x, z, { lx: [-28, -24, -20][sh], lz: [20.4, 19.2, 20.4][sh], use: true, name: 'shackle' }) } }
      if (calm && b & 2048) for (const k of [84, 85, 86]) if (th(k).on && reach(s, th(k).x, th(k).z)) return go(th(k).x, th(k).z, { use: true, name: 'prism' })
      if (b & 64 && !(b & 1 << 16) && w.phase === 0 && w.phase_t > 6 && reach(s, 20.75, -12.4)) return go(20.75, -12.4, { lz: -13, use: !(b & 1 << 15), key: !!(b & 1 << 15), name: 'key' })
      if ((b >> 11 & 15) === 15 && b & 1 << 16 && w.round >= 12 && w.phase === 0) return go(21.6, .4, { lx: 22, lz: .5, use: true, name: 'light' }) }
    if (!calm) return null
    const worth = a => !a.id ? 0 : a.id === 1 ? 1 : a.id > 4 && a.id < 11 ? 4 : a.id === 3 ? 2 : a.id === 2 ? 2.5 : 3, spare = worth(s.arms[0]) <= worth(s.arms[1]) ? 0 : 1
    if (w.spare[5] === 1) return go(0, -18.8, { name: 'turbines' })
    for (let k = 92; k < 96; k++) if (s.things[k].on && reach(s, s.things[k].x, s.things[k].z)) return go(s.things[k].x, s.things[k].z, { name: 'left' })
    for (let k = 70; k < 76; k++) if (s.things[k].on && reach(s, s.things[k].x, s.things[k].z) && w.phase === 0) return go(s.things[k].x, s.things[k].z, { use: true, name: 'part' })
    // Rounds first, when they run short.
    for (const a of s.arms) if (a.id > 1 && a.id < 5 && a.reserve < guns[a.id].reserve * .3) { const p = spots.find(p => p.kind === 20 && p.id === a.id), cost = a.refit ? 4500 : guns[a.id].price / 2; if (p && me.salvage >= cost && reach(s, p.at[0], p.at[1])) return go(p.at[0], p.at[1], { use: true, name: 'rounds' }) }
    // Machines as soon as there is a part for one.
    if (kind !== 'novice') for (let id = 5; id < 11; id++) if (me.parts & 1 << id - 5 && me.salvage >= 1500 && (own(4) || own(2)) && ![...s.arms].some(a => a.id > 4 && a.id < 11)) { const p = spots.find(p => p.kind === 21 && p.id === id); if (reach(s, p.at[0], p.at[1])) return go(p.at[0], p.at[1], { use: true, hold: spare, name: 'bench' }) }
    for (let i = 0; i < plan.length; i++) { const want = plan[i], drop = () => { plan.splice(i, 1); i-- }; if ((skip.get(want) ?? 0) > t) continue
      if (want === 'story' || want === 'pages') continue
      if (want[0] === 'D') { const d = doorway(want); if (d === null) { drop(); continue } if (d === undefined) { const p = doors.find(d => d.id === want).price; if (me.salvage < p) return null; continue } return d }
      if (want.startsWith('gun')) { const id = +want[3]; if (own(id)) { drop(); continue } const p = spots.find(p => p.kind === 20 && p.id === id); if (!reach(s, p.at[0], p.at[1])) continue; if (me.salvage < guns[id].price) return null; return go(p.at[0], p.at[1], { use: true, hold: spare, name: want }) }
      if (want === 'power') { if (w.power) { drop(); continue } const p = spotOf('power'); if (!reach(s, ...p.at)) continue; return go(...p.at, { use: true, name: want }) }
      if (want === 'tank') { const p = spotOf('tank'), k = [...s.arms].findIndex(a => a.id > 1 && !a.refit); if (k < 0) { drop(); continue } if (!w.power || w.tank < 1 || !reach(s, ...p.at)) continue; if (me.salvage < 4000) { if (me.salvage > 2600) return null; continue } return go(...p.at, { use: true, hold: k, name: want }) }
      const id = ['pig', 'holdfast', 'swallow', 'shark', 'anchor', 'star', 'rope'].indexOf(want) + 1, p = spotOf('ink ' + want); if ([...me.ink].includes(id)) { drop(); continue } if (!reach(s, ...p.at) || !me.ink.includes(0)) continue; const cost = s.inkPrice(id); if (me.salvage < cost) { if (want === 'pig') return null; continue } return go(...p.at, { use: true, name: want })
    }
    // Rich with nothing left to want: the net.
    if (me.salvage > 5200 && who.greed > .7 && !w.haul_at) { const p = spots.filter(p => p.kind === 25 && reach(s, ...p.at))[0]; if (p) return go(...p.at, { use: true, name: 'haul' }) }
    if (dice() < who.mend && w.phase === 0) { const p = spots.map((p, i) => ({ p, i })).filter(o => o.p.kind === 3 && reach(s, ...o.p.at) && s.boards(o.i) < 5).sort((a, b) => far(...a.p.at, me.x, me.z) - far(...b.p.at, me.x, me.z))[0]; if (p && far(...p.p.at, me.x, me.z) < 14) return go(...p.p.at, { use: true, name: 'mend' }) }
    return null
  }
  let mine = null, mineKey = ''; const reach = (s, x, z) => { const key = s.world.open + '|' + Math.round(s.world.water * 5) + '|' + cell(s.me.x, s.me.z); if (key !== mineKey) { mineKey = key; mine = field(gridOf(s.world.open, s.world.water), s.me.x, s.me.z) } for (const [a, b] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6], [.9, .9], [-.9, .9], [.9, -.9], [-.9, -.9]]) if (at(mine, x + a, z + b) < 1e5) return true; return false }
  function decide(s, dt) {
    const other = s.arms[1 - s.me.slot]; if (inHand !== s.me.slot) { inHand = s.me.slot; handled = 0 } handled += dt
    const { me, world: w } = s, open = w.open & ~w.shut, keys = new Set(), aim = [me.yaw, me.pitch], grid = gridOf(open, w.water), foes = s.foes.filter(f => f.on && f.state !== 8), near = foes.map(f => ({ f, d: far(f.x, f.z, me.x, me.z) })).sort((a, b) => a.d - b.d), press = near.filter(n => n.f.state !== 0 && n.d < 10), arm = s.arms[me.slot], g = guns[arm.id] ?? { mag: 1 }
    // Danger on the way: who will be close within a second or so.
    const speedy = press.filter(p => Math.hypot(p.f.vx, p.f.vz) > 3.6).length, safe = 3.4 + press.length * .3 + speedy * .35, danger = press.length > 0 && press[0].d < safe * (kind === 'novice' ? .6 : 1), calm = !press.length || (w.phase === 0) || press.length < 3 && press[0].d > 6
    if (far(me.x, me.z, px, pz) < .4) stuck += dt; else { stuck = 0; px = me.x; pz = me.z }
    let job = errand(s, calm); if (job && stuck > 5 && !job.key && job.name !== 'turbines' && job.name !== 'winch') { skip.set(plan.find(p => p === job.name) ?? job.name, t + 20); stuck = 0; job = null }
    // Where to be: the errand, or round the biggest loop that is open.
    const loop = ringOf.find(([need]) => (need.match(/D\d/g) ?? []).every(d => open & 1 << doors.find(o => o.id === d).bit))?.[1] ?? ringOf.at(-1)[1], stand = w.phase === 3 ? [[21.5, 7.6], [20, 2], [24, -2.4], [31.8, -2], [33, 4.5], [29.8, 9]] : w.phase === 4 ? [[-31, 28], [-26, 28], [-19, 28.5], [-19, 32], [-26, 32], [-31, 32]] : w.spare[5] === 1 && who !== people.novice ? [[0, -19], [6.6, -18.8], [6.6, -9], [0, -9.2], [-6.5, -9], [-6.5, -18.8]] : w.spare[5] === 2 ? [[-13, 20], [-19, 18.7], [-26, 19], [-30, 20.5], [-26, 22.2], [-18, 22]] : loop
    let goal = job; if (!goal || danger && !['hose', 'bell', 'winch', 'turbines'].includes(job.name) && press.length > 2) { lap = clamp(lap, 0, stand.length - 1); if (far(me.x, me.z, ...stand[lap]) < 2.4) lap = (lap + dir + stand.length) % stand.length; if (home !== stand) { home = stand; lap = stand.reduce((b, p, i) => far(...p, me.x, me.z) < far(...stand[b], me.x, me.z) ? i : b, 0) } goal = near.length || w.phase !== 0 ? { x: stand[lap][0], z: stand[lap][1], run: true } : null }
    if (press.length > 3 && t - turned > 9 && who.kite > .6) { const [gx, gz] = stand[lap], a = Math.atan2(gx - me.x, gz - me.z), ahead = press.filter(p => Math.abs(wrap(Math.atan2(p.f.x - me.x, p.f.z - me.z) - a)) < .8).length; if (ahead > press.length / 2) { dir = -dir; lap = (lap + dir * 2 + stand.length * 2) % stand.length; turned = t } }
    if (goal) { const key = `${goal.x.toFixed(1)},${goal.z.toFixed(1)}|${open}|${Math.round(w.water * 5)}`; if (key !== goalKey) { goalKey = key; dist = field(grid, goal.x, goal.z) } }
    // Which way: try sixteen, look ahead, stay out of arms' reach.
    const pace = me.carry ? 4 : me.sprint > .15 ? 6.2 : 4.5; let best = -1e9, way = null
    if (goal || danger) for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, dx = Math.sin(a), dz = Math.cos(a); let score = Math.cos(wrap(a - head)) * .5, ex = me.x, ez = me.z
      let shut = false; for (let k = 1; k <= 5; k++) { let x = me.x + dx * pace * k * .22 * who.look / 1.5, z = me.z + dz * pace * k * .22 * who.look / 1.5; const c = cell(x, z), h = cell((x + ex) / 2, (z + ez) / 2)
        // Into a wall is not away from them: it is standing still where the wall is, for as long as they need.
        if (shut || c < 0 || !grid[c] || k > 1 && !grid[h]) { if (!shut) score -= (6 - k) * 1.5; shut = true; x = ex; z = ez } ex = x; ez = z; for (const { f, d } of near) { if (d > 12 || f.state === 0 && f.act === 16) continue; const v = Math.hypot(f.vx, f.vz) + .6, gap = Math.max(0, far(f.x, f.z, x, z) - k * .2 * v * .6); score -= (gap < 1.1 ? 2.4 : gap < 2.2 ? .9 : gap < 3.6 ? .25 : 0) * (.4 + .6 * who.kite) } }
      if (goal && dist) { const now = Math.min(200, at(dist, me.x, me.z)), then = Math.min(200, at(dist, ex, ez)); score += clamp(now - then, -6, 6) * (goal.run ? .7 : danger ? .8 : 1.6) } if (score > best) { best = score; way = a } }
    if (way !== null) head = way; const there = goal && !goal.run && far(goal.x, goal.z, me.x, me.z) < .75; let move = there && (!danger || press.length < 3) ? [0, 0] : way === null ? [0, 0] : [Math.sin(head), Math.cos(head)]
    if (goal && !goal.run && !there && far(goal.x, goal.z, me.x, me.z) < 2 && sees(me.x, me.z, goal.x, goal.z, open)) { const l = far(goal.x, goal.z, me.x, me.z); move = [(goal.x - me.x) / l, (goal.z - me.z) / l] }
    // A little of the run is given to shooting: hold still for a clean shot when there is room.
    let target = null, worth = 1e9; for (const { f, d } of near) { if (f.state === 0 && (f.k < .55 || f.act === 16) || d > (span[arm.id] ?? (g.range || 30)) || !sees(me.x, me.z, f.x, f.z, open)) continue; const turn = Math.abs(wrap(Math.atan2(-(f.x - me.x), -(f.z - me.z)) - me.yaw)), v = d + turn * 2.6 + (f.at === mark ? -1.5 : 0) - (f.kind === 2 || f.kind === 6 ? 6 : 0) + (f.kind === 7 ? 4 : 0); if (v < worth) { worth = v; target = { f, d } } }
    if (target && target.f.at !== mark) { mark = target.f.at; since = t } if (t % .3 < dt) shake = [(dice() + dice() - 1) * who.shake * 2, (dice() + dice() - 1) * who.shake * 1.4]
    const saves = arm.id === 7 && arm.charge > .15 || arm.id === 9 && arm.mag > 0 || arm.id === 10 && arm.mag > 0 && press.length > 3, working = there && goal.use && me.use_kind && me.use_why === 0, flee = danger && press.length > 3 && press[0].d < 1.2 + who.kite * 2.2 && who.kite > .5 && !saves
    if (target && !(working && target.d > 5) && !(there && goal.key)) { const { f, d } = target, crawl = f.lost & 12, head_ = dice() < 0 || who.head > .5 || d < 5, [hx, hy, hz] = s.headOf(f), low = crawl || head_ ? 0 : .5, lead = d / 70, x = hx + f.vx * lead, z = hz + f.vz * lead
      if (!flee) { aim[0] = Math.atan2(-(x - me.x), -(z - me.z)) + shake[0]; aim[1] = Math.atan2(hy - low - me.y - me.eye, Math.hypot(x - me.x, z - me.z)) + shake[1] } else { aim[0] = Math.atan2(-move[0], -move[1]); aim[1] = 0 }
      const quick = t - since > who.see, wants = arm.id === 3 ? d < 8 : true; if (d < 2.1 && quick && me.gaff_cool <= 0 && f.kind !== 5 && (near[1]?.d ?? 9) > 1 && (kind === 'novice' || press.filter(p => p.d < 3).length < 3 || Math.hypot(me.vx, me.vz) < 1.5) && dice() < who.gaff * .7) keys.add('gaff'); else if (arm.id > 4 && arm.id < 11) { if (quick && !work(arm, s, press, d, keys, handled) && other.id && other.mag + other.reserve > 0 && t % .8 < .1) keys.add('swap') } else if (quick && !flee && wants && arm.mag) { if (d > 6 && who.head > .3 && !danger) keys.add('aim'); if (me.target >= (who.head > .5 && d > 3.5 && g.pellets < 2 && arm.id !== 4 ? 3 : 2) || me.target >= 2 && dice() < .05) keys.add('fire') } }
    else if (there) { aim[0] = Math.atan2(-(goal.lx - me.x + 1e-3), -(goal.lz - me.z)); aim[1] = -.1 } else if (move[0] || move[1]) { aim[0] = Math.atan2(-move[0], -move[1]); aim[1] = 0 } else { aim[0] = me.yaw + .5 * dt; aim[1] = 0 }
    const forward = -(move[0] * Math.sin(me.yaw)) - move[1] * Math.cos(me.yaw); if ((flee || danger && press[0].d < 3 || goal && !goal.run && !target && far(goal.x, goal.z, me.x, me.z) > 5) && forward > .5 && dice() < who.sprint) keys.add('sprint')
    if (there && goal.use && !(near[0]?.d < 1.6) && me.use_kind && (goal.hold === undefined || me.slot === goal.hold || !s.arms[goal.hold].id)) keys.add('use'); if (goal?.hold !== undefined && there && me.slot !== goal.hold && t % .7 < .1) keys.add('swap')
    if (goal?.cut && far(goal.x, goal.z, me.x, me.z) < 1.5 && me.gaff_cool <= 0) keys.add('gaff')
    if (who.slide && t - slid > 1.1 && press.filter(p => p.d < 2.3).length > 1 && Math.hypot(me.vx, me.vz) > 4.4 && dice() < who.slide) { keys.add('slide'); slid = t }
    if (who.slide && dice() < who.slide * .3 && press.some(p => p.f.state === 2 && p.f.k > .5 && p.d < 2) && Math.hypot(me.vx, me.vz) > 4.4) keys.add('slide')
    if (!(arm.id > 4 && arm.id < 11) && (arm.mag === 0 || arm.mag < g.mag * (danger ? 0 : .6) && (!target || target.d > 7)) && arm.reserve && me.act !== 2 && !(danger && other.id && other.mag > 0) && t % .5 < .12) keys.add('reload')
    if (!(goal?.hold !== undefined) && other.id && t % .8 < .1 && ((arm.mag === 0 && other.mag > 0 && danger) || arm.mag + arm.reserve === 0 && other.mag + other.reserve > 0 || arm.id === 1 && other.mag + other.reserve > 6 && arm.mag < 2 && who !== people.novice || handled > 3 && press.length > 2 && ({ 5: other.mag > 0, 6: true, 7: other.charge > .7, 8: other.mag > 1, 9: other.mag > 2, 10: other.mag > 0 })[other.id])) keys.add('swap')
    if (w.phase === 0 && !job && near.length === 0) { idle += dt; if (idle > 2 + who.rest * 4 && w.round > 0 && w.phase_t > 3) keys.add('tide') } else idle = 0
    // Down: nothing to do but shoot the nearest, and with something that shoots.
    if (me.down > 0) { const n = press[0]; for (const k of ['sprint', 'use', 'slide', 'gaff']) keys.delete(k); if (arm.id > 4 && arm.id < 11 || !arm.mag) { if (t % .8 < .1) keys.add(arm.mag || !arm.reserve ? 'swap' : 'reload') } else if (n) { const [hx, hy, hz] = s.headOf(n.f); aim[0] = Math.atan2(-(hx - me.x), -(hz - me.z)) + shake[0]; aim[1] = Math.atan2(hy - me.y - me.eye, Math.hypot(hx - me.x, hz - me.z)) + shake[1]; if (me.target >= 2) keys.add('fire') } move = [0, 0] }
    return { move, yaw: aim[0], pitch: aim[1], keys, turn: who.turn, job: goal?.name, key: there && goal.key }
  }
  return { get plan() { return plan }, think(s, dt) { t += dt; wait -= dt; if (!last || wait <= 0) { wait = .066; last = decide(s, .066) } else for (const k of ['fire', 'gaff', 'swap', 'reload', 'slide']) if ((guns[s.arms[s.me.slot].id]?.auto || s.arms[s.me.slot].id === 7) && k === 'fire') continue; else last.keys.delete(k)
    // The sign on the key: long, short, long, long, long.
    if (last.key) { const long = [1, 0, 1, 1, 1][s.world.spare[4]] ?? 1; tapT += dt; last.keys.delete('use'); if (tapT > .5) { if (tapT < .5 + (long ? .36 : .12)) last.keys.add('use'); else tapT = 0 } } return last } }
}
export function night(seed, kind, { most = 25, each, set } = {}) {
  let n = seed * 7919 + 13; const dice = () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const r = start(seed, set), { s } = r, bot = createBot(kind, dice), o = { seed, kind, rounds: {}, bought: [], paid: {}, by: {}, hits: 0, shots: 0, last: '', near: 0, fight: 0, back: 0, unseen: 0, steps: {}, spent: 0, downs: 0 }; const seen = new Map(); s.boards = i => { const k = spots.slice(0, i + 1).filter(p => p.kind === 3).length; return s.world.boards >> (k - 1) * 3 & 7 }
  s.headOf = r.head; s.inkPrice = id => r.deck.inks[id] * (id === 1 ? [1, 3, 6][Math.min(2, o.bought.filter(b => b.startsWith('ink 1@')).length)] : 1); let i = 0; const cap = most * 3600
  for (; i < cap && !s.world.over; i++) {
    if (s.world.spare[1]) r.ask(1, 0); const p = bot.think(s, 1 / 60), I = s.input, most_ = p.turn / 60; I.yaw += clamp(wrap(p.yaw - I.yaw), -most_, most_); I.pitch += clamp(p.pitch - I.pitch, -most_ * .6, most_ * .6); const c = Math.cos(I.yaw), sn = Math.sin(I.yaw), [x, z] = p.move, was = s.arms[s.me.slot].id
    const ev = r.tick([...p.keys], [x * c - z * sn, -x * sn - z * c]), time = i / 60; each?.(r, ev, i, p); if (s.world.phase === 1 || s.world.phase === 2) { o.fight++; if (s.foes.some(f => f.on && f.state !== 8 && f.state !== 0 && far(f.x, f.z, s.me.x, s.me.z) < 3)) o.near++ }
    for (const e of ev) {
      if (e.tag === 1 && !e.a) o.shots++; if (e.tag === 33) { const f = s.foes[e.who], turn = Math.abs(wrap(Math.atan2(-(e.x - s.me.x), -(e.z - s.me.z)) - s.me.yaw)); seen.set(e.who, { i, back: turn > .8 }) } if (e.tag === 50) { o.hits++; o.last = `round ${s.world.round}, ${[...s.foes].filter(f => f.on && f.state !== 8 && far(f.x, f.z, s.me.x, s.me.z) < 3).length} close`; const w = [...seen.values()].find(v => i - v.i < 70); if (w?.back) o.back++; if (!w && e.kind === 0) o.unseen++ }
      if (e.tag === 31) { const by = e.kind === 1 ? names[was] : ['', '', 'gaff', 'machine', 'sea', 'trap', 'blast', 'body'][e.kind]; o.by[by] = (o.by[by] ?? 0) + 1 } if (e.tag === 80) o.rounds[e.value] = Math.round(time); if (e.tag === 84) o.paid[e.kind] = (o.paid[e.kind] ?? 0) + e.value; if (e.tag === 51) o.downs++; if (e.tag === 98 && e.kind < 100) (o.deeds ??= []).push(e.kind); if (e.tag === 94 && e.kind > 10) o.steps[e.kind] ??= `${s.world.round}@${Math.round(time)}`
      if ([86, 87, 89, 90, 91, 92].includes(e.tag) && !(e.tag === 86 && [3].includes(e.kind))) o.bought.push(`${{ 86: { 20: 'gun', 60: 'left', 61: 'part', 40: 'net', 23: 'line', 24: 'tins', 26: 'trap' }[e.kind] ?? 'spot' + e.kind, 87: 'door', 89: 'ink', 90: 'haul', 91: 'built', 92: 'refit' }[e.tag]} ${e.tag === 86 ? e.value : e.kind}@${s.world.round}`)
    }
  }
  return Object.assign(o, { round: s.world.round, time: Math.round(i / 60), over: s.world.over, kills: s.me.kills, heads: s.me.heads, gaffs: s.me.gaffs, earned: s.me.earned, salvage: s.me.salvage, quest: s.world.quest, near: +(o.near / Math.max(1, o.fight)).toFixed(2), arms: [...s.arms].map(a => `${names[a.id] ?? '-'}${a.refit ? '+' : ''} ${a.mag}/${a.reserve}`).join(', '), ink: [...s.me.ink].filter(Boolean).join('') })
}
if (process.argv[1]?.endsWith('bot.mjs')) {
  const [, , kind = 'all', runs = 6, most = 25, from = 1] = process.argv, all = []; const mid = l => [...l].sort((a, b) => a - b)[l.length >> 1]
  for (const k of kind === 'all' ? ['novice', 'ordinary', 'skilled'] : kind.split(',')) {
    const list = []; for (let i = 0; i < +runs; i++) { const o = night(+from + i, k, { most: +most, set: { wind: +(process.env.WIND ?? 1) } }); list.push(o); all.push(o); if (process.env.EACH !== '0') console.log(`${k} ${o.seed}: round ${o.round} at ${Math.floor(o.time / 60)}:${String(o.time % 60).padStart(2, '0')} ${['alive', 'died', 'relieved', 'home', 'kept'][o.over]}; ${o.kills} kills ${o.heads} heads ${o.gaffs} gaff; hurt ${o.hits} (${o.back} from behind, ${o.unseen} unwarned), down ${o.downs}; near ${o.near}; earned ${o.earned} left ${o.salvage}; ink ${o.ink || '-'}; ${o.arms}; quest ${o.quest}${o.last ? '; last ' + o.last : ''}\n    ${o.bought.join(' ')}`) }
    const r = list.map(o => o.round), by = {}; for (const o of list) for (const [n, c] of Object.entries(o.by)) by[n] = (by[n] ?? 0) + c; const sum = Object.values(by).reduce((a, b) => a + b, 0), dead = list.filter(o => o.over === 1).length; console.log(`== ${k}: rounds ${r.sort((a, b) => a - b).join(' ')}, middle ${mid(r)}, minutes ${(mid(list.map(o => o.time)) / 60).toFixed(1)}, ${dead} of ${list.length} died; kills by ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${Math.round(c / sum * 100)}%`).join(', ')}; earned at the middle ${mid(list.map(o => o.earned))}`)
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(all))
}
