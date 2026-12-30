// Everything in the station that can be used: where its sign hangs, what the
// sign says, and how it stands just now. The signs in the world, the prompt, the
// map and the tests all read this one list, so none of them can leave one out or
// say something else. The rules (blood/watch/shop.blood) still decide; the tests
// stand at every one of these and compare.
import { posts } from './runs.js'
import { edges, floorAt, floors, heightAt, map, shutters, spots } from './map.js'
import { acceptsMod, guns, modernNight, replacement, modStation, reserveCapacity } from './guns.js'
import { inks } from './ink.js'
import { machines, mods, prices, traps } from './shop.js'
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
  const n = floorAt(x, z)
  let best = Infinity, wall
  for (const e of edges) {
    if (e.floor !== n || e.door) continue
    const px = Math.min(e.box[2], Math.max(e.box[0], x))
    const pz = Math.min(e.box[3], Math.max(e.box[1], z))
    const distance = (x - px) ** 2 + (z - pz) ** 2
    if (distance >= best) continue
    best = distance
    wall = { x: px, z: pz, nx: e.nx, nz: e.nz, floor: floors[n], tall: e.top - heightAt(x, z) }
  }
  return wall
}
const list = [], HIGH = 2.2
const powered = s => s.world.power > 0 && !(s.world.special === 1 && s.world.phase !== 0)
const bit = (s, n) => !!(s.world.quest_bits >>> n & 1)
const carried = (s, id) => s.arms[0].id === id ? s.arms[0] : s.arms[1].id === id ? s.arms[1] : null
const pay = (s, price) => s.me.salvage < price ? { look: SHORT, short: price - s.me.salvage, price } : { look: READY, price }
const lack = word => ({ look: LACKS, word })
const busy = (word, time) => ({ look: OPEN, word, time: Math.max(1, Math.ceil(time)) })
// at: the spot in the rules. x, y, z: the middle of the sign, facing nx, nz. post: it needs a leg to stand on.
function add(o) { const w = wallAt(...o.at), base = heightAt(...o.at), low = w.tall < 2.5 && !o.free; list.push({ nx: w.nx, nz: w.nz, x: w.x + w.nx * (o.off ?? .1), z: w.z + w.nz * (o.off ?? .1), y: base + (o.up ?? HIGH), base, post: low, ...o }) }

