// Everything in the station that can be used: where its sign hangs, what the
// sign says, and how it stands just now. The signs in the world, the prompt, the
// map and the tests all read this one list, so none of them can leave one out or
// say something else. The rules (blood/watch/shop.blood) still decide; the tests
// stand at every one of these and compare.
import { edges, floorAt, floors, heightAt, map, shutters, spots } from './map.js'
import { guns } from './guns.js'
import { inks } from './ink.js'
import { machines, prices, traps } from './shop.js'
// How a thing can stand. Each is a shape and a colour on its lamp, never a colour alone:
// ready, a full round light. short, a ring: it costs more than you have. dark, a
// bolt: the generator is off. lacks, a diamond: something else comes first.
// open, a bar: it is working, or the way is free. done, a stroke: nothing more here.
export const looks = ['off', 'ready', 'short', 'dark', 'lacks', 'open', 'done']
export const OFF = 0, READY = 1, SHORT = 2, DARK = 3, LACKS = 4, OPEN = 5, DONE = 6
export const doorNames = ['', 'Boathouse', 'Generator Hall', 'Bunk steps', 'Pipe run', 'Lighthouse', 'Ice Cellar', 'Radio Terrace', 'Mole stairs', 'Sea gate']
// What is written where there is no price, by Me.use_why and what stands there.
const whyWord = { 5: 'NO BARE SKIN', 7: 'SLACK WATER', 8: 'AT EBB TIDE', 9: 'TOWER KEY', 10: 'BELL FIRST', 11: 'TAM FIRST', 12: 'ROUND 12', 13: 'WAIT FOR EDDA' }
// The nearest wall of the room to a point, and which way it faces.
export function wallAt(x, z) {
  const n = floorAt(x, z), c = edges.filter(e => e.floor === n && !e.door).map(e => { const px = Math.min(e.box[2], Math.max(e.box[0], x)), pz = Math.min(e.box[3], Math.max(e.box[1], z)); return { e, px, pz, d: Math.hypot(x - px, z - pz) } }).sort((a, b) => a.d - b.d)[0]
  return { x: c.px, z: c.pz, nx: c.e.nx, nz: c.e.nz, floor: floors[n], tall: c.e.top - heightAt(x, z) }
}
const list = [], HIGH = 2.2, powered = s => s.world.power > 0 && !(s.world.special === 1 && s.world.phase !== 0), bit = (s, n) => !!(s.world.quest_bits >>> n & 1), carried = (s, id) => s.arms[0].id === id ? s.arms[0] : s.arms[1].id === id ? s.arms[1] : null
const pay = (s, price, else_ = READY) => ({ look: s.me.salvage < price ? SHORT : else_, price }), lack = word => ({ look: LACKS, word })
// at: the spot in the rules. x, y, z: the middle of the sign, facing nx, nz. post: it needs a leg to stand on.
function add(o) { const w = wallAt(...o.at), base = heightAt(...o.at), low = w.tall < 2.5 && !o.free; list.push({ nx: w.nx, nz: w.nz, x: w.x + w.nx * (o.off ?? .1), z: w.z + w.nz * (o.off ?? .1), y: base + (o.up ?? HIGH), base, post: low, ...o }) }

