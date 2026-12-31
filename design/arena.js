// The necropolis as a thing that fights: pillars that fall, censers that swing,
// fire that flares, and stone that is not where it was. Pure rules, no
// rendering. The numbers live in afterglow/maps.js and the plan in MAP.md.
//
//   const arena = createArena({ map, seed })
//   for (const e of arena.stage(n, roomId)) ...  when a stage begins; stage(8) once the night is won
//   for (const e of arena.step(dt, view)) ...    every step, after bodies move
//   for (const e of arena.strike(x, z, radius, power, by)) ...
//   const gate = arena.gate(view)                where the next of the dead should come from
//   const around = createWays(map)               a plain path-finder, for foes and bots without the squad
//   const mark = arena.along(x, z, dx, dz, far)  what a shot breaks if it meets nobody first
//
// view: { x, z, room, progress, foes, body }: the player's place and radius, how
//   far the goal has come (0 to 1), the foe slots ({ x, z, out, rise }) and
//   body(foe), its radius. The arena reads them and never writes them.
// strike: a blow, blast or thrown body at x, z. power: light cut or bullet 1,
//   heavy cut, dash or thrown foe 3, brute's slam or rush 6. by: 'player' or
//   'foe'. It touches every prop whose own reach overlaps the radius. Call it
//   once for each blow, not once for each foe the blow met.
//
// state.roomId: the current district on pilgrimage, null in the open hall.
// state.props: one per map prop, in map order:
//   { id, kind, x, z, hp, state, k, at, pass } where k runs 0 to 1 through the
//   present state and at is where the moving part is now ([x, z], censers only).
//   pillar    standing > cracked (half its hp gone) > falling > fallen > broken
//   censer    held > loosed (the warning) > swinging > spent (winding back) > held
//   channel   asleep (its stage has not come) or quiet > warning > flaring > quiet
//   bell      ready > spent (k fills as it comes back) > ready
//   keystone  held > falling > fallen
//   screens   standing > falling > broken
// state.stones, state.walls: what is solid this instant, in the map's own form.
//   state.turn goes up by one whenever either changes; that is the signal to
//   hand both to the body solver, the squad and the bolts again.
// state.rings: ground warnings: { id, x, z, r, k, red } for a disc or { id, x, z,
//   box: [x, z, hw, hd, yaw], k, red } for a strip. What is drawn is what hurts.
//   live is true while it is hurting, not just threatening.
// state.lit: how many of map.braziers burn, one for each stage already won.
// state.light: { sun, fog, ember, vein }, easing to the stage's own values.
// state.open: ids of the gates open so far. state.favoured: those this stage uses.
//
// Events are { type, x, z, ... } like the rules' own. The view hears them all:
//   chip{id}  crack{id}  topple{id,yaw}  crash{id,power}  shatter{id}
//   loosed{id}  sweep{id} (a pass begins)  swept{id} (it hit somebody)
//   omen{id} (fire is coming)  flare{id}  scorch{id} (it burnt somebody)
//   toll{id,radius,by,early}  breach{id,yaw}
//   turned{n,gates} halfway through a stage: gates behind you are about to open
// toll with early set was rung by a brute: the next group should come now.
//
// The arena never touches health. An event that hurts carries harm, already
// worked out, and the rules apply it once:
//   harm: { player, foes (damage to each, 0 for none), push (m/s), dir ([x, z]
//     when it pushes one way; thrown(e, x, z) works it out for any event), daze (seconds),
//     by ('player', 'foe' or null when the building did it by itself),
//     caught: { player: true or false, foes: [slot numbers] },
//     and the shape it covered: r, or box }
import { maps } from '../afterglow/maps.js'
import { rooms } from './rooms.js'
export const tune = {
  // Damage to a player is on the rules' scale of about 100 to 150 health.
  pillar: { hp: 6, rubble: 9, warn: .9, girth: .7, player: 30, foes: 18, push: 6 },
  censer: { hp: 1, warn: .9, passes: 3, time: 1.5, rewind: 14, r: 1.1, player: 16, foes: 9, push: 13 },
  // One beat is 9 s: 5.2 quiet, 1.3 warning, 2.5 burning, biting twice a second.
  channel: { beat: 9, warn: 1.3, burn: 2.5, bite: .5, player: 7, foes: 2, push: 0 },
  // The bell needs one heavy blow. Only a brute is strong enough to ring it for them.
  bell: { hp: 3, brute: 6, daze: 1.8, rest: 45 },
  keystone: { warn: 2.6, r: 2.4, player: 35, foes: 24, push: 9 },
  screens: { warn: 2.0, player: 0, foes: 0, push: 0 },
  light: 6, turn: { at: .5, lead: 1.6 }, gate: { near: 7, far: 22 }
}
// How close a blow's edge must come to touch each thing.
const reach = { pillar: 1.1, censer: .9, bell: 1 }, disc = 1.1
// ---- Shapes, shared with the rules so that a box means the same everywhere
// Distance from a point to a box's side, negative inside. A box is [x, z, half
// width, half depth, yaw].
export function toBox(x, z, [bx, bz, w, d, yaw = 0]) { const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - bx, dz = z - bz, u = Math.abs(c * dx - s * dz) - w, v = Math.abs(s * dx + c * dz) - d; return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(0, Math.max(u, v)) }
// Which way an event throws somebody at x, z: a unit [x, z]. Along its own path
// if it has one, off to the near side of a fallen pillar, else straight away.
export function thrown({ x: ex, z: ez, harm: { dir, box } }, x, z) {
  if (dir) return dir; const dx = x - ex, dz = z - ez
  if (box) { const a = box[4] + (box[2] > box[3] ? 0 : Math.PI / 2), nx = Math.sin(a), nz = Math.cos(a), k = dx * nx + dz * nz < 0 ? -1 : 1; return [nx * k, nz * k] }
  const l = Math.hypot(dx, dz); return l < 1e-6 ? [0, 1] : [dx / l, dz / l]
}
// Is the straight way from a to b clear? room is counted from the middle of a
// stone, as it always was; walls are grown (or shaved) to match.
export function clear({ stones, walls = [] }, ax, az, bx, bz, room = .95) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, pad = Math.max(-.15, room - disc)
  if (stones.some(([x, z]) => { const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(ax + dx * k - x, az + dz * k - z) < room })) return false
  return !walls.some(([x, z, w, d, yaw = 0]) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), px = ax - x, pz = az - z; let from = 0, to = 1
    for (const [o, v, h] of [[c * px - s * pz, c * dx - s * dz, w + pad], [s * px + c * pz, s * dx + c * dz, d + pad]]) {
      if (Math.abs(v) < 1e-9) { if (Math.abs(o) >= h) return false; continue }
      const a = (-h - o) / v, b = (h - o) / v; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b)) }
    return from < to })
}
// The nearest place to x, z that a body of this girth can stand.
export function outside({ stones, walls = [] }, x, z, girth) {
  const pad = girth - disc + .02
  for (const [bx, bz, w, d, yaw = 0] of walls) { const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - bx, dz = z - bz; let u = c * dx - s * dz, v = s * dx + c * dz; const pu = w + pad - Math.abs(u), pv = d + pad - Math.abs(v); if (pu <= 0 || pv <= 0) continue; if (pu < pv) u = (u < 0 ? -1 : 1) * (w + pad); else v = (v < 0 ? -1 : 1) * (d + pad); x = bx + c * u + s * v; z = bz - s * u + c * v }
  for (const [bx, bz] of stones) { const dx = x - bx, dz = z - bz, l = Math.hypot(dx, dz); if (l < girth) { x = bx + (l ? dx / l : 1) * (girth + .02); z = bz + (l ? dz / l : 0) * (girth + .02) } }
  return [x, z]
}
// Ways across the hall for whoever has no better path-finder. around(solid, from
// x, z, to x, z, girth) is the spot to walk straight at next: the goal itself
// when nothing is in between, else the furthest point in sight along the
// shortest way. It floods half-metre cells out from the goal and keeps the last
// few floods, so a crowd after one player shares the work.
export function createWays({ hall: [half, near, far] }) {
  const cell = .5, cols = Math.round(2 * half / cell) + 1, rows = Math.round((far - near) / cell) + 1, room = new Float32Array(cols * rows), queue = new Int32Array(cols * rows), floods = new Map(); let stones, walls
  const col = x => Math.max(0, Math.min(cols - 1, Math.round((x + half) / cell))), row = z => Math.max(0, Math.min(rows - 1, Math.round((z - near) / cell))), X = i => i % cols * cell - half, Z = i => Math.floor(i / cols) * cell + near
  // How much floor there is round every cell, measured as a girth. Walls count
  // square at the corners here, as they do in clear and outside.
  function survey(solid) { ({ stones, walls = [] } = solid); floods.clear(); for (let i = 0; i < room.length; i++) { const x = X(i), z = Z(i); let d = 9; for (const [a, b] of stones) d = Math.min(d, Math.hypot(x - a, z - b)); for (const [bx, bz, w, h, yaw = 0] of walls) { const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - bx, dz = z - bz; d = Math.min(d, Math.max(Math.abs(c * dx - s * dz) - w, Math.abs(s * dx + c * dz) - h) + disc) } room[i] = d } }
  // Cells near x, z where this girth fits, closest first.
  function by(x, z, girth) { const c = col(x), r = row(z), out = []; for (let b = Math.max(0, r - 4); b <= Math.min(rows - 1, r + 4); b++) for (let a = Math.max(0, c - 4); a <= Math.min(cols - 1, c + 4); a++) if (room[b * cols + a] >= girth) out.push(b * cols + a); return out.map(i => [Math.hypot(X(i) - x, Z(i) - z), i]).sort((p, q) => p[0] - q[0]) }
  function flood(goal, girth) {
    const key = goal * 100 + Math.round(girth * 20), old = floods.get(key); if (old) return old
    if (floods.size > 31) floods.delete(floods.keys().next().value)
    const far = new Int16Array(room.length).fill(-1); let n = 1; queue[0] = goal; far[goal] = 0
    for (let k = 0; k < n; k++) { const i = queue[k], a = i % cols; for (const j of [a ? i - 1 : -1, a < cols - 1 ? i + 1 : -1, i - cols, i + cols]) if (j >= 0 && j < far.length && far[j] < 0 && room[j] >= girth) { far[j] = far[i] + 1; queue[n++] = j } }
    floods.set(key, far); return far
  }
  return function around(solid, ax, az, bx, bz, girth) {
    if (solid.stones !== stones || solid.walls !== walls) survey(solid);
    [bx, bz] = outside(solid, bx, bz, girth); if (clear(solid, ax, az, bx, bz, girth)) return [bx, bz]
    const goal = by(bx, bz, girth)[0]?.[1]; if (goal === undefined) return [bx, bz]; const left = flood(goal, girth)
    // Pressed against stone, it first has to step to a cell it can truly reach.
    let i = -1, least = 1e9; for (const [d, j] of by(ax, az, girth)) { const w = d + left[j] * cell * .75; if (left[j] < 0) continue; for (const [slack, dear] of [[.02, 0], [.15, 1], [.35, 3]]) if (w + dear < least && clear(solid, ax, az, X(j), Z(j), girth - slack)) { least = w + dear; i = j } } if (i < 0) return [bx, bz]
    // Downhill cell by cell, keeping the furthest that can be walked to directly.
    let best = i; for (let n = 0; n < 24 && left[i] > 0; n++) { const a = i % cols, on = [a ? i - 1 : -1, a < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter(j => j >= 0 && j < left.length && left[j] === left[i] - 1); i = on.reduce((p, q) => Math.hypot(X(q) - bx, Z(q) - bz) < Math.hypot(X(p) - bx, Z(p) - bz) ? q : p); if (clear(solid, ax, az, X(i), Z(i), girth - .02) || best >= 0 && Math.hypot(X(best) - ax, Z(best) - az) < .3) best = i }
    return [X(best), Z(best)]
  }
}
// Is a body at x, z moving at vx, vz being driven into stone? room is its
// radius and girth its distance from the middle of a stone.
export function against({ stones, walls = [] }, x, z, vx, vz, room, girth, slack = .06) {
  if (stones.some(([a, b]) => Math.hypot(x - a, z - b) < girth + slack && (a - x) * vx + (b - z) * vz > 0)) return true
  // Into a wall means a step onward is a step nearer to it.
  const v = Math.hypot(vx, vz) || 1; return walls.some(w => { const now = toBox(x, z, w); return now < room + slack && toBox(x + vx / v * .05, z + vz / v * .05, w) < now - .02 })
}
// The low wall a pillar becomes: from its base out along its fall.
export const lying = p => { const [dx, dz] = p.fall, reach = 1.1 + p.length / 2, half = p.length / 2; return [p.x + dx * reach, p.z + dz * reach, half, tune.pillar.girth, dx ? 0 : Math.PI / 2] }
// The strip of floor a censer sweeps.
export const sweep = ({ path: [a, b, c, d] }) => [(a + c) / 2, (b + d) / 2, Math.hypot(c - a, d - b) / 2 + tune.censer.r, tune.censer.r, Math.atan2(b - d, c - a)]
// Everything solid once the props in changed (a Map of id to state) have moved.
export function layout(map, changed = new Map()) {
  const props = map.props ?? [], gone = new Set(props.filter(p => p.kind === 'screens' && changed.get(p.id) === 'broken').flatMap(p => p.walls)), stones = [...map.stones], walls = (map.walls ?? []).filter((_, i) => !gone.has(i))
  for (const p of props) {
    const now = changed.get(p.id)
    if (p.kind === 'pillar' && now !== 'broken') stones.push([p.x, p.z, 0])
    if (p.kind === 'pillar' && now === 'fallen') walls.push(lying(p))
    if (p.kind === 'keystone' && now === 'fallen') stones.push([p.x, p.z, 0])
  }
  return { stones, walls }
}
const first = { pillar: 'standing', censer: 'held', channel: 'asleep', bell: 'ready', keystone: 'held', screens: 'standing' }
export function createArena({ map = maps.necropolis, seed = 7 } = {}) {
  const s = { props: [], stones: [], walls: [], turn: 0, rings: [], light: {}, lit: 0, stage: 0, clock: 0, open: [], favoured: [], seed }
  const plans = map.props ?? [], gates = map.gates ?? [], zone = n => map.zones?.[Math.min(n, map.zones.length) - 1]
  let q, out, view, from, eased, halfway, opening, last, fractured
  const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  const solid = () => {
    Object.assign(s, layout(map, new Map(s.props.map(p => [p.id, p.state]))))
    // A toppled pillar rebuilds the floor. The locks must survive that too.
    if (s.roomId) s.walls.push(...rooms[s.roomId].walls)
    s.turn++
  }
  const tell = (type, p, more = {}) => { out.push({ type, id: p.id, x: p.x, z: p.z, ...more }) }
  const become = (p, state, t = 0) => { p.state = state; p.t = t; p.k = 0 }
  const drain = () => { const list = out; out = []; return list }
  function restore() {
    s.props = plans.map(({ id, kind, x, z }) => ({ id, kind, x, z, hp: tune[kind].hp ?? 0, state: first[kind], k: 0, at: null, pass: 0, t: 0, by: null, bitten: new Map() }))
    if (fractured) for (const p of s.props) if (p.kind === 'pillar') { p.state = 'cracked'; p.hp = tune.pillar.hp / 2 }
  }
  // cracked starts every pillar half broken, for a night with that rule.
  function reset({ cracked = false } = {}) {
    q = seed % 2147483646 + 1; out = []; view = { x: 0, z: 0, room: .6, foes: [] }; eased = tune.light; halfway = true; opening = 0; last = null
    s.roomId = null; fractured = cracked; restore()
    s.rings = []; s.clock = 0; s.stage = 0; s.lit = 0; s.light = { ...zone(1)?.light }; from = s.light; s.open = gates.filter(g => g.stage <= 1).map(g => g.id); s.favoured = [...zone(1)?.gates ?? []]; solid()
  }
  // ---- Harm
  // Who is under a shape. The player is forgiven a toe over the line; the dead
  // are not, so the floor is a little more use to the player than to them.
  function caught(inside) { return { player: inside(view.x, view.z, (view.room ?? .6) * .4), foes: (view.foes ?? []).flatMap((f, i) => !f.out && !(f.rise >= .75) && inside(f.x, f.z, view.body?.(f) ?? .42) ? [i] : []) } }
  const under = shape => (x, z, pad) => shape.box ? toBox(x, z, shape.box) < pad : Math.hypot(x - shape.x, z - shape.z) < shape.r + pad
  const harm = (kind, by, hit, shape, more = {}) => { const { player = 0, foes = 0, push = 0, daze = 0 } = tune[kind]; return { player, foes, push, daze, by, caught: hit, ...(shape.box ? { box: shape.box } : { r: shape.r }), ...more } }
  const warnOf = (p, shape, k, live = false) => { s.rings.push({ id: p.id, x: shape.box?.[0] ?? p.x, z: shape.box?.[1] ?? p.z, ...shape, k: Math.min(1, k), red: true, live }) }
  // ---- Stages
  // Begins stage n: opens its gates, and starts the fall of whatever it brings
  // down. Starting late (stage 6 straight off) puts the earlier changes in place
  // without a fuss.
  function stage(n, roomId) {
    if (roomId && !Object.hasOwn(rooms,roomId)) throw Error('Unknown chamber '+roomId)
    s.stage = n; s.lit = Math.max(0, n - 1)
    if (s.roomId === 'altar' && n === 8) return drain() // Stay at the altar for dawn.
    if (roomId) {
      const room = rooms[roomId]
      s.roomId = roomId
      restore()
      s.rings = []; last = null; halfway = true; opening = 0
      s.open = room.gates.map(g => g.id); s.favoured = s.open.slice()
      s.light = { ...room.light }; eased = tune.light
      // Hazards follow the chosen district, independent of the route.
      for (const p of s.props) {
        if (room.fire && p.id === room.fire) { become(p,'quiet'); p.fresh = true }
        if (p.kind === 'screens' && roomId === 'altar') become(p,'broken')
        if (p.kind === 'keystone' && roomId === 'crossing') {
          become(p,'falling')
          tell('topple',p,{ yaw:0 })
        }
      }
      solid()
      return drain()
    }
    if (s.roomId) { s.roomId = null; s.rings = []; restore(); solid() }
    let moved = false; if (!zone(n)) return drain()
    s.props.forEach((p, i) => { const due = plans[i].stage; if (!due || p.state !== first[p.kind] || n < due) return
      if (p.kind === 'channel') { become(p, 'quiet'); p.fresh = true } else if (n > due) { become(p, p.kind === 'keystone' ? 'fallen' : 'broken'); moved = true } else { become(p, 'falling'); tell('topple', p, { yaw: 0 }) } })
    if (moved) solid()
    if (n > map.zones.length) return drain()
    s.open = gates.filter(g => g.stage <= n && n <= (g.until ?? 9)).map(g => g.id); for (const g of gates) if (g.stage === n && n > 1) tell('breach', g, { yaw: g.yaw })
    s.favoured = [...zone(n).gates]; halfway = false; opening = 0; from = { ...s.light }; eased = 0; return drain()
  }
  // ---- One tick of each kind of thing
  const tick = {
    pillar(p, plan) {
      if (p.state !== 'falling') return; const { warn } = tune.pillar, shape = { box: lying(plan) }; p.k = Math.min(1, p.t / warn)
      if (p.t < warn) return warnOf(p, shape, p.k)
      become(p, 'fallen', p.t - warn); p.hp = tune.pillar.rubble; const [x, z] = shape.box; solid()
      // Throw them out to whichever side of the stone they stand.
      out.push({ type: 'crash', id: p.id, x, z, power: 1, yaw: Math.atan2(...plan.fall), harm: harm('pillar', p.by, caught(under(shape)), shape) })
    },
    censer(p, plan) {
      const { warn, passes, time, rewind, r } = tune.censer, [ax, az, bx, bz] = plan.path, shape = { box: sweep(plan) }, put = k => { p.at = [ax + (bx - ax) * k, az + (bz - az) * k] }
      if (p.state === 'loosed') { p.k = Math.min(1, p.t / warn); put(0); if (p.t < warn) return warnOf(p, shape, p.k); become(p, 'swinging', p.t - warn); p.pass = 0; p.met = new Set(); tell('sweep', p, { pass: 0 }) }
      if (p.state === 'swinging') {
        // A weight on a chain: slow at the ends, fast through the middle. It is
        // tested along the way it came, so a slow frame cannot skip anybody.
        const way = p.pass % 2 ? -1 : 1, was = p.at, over = p.t >= time, u = (1 - Math.cos(Math.PI * Math.min(1, p.t / time))) / 2; p.k = Math.min(1, p.t / time); put(way > 0 ? u : 1 - u)
        const dx = p.at[0] - was[0], dz = p.at[1] - was[1], l = dx * dx + dz * dz || 1, near = (x, z, pad) => { const k = Math.max(0, Math.min(1, ((x - was[0]) * dx + (z - was[1]) * dz) / l)); return Math.hypot(was[0] + dx * k - x, was[1] + dz * k - z) < r + pad }
        const hit = caught(near); hit.player &&= !p.met.has('player'); hit.foes = hit.foes.filter(i => !p.met.has(i))
        if (hit.player || hit.foes.length) { if (hit.player) p.met.add('player'); hit.foes.forEach(i => p.met.add(i)); const [x, z] = p.at, long = Math.hypot(bx - ax, bz - az); out.push({ type: 'swept', id: p.id, x, z, harm: harm('censer', p.by, hit, { x, z, r }, { dir: [(bx - ax) / long * way, (bz - az) / long * way] }) }) }
        warnOf(p, shape, 1, true); if (!over) return
        if (++p.pass < passes) { p.t -= time; p.met = new Set(); tell('sweep', p, { pass: p.pass }) } else become(p, 'spent', p.t - time)
      } else if (p.state === 'spent') { p.k = Math.min(1, p.t / rewind); put(passes % 2 ? 1 - p.k : 0); if (p.t >= rewind) { become(p, 'held'); p.at = null } }
    },
    channel(p, plan) {
      if (p.state === 'asleep') return
      const { beat, warn, burn, bite } = tune.channel, quiet = beat - warn - burn, t = (s.clock + plan.beat * beat) % beat, now = t < quiet ? 'quiet' : t < quiet + warn ? 'warning' : 'flaring', shape = { box: [p.x, p.z, ...plan.box] }
      // A groove lit in the middle of its beat waits for the next one, so the
      // first fire is never a fire without a warning.
      if (p.fresh && now !== 'quiet') return void (p.k = 0); p.fresh = false
      if (now !== p.state) { p.state = now; if (now === 'warning') tell('omen', p); if (now === 'flaring') { p.bitten.clear(); tell('flare', p) } }
      p.k = now === 'quiet' ? t / quiet : now === 'warning' ? (t - quiet) / warn : (t - quiet - warn) / burn
      if (now === 'warning') warnOf(p, shape, p.k); if (now !== 'flaring') return; warnOf(p, shape, 1, true)
      const due = key => !(s.clock - (p.bitten.get(key) ?? -9) < bite - 1e-6), hit = caught(under(shape)); hit.player &&= due('player'); hit.foes = hit.foes.filter(due); if (!hit.player && !hit.foes.length) return
      if (hit.player) p.bitten.set('player', s.clock); hit.foes.forEach(i => p.bitten.set(i, s.clock)); tell('scorch', p, { harm: harm('channel', null, hit, shape) })
    },
    bell(p) { if (p.state === 'spent') { p.k = Math.min(1, p.t / tune.bell.rest); if (p.t >= tune.bell.rest) become(p, 'ready') } },
    keystone(p) {
      if (p.state !== 'falling') return; const { warn, r } = tune.keystone, shape = { x: p.x, z: p.z, r }; p.k = Math.min(1, p.t / warn); if (p.t < warn) return warnOf(p, shape, p.k)
      become(p, 'fallen', p.t - warn); solid(); tell('crash', p, { power: 1, harm: harm('keystone', null, caught(under(shape)), shape) })
    },
    screens(p) { if (p.state !== 'falling') return; p.k = Math.min(1, p.t / tune.screens.warn); if (p.t < tune.screens.warn) return; become(p, 'broken'); solid(); tell('shatter', p) }
  }
  function step(dt, now = view) {
    view = now; s.clock += dt; s.rings = []
    if (eased < tune.light) { eased = Math.min(tune.light, eased + dt); const k = eased / tune.light, to = zone(s.stage).light; s.light = Object.fromEntries(Object.keys(to).map(n => [n, from[n] + (to[n] - from[n]) * k * k * (3 - 2 * k)])) }
    // Halfway through, the fight turns round: a sound first, then the gates.
    if (!halfway && s.stage && (view.progress ?? 0) >= tune.turn.at) { halfway = true; opening = tune.turn.lead; const list = zone(s.stage).turn, g = gates.find(g => g.id === list[0]); out.push({ type: 'turned', n: s.stage, gates: [...list], x: g.x, z: g.z }) }
    if (opening > 0 && (opening -= dt) <= 0) s.favoured = [...new Set([...s.favoured, ...zone(s.stage).turn])]
    s.props.forEach((p, i) => { p.t += dt; tick[p.kind](p, plans[i]) }); return drain()
  }
  // ---- Blows
  // A pillar falls the way the map says, whoever struck it, so its shadow can
  // be learnt.
  function strike(x, z, radius, power, by = 'player') {
    s.props.forEach((p, i) => {
      if (!reach[p.kind]) return; const plan = plans[i], down = p.state === 'fallen', d = Math.min(Math.hypot(x - p.x, z - p.z) - reach[p.kind], down ? toBox(x, z, lying(plan)) : 99); if (d > radius) return
      if (p.kind === 'pillar') {
        if (p.state === 'falling' || p.state === 'broken') return; p.hp -= power
        if (down) { if (p.hp <= 0) { become(p, 'broken'); solid(); tell('shatter', p) } else tell('chip', p); return }
        if (p.hp <= 0) { become(p, 'falling'); p.by = by; tell('topple', p, { yaw: Math.atan2(...plan.fall) }) } else if (p.state === 'standing' && p.hp <= tune.pillar.hp / 2) { p.state = 'cracked'; p.t = 0; tell('crack', p) } else tell('chip', p)
      } else if (p.kind === 'censer' && p.state === 'held') { become(p, 'loosed'); p.by = by; p.at = plan.path.slice(0, 2); tell('loosed', p) }
      else if (p.kind === 'bell' && p.state === 'ready' && power >= (by === 'foe' ? tune.bell.brute : tune.bell.hp)) {
        become(p, 'spent'); p.by = by; const r = plan.reach, early = by === 'foe'
        tell('toll', p, { radius: r, by, early, ...(early ? {} : { harm: harm('bell', by, { ...caught(under({ x: p.x, z: p.z, r })), player: false }, { r }) }) })
      }
    })
    return drain()
  }
  // The first thing a shot could break on its way, no further than far: where
  // to strike, or null. dx, dz is a unit direction.
  function along(x, z, dx, dz, far = 24) {
    let best = null; s.props.forEach((p, i) => {
      if (!(p.kind === 'pillar' && ['standing', 'cracked', 'fallen'].includes(p.state) || p.kind === 'censer' && p.state === 'held')) return
      for (const [px, pz] of p.state === 'fallen' ? [[p.x, p.z], lying(plans[i])] : [[p.x, p.z]]) { const ahead = (px - x) * dx + (pz - z) * dz; if (ahead > .5 && ahead < (best?.far ?? far) && Math.abs((px - x) * dz - (pz - z) * dx) < reach[p.kind] * .8 && clear({ stones: [], walls: s.walls.filter(w => toBox(px, pz, w) > .3) }, x, z, px - dx * .4, pz - dz * .4)) best = { id: p.id, x: px, z: pz, far: ahead } }
    }); return best
  }
  // Until the fight turns round they come from ahead, where they can be seen climbing.
  // Where the next one comes from: a gate this stage favours, near enough to
  // matter and never on top of the player, not the same one twice, and not
  // where somebody is already standing or something is about to land.
  function gate(now = view) {
    const { near, far } = tune.gate, rate = g => { const d = Math.hypot(g.x - now.x, g.z - now.z), ahead = now.aim === undefined ? 0 : ((now.x - g.x) * Math.sin(now.aim) + (now.z - g.z) * Math.cos(now.aim)) / (d || 1); return .35 * (near - d) + (halfway ? 0 : 5) * ahead + (s.favoured.includes(g.id) ? 6 : 0) + (d < near ? -30 + d : d > far ? 4 * (far - d) - 8 : 0) - (g.id === last ? 12 : 0) - 4 * (now.foes ?? []).filter(f => !f.out && Math.hypot(f.x - g.x, f.z - g.z) < 1.3).length - (s.rings.some(r => under(r)(g.x, g.z, .4)) ? 20 : 0) + rnd() * 5 }
    const choices = s.roomId ? rooms[s.roomId].gates : gates.filter(g => s.open.includes(g.id))
    const best = choices.map(g => [rate(g), g]).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null; last = best?.id; return best
  }
  reset(); return { state: s, step, strike, reset, stage, gate, along }
}