// ---- ways ----
// Two leaves to a door, one at each end of its passage; each says where it leads.
function far(e, passage) {
  const [x0, z0, x1, z1] = passage.box
  // The ramp's edge normal points down its length to the opposite room.
  const x = e.nx > 0 ? x1 + .3 : e.nx < 0 ? x0 - .3 : (x0 + x1) / 2
  const z = e.nz > 0 ? z1 + .3 : e.nz < 0 ? z0 - .3 : (z0 + z1) / 2
  return floors[floorAt(x, z)]
}
edges.forEach((e, i) => {
  const f = floors[e.floor]; if (!e.door || !f.door) return
  const x = (e.box[0] + e.box[2]) / 2, z = (e.box[1] + e.box[3]) / 2, to = far(e, f), id = e.door, base = e.base, wide = Math.max(e.box[2] - e.box[0], e.box[3] - e.box[1])
  // The two signs inside the Ice Cellar hang below the icicles on short
  // straps. Keep the underside above head height, even at the low vault.
  const at = [x - e.nx * .9, z - e.nz * .9], low = floors[floorAt(...at)].id === 'cellar'
  list.push({ key: 'door' + i, sort: 'door', kind: 30, id, edge: i, wide, low, at, nx: -e.nx, nz: -e.nz, x: x - e.nx * .24, y: base + (low ? 2.44 : 2.74), z: z - e.nz * .24, base, post: false, to: to.id, name: map.floors.find(o => o.id === to.id)?.name ?? doorNames[id], verb: 'Open', price: map.doors['D' + id],
    now: s => s.world.shut >>> id - 1 & 1 ? busy('SHUT', s.world.shut_t) : s.world.open >>> id - 1 & 1 ? { look: DONE, word: 'OPEN' } : pay(s, map.doors['D' + id]) })
})
// ---- everything that hangs on a wall or stands on the floor ----
function gunOffer(id) {
  const gun = guns[id]
  return { id, name: gun.name, price: gun.price,
    now(q) {
      const a = carried(q, id)
      if (!a) return pay(q, gun.price)
      if (a.reserve >= reserveCapacity(a)) return { look: DONE, word: 'ROUNDS FULL' }
      return { ...pay(q, a.refit ? 4500 : gun.price / 2), word: 'ROUNDS' }
    }
  }
}
for (const s of spots) {
  const at = s.at, key = s.name, base = { key, kind: s.kind, id: s.id, at }
  if (s.kind === 20) add({ ...base, sort: 'gun', up: 2.25, off: .17, verb: 'Buy', ...gunOffer(s.id) })
  if (s.kind === 28) {
    const station = s.id
    add({ ...base, sort: 'mod', up: 2.25, off: .17, name: mods[station].name, verb: 'Fit', price: prices.mod[station],
      category: station === 1 ? 'Handling' : 'Firepower',
      now(q) {
        const arm = q.arms[q.me.slot], m = q.me
        const mod = m.use_kind === 28 && modStation(m.use_id) === station ? m.use_id : m.spare[station - 1] || station
        if (arm.mods & mod) return { mod, look: DONE, word: 'FITTED' }
        if (!acceptsMod(arm.id, mod)) return { mod, look: LACKS, word: 'SWITCH GUNS' }
        return { mod, ...pay(q, prices.mod[mod]) }
      }
    })
  }
  if (s.kind === 21) {
    const machine = machines[s.id], mask = 1 << (s.id - 5)
    add({ ...base, sort: 'bench', ...key.endsWith('foghorn') && { x: 14, z: 28.25, nx: 0, nz: -1, off: 0, post: true },
      name: machine.name, verb: 'Build', price: prices.bench,
      now(q, known) {
        if (carried(q, s.id)) return { look: DONE, word: 'IN HAND' }
        if (known?.built & mask) return { ...pay(q, 250), word: 'TAKE' }
        return q.me.parts & mask ? pay(q, prices.bench) : lack(machine.part.toUpperCase())
      }
    })
  }
  if (s.kind === 22) {
    const ink = inks[s.id - 1]
    add({ ...base, sort: 'ink', up: 2.23, off: .18, name: ink.name, verb: 'Ink', price: ink.price,
      now(q, known) {
        let count = 0
        for (const mark of q.me.ink) {
          if (mark === s.id) return { look: DONE, word: 'ON YOU' }
          if (mark) count++
        }
        if (count >= (bit(q, 11) ? 5 : 4)) return lack(whyWord[5])
        const factor = s.id === 1 ? [1, 3, 6][Math.min(2, known?.lines ?? 0)] : 1
        return pay(q, ink.price * factor)
      }
    })
  }
  if (s.kind === 23) add({ ...base, sort: 'belt', name: 'Rescue line', verb: 'Buy', price: prices.line, now: q => q.me.belts & 1 ? { look: DONE, word: 'ON YOUR BELT' } : pay(q, prices.line) })
  if (s.kind === 24) add({ ...base, sort: 'belt', name: 'Carbide tins', verb: 'Buy', price: prices.tins, now: q => q.me.tins >= 3 ? { look: DONE, word: 'BELT FULL' } : pay(q, prices.tins) })
  if (s.kind === 25) add({ ...base, sort: 'haul', name: 'Net winch', verb: 'Winch up', price: prices.haul, now: q => q.world.haul_at ? q.world.haul_a || q.world.haul_b ? { look: OPEN, word: 'PICK ONE' } : busy('WINDING', q.world.haul_t) : pay(q, prices.haul) })
  if (s.kind === 26) { const o = { glass: [2.02, 8.5, 1, 0], crane: [.12, 30, 1, 0], stator: [0, -9.5, 0, 1], cradle: [-18.2, 4.4, 1, 0] }[key.split(' ')[1]]; add({ ...base, sort: 'trap', up: 1.98, name: traps[s.id], verb: 'Start', price: prices.trap[s.id], ...o && { x: o[0], z: o[1], nx: o[2], nz: o[3], free: true, post: true }, now: q => !powered(q) ? { look: DARK, word: 'NO CURRENT' } : q.world.trap[s.id] ? busy(q.world.trap[s.id] === 1 ? 'RUNNING' : 'COOLING', q.world.trap_t[s.id]) : pay(q, prices.trap[s.id] / (q.me.ink.includes(7) ? 2 : 1)) }) }
  if (s.kind === 10) add({ ...base, sort: 'power', name: 'Turbines', verb: 'Start', price: 0, up: 2.75, x: -.89, off: .54, now: q => q.world.power ? { look: DONE, word: 'RUNNING' } : q.world.spare[5] === 1 ? busy('STAY CLOSE', 12 * (1 - q.world.quest_t)) : { look: READY, word: 'START' } })
  if (s.kind === 12) add({ ...base, sort: 'tank', name: 'Plating tank', verb: 'Refit', price: prices.tank, off: .62, now: q => { const a = q.arms[q.me.slot]; return a.refit ? { look: DONE, word: 'REFITTED' } : !powered(q) ? { look: DARK, word: 'NO CURRENT' } : q.world.tank < 1 ? lack('STORM STRIKE') : pay(q, prices.tank) } })
  if (s.kind === 14) add({ ...base, sort: 'boat', name: 'Relief boat', verb: 'Call', price: 0, now: q => q.world.boat === 3 ? { look: READY, word: 'GET ABOARD' } : q.world.boat === 2 ? busy('COMING', q.world.boat_t) : q.world.boat === 1 && q.world.round >= 10 ? q.world.phase === 0 ? { look: READY, word: 'FIRE THE FLARE' } : lack(whyWord[7]) : lack('ROUND 10') })
  if (s.kind === 3) { const n = shutters.indexOf(s); add({ ...base, id: spots.indexOf(s), sort: 'window', n, name: 'Shutter', verb: 'Mend', price: 0, up: 2.42, now: q => { const have = q.world.boards >>> n * 3 & 7; return have >= 5 ? { look: DONE, word: 'SOUND' } : { look: READY, word: `${5 - have} LOOSE` } } }) }
}
// ---- the story's own places ----
const story = (id, key, x, z, name, word, now, o = {}) => add({ key, sort: 'story', kind: 50, id, at: [x, z], name, verb: '', word, price: 0, now, ...o })
story(1, 'crane lever', -3.7, 30, 'Wreck crane', 'SWING IT', q => bit(q, 18) || bit(q, 11) ? { look: DONE, word: 'OVER THE WRECK' } : !bit(q, 7) ? lack('HER SLATE') : q.world.tide !== 0 ? lack(whyWord[8]) : !powered(q) ? { look: DARK, word: 'NO CURRENT' } : { look: READY, word: 'SWING IT' }, { x: -3.12, z: 30, nx: -1, nz: 0, free: true })
story(4, 'tower lamp', 22, .5, 'Tower lamp', '', q => { const set = [12, 13, 14].filter(n => bit(q, n)).length; return bit(q, 17) ? { look: OPEN, word: 'ALIGHT' } : set < 3 ? q.me.carry ? { look: READY, word: 'SET THE PRISM' } : lack(`${3 - set} PRISM${set === 2 ? '' : 'S'}`) : !bit(q, 11) ? lack(whyWord[10]) : !bit(q, 16) ? lack(whyWord[11]) : q.world.round < 12 ? lack(whyWord[12]) : q.world.phase === 3 ? { look: OPEN, word: 'ALIGHT' } : q.world.phase !== 0 ? lack(whyWord[7]) : { look: READY, word: 'LIGHT IT' } }, { x: 23, z: .9, nx: -1, nz: 0, free: true, post: true, up: 1.75 })
story(5, 'hut door', 20.75, -13, 'Wireless hut', '', q => bit(q, 16) ? { look: DONE, word: 'SIGNED OFF' } : !bit(q, 6) ? lack(whyWord[9]) : q.world.phase !== 0 ? lack(whyWord[7]) : { look: READY, word: bit(q, 15) ? 'TAP HIS SIGN' : 'UNLOCK' }, { x: 20.73, z: -13.4, nx: 0, nz: 1, free: true, up: 1.64, sort: 'radio' })
story(8, 'bell', 30.5, 8.3, 'Merrow bell', '', q => !bit(q, 11) ? { look: OFF } : bit(q, 17) ? { look: DONE, word: 'RUNG' } : q.world.phase !== 3 ? lack('LAMP FIRST') : q.world.boss && q.foes[q.world.boss - 1].state && Math.hypot(q.foes[q.world.boss - 1].x - 27, q.foes[q.world.boss - 1].z - 3) < 9 ? { look: READY, word: 'RING IT' } : lack(whyWord[13]), { x: 30.5, z: 8.76, nx: 0, nz: -1, free: true, up: 1.55 })
;[[-28, 20.4], [-24, 19.2], [-20, 20.4]].forEach(([x, z], k) => story(2, 'shackle' + k, x, z, 'Shackle', '', q => !bit(q, 18) || bit(q, 11) || q.world.spare[5] === 2 ? { look: OFF } : bit(q, 8 + k) ? { look: DONE, word: 'BROKEN' } : { look: READY, word: 'BREAK IT' }, { x, z: z - .1, nx: 0, nz: 1, free: true, post: true, up: 1.7 }))
export const uses = list
// Keep both decks immutable so studio playtests, dailies and ordinary
// nights can alternate without rewriting any of the island's signs.
export const alternatives = new Map(uses.filter(u => u.kind === 20 && replacement[u.id])
  .map(u => [u, { ...u, ...gunOffer(replacement[u.id]) }]))
