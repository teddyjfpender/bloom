// The necropolis floor plan, checked in every shape the fight can leave it in.
import test from 'node:test'
import assert from 'node:assert/strict'
import { maps } from '../../afterglow/maps.js'
import { against, clear, createArena, createWays, layout, lying, outside, sweep, thrown, toBox, tune } from '../arena.js'
import { createSolids } from '../solids.js'
import { readFileSync } from 'node:fs'
const map = maps.necropolis, [half, near, far] = map.hall, disc = 1.1, skin = .85 // the masonry stands this far outside the hall line
const props = kind => map.props.filter(p => p.kind === kind)
const toStone = (x, z, [sx, sz]) => Math.hypot(x - sx, z - sz) - disc
const reach = (l, x, z) => Math.min(...l.stones.map(s => toStone(x, z, s)), ...l.walls.map(w => toBox(x, z, w)))
const rim = ([x, z, w, d, yaw]) => { const c = Math.cos(yaw), s = Math.sin(yaw), out = []; for (let i = 0; i <= 40; i++) for (const [u, v] of [[w, d * (i / 20 - 1)], [-w, d * (i / 20 - 1)], [w * (i / 20 - 1), d], [w * (i / 20 - 1), -d]]) out.push([x + c * u + s * v, z - s * u + c * v]); return out }
// Every way the pillars, the keystone and the screens can end up. A broken
// pillar only opens the floor further, so standing covers it.
const shapes = []; { const p = props('pillar'); for (let n = 0; n < 2 ** p.length; n++) for (const late of [0, 1, 2]) { const m = new Map(p.map((q, i) => [q.id, n >> i & 1 ? 'fallen' : 'standing'])); if (late) m.set('keystone', 'fallen'); if (late > 1) m.set('screens', 'broken'); shapes.push(m) } }
const say = m => [...m].filter(([, v]) => v !== 'standing').map(x => x.join(' ')).join(', ') || 'as built'
function pairs({ stones, walls }) {
  const all = [...stones.map(s => ({ s, name: `stone ${s.slice(0, 2)}` })), ...walls.map(w => ({ w, name: `wall ${w.slice(0, 2).map(v => +v.toFixed(1))}`, edge: rim(w) }))], out = []
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) out.push([a.name, b.name, a.s && b.s ? toStone(a.s[0], a.s[1], b.s) - disc : a.s ? toBox(a.s[0], a.s[1], b.w) - disc : b.s ? toBox(b.s[0], b.s[1], a.w) - disc : Math.min(...a.edge.map(([x, z]) => toBox(x, z, b.w)), ...b.edge.map(([x, z]) => toBox(x, z, a.w)))])
    const pts = a.s ? [[a.s[0] - disc, a.s[1]], [a.s[0] + disc, a.s[1]], [a.s[0], a.s[1] - disc], [a.s[0], a.s[1] + disc]] : a.edge, side = f => Math.min(...pts.map(f)) + skin
    out.push([a.name, 'west wall', side(([x]) => x + half)], [a.name, 'east wall', side(([x]) => half - x)], [a.name, 'north wall', side(([, z]) => z - near)], [a.name, 'south wall', side(([, z]) => far - z)]) })
  return out
}
// The outer masonry stands 15 cm nearer than it first did, and the stones by the
// bell-house and the east wall share what is left. Nobody's path is narrower.
test('every gap is shut or about 3 m wide, however the stone has fallen', () => {
  const bad = new Map(); for (const m of shapes) for (const [a, b, gap] of pairs(layout(map, m))) if (gap > .5 && gap < (/^(west|east|north|south) wall/.test(b) ? 2.9 : 2.94)) bad.set(`${a} to ${b}: ${gap.toFixed(2)} m`, say(m))
  assert.deepEqual([...bad], [])
})
test('the widest body can walk everywhere, by two ways, however the stone has fallen', () => {
  const step = .5, n = Math.round(2 * half / step) + 1, rows = Math.round((far - near) / step) + 1, at = i => [i % n * step - half, Math.floor(i / n) * step + near]
  const flood = (open, from) => { const seen = new Uint8Array(open.length), q = [from]; seen[from] = 1; for (const i of q) for (const j of [i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < open.length && open[j] && !seen[j]) { seen[j] = 1; q.push(j) } return q.length }
  const home = Math.round(-near / step) * n + Math.round(half / step)
  for (const m of shapes) { const l = layout(map, m), open = Uint8Array.from({ length: n * rows }, (_, i) => reach(l, ...at(i)) >= 1)
    const total = open.reduce((a, b) => a + b, 0); assert.ok(open[home], 'the start is blocked'); assert.equal(flood(open, home), total, `a sealed pocket: ${say(m)}`)
    // Stand a crowd 3 m across in each mouth in turn: no place may lose its only way out.
    for (const p of map.places) { const d = i => Math.hypot(at(i)[0] - p.x, at(i)[1] - p.z), ring = [[p.x + 6.5, p.z], [p.x - 6.5, p.z], [p.x, p.z + 6.5], [p.x, p.z - 6.5]].filter(([x, z]) => Math.abs(x) < half && z > near && z < far)
      for (const [bx, bz] of ring) { const held = open.map((o, i) => o && Math.hypot(at(i)[0] - bx, at(i)[1] - bz) >= 2.5 ? 1 : 0), from = held.reduce((b, o, i) => o && (b < 0 || d(i) < d(b)) ? i : b, -1); assert.ok(flood(held, from) > total * .8, `${p.id} is a trap with ${bx}, ${bz} held: ${say(m)}`) } } }
})
test('gates, goals and swings stand clear of stone', () => {
  for (const m of shapes) { const l = layout(map, m), free = (x, z, r, what) => { const d = reach(l, x, z); assert.ok(d >= r, `${what} has ${d.toFixed(2)} m of ${r}: ${say(m)}`); assert.ok(Math.abs(x) <= half && z >= near && z <= far, `${what} is outside`) }
    for (const g of map.gates) free(g.x, g.z, 1, g.id)
    for (const z of map.zones) { free(z.hold[0], z.hold[1], 1.9, `hold ${z.stage}`); free(z.boss[0], z.boss[1], 1.9, `boss ${z.stage}`); z.ringers.forEach(([x, y], i) => free(x, y, 1, `ringer ${z.stage}.${i}`)) }
    for (const c of props('censer')) for (let k = 0; k <= 20; k++) { const [a, b, x, y] = c.path; free(a + (x - a) * k / 20, b + (y - b) * k / 20, .7, c.id) } }
})
test('the dead can come from two sides, near but never on top of you', () => {
  const l = layout(map); let least = 99
  for (let n = 1; n <= 7; n++) { const open = map.gates.filter(g => g.stage <= n && n <= (g.until ?? 9)); for (let x = -half; x <= half; x++) for (let z = near; z <= far; z++) if (reach(l, x, z) >= 1) { const good = open.filter(g => { const d = Math.hypot(g.x - x, g.z - z); return d > 7 && d < 22 }), turn = Math.max(...good.flatMap(a => good.map(b => { const g = Math.atan2(a.x - x, a.z - z) - Math.atan2(b.x - x, b.z - z); return Math.abs(Math.atan2(Math.sin(g), Math.cos(g))) })), 0); least = Math.min(least, good.length); assert.ok(good.length >= 2 && turn > .6, `${x}, ${z}: ${good.length} gates over ${turn.toFixed(2)} rad`) } }
  assert.ok(least >= 2)
})
test('zones and props refer to things that exist', () => {
  assert.equal(map.zones.length, 7); assert.equal(map.wallNames.length, map.walls.length); const ids = new Map(map.gates.map(g => [g.id, g])); assert.equal(ids.size, map.gates.length); assert.equal(new Set(map.props.map(p => p.id)).size, map.props.length)
  for (const z of map.zones) { assert.ok(map.places.some(p => p.id === z.place)); for (const g of [...z.gates, ...z.turn]) assert.ok(ids.get(g).stage <= z.stage && z.stage <= (ids.get(g).until ?? 9), `${g} is shut in stage ${z.stage}`) }
  for (const p of map.props) assert.ok(tune[p.kind], p.kind)
  assert.equal(map.braziers.length, map.zones.length); const l0 = layout(map); for (const [x, z] of map.braziers) assert.ok(reach(l0, x, z) <= .1, `the brazier at ${x}, ${z} hangs on nothing`)
  for (let z = 0; z > -24; z -= .25) assert.ok(reach(l0, 0, z) > 1, /* the altar beyond is low */ 'the sealed door cannot be seen from the start')
  for (const m of shapes) { const l = layout(map, m); assert.ok(l.stones.length <= 32 && l.walls.length <= 16) }
})
test('every pair of open spots has a way between them that dodges every fire', () => {
  // All three grooves alight at once and never going out is worse than the game
  // ever gets. Even so nobody may be cut off, pillars up or down.
  const step = .5, n = Math.round(2 * half / step) + 1, rows = Math.round((far - near) / step) + 1, at = i => [i % n * step - half, Math.floor(i / n) * step + near], fires = props('channel').map(p => [p.x, p.z, ...p.box])
  for (const m of shapes) { const l = layout(map, m), group = new Int32Array(n * rows).fill(-1), open = i => { const [x, z] = at(i); return reach(l, x, z) >= .85 && fires.every(b => toBox(x, z, b) > .35) }; let many = 0
    for (let i = 0; i < group.length; i++) if (group[i] < 0 && open(i)) { const q = [i]; group[i] = many; for (const a of q) for (const b of [a % n ? a - 1 : -1, a % n < n - 1 ? a + 1 : -1, a - n, a + n]) if (b >= 0 && b < group.length && group[b] < 0 && open(b)) { group[b] = many; q.push(b) } many++ }
    assert.equal(many, 1, `${many} islands: ${say(m)}`) }
})
// ---- The arena in motion
const dt = 1 / 60, nobody = { x: 0, z: 14, room: .7, foes: [] }
const play = (a, seconds, view = nobody, tick = dt) => { const out = []; for (let t = 0; t < seconds - 1e-6; t += tick) out.push(...a.step(tick, view)); return out }
const prop = (a, id) => a.state.props.find(p => p.id === id), plan = id => map.props.find(p => p.id === id), body = (x, z, more = {}) => ({ x, z, out: false, rise: 0, ...more })
test('the arena starts whole and reset puts it back', () => {
  const a = createArena({ seed: 3 }), whole = layout(map), fresh = JSON.stringify({ ...a.state, turn: 0 }); assert.deepEqual([a.state.stones, a.state.walls], [whole.stones, whole.walls]); assert.equal(a.state.props.length, map.props.length)
  a.stage(1); a.strike(-7, -2.5, 1, 6, 'player'); a.strike(-7, -11, 1, 1, 'player'); play(a, 9); a.stage(5); play(a, 20); const turn = a.state.turn; assert.equal(prop(a, 'pillarWest').state, 'fallen'); assert.equal(prop(a, 'keystone').state, 'fallen')
  a.reset(); assert.ok(a.state.turn > turn, 'a reset must hand out the stone again'); assert.equal(JSON.stringify({ ...a.state, turn: 0 }), fresh)
})
test('a pillar cracks, warns, falls its own way, lies as a wall and can be cleared', () => {
  for (const p of props('pillar')) for (const by of ['player', 'foe']) {
    const a = createArena(), types = e => e.map(e => e.type), foe = body(...lying(p).slice(0, 2)), view = { ...nobody, foes: [foe] }; a.stage(1); a.step(dt, view)
    assert.deepEqual(types(a.strike(p.x, p.z + 1.5, 1, 1, by)), ['chip']); a.strike(p.x, p.z, 1, 1, by); assert.deepEqual(types(a.strike(p.x, p.z, 1, 1, by)), ['crack']); assert.deepEqual(types(a.strike(p.x, p.z, 1, 3, by)), ['topple'])
    const before = a.state.walls.length, early = play(a, tune.pillar.warn - .05, view); assert.ok(!early.some(e => e.harm), 'hurt before the warning was over'); assert.deepEqual(a.state.rings.find(r => r.id === p.id).box, lying(p)); assert.deepEqual(a.strike(p.x, p.z, 1, 6, by), [])
    const [crash, ...more] = play(a, .1, view).filter(e => e.harm); assert.equal(more.length, 0); assert.equal(crash.type, 'crash'); assert.equal(crash.harm.by, by); assert.deepEqual(crash.harm.caught, { player: false, foes: [0] }); assert.ok(crash.harm.foes >= 8, 'must fell a Pilgrim')
    const l = lying(p), [px, pz] = thrown(crash, l[0] + (p.fall[0] ? 0 : .3), l[1] + (p.fall[0] ? .3 : 0)); assert.ok(p.fall[0] ? pz > .99 : px > .99, 'thrown along the pillar, not off it')
    assert.equal(a.state.walls.length, before + 1); a.strike(l[0], l[1], 1, 6, by); assert.deepEqual(types(a.strike(l[0], l[1], 1, 3, by)), ['shatter']); assert.equal(a.state.walls.length, before); assert.ok(!a.state.stones.some(([x, z]) => x === p.x && z === p.z)); assert.deepEqual(a.strike(p.x, p.z, 1, 6, by), []) }
})
test('a censer warns, sweeps three times, hits each body once a pass and winds back', () => {
  for (const p of props('censer')) { const a = createArena(), [ax, az, bx, bz] = p.path, foe = body((ax + bx) / 2, (az + bz) / 2), view = { ...nobody, foes: [foe, body(ax, az, { out: true }), body(foe.x, foe.z, { rise: 1 })] }; a.stage(1); a.step(dt, view)
    assert.equal(a.strike(p.x, p.z, .5, 1, 'player')[0].type, 'loosed'); assert.deepEqual(a.strike(p.x, p.z, .5, 1, 'player'), []); assert.equal(play(a, tune.censer.warn - .05, view).length, 0); assert.ok(a.state.rings.some(r => r.id === p.id && !r.live))
    const own = e => e.id === p.id, events = play(a, tune.censer.passes * tune.censer.time + .1, view).filter(own), hits = events.filter(e => e.type === 'swept'); assert.equal(events.filter(e => e.type === 'sweep').length, 3); assert.equal(hits.length, 3); assert.ok(hits.every(e => e.harm.caught.foes.join() === '0' && !e.harm.caught.player))
    assert.ok(hits[0].harm.dir[0] * hits[1].harm.dir[0] + hits[0].harm.dir[1] * hits[1].harm.dir[1] < -.99, 'it throws the way it is swinging'); assert.equal(prop(a, p.id).state, 'spent'); assert.equal(play(a, tune.censer.rewind, view).filter(own).length, 0); assert.equal(prop(a, p.id).state, 'held') }
  // Ten frames a second must not let anybody slip through it.
  const a = createArena(), c = plan('censerNorth'); a.stage(1); a.strike(c.x, c.z, 1, 1, 'foe'); assert.equal(play(a, 6, { ...nobody, foes: [body(-1.5, c.path[1])] }, .1).filter(e => e.type === 'swept').length, 3)
})
test('fire always warns first, keeps its beat and never lights a stage early', () => {
  const a = createArena(), t = tune.channel; let clock = 0; const lit = {}, was = {}, view = { ...nobody, x: 11.4, z: -7, foes: [body(14.6, 8), body(9, -7)] }
  for (let n = 1; n <= 7; n++) { a.stage(n); for (let i = 0; i < 60 * 23.4; i++) { const events = a.step(dt, view); clock += dt
    for (const e of events) { const p = plan(e.id); if (e.type === 'omen') lit[e.id] = clock; if (e.type === 'flare') { assert.ok(n >= p.stage, `${e.id} burns in stage ${n}`); assert.ok(Math.abs(clock - lit[e.id] - t.warn) < .04, `${e.id} gave ${(clock - lit[e.id]).toFixed(2)} s`); if (was[e.id]) assert.ok(Math.abs(clock - was[e.id] - t.beat) < .04); was[e.id] = clock }
      if (e.harm && e.id !== 'keystone') { assert.equal(e.type, 'scorch'); assert.equal(prop(a, e.id).state, 'flaring'); if (e.harm.caught.player) assert.equal(e.id, 'channelCourt') } }
    assert.ok(props('channel').filter(p => prop(a, p.id).state === 'flaring').length < 3, 'every fire burns at once') } }
  assert.equal(Object.keys(was).length, 3)
  // Standing in it for a whole flare is five bites, not one a frame.
  const b = createArena(); b.stage(1); const bites = play(b, 9, view).filter(e => e.type === 'scorch' && e.harm.caught.player).length; assert.ok(bites >= 4 && bites <= 6, `${bites} bites`)
  assert.ok(t.beat - t.warn - t.burn > 4, 'too little time to cross')
})
test('there is always time to walk out from under it', () => {
  // The slowest suit, a quarter of a second to react, at nine tenths of its run,
  // and no dash. A swing also counts the time it takes to reach that spot.
  const speed = 4.2, react = .25, room = .85, whole = layout(map), step = .25, free = []; for (let x = -half; x <= half; x += step) for (let z = near; z <= far; z += step) if (reach(whole, x, z) >= room) free.push([x, z])
  const leave = (name, inside, time) => { const out = free.filter(([x, z]) => !inside(x, z)); for (const [x, z] of free) if (inside(x, z)) { let d = 99; for (const [a, b] of out) d = Math.min(d, Math.hypot(a - x, b - z)); assert.ok(d / speed + react <= time(x, z), `${name}: ${d.toFixed(1)} m to go from ${x}, ${z} in ${time(x, z).toFixed(2)} s`) } }
  const pad = room * .4; for (const p of props('pillar')) leave(p.id, (x, z) => toBox(x, z, lying(p)) < pad, () => tune.pillar.warn)
  for (const p of props('channel')) leave(p.id, (x, z) => toBox(x, z, [p.x, p.z, ...p.box]) < pad, () => tune.channel.warn)
  const k = props('keystone')[0]; leave('keystone', (x, z) => Math.hypot(x - k.x, z - k.z) < tune.keystone.r + pad, () => tune.keystone.warn)
  for (const p of props('censer')) { const [ax, az, bx, bz] = p.path, l = Math.hypot(bx - ax, bz - az); leave(p.id, (x, z) => toBox(x, z, sweep(p)) < pad, (x, z) => { const u = Math.max(0, Math.min(1, (((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l - tune.censer.r) / l)); return tune.censer.warn + Math.acos(1 - 2 * u) / Math.PI * tune.censer.time }) }
})
test('the bell answers one heavy blow, dazes the near and calls more if a brute rings it', () => {
  const b = plan('bell'), foes = [body(-9, -6), body(8, 10), body(-9, -5, { out: true })], view = { ...nobody, x: -9, z: -8, foes }, a = createArena(); a.stage(1); a.step(dt, view)
  for (let i = 0; i < 9; i++) assert.deepEqual(a.strike(b.x, b.z, 1, 1, 'player'), []); assert.deepEqual(a.strike(b.x, b.z, 1, 3, 'foe'), [])
  const [e] = a.strike(b.x, b.z + 1, 1, 3, 'player'); assert.equal(e.type, 'toll'); assert.deepEqual(e.harm.caught, { player: false, foes: [0] }); assert.equal(e.harm.daze, tune.bell.daze); assert.equal(e.harm.foes, 0)
  play(a, tune.bell.rest - 1); assert.deepEqual(a.strike(b.x, b.z, 1, 6, 'player'), []); play(a, 1.1); const [f] = a.strike(b.x, b.z, 1, 6, 'foe'); assert.ok(f.early && !f.harm)
})
test('the great door stays shut once its stage is over, and a night may start with every pillar cracked', () => {
  const a = createArena(); for (let n = 1; n <= 7; n++) { a.stage(n); assert.equal(a.state.open.includes('southDoor'), n <= 3); if (n > 3) for (let i = 0; i < 60; i++) assert.notEqual(a.gate({ x: 0, z: 14, room: .7, foes: [] }).id, 'southDoor') }
  a.reset({ cracked: true }); assert.ok(props('pillar').every(p => prop(a, p.id).state === 'cracked')); const p = props('pillar')[0]; assert.equal(a.strike(p.x, p.z, 1, tune.pillar.hp / 2)[0].type, 'topple'); a.reset(); assert.ok(props('pillar').every(p => prop(a, p.id).state === 'standing'))
})
test('stages bring down what they promise, and starting late skips the noise', () => {
  const a = createArena(), of = (e, t) => e.filter(e => e.type === t).map(e => e.id)
  for (let n = 1; n <= 7; n++) { const e = a.stage(n), due = map.gates.filter(g => g.stage === n && n > 1).map(g => g.id); assert.deepEqual(of(e, 'breach'), due); assert.deepEqual(of(e, 'topple'), n === 5 ? ['keystone'] : n === 7 ? ['screens'] : []); assert.equal(a.state.lit, n - 1); assert.equal(a.state.open.length, map.gates.filter(g => g.stage <= n && n <= (g.until ?? 9)).length)
    const zone = map.zones[n - 1], first = play(a, 7, { ...nobody, progress: .49 }); assert.ok(!of(first, 'turned').length && !first.some(e => e.type === 'turned')); assert.deepEqual(a.state.light, zone.light); assert.deepEqual(a.state.favoured, zone.gates)
    if (n === 5) assert.deepEqual(first.filter(e => e.type === 'crash').map(e => e.id), ['keystone']); if (n === 7) assert.equal(a.state.walls.length, map.walls.length - 2)
    const turn = play(a, tune.turn.lead - .1, { ...nobody, progress: .5 }).filter(e => e.type === 'turned'); assert.equal(turn.length, 1); assert.deepEqual(turn[0].gates, zone.turn); assert.deepEqual(a.state.favoured, zone.gates, 'the gates opened before the sound'); assert.ok(!play(a, 3, { ...nobody, progress: .9 }).some(e => e.type === 'turned')); assert.ok(zone.turn.every(g => a.state.favoured.includes(g))) }
  assert.deepEqual(a.stage(8), []); assert.equal(a.state.lit, 7); play(a, 1)
  const b = createArena(); assert.deepEqual(b.stage(7).filter(e => e.type === 'topple').map(e => e.id), ['screens']); assert.equal(prop(b, 'keystone').state, 'fallen'); assert.ok(b.state.stones.some(([x, z]) => x === 1.6 && z === -5))
})
test('the next gate is favoured, near, clear and never the same twice', () => {
  const l = layout(map); for (let n = 1; n <= 7; n++) { const a = createArena({ seed: n * 31 }); a.stage(n); let last, kept = 0, all = 0
    for (let x = -half; x <= half; x += 1.5) for (let z = near; z <= far; z += 1.5) if (reach(l, x, z) >= 1) { const view = { x, z, room: .7, foes: [] }, g = a.gate(view), d = Math.hypot(g.x - x, g.z - z); assert.ok(a.state.open.includes(g.id)); assert.ok(d >= tune.gate.near && d < tune.gate.far, `${g.id} is ${d.toFixed(1)} m from ${x}, ${z}`); assert.notEqual(g.id, last); last = g.id; all++; kept += a.state.favoured.includes(g.id) }
    assert.ok(kept / all > .6, `stage ${n} keeps to its own gates ${kept} times in ${all}`) }
  for (const g of map.gates) for (const p of props('channel')) assert.ok(toBox(g.x, g.z, [p.x, p.z, ...p.box]) > .6, `${g.id} opens in the fire`)
})
test('the same night plays out the same way, at any frame rate', () => {
  const night = (seed, tick) => { const a = createArena({ seed }), log = []; let t = 0, n = 0; const foes = Array.from({ length: 9 }, () => body(0, 0)); while (t < 200) { if (t >= n * 28 && n < 7) log.push(...a.stage(++n).map(e => e.type + e.id)); foes.forEach((f, i) => { f.x = Math.sin(t / 9 + i) * 14; f.z = Math.cos(t / 7 + i * 2) * 23 - 2 })
      // Blows are dealt on whole seconds, which every tick here lands on.
      if (Math.abs(t - Math.round(t)) < 1e-6) { const p = map.props[Math.round(t) % map.props.length]; log.push(...a.strike(p.x, p.z, 1, 1 + Math.round(t) % 6, Math.round(t) % 3 ? 'player' : 'foe').map(e => e.type + e.id)) }
      log.push(...a.step(tick, { x: Math.sin(t / 5) * 12, z: Math.cos(t / 6) * 20, room: .7, progress: t % 28 / 28, foes }).map(e => [e.type, e.id ?? e.n, e])); t += tick } return { log, gate: a.gate(nobody).id, state: a.state } }
  assert.equal(JSON.stringify(night(4, dt)), JSON.stringify(night(4, dt)))
  // Finer or coarser steps change no fall, toll or flare: only who is standing under it.
  const told = tick => night(4, tick).log.map(e => Array.isArray(e) ? e.slice(0, 2).join(' ') : e).filter(e => !/swept|scorch/.test(e)).sort(); assert.deepEqual(told(1 / 120), told(dt)); assert.deepEqual(told(1 / 30), told(dt))
})
test('stone stops sight, bolts and thrown bodies, whatever its shape', () => {
  const s = createArena().state; assert.ok(!clear(s, -9.2, -8, -9.2, -18)); assert.ok(clear(s, 0, 0, 0, -20)); assert.ok(!clear(s, -2.95, -10, -2.95, -16), 'a screen is cover'); assert.ok(!clear(s, -10.5, 14, -10.5, 19, .85)); assert.ok(clear(s, -6.7, -9, -6.7, -17)); assert.ok(!clear(s, -6.7, -9, -6.7, -17, 1.69), 'too narrow for a body to pass')
  // Slanted boxes too, against a march along the line.
  let k = 5; const r = () => (k = k * 16807 % 2147483647) / 2147483647, odd = []; for (let i = 0; i < 4000; i++) { const w = [r() * 8 - 4, r() * 8 - 4, .3 + r() * 2, .3 + r() * 2, r() * 6], a = [r() * 16 - 8, r() * 16 - 8, r() * 16 - 8, r() * 16 - 8]; let low = 9; for (let j = 0; j <= 400; j++) low = Math.min(low, toBox(a[0] + (a[2] - a[0]) * j / 400, a[1] + (a[3] - a[1]) * j / 400, w)); if (Math.abs(low) > .05 && clear({ stones: [], walls: [w] }, ...a, 1.1) !== low > 0) odd.push([w, a, low]) } assert.deepEqual(odd, [])
  assert.ok(against(s, -6.6, -13, -5, 0, .4, 1.5)); assert.ok(!against(s, -6.6, -13, 5, 0, .4, 1.5)); assert.ok(!against(s, -6.6, -13, 0, 5, .4, 1.5), 'sliding along a wall is not hitting it'); assert.ok(against(s, 3.6, 4.1, 0, -5, .4, 1.5))
})
test('a shot finds the first thing it can break, and never through a block', () => {
  const a = createArena(), w = plan('pillarWest'); a.stage(1); assert.equal(a.along(0, -2.5, -1, 0).id, 'pillarWest'); assert.equal(a.along(0, -2.5, -1, 0, 5), null, 'somebody nearer takes the shot'); assert.equal(a.along(0, 0, 0, -1), null); assert.equal(a.along(-9.2, -20, 0, 1), null, 'through the bell house')
  const c = plan('censerNorth'); assert.equal(a.along(0, c.z, -1, 0).id, 'censerNorth'); a.strike(c.x, c.z, .1, 1); assert.equal(a.along(0, c.z, -1, 0), null); for (let i = 0; i < 6; i++) { const m = a.along(0, -2.5, -1, 0); a.strike(m.x, m.z, .1, 1) } assert.equal(prop(a, w.id).state, 'falling')
})
test('the plain way-finder gets a walker from anywhere to anywhere, stone up or down', () => {
  let k = 77; const r = () => (k = k * 16807 % 2147483647) / 2147483647, lost = [], around = createWays(map); let walks = 0
  for (const m of shapes.filter((_, i) => i % 5 === 0 || i > 92)) { const l = layout(map, m), spot = () => { for (;;) { const [x, z] = [r() * 30 - 15, r() * 49 - 27]; if (reach(l, x, z) >= .8) return [x, z] } }
    for (let i = 0; i < 8; i++) { const a = spot(), b = spot(); let [x, z] = a, t = 0; walks++; for (; t < 60 * 20 && Math.hypot(b[0] - x, b[1] - z) > .5; t++) { const [u, v] = around(l, x, z, ...b, 1.5), d = Math.hypot(u - x, v - z) || 1; [x, z] = outside(l, x + (u - x) / d * .075, z + (v - z) / d * .075, 1.5) } if (t >= 60 * 20) lost.push(`${a.map(v => v.toFixed(1))} to ${b.map(v => v.toFixed(1))} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${say(m)}`) } }
  assert.deepEqual(lost, [], `${lost.length} of ${walks} lost`)
})
// ---- The body solver
const code = new WebAssembly.Module(readFileSync(new URL('../../afterglow/studio/studio.wasm', import.meta.url)))
const man = (x, z, room = .42, more = {}) => ({ x, z, room, girth: Math.max(1.1 + room, 1.5), mass: 1, slip: 0, solid: 1, ...more })
test('nobody ends up in a wall, even when it lands on them', () => {
  const press = createSolids(code, map); let k = 9; const r = () => (k = k * 16807 % 2147483647) / 2147483647
  for (const [n, m] of shapes.entries()) { press.lay(layout(map)); const all = Array.from({ length: 21 }, (_, i) => man(r() * 30 - 15, r() * 49 - 27, i ? .32 + r() * .5 : .9)); for (let i = 0; i < 30; i++) press(all, false, 1); const l = layout(map, m); press.lay(l); for (let i = 0; i < 60; i++) press(all, false, 1)
    for (const b of all) { assert.ok(Math.abs(b.x) <= half + .01 && b.z >= near - .01 && b.z <= far + .01); for (const w of l.walls) assert.ok(toBox(b.x, b.z, w) > b.room - .06, `shape ${n}: ${(b.room - toBox(b.x, b.z, w)).toFixed(2)} m into ${w.slice(0, 2)}`); for (const t of l.stones) assert.ok(Math.hypot(b.x - t[0], b.z - t[1]) > b.girth - .06) } }
})
test('a body slides along a wall and round its corner instead of sticking', () => {
  // Everybody just walks straight at the suit, with nothing to find the way for them.
  const slant = { hall: [20, -20, 20], stones: [], walls: [[0, 0, 2.2, .8, .6], [0, 0, 1, 3.2, -1]] }
  for (const [i, w] of [...map.walls, ...slant.walls].entries()) for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const off of [-.6, 0, .6]) { const odd = i >= map.walls.length, here = odd ? { ...slant, walls: [w] } : map, press = createSolids(code, here), out = odd ? 3.4 : 1.6, suit = man(w[0] + ux * (w[2] + out), w[1] + uz * (w[3] + out), .7, { girth: 1.75 }), f = man(w[0] - ux * (w[2] + out) + uz * off, w[1] - uz * (w[3] + out) + ux * off); let t = 0
    for (; t < 60 * 8 && Math.hypot(f.x - suit.x, f.z - suit.z) > 1.4; t++) { const dx = suit.x - f.x, dz = suit.z - f.z, d = Math.hypot(dx, dz), v = 4 / 60; f.x += dx / d * v; f.z += dz / d * v; f.slip = v; press([suit, f], false, 1) }
    assert.ok(t < 60 * 8, `wall ${i} from ${ux}, ${uz}: stuck at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`) }
})