// ---- ways ----
// Two leaves to a door, one at each end of its passage; each says where it leads.
const far = (e, f) => { const [x0, z0, x1, z1] = f.box, [a, b] = f.axis === 1 || !f.axis && x1 - x0 > z1 - z0 ? [[x0 - .3, (z0 + z1) / 2], [x1 + .3, (z0 + z1) / 2]] : [[(x0 + x1) / 2, z0 - .3], [(x0 + x1) / 2, z1 + .3]], m = [(e.box[0] + e.box[2]) / 2, (e.box[1] + e.box[3]) / 2], d = p => Math.hypot(p[0] - m[0], p[1] - m[1]); return floors[floorAt(...d(a) > d(b) ? a : b)] }
edges.forEach((e, i) => {
  const f = floors[e.floor]; if (!e.door || !f.door) return
  const x = (e.box[0] + e.box[2]) / 2, z = (e.box[1] + e.box[3]) / 2, to = far(e, f), id = e.door, base = e.base, wide = Math.max(e.box[2] - e.box[0], e.box[3] - e.box[1])
  list.push({ key: 'door' + i, sort: 'door', kind: 30, id, edge: i, wide, at: [x - e.nx * .9, z - e.nz * .9], nx: -e.nx, nz: -e.nz, x: x - e.nx * .27, y: base + 1.82, z: z - e.nz * .27, base, post: false, to: to.id, name: map.floors.find(o => o.id === to.id)?.name ?? doorNames[id], verb: 'Open', price: map.doors['D' + id],
    now: s => s.world.shut >>> id - 1 & 1 ? { look: LACKS, word: 'SHUT' } : s.world.open >>> id - 1 & 1 ? { look: OPEN, word: 'OPEN' } : pay(s, map.doors['D' + id]) })
  // The lever that drops the leaf again for a while, on both jambs, from outside the passage.
  for (const side of [-1, 1]) { const a = side * (wide / 2 + .07), px = x - e.nx * .13 - e.nz * a, pz = z - e.nz * .13 + e.nx * a; list.push({ key: `bulkhead${i}${side < 0 ? 'a' : 'b'}`, sort: 'bulkhead', kind: 31, id, edge: i, at: [x - e.nx * .5 - e.nz * side * wide / 2, z - e.nz * .5 + e.nx * side * wide / 2], nx: -e.nx, nz: -e.nz, x: px - e.nx * .02, y: base + 1.4, z: pz - e.nz * .02, base, post: false, name: 'Bulkhead', verb: 'Drop', price: prices.bulkhead,
    now: (s, known) => !(s.world.open >>> id - 1 & 1) ? { look: OFF } : s.world.shut >>> id - 1 & 1 ? { look: DONE, word: 'SHUT' } : !powered(s) ? { look: DARK, word: 'NO CURRENT' } : s.world.shut || known?.dropped ? { look: DONE, word: 'USED' } : s.world.phase === 0 ? lack('IN A FIGHT') : pay(s, prices.bulkhead) }) }
})
// ---- everything that hangs on a wall or stands on the floor ----
const spot = name => spots.find(s => s.name === name)
for (const s of spots) {
  const at = s.at, key = s.name, base = { key, kind: s.kind, id: s.id, at }
  if (s.kind === 20) add({ ...base, sort: 'gun', name: guns[s.id].name, verb: 'Buy', price: guns[s.id].price, now: q => { const a = carried(q, s.id); if (!a) return pay(q, guns[s.id].price); if (a.reserve >= guns[s.id].reserve) return { look: DONE, word: 'ROUNDS FULL' }; return { ...pay(q, a.refit ? 4500 : guns[s.id].price / 2), word: 'ROUNDS' } } })
  if (s.kind === 21) add({ ...base, sort: 'bench', ...key.endsWith('foghorn') && { x: 14, z: 28.25, nx: 0, nz: -1, off: 0 }, name: machines[s.id].name, verb: 'Build', price: prices.bench, now: (q, known) => carried(q, s.id) ? { look: DONE, word: 'IN HAND' } : known?.built >>> s.id - 5 & 1 ? { ...pay(q, 250), word: 'TAKE' } : q.me.parts >>> s.id - 5 & 1 ? pay(q, prices.bench) : lack(machines[s.id].part.toUpperCase()) })
  if (s.kind === 22) add({ ...base, sort: 'ink', name: inks[s.id - 1].name, verb: 'Ink', price: inks[s.id - 1].price, now: (q, known) => { if ([...q.me.ink].includes(s.id)) return { look: DONE, word: 'ON YOU' }; const room = bit(q, 11) ? 5 : 4; if ([...q.me.ink].filter(Boolean).length >= room) return lack(whyWord[5]); return pay(q, s.id === 1 ? inks[0].price * [1, 3, 6][Math.min(2, known?.lines ?? 0)] : inks[s.id - 1].price) } })
  if (s.kind === 23) add({ ...base, sort: 'belt', name: 'Rescue line', verb: 'Buy', price: prices.line, now: q => q.me.belts & 1 ? { look: DONE, word: 'ON YOUR BELT' } : pay(q, prices.line) })
  if (s.kind === 24) add({ ...base, sort: 'belt', name: 'Carbide tins', verb: 'Buy', price: prices.tins, now: q => q.me.tins >= 3 ? { look: DONE, word: 'BELT FULL' } : pay(q, prices.tins) })
  if (s.kind === 25) add({ ...base, sort: 'haul', name: 'Net winch', verb: 'Winch up', price: prices.haul, now: q => q.world.haul_at ? { look: OPEN, word: 'WINDING' } : pay(q, prices.haul) })
  if (s.kind === 26) { const o = { glass: [2.02, 8.5, 1, 0], crane: [.12, 30, 1, 0], stator: [0, -9.5, 0, 1], cradle: [-18.2, 4.4, 1, 0] }[key.split(' ')[1]]; add({ ...base, sort: 'trap', name: traps[s.id], verb: 'Start', price: prices.trap[s.id], ...o && { x: o[0], z: o[1], nx: o[2], nz: o[3], free: true, post: true, up: 2.02, both: key === 'trap stator' || key === 'trap cradle' }, now: q => q.world.trap[s.id] === 1 ? { look: OPEN, word: 'RUNNING' } : !powered(q) ? { look: DARK, word: 'NO CURRENT' } : q.world.trap[s.id] ? { look: DONE, word: 'SPENT' } : pay(q, prices.trap[s.id] / ([...q.me.ink].includes(7) ? 2 : 1)) }) }
  if (s.kind === 10) add({ ...base, sort: 'power', name: 'Turbines', verb: 'Start', price: 0, up: 2.98, off: .62, now: q => q.world.power ? { look: OPEN, word: 'RUNNING' } : q.world.spare[5] === 1 ? { look: OPEN, word: 'STAY CLOSE' } : { look: READY, word: 'START' } })
  if (s.kind === 12) add({ ...base, sort: 'tank', name: 'Plating tank', verb: 'Refit', price: prices.tank, off: .62, now: q => { const a = q.arms[q.me.slot]; return a.refit ? { look: DONE, word: 'REFITTED' } : !powered(q) ? { look: DARK, word: 'NO CURRENT' } : q.world.tank < 1 ? lack('STORM STRIKE') : pay(q, prices.tank) } })
  if (s.kind === 14) add({ ...base, sort: 'boat', name: 'Relief boat', verb: 'Call', price: 0, now: q => q.world.boat === 3 ? { look: READY, word: 'GET ABOARD' } : q.world.boat === 2 ? { look: OPEN, word: 'COMING' } : q.world.boat === 1 && q.world.round >= 10 ? q.world.phase === 0 ? { look: READY, word: 'FIRE THE FLARE' } : lack(whyWord[7]) : lack('ROUND 10') })
  if (s.kind === 3) { const n = shutters.indexOf(s); add({ ...base, id: spots.indexOf(s), sort: 'window', n, name: 'Shutter', verb: 'Mend', price: 0, up: 2.42, now: q => { const have = q.world.boards >>> n * 3 & 7; return have >= 5 ? { look: DONE, word: 'SOUND' } : { look: READY, word: `${5 - have} LOOSE` } } }) }
}
// ---- the story's own places ----
const story = (id, key, x, z, name, word, now, o = {}) => add({ key, sort: 'story', kind: 50, id, at: [x, z], name, verb: '', word, price: 0, now, ...o })
story(1, 'crane lever', -3.7, 30, 'Wreck crane', 'SWING IT', q => bit(q, 18) || bit(q, 11) ? { look: DONE, word: 'OVER THE WRECK' } : !bit(q, 7) ? lack('HER SLATE') : q.world.tide !== 0 ? lack(whyWord[8]) : !powered(q) ? { look: DARK, word: 'NO CURRENT' } : { look: READY, word: 'SWING IT' }, { x: -3.12, z: 30, nx: -1, nz: 0, free: true })
story(4, 'tower lamp', 22, .5, 'Tower lamp', '', q => { const set = [12, 13, 14].filter(n => bit(q, n)).length; return bit(q, 17) ? { look: OPEN, word: 'ALIGHT' } : set < 3 ? q.me.carry ? { look: READY, word: 'SET THE PRISM' } : lack(`${3 - set} PRISM${set === 2 ? '' : 'S'}`) : !bit(q, 11) ? lack(whyWord[10]) : !bit(q, 16) ? lack(whyWord[11]) : q.world.round < 12 ? lack(whyWord[12]) : q.world.phase === 3 ? { look: OPEN, word: 'ALIGHT' } : q.world.phase !== 0 ? lack(whyWord[7]) : { look: READY, word: 'LIGHT IT' } }, { x: 22.78, z: 1.0, nx: -1, nz: 0, free: true, up: 2.05 })
story(5, 'hut door', 20.75, -13, 'Wireless hut', '', q => bit(q, 16) ? { look: DONE, word: 'SIGNED OFF' } : !bit(q, 6) ? lack(whyWord[9]) : q.world.phase !== 0 ? lack(whyWord[7]) : { look: READY, word: bit(q, 15) ? 'TAP HIS SIGN' : 'UNLOCK' }, { x: 19.5, z: -13.38, nx: 0, nz: 1, free: true, up: 1.75 })
story(8, 'bell', 30.5, 8.3, 'Merrow bell', '', q => !bit(q, 11) ? { look: OFF } : bit(q, 17) ? { look: DONE, word: 'RUNG' } : q.world.phase !== 3 ? lack('LAMP FIRST') : q.world.boss && Math.hypot(q.foes[q.world.boss - 1].x - 27, q.foes[q.world.boss - 1].z - 3) < 9 ? { look: READY, word: 'RING IT' } : lack(whyWord[13]), { x: 30.5, z: 8.76, nx: 0, nz: -1, free: true, up: 1.55 })
;[[-28, 20.4], [-24, 19.2], [-20, 20.4]].forEach(([x, z], k) => story(2, 'shackle' + k, x, z, 'Shackle', '', q => !bit(q, 18) || bit(q, 11) ? { look: OFF } : bit(q, 8 + k) ? { look: DONE, word: 'BROKEN' } : { look: READY, word: 'BREAK IT' }, { x, z: z - .1, nx: 0, nz: 1, free: true, post: true, up: 1.7 }))
export const uses = list
// What the signs must remember that the rules keep to themselves: machines built
// once, and how many lives have been sold. Watch it every frame.
export function createKnown() {
  const k = { built: 0, lines: 0, dropped: false }; let lives = 0, clock = 0
  return Object.assign(k, { watch(s) { if (s.world.clock < clock) k.built = k.lines = lives = 0; if (s.world.phase === 0) k.dropped = false; else if (s.world.shut) k.dropped = true; clock = s.world.clock; for (const a of s.arms) if (a.id > 4 && a.id < 11) k.built |= 1 << a.id - 5; if (s.me.lifelines > lives) k.lines++; lives = s.me.lifelines } })
}
// Where the thing in reach is, for the prompt to hang by: its sign, or the thing itself on the ground.
export function placeOf(state) {
  const m = state.me, kind = m.use_kind, id = m.use_id, u = useOf(state); if (!kind) return null
  if (u) return u.sort === 'door' ? { u, x: u.x, y: u.base + 1.3, z: u.z } : { u, x: u.x, y: u.kind === 3 || u.sort === 'bulkhead' ? u.y - .3 : u.base + 1.02, z: u.z }
  const at = (from, to, want) => { let best = null, near = 9; for (let i = from; i < to; i++) { const t = state.things[i], d = Math.hypot(t.x - m.x, t.z - m.z); if (t.on && want(t, i) && d < near) { near = d; best = { x: t.x, y: t.y + .35, z: t.z } } } return best }
  if (kind === 40) return at(88, 90, (t, i) => (i === 88 ? state.world.haul_a : state.world.haul_b) === id); if (id === 3) return at(84, 87, t => t.kind === 14); if (id === 11) return at(80, 84, t => t.kind === 13); if (id === 12) return at(87, 88, t => t.kind === 13); if (id === 13) return at(70, 76, t => t.kind === 13); return null
}
// The sign for what the rules say is in reach, if it has one of its own.
export function useOf(state) {
  const m = state.me, near = (l) => l.map(u => ({ u, d: Math.hypot(u.at[0] - m.x, u.at[1] - m.z) })).sort((a, b) => a.d - b.d)[0]?.u
  if (!m.use_kind) return null; if (m.use_kind === 50) return near(list.filter(u => u.kind === 50 && (u.id === m.use_id || u.id === 4 && m.use_id === 7 || u.id === 5 && m.use_id === 6))) ?? (m.use_id > 8 && m.use_id < 11 ? near(list.filter(u => u.kind === 14)) : null)
  if (m.use_kind === 12 || m.use_kind === 10) return near(list.filter(u => u.kind === m.use_kind)); return near(list.filter(u => u.kind === m.use_kind && u.id === m.use_id))
}
// What a new player should want first: a gun, then the way to the generator. Only
// until he has both. The sign calls, and the ground before it, once he can pay.
export function firstWant(state) {
  const has = state.arms[0].id > 1 || state.arms[1].id > 1, open = state.world.open, door = list.find(u => u.kind === 30 && u.id === 2 && u.nz > 0), gun = list.find(u => u.key === 'gun rifle')
  return has && open || state.world.round > 4 ? null : has || !open && state.me.salvage >= door.price + 150 ? door : gun
}
export function beckonOf(state, stands) { const u = firstWant(state), w = state.world; return u && !w.over && !(w.phase === 1 && w.alive > 2) && stands.get(u.key)?.look === READY ? u : null }