const modernUses = uses.map(u => alternatives.get(u) ?? u)
export const usesFor = world => modernNight(world) ? modernUses : uses
// What the signs must remember that the rules keep to themselves: machines built
// once, and how many lives have been sold. Watch it every frame.
export function createKnown() {
  let lives = 0, clock = 0, round = 0
  return {
    built: 0, lines: 0, dropped: false,
    watch(s) {
      if (s.world.clock < clock) this.built = this.lines = lives = 0
      if (round !== s.world.round || clock > s.world.clock) this.dropped = false
      round = s.world.round
      clock = s.world.clock
      if (s.world.shut) this.dropped = true
      for (const a of s.arms) if (a.id > 4 && a.id < 11) this.built |= 1 << (a.id - 5)
      if (s.me.lifelines > lives) this.lines++
      lives = s.me.lifelines
    }
  }
}
// The face on the player's side of the passage. A working bulkhead also
// has two small controls, on the jambs, where watch tests the player's reach.
export const ways = uses.filter(u => u.kind === 30)
export function jamb(u, side) {
  const d = side * (u.wide / 2 - .11)
  return { x: u.x + u.nz * d, y: u.base + 1.15, z: u.z - u.nx * d, nx: u.nx, nz: u.nz }
}
export function leverState(state, u, known) {
  const w = state.world
  if (!(w.open >>> u.id - 1 & 1) || w.phase === 0 || w.shut || known?.dropped) return { look: OFF }
  return powered(state) ? pay(state, prices.bulkhead) : { look: DARK, word: 'NO CURRENT' }
}
// Loot and quest objects have models and a light in tale.js. Resolve the
// exact one chosen by the watch so its prompt stays attached in both views.
const loose = { 3: [84, 86], 11: [80, 83], 12: [87, 87], 13: [70, 75] }
function pickup(s, slots) {
  const m = s.me
  let near, best = Infinity
  for (let i = slots[0]; i <= slots[1]; i++) {
    const t = s.things[i]
    if (!t.on || t.link > 0 || t.kind !== (m.use_id === 3 && m.use_kind === 50 ? 14 : 13)) continue
    if (m.use_kind === 40 && (i === 88 ? s.world.haul_a : s.world.haul_b) !== m.use_id) continue
    const dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz)
    if (d >= best || d > .75 && -dx * Math.sin(m.yaw) - dz * Math.cos(m.yaw) < d * .25) continue
    best = d
    near = { x: t.x, y: t.y + .3, z: t.z, slot: i, name: machines[i - 65]?.part }
  }
  return near
}
export function useOf(s) {
  const m = s.me, id = m.use_id
  if (!m.use_kind) return null
  if (m.use_kind === 40) return pickup(s, [88, 89])
  if (m.use_kind === 50 && (id===14 || id===15)) {
    const p=posts[id-13]
    return { kind:50,id,name:p.name,sort:'pickup',price:0,verb:'Take',x:p.x,y:heightAt(p.x,p.z)+.55,z:p.z }
  }
  if (m.use_kind === 50 && loose[id]) return pickup(s, loose[id])
  const kind = m.use_kind === 31 ? 30 : m.use_kind === 50 && (id === 9 || id === 10) ? 14 : m.use_kind
  const match = kind === 28 ? modStation(id) : kind === 50 && id === 7 ? 4 : kind === 50 && id === 6 ? 5 : id
  let near, best = Infinity
  for (const u of usesFor(s.world)) {
    if (u.kind !== kind || kind !== 12 && kind !== 14 && match !== u.id) continue
    const dx = u.at[0] - m.x, dz = u.at[1] - m.z, d = dx * dx + dz * dz
    if (d < best) { best = d; near = u }
  }
  if (near && m.use_kind === 31) {
    const side = (m.x - near.x) * near.nz - (m.z - near.z) * near.nx
    return jamb(near, Math.sign(side) || 1)
  }
  return near
}

export function signLine(info) {
  if (info.short) return info.short + ' SHORT'
  if (info.time) return info.word + ' ' + info.time + 'S'
  if (info.price) return (info.word ? info.word + ' ' : '') + info.price
  return info.word ?? ''
}

// The same linework is stamped into the enamel, the near prompt and the
// station details. Paths use a 24 × 24 grid, a round 1.8 stroke and no fill.
const icons = {
  door: 'M3 21V4h12v4m0 8v5H3M8 12h13m-4-4 4 4-4 4',
  gun: 'M4 20V9l1-3 2-3 2 3 1 3v11H4m0-10h6m-6 7h6m4 3V9l1-3 2-3 2 3 1 3v11h-6m0-10h6m-6 7h6',
  mod: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4h4v4H7zm6 6h4v4h-4zm-4 6h4v4H9z',
  bench: 'M14 4a5 5 0 0 0-6 6L3 15a3.5 3.5 0 1 0 5 5l5-5a6 6 0 0 0 7-7l-4 4-4-4 4-4zM6 17v.2',
  trap: 'M12 2 1.8 20h20.4L12 2zm0 7v5m0 3v.2',
  ink: 'm3 21 4-12 10-5 3 3-5 10L3 21zm0 0 7-7m.2-2A1.5 1.5 0 1 0 13 13a1.5 1.5 0 0 0-2.8-1M16 3l5 5',
  haul: 'M12 7a2.5 2.5 0 1 0-.1 0M12 7v14M7 10h10M3 14c0 4 4 7 9 7s9-3 9-7m-20 3 2-3 3 2m12 0 3-2 2 3',
  boat: 'M6 10V6h12v4m-6-4V3m-7 14-2-5 9-3 9 3-2 5m-7-8v7m-10 4 3-1 3 1 4-1 4 1 3-1 3 1',
  belt: 'M9 7V4h6v3m-12 0h18v13H3zm0 4h7m4 0h7m-11-1h4v4h-4z',
  window: 'M4 21V3h16v18M3 9l18-3m0 8L3 12m0 7 18-2',
  tank: 'M12 2 4 5v6c0 5 4 8 8 11 4-3 8-6 8-11V5zM8 12l3 3 5-6',
  story: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  power: 'M13 2 4 14h7l-1 8 10-13h-8z',
  lever: 'M3 5h18v14H3zm3 4h12m-12 3h12m-12 3h12',
  pickup: 'M3 11v9h18v-9m-18 1h6l1 2h4l1-2h6M12 2v8m-4-4 4 4 4-4',
  page: 'M5 3h10l4 4v14H5zm9 0v5h5M9 12h6m-6 4h4',
  key: 'M13 11a5.5 5.5 0 1 1 4 1l-9 9H3v-5h3v-3h4zM17 7v.2',
  prism: 'M12 2 3 10l9 12 9-12zM3 10h18M12 2l-3 8 3 12 3-12-3-8',
  radio: 'M12 12a1.5 1.5 0 1 0-.1 0M9 21l3-9 3 9m-8-6a6 6 0 0 1 0-9m10 0a6 6 0 0 1 0 9M4 18a10 10 0 0 1 0-15m16 0a10 10 0 0 1 0 15'
}
export function iconPath(sort) { return icons[sort] ?? icons.pickup }

// Resolve a displayable offer without changing the sign shared by the world.
// In particular a station id names the rack, while use_id names its selection.
export function useFor(state) {
  const u = useOf(state)
  if (!u) return null
  const { use_kind: kind, use_id: id } = state.me
  if (kind === 28) return { ...u, name: mods[id].name, price: prices.mod[id] }
  if (kind === 31) return { ...u, kind, id, sort: 'lever', name: 'Bulkhead', verb: 'Drop', price: prices.bulkhead }
  if (kind === 40 || u.slot !== undefined) {
    const name = kind === 40 ? id === 20 ? 'Everything loaded' : id === 21 ? 'Carbide tins' : guns[id]?.name
      : { 3: 'Prism', 11: 'Page', 12: 'Tower key' }[id] ?? u.name
    const sort = kind === 40 ? 'pickup' : { 3: 'prism', 11: 'page', 12: 'key', 13: 'bench' }[id]
    return { ...u, kind, id, name, sort, verb: 'Take', price: 0 }
  }
  return u
}
