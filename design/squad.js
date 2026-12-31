// What the horde is trying to do. Everyone has a part in one plan at a time:
// ring the player and turn, close from two sides, walk shields up in front of
// the singers, charge as one, or break and gather again when a brute falls. The
// pack hunts to a plan of its own. This only decides where each body wants to be,
// how fast, and whether it would like to strike; Blood (afterglow/studio/hunt.blood)
// gets it there, and the rules still decide every blow.
const FOES = 24, STONE = 36, WALL = 100, ZONE = 180, FOE = 372, WIDE = 32, POLAR = 1140, CLEAR = 1268, FLOOR = 8192, HEAT = CLEAR + FLOOR, DREAD = HEAT + FLOOR, WORDS = 109524
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pi = Math.PI
// What each build's legs can do. walk and run in m/s; side and back are the most
// it can manage across and against its facing; acc and brake in m/s²; turn and
// fast are rad/s standing and at speed, limber how quickly a turn starts; carve is
// the share of its speed it keeps through a turn. nerve: how much it minds your gun.
export const gaits = {
  pilgrim: { walk: 1.7, run: 4.7, side: 1.5, back: 1.1, acc: 9, brake: 13, turn: 6.5, fast: 4.4, limber: 42, carve: 0, nerve: .5, room: .38, girth: 1.5, mass: 1 },
  wick: { walk: 2, run: 5.7, side: 1.2, back: .6, acc: 13, brake: 12, turn: 7, fast: 4.6, limber: 48, carve: .35, nerve: 1.6, room: .32, girth: 1.4, mass: .7 },
  warder: { walk: 1.5, run: 3.5, side: 1.3, back: 1.2, acc: 6, brake: 10, turn: 3.8, fast: 2.8, limber: 24, carve: 0, nerve: 0, room: .46, girth: 1.55, mass: 2.4 },
  cantor: { walk: 1.7, run: 4.4, side: 1.5, back: 2.0, acc: 8, brake: 11, turn: 5.5, fast: 4, limber: 34, carve: 0, nerve: 1.2, room: .38, girth: 1.5, mass: 1 },
  bearer: { walk: 1.8, run: 2.9, side: .7, back: .7, acc: 3.6, brake: 6, turn: 1.9, fast: 1.3, limber: 9, carve: .15, nerve: 0, room: .66, girth: 1.75, mass: 9 },
  vastling: { walk: 2.4, run: 7.2, side: .7, back: .5, acc: 17, brake: 17, turn: 7.5, fast: 4.2, limber: 52, carve: .62, nerve: 1.4, room: .42, girth: 1.5, mass: 1.1 },
  prior: { walk: 1.9, run: 3.4, side: .9, back: .8, acc: 3.4, brake: 6, turn: 1.7, fast: 1.2, limber: 8, carve: .1, nerve: 0, room: .85, girth: 1.8, mass: 30 }
}
const leads = { bearer: 1, prior: 1 }
// How long each plan runs, at least and at most.
const lasts = { ring: [3, 5], screen: [6, 8], gather: [.5, 1.1], rout: [1.2, 1.5] }
// able(foe) is the share of its usual speed a hurt body can still manage.
export function createSquad({ code, map, seed = 7, budget = 700, able = () => 1 }) {
  const field = map.field
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the hunt')
  const f32 = new Float32Array(e.memory.buffer, base, WORDS), u32 = new Uint32Array(e.memory.buffer, base, STONE)
  let q = seed; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  let half, near, end, cell, cols, rows
  // What each body is up to, by slot.
  const minds = Array.from({ length: FOES }, () => ({})), advice = minds.map(() => ({ vx: 0, vz: 0, face: 0, role: 'idle', slot: -1, sight: false, wantsToAttack: false, urge: 0, turn: 0, left: 0, danger: 0 }))
  const state = { play: 'ring', age: 0, phase: 0, threats: [], events: [] }
  const p = { x: 0, z: 0, vx: 0, vz: 0, aim: 0, front: pi, touch: .6, still: 0, health: 1 }
  let think = 0, broke = 0, howl = 0, last = '', spin = 1, flip = 6, charge = 0, live = []
  function lay(next = map, fresh = true) {
    map = { hall: map.hall, ...next }; [half, near, end] = map.hall; const stones = map.stones ?? [], walls = map.walls ?? []
    if (stones.length > 32 || walls.length > 16) throw RangeError('The floor holds at most 32 stones and 16 walls')
    cell = .5; while (Math.ceil(2 * half / cell) * Math.ceil((end - near) / cell) > FLOOR) cell += .05
    cols = Math.ceil(2 * half / cell); rows = Math.ceil((end - near) / cell)
    u32[1] = cols; u32[2] = rows; u32[3] = stones.length; u32[4] = walls.length; u32[7] = budget
    f32.set([-half, near, cell, half, near, end], 8); stones.forEach(([x, z], i) => f32.set([x, z], STONE + i * 2)); walls.forEach(([x, z, w, d, yaw = 0], i) => f32.set([x, z, w, d, yaw], WALL + i * 5))
    e.hunt(base, fresh ? 0 : 2)
  }
  const at = (x, z) => clamp(Math.floor((z - near) / cell), 0, rows - 1) * cols + clamp(Math.floor((x + half) / cell), 0, cols - 1)
  const inside = (x, z) => Math.abs(x) <= half && z >= near && z <= end &&
    (!map.bounds || x >= map.bounds[0] && x <= map.bounds[1] && z >= map.bounds[2] && z <= map.bounds[3])
  // May a body of this girth stand here, clear of stone, wall and fire?
  const free = (x, z, room = .45) => inside(x, z) && f32[CLEAR + at(x, z)] >= room + .12 && f32[HEAT + at(x, z)] < .3
  // How far the player can see along a bearing, and so whether a spot is in view.
  const sees = b => f32[POLAR + (Math.round(b / (2 * pi) * 128) % 128 + 128) % 128]
  const seen = (x, z) => Math.hypot(x - p.x, z - p.z) < sees(Math.atan2(x - p.x, z - p.z)) - .1
  function reset() { live = []; state.line = null; state.run = 0; for (const m of minds) { for (const k in m) delete m[k]; m.gone = true } Object.assign(state, { play: 'ring', age: 0, phase: 0, threats: [], events: [] }); think = broke = howl = charge = 0; flip = 6; last = ''; lay() }
  const tell = (type, more = {}) => { state.events.push({ type, ...more }); if (state.events.length > 24) state.events.shift() }
  function enter(m, f, i) {
    for (const k in m) delete m[k]
    Object.assign(m, { i, kind: f.kind, gone: false, role: null, b: Math.atan2(f.x - p.x, f.z - p.z), r: 3, side: 0, mode: 1, speed: 1, look: 1, may: true, urge: 0, slot: -1, surge: rnd() < .6, beat: rnd(), way: rnd() < .5 ? -1 : 1, mood: 'circle', left: 1 + rnd() * 2, wide: rnd(), told: 0, cried: 9, seen: 0, stuck: 0, x: f.x, z: f.z, tx: f.x, tz: f.z, spot: null })
  }
  // ---- Plans
  function begin(play) {
    if (play !== 'ring' && play !== 'gather') last = play
    state.play = play; state.age = 0; state.phase = 0; for (const m of live) { m.role = null; m.set = false }
    tell('play', { play })
  }
  const pass = () => live.filter(m => !m.posted && ['pilgrim', 'warder', 'bearer'].includes(m.kind)), most = play => lasts[play][0] + (lasts[play][1] - lasts[play][0]) * .5
  // What suits the bodies to hand and what the player is doing. Never the same twice.
  function plan() {
    const all = pass(), n = k => live.filter(m => m.kind === k).length, melee = n('pilgrim') + n('warder'), run = clearest()
    const odds = { ring: 1, pincer: melee >= 3 ? 2 + (p.still > 2 ? 1 : 0) : 0, screen: n('warder') && n('cantor') ? 3 : n('warder') > 1 ? 1.5 + (p.gun > .5 ? 2 : 0) : 0, stampede: n('pilgrim') + n('wick') >= 4 && run.d > 6.5 ? 1.3 + (p.still > 2 ? 2 : 0) + (p.health < .35 ? 1.5 : 0) : 0 }
    if (all.length < 3 || p.away > .3) return 'ring'; odds[last] = 0; if (state.play === 'gather') odds.stampede = 0; if (state.play === 'ring') odds.ring = .4
    let k = rnd() * Object.values(odds).reduce((a, b) => a + b, 0); for (const name in odds) if ((k -= odds[name]) <= 0 && odds[name]) return name
    return 'ring'
  }
  // The longest open run toward the player, preferring where most of them already are.
  function clearest() {
    const list = live.filter(m => m.kind === 'pilgrim'), x = list.reduce((a, m) => a + Math.sin(m.a), 0), z = list.reduce((a, m) => a + Math.cos(m.a), 0), mean = Math.atan2(x, z); let best = { b: mean, d: 0, w: -9 }
    for (let i = 0; i < 24; i++) { const b = i / 24 * 2 * pi; let d = Math.min(10, sees(b), sees(b + .12), sees(b - .12)); for (let r = 1; r < d; r += .8) if (f32[HEAT + at(p.x + Math.sin(b) * r, p.z + Math.cos(b) * r)] > .3) d = r; const w = d + 2 * Math.cos(b - mean); if (w > best.w) best = { b, d, w } }
    return best
  }
  // Share a circle out evenly, keeping everyone in the order they already stand
  // so that no two paths cross. Bearings that stone or wall take up are left out.
  // Most of the circle lies before you: only a plan of its own sends them behind.
  function share(list, r, lead, wide = 4) {
    if (!list.length) return; const open = []; for (let i = 0; i < 32; i++) { const b = i / 32 * 2 * pi; if (Math.abs(wrap(b - p.front)) < wide && free(p.x + Math.sin(b) * r, p.z + Math.cos(b) * r)) open.push(b) }
    if (!open.length) { for (const m of list) { m.b = m.a; m.r = r } return }
    let from = 0, gap = 0; open.forEach((b, i) => { const g = i ? b - open[i - 1] : b + 2 * pi - open.at(-1); if (g > gap + 1e-6) { gap = g; from = i } })
    const round = gap < .25, start = open[from], n = list.length, turn = b => ((b - start) % (2 * pi) + 2 * pi) % (2 * pi); list.sort((a, b) => turn(a.a) - turn(b.a))
    if (round) { let x = 0, z = 0; list.forEach((m, i) => { const b = m.a - i / n * 2 * pi; x += Math.sin(b); z += Math.cos(b) }); const b0 = Math.atan2(x, z) + lead; list.forEach((m, i) => { m.b = b0 + i / n * 2 * pi; m.r = r + (m.wide - .5) * .4; m.slot = i }) }
    else list.forEach((m, i) => { m.b = open[(from + Math.floor((i + .5) / n * open.length)) % open.length] + lead * .4; m.r = r + (m.wide - .5) * .4; m.slot = i })
  }
  // A line abreast across a bearing, r out from the player, gap apart.
  function abreast(list, b, r, gap, deep = 0) { const n = list.length; list.sort((a, c) => wrap(a.a - b) - wrap(c.a - b)); list.forEach((m, i) => { m.b = b; m.r = r + deep * (i % 2); m.side = (i - (n - 1) / 2) * gap; m.slot = i }) }
  const stand = (m, role, mode, speed, look, may, urge = 0) => { m.role = role; m.mode = mode; m.pace = speed; m.look = look; m.may = may; m.urge = urge }
  // Hurry to a place, then shamble in it. Pilgrims come in surges, bolder when
  // you look away.
  function stride(m, away) {
    // Whoever is going round to your side does not dawdle on the way.
    const g = gaits[m.kind], lurch = m.kind === 'pilgrim' && !m.surge && m.role !== 'flank', keep = p.fast > .8 ? p.fast + g.walk : 0
    if (keep && away > .5) return Math.min(g.run, away > 1.3 ? g.run : keep)
    if (away > 1.3) return lurch ? g.run * (m.d < 6 ? .4 : .6) : g.run; return lurch ? g.walk * .55 : g.walk * .8
  }
  function ring(list) {
    // Shields do not circle. They come round to your front and stand square in it.
    const shields = list.filter(m => m.kind === 'warder'); if (shields.length) { abreast(shields, p.front, p.touch + 1.1, 1.3); for (const m of shields) stand(m, 'wall', 1, m.d > 5 ? gaits.warder.run : gaits.warder.walk * 1.1, 1, true, .4); list = list.filter(m => m.kind !== 'warder') }
    const inner = p.touch + .95, outer = p.touch + 2.45, order = [...list].sort((a, b) => (a.d + (a.wait > .8 ? 1.5 : 0) - (a.role === 'inner' ? .8 : 0)) - (b.d + (b.wait > .8 ? 1.5 : 0) - (b.role === 'inner' ? .8 : 0)))
    // With your back to a corner there is room for few. The rest wait in rows behind.
    const arc = r => { let n = 0; for (let i = 0; i < 32; i++) { const b = i / 32 * 2 * pi; if (free(p.x + Math.sin(b) * r, p.z + Math.cos(b) * r)) n++ } return Math.max(2, Math.floor(n / 32 * 2 * pi * r / 1.35)) }
    const size = Math.min(order.length, arc(inner), Math.max(3, Math.ceil(order.length * .34))), a = order.slice(0, size), b = order.slice(size)
    share(a, inner, spin * .42, order.length > 2 ? 1.9 : 4); watch(b)
    for (const m of a) stand(m, 'inner', 1, 0, 1, true, .4 + (m.off > 1.7 ? .5 : 0)); for (const m of b) stand(m, 'outer', 1, 0, 1, true, 0); chase(list)
  }
  // Whoever waits does it where you can see them: in rows across your front, a
  // few strides back, each on the side it is already on.
  function watch(list) {
    const left = [...list]; for (let row = 0; row < 4 && left.length; row++) {
      const r = p.touch + 3.4 + row * 1.35, spots = []; for (let k = -.85; k <= .86; k += 1.45 / r) { const b = p.front + k + (row % 2 ? .7 / r : 0) + spin * .04; if (free(p.x + Math.sin(b) * r, p.z + Math.cos(b) * r)) spots.push(b) }
      for (const b of spots) { if (!left.length) break; let best = 0; left.forEach((m, i) => { if (Math.abs(wrap(m.a - b)) < Math.abs(wrap(left[best].a - b))) best = i }); const [m] = left.splice(best, 1); m.b = b; m.r = r + (m.wide - .5) * .7; m.slot = 40 + row }
    }
    share(left, p.touch + 2.45, -spin * .34, 2.4)
  }
  // You are running and most are behind you: every third goes round to head you off.
  function chase(list) { if (!p.flight) return; list.filter(m => m.d > 2.8).sort((a, b) => a.i - b.i).forEach((m, i) => { if (i % 3 === 1) { m.side = ((i / 3 | 0) % 3 - 1) * 1.4; stand(m, 'cut', 4, gaits[m.kind].run, 0, true, .5) } }) }
  function order() {
    const all = pass(), brutes = all.filter(m => m.kind === 'bearer'), folk = all.filter(m => m.kind !== 'bearer'), age = state.age; for (const m of all) { m.side = 0; m.slot = -1 }
    if (state.play === 'ring') ring(folk)
    // Some hold your eye while the rest go round both sides. Then all come at once.
    if (state.play === 'pincer') {
      const fresh = folk.filter(m => m.role !== 'hold' && m.role !== 'flank').sort((a, b) => a.off - b.off)
      if (fresh.length) { const need = Math.max(1, Math.round(folk.length * .34)) - folk.filter(m => m.role === 'hold').length; fresh.forEach((m, i) => { m.role = i < need ? 'hold' : 'flank' }); const go = fresh.slice(Math.max(0, need)).sort((a, b) => a.rel - b.rel); go.forEach((m, i) => { m.wing = go.length === 1 ? Math.sign(m.rel) || 1 : i < go.length / 2 ? -1 : 1 }) }
      const hold = folk.filter(m => m.role === 'hold'), left = folk.filter(m => m.role === 'flank' && m.wing > 0), right = folk.filter(m => m.role === 'flank' && m.wing < 0), sprung = state.phase > 0
      abreast(hold, p.front, p.touch + (sprung ? 1 : 1.7), 1.4); for (const m of hold) stand(m, 'hold', 1, 0, 1, true, .2)
      for (const [list, way] of [[left, 1], [right, -1]]) list.forEach((m, i) => { m.b = p.front + way * (1.7 + .45 * i); m.r = p.touch + (sprung ? 1 : 2.6 + .5 * (i % 2)); m.slot = i; stand(m, 'flank', way > 0 ? 2 : 3, 0, 1, sprung, sprung ? 1 : 0); m.set = Math.abs(wrap(m.a - p.front)) > 1.15 && m.d < 6 })
      const flank = [...left, ...right]; if (!sprung && flank.length && (age > 3.2 || age > .6 && flank.filter(m => m.set).length >= flank.length * .7)) { state.phase = 1; state.age = 0; tell('push', { play: 'pincer' }) }
    }
    // Shields walk up side by side; the singers and the rest shelter behind.
    if (state.play === 'screen') {
      const shields = folk.filter(m => m.kind === 'warder'), rest = folk.filter(m => m.kind !== 'warder'), behind = [...live.filter(m => m.kind === 'cantor'), ...shields]; if (!shields.length) return begin('ring')
      let x = 0, z = 0; for (const m of behind) { x += m.x - p.x; z += m.z - p.z } const b = state.line ??= Math.atan2(x, z); state.line = wrap(b + clamp(wrap(Math.atan2(x, z) - b), -.06, .06))
      const r = Math.max(p.touch + 1, 5 - age * .9); abreast(shields, state.line, r, 1.18); for (const m of shields) stand(m, 'shield', 1, m.d > r + 2.5 ? gaits.warder.run : m.d > r + .2 ? gaits.warder.walk * 1.15 : gaits.warder.walk * .7, 1, true, .5)
      // The outermost half slip round the ends, each by the side it is already on.
      if (age > 1.2 && !rest.some(m => m.role === 'flank')) [...rest].sort((a, b) => Math.abs(wrap(b.a - state.line)) * b.d - Math.abs(wrap(a.a - state.line)) * a.d).slice(0, rest.length >> 1).forEach((m, i) => { m.role = 'flank'; m.wing = i % 2 ? -Math.sign(rest.wing) : (rest.wing = Math.sign(wrap(m.a - state.line)) || 1) })
      const wings = rest.filter(m => m.role === 'flank'), rear = rest.filter(m => m.role !== 'flank'); abreast(rear, state.line, r + 1.5, 1.1, .9); for (const m of rear) stand(m, 'sheltered', 1, 0, 1, true, .1)
      wings.forEach((m, i) => { const way = m.wing || 1; m.b = state.line + way * (1.5 + .3 * i); m.r = p.touch + (age > 3 ? 1 : 2.6); stand(m, 'flank', way > 0 ? 2 : 3, 0, 1, true, .6) })
    } else state.line = null
    // Draw up out of reach, scream, then run the whole length of you.
    if (state.play === 'stampede') {
      const pests = state.phase < 2 ? harry(folk) : [], herd = folk.filter(m => m.kind === 'pilgrim' && !pests.includes(m)), others = folk.filter(m => m.kind !== 'pilgrim'); ring([...others, ...pests])
      if (!state.phase && (!age || !state.run)) { const run = clearest(); state.run = run.b; state.from = clamp(run.d - 1, 5.5, 8.5) }
      const lanes = Math.min(4, Math.max(2, Math.ceil(herd.length / 3))), u = [Math.sin(state.run), Math.cos(state.run)]
      if (state.phase < 2) { const by = [...herd].sort((a, b) => a.across - b.across); by.forEach((m, i) => { m.lane = m.lane ?? (i % lanes - (lanes - 1) / 2); m.row ??= Math.floor(i / lanes) }) }
      for (const m of herd) {
        m.lane ??= 0; m.row ??= 0
        if (state.phase < 2) { m.b = state.run; m.r = state.from + m.row * 1.25; m.side = m.lane * 1.25; stand(m, 'muster', 0, 0, 1, m.d < 3.2, 0); m.set = Math.hypot(p.x + u[0] * m.r - m.x, p.z + u[1] * m.r - m.z) < 2.4 }
        else { stand(m, 'stampede', 0, gaits.pilgrim.run, 0, true, 1); m.b = state.run + pi; m.r = 5 - m.row * .4; m.side = -m.lane * 1.25; const on = (m.x - p.x) * u[0] + (m.z - p.z) * u[1]; m.set = on < -1.5 }
      }
      const set = herd.filter(m => m.set).length; if (herd.length < 3) return begin('ring')
      if (state.phase === 0 && (set >= herd.length * .65 || age > 2.3)) { state.phase = 1; charge = .5; const a = herd[0]; tell('push', { play: 'stampede', x: a.x, z: a.z }); tell('howl', { kind: 'pilgrim', x: a.x, z: a.z }) }
      else if (state.phase === 2 && (set >= herd.length * .6 || age > 3)) begin('ring')
    } else for (const m of folk) m.lane = m.row = undefined
    if (state.play === 'gather') { const pests = harry(folk), rest = folk.filter(m => !pests.includes(m)); ring(pests); let x = 0, z = 0; for (const m of rest) { x += Math.sin(m.a); z += Math.cos(m.a) } const b = Math.atan2(x, z), gap = Math.min(.42, 4 / Math.max(1, rest.length)); [...rest].sort((a, c) => wrap(a.a - b) - wrap(c.a - b)).forEach((m, i, l) => { m.b = b + (i - (l.length - 1) / 2) * gap; m.r = 4.8 + (i % 2) * 1.1; m.slot = i; stand(m, 'gather', 1, 0, 1, m.d < 3.2, 0) }) }
    // A brute has gone down in front of them. Give ground, and the player a breath.
    if (state.play === 'rout') for (const m of folk) { if (!m.spot || m.role !== 'rout') m.spot = refuge(m); stand(m, 'rout', 0, m.kind === 'pilgrim' ? gaits.pilgrim.run * .95 : gaits.warder.walk, m.kind === 'pilgrim' && m.d > 2 ? 0 : 1, false, 0) }
    // Brutes come from the front, where you can see them, and leave themselves a run-up.
    brutes.forEach((m, i) => { m.stay = (m.stay ?? 2 + rnd() * 3) - .1; if (m.stay < 0) { m.long = !m.long; m.stay = m.long ? 3 : 5 } const b = m.a + clamp(wrap(p.front + (i - (brutes.length - 1) / 2) * 1.3 - m.a), -.5, .5) * (m.off > 1.2 ? 1 : .35); m.b = b; m.r = m.long ? 6.4 : p.touch + 1; m.slot = i; stand(m, 'brute', 0, m.d > m.r + 2 ? gaits.bearer.run : gaits.bearer.walk, 1, true, .6) })
  }
  // The nearest one or two keep at you while the others draw up, so that a plan
  // being laid is never a rest.
  const harry = list => { const l = list.filter(m => m.kind === 'pilgrim'); return l.length < 5 ? [] : l.sort((a, b) => a.d - (a.pest ? 2 : 0) - b.d + (b.pest ? 2 : 0)).slice(0, l.length > 7 ? 2 : 1).map(m => (m.pest = true, m)) }
  function refuge(m) {
    let best = [m.x, m.z], top = -99; for (let i = 0; i < 14; i++) { const b = m.a + (rnd() - .5) * 2.6, r = 7.5 + rnd() * 4, x = clamp(p.x + Math.sin(b) * r, .7 - half, half - .7), z = clamp(p.z + Math.cos(b) * r, near + .8, end - .8); if (!free(x, z)) continue; const w = Math.hypot(x - p.x, z - p.z) - .35 * Math.hypot(x - m.x, z - m.z); if (w > top) { top = w; best = [x, z] } }
    return best
  }
  // ---- Those with a mind of their own
  // Singers want to see you from afar, with shields between, and not two together.
  function sing(m) {
    const g = gaits.cantor, choir = live.filter(o => o !== m && o.kind === 'cantor'), shields = live.filter(o => o.kind === 'warder'), worth = (x, z) => {
      const r = Math.hypot(x - p.x, z - p.z), b = Math.atan2(x - p.x, z - p.z); let w = (seen(x, z) ? 3.4 : 0) - Math.abs(r - 8) * .55 - 2 * f32[DREAD + at(x, z)] - .16 * Math.hypot(x - m.x, z - m.z)
      for (const o of choir) w -= Math.max(0, 3.2 - Math.hypot(x - o.tx, z - o.tz)) * .8; for (const o of shields) w += 1.1 * Math.max(0, Math.cos(b - o.a) - .7) * (r > o.d ? 3 : 0)
      return w - Math.max(0, 4.5 - r) * 2
    }
    m.left -= .1; m.sing ??= -99
    if (!m.spot || m.left < 0 || !free(m.spot[0], m.spot[1])) {
      m.left = .5 + rnd() * .3; // After a verse, sing the next from somewhere else.
      let best = m.spot && free(...m.spot) ? worth(...m.spot) + (m.sung ? -2.5 : .9) : -99; m.sung = false
      for (let i = 0; i < 12; i++) { const b = rnd() * 2 * pi, r = 5.5 + rnd() * 5, x = p.x + Math.sin(b) * r, z = p.z + Math.cos(b) * r; if (!free(x, z)) continue; const w = worth(x, z); if (w > best) { best = w; m.spot = [x, z] } }
      m.spot ??= refuge(m)
    }
    // Back off facing you; only turn and run when you are nearly on top of it.
    const away = Math.hypot(m.spot[0] - m.x, m.spot[1] - m.z), close = m.d < 3.4; if (close) m.fled = 1; else if (m.d > 5) m.fled = 0
    stand(m, 'singer', 0, m.fled || away > 4 ? g.run : m.d < 6 ? g.back : g.walk, m.fled || away > 4 ? 0 : 1, m.sight && m.d > 2.4 && m.d < 14, .3)
  }
  // Wicks come the way you are not looking, never in a bunch.
  function burn(m) { const g = gaits.wick, a = m.aimed ? .9 * m.way : 0; m.b = m.a + a; m.r = m.aimed && m.d > 3 ? m.d - 1.2 : 0; m.side = 0; stand(m, 'runner', m.d > 3.5 ? (m.off < 1 ? (m.way > 0 ? 2 : 3) : 1) : 1, g.run, 0, m.d < 2.6, 1) }
  // The pack is never still. It circles, darts in and peels off, breaks when the
  // gun comes round and goes for your back.
  function prowl(m, pack) {
    const g = gaits.vastling, closers = pack.filter(o => o.mood === 'close').length, wide = Math.min(5.2, Math.max(3.8, half - .9)) + (m.wide - .5); m.left -= .1; m.side = 0
    if (m.aimed && m.mood !== 'scatter' && (p.gun > .5 || (m.held = (m.held ?? 0) + .1) > .3) && !(m.mood === 'close' && m.d < 2.6)) { m.mood = 'scatter'; m.left = .55 + rnd() * .35; m.held = 0; m.way = m.rel > 0 ? 1 : -1; const b = p.aim + pi + m.way * (.95 + .4 * rnd()), r = Math.max(4, m.d + .6), x = p.x + Math.sin(b) * r, z = p.z + Math.cos(b) * r; if (!inside(x, z)) m.way *= -1; m.b = p.aim + pi + m.way * 1.1; m.r = r; tell('scatter', { kind: 'vastling', x: m.x, z: m.z }) }
    else if (m.left <= 0) {
      if (m.mood === 'circle' && (m.off > 1.5 || p.backed) && closers < 2) { m.mood = 'close'; m.left = 2.2 } else if (m.mood === 'circle' && rnd() < .6) { m.mood = 'feint'; m.left = 1.1 } else { m.mood = 'circle'; m.left = 1.1 + rnd() * 1.7; if (rnd() < .3) m.way *= -1 }
    }
    // No turn to bite came? Then do not stand there waiting to be hit.
    if (m.mood === 'close' && m.d < p.touch + 1.2 && (m.lurk = (m.lurk ?? 0) + .1) > .7) { m.mood = 'circle'; m.left = 1; m.lurk = 0 }
    if (m.mood === 'close' && m.off < .7 && !p.backed) { m.mood = 'circle'; m.left = .8 }
    if (m.mood === 'feint' && m.d < p.touch + 2.2) { m.mood = 'circle'; m.left = 1 + rnd(); m.r = wide }
    if (m.mood === 'scatter') return stand(m, 'scatter', 0, g.run, 0, false, 0)
    if (m.mood === 'close') { m.b = m.a + clamp(wrap(p.front + pi - m.a), -.4, .4); m.r = p.touch + .7; return stand(m, 'back', m.d > 5 ? 4 : 1, g.run * .92, 0, true, 1.4) }
    if (m.mood === 'feint') { m.b = m.a + m.way * .25; m.r = p.touch + 1.8; return stand(m, 'feint', 1, g.run * .9, 0, m.off > 1, .5) }
    // Lead the body round the circle; if stone or wall shuts the way, turn about.
    let lead = 0; for (const k of [.8, .55, 1.1]) for (const r of [wide, wide - 1, wide - 1.9]) if (!lead && free(p.x + Math.sin(m.a + m.way * k) * r, p.z + Math.cos(m.a + m.way * k) * r, .42)) { lead = k; m.r = r }
    if (!lead) { m.shut = (m.shut ?? 0) + 1; if (m.shut > 1) { m.way *= -1; m.shut = 0 } lead = .8; m.r = wide - 1.6 } else m.shut = 0
    let next = 9; for (const o of pack) if (o !== m && o.mood === 'circle') { const k = wrap(o.a - m.a) * m.way; if (k > 0) next = Math.min(next, k) }
    m.b = m.a + m.way * lead; stand(m, 'circle', 0, m.d > 8 ? g.run : Math.min(g.run, Math.max(g.run * (next < .7 ? .5 : .68), p.flight ? p.fast + 1.8 : 0)), 0, (m.off > 1.2 || p.backed) && m.d < 6, .3)
  }
  // ---- One frame
  function step(dt, view) {
    const { player, foes, zones = [] } = view; if (foes.length > FOES) throw RangeError('Too many foes')
    p.x = player.x; p.z = player.z; p.vx = player.vx ?? 0; p.vz = player.vz ?? 0; p.aim = player.aim ?? player.yaw ?? 0; p.health = player.health ?? 1; p.room = player.room ?? .62; p.touch = p.room + .4
    p.gun = player.firing || player.clip === 'fire' ? 1 : player.aiming ? .6 : .15; const fast = Math.hypot(p.vx, p.vz); p.fast = fast; p.away = fast > 4 ? (p.away ?? 0) + dt : Math.max(0, (p.away ?? 0) - dt * 2); p.still = fast < .6 ? p.still + dt : 0
    // Plans are laid by a front that follows your eye slowly, so spinning on the
    // spot does not whirl everybody round with you.
    p.front = wrap(p.front + clamp(wrap(p.aim + pi - p.front), -1.2 * dt, 1.2 * dt)); state.age += dt; think -= dt; howl -= dt; broke -= dt; if ((flip -= dt) < 0) { spin = -spin; flip = 5 + rnd() * 5 }
    if (charge > 0 && (charge -= dt) <= 0 && state.play === 'stampede') { state.phase = 2; state.age = 0 }
    // Somewhere open ahead of a player on the run, to be waited at.
    p.flight = false; if (fast > 2.2) for (const t of [1.7, 1.3, .9]) if (!p.flight && free(p.x + p.vx * t, p.z + p.vz * t)) { p.flight = true; p.cx = p.x + p.vx * t; p.cz = p.z + p.vz * t }
    live = []; let fell = false
    foes.forEach((f, i) => {
      const m = minds[i]; if (f.out) { if (!m.gone && leads[m.kind]) fell = true; m.gone = true; return }
      if (m.gone !== false || m.kind !== f.kind) enter(m, f, i)
      const was = m.busy; m.busy = !!(f.move || f.gripped || f.reel > 0 || f.daze > 0 || f.flung > 0 || f.down > 0 || f.check > 0 || f.act && f.act !== 'roam'); m.cried += dt; m.flee = f.flee > 0; m.rush = !!f.rush; m.swing = f.move ? !f.landed : !(f.dig > 0) && !!f.act && !['roam', 'reel', 'gripped'].includes(f.act); if (was && !m.busy && m.kind === 'cantor') { m.sung = true; m.left = 0 } m.rising = (f.rise ?? 0) > 0; const x = f.x - p.x, z = f.z - p.z
      // Asked to walk but going nowhere? Something has it pinned, so think again.
      const went = Math.hypot(f.x - m.x, f.z - m.z) / Math.max(dt, 1e-3), sent = Math.hypot(advice[i].vx, advice[i].vz); m.stuck = !m.busy && !m.rising && sent > .8 && went < sent * .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2)
      // The campaign can send a singer to a hiding place for a moment.
      if (f.spot && m.kind === 'cantor') { m.spot = f.spot; m.left = f.stay || 2; f.spot = null }
      m.post = f.guard ? [f.guard.x, f.guard.z] : f.post; m.posted = !!f.guard || !!f.post && Math.hypot(p.x - f.post[0], p.z - f.post[1]) > 11; m.x = f.x; m.z = f.z; m.d = Math.hypot(x, z); m.a = Math.atan2(x, z); m.rel = wrap(m.a - p.aim - pi); m.off = Math.abs(m.rel); m.across = x * Math.cos(p.aim) - z * Math.sin(p.aim); m.wait = f.wait ?? 0; m.sight = f32[FOE + i * WIDE + 24] > .5
      m.aimed = m.sight && m.off < 1.2 && m.d < 20 && Math.abs(Math.sin(m.rel)) * m.d < .85; m.seen = m.off < .85 && m.sight ? 1.3 : m.seen - dt
      if ((m.beat -= dt) < 0) { m.surge = !m.surge; m.beat = m.surge ? .7 + rnd() * .9 + (m.off > 1.2 ? .8 : 0) : .25 + rnd() * .4 + (m.off < .6 && m.d < 6 ? .35 : 0) }
      if (!m.rising) live.push(m)
    })
    const melee = pass(); if (fell && broke <= 0 && melee.length > 2) { broke = 14; begin('rout'); tell('rout', {}) }
    if (think <= 0) {
      think = .1; const age = state.age, play = state.play
      if (play === 'rout' && age > lasts.rout[1]) begin('gather')
      else if (play === 'gather' && age > most('gather')) begin(plan())
      else if (play === 'ring' && age > most('ring')) { const next = plan(); if (next === 'ring') state.age = 0; else begin(next) }
      else if (play === 'pincer' && state.phase && age > 4 || play === 'screen' && age > most('screen')) begin('ring')
      // No use drawing up in ranks for someone who will not stand still.
      else if (p.away > .6 && (play === 'gather' || play === 'pincer' && !state.phase || play === 'stampede' && state.phase < 2)) begin('ring')
      // With your back to a wall nothing can get behind you, so they stop trying.
      p.backed = !free(p.x - Math.sin(p.front) * 2.2, p.z - Math.cos(p.front) * 2.2)
      order(); const pack = live.filter(m => m.kind === 'vastling')
      // A ringer keeps to its bell unless you come for it.
      for (const m of live) if (m.posted) { m.spot = m.post; m.side = 0; stand(m, 'post', 0, gaits[m.kind].run, 1, false, 0) }
      // Scattered when their mother falls; or the last of them, who come to you.
      else if (m.flee) { if (m.role !== 'rout') m.spot = refuge(m); stand(m, 'rout', 0, gaits[m.kind].run, 0, false, 0) } else if (m.rush && m.kind !== 'cantor' && m.d > p.touch + 1.6) { m.b = m.a; m.r = p.touch; m.side = 0; stand(m, 'rush', 0, gaits[m.kind].run, 0, true, 1) } else if (m.kind === 'vastling') prowl(m, pack); else if (m.kind === 'cantor') sing(m); else if (m.kind === 'wick') burn(m); else if (m.kind === 'prior') { m.b = m.a; m.r = p.touch + 1.7; stand(m, 'prior', 0, m.d > 6 ? gaits.prior.run : gaits.prior.walk, 1, true, 1) }
    }
    // Hand it all to Blood.
    u32[0] = foes.length; f32[14] = dt; f32.set([p.x, p.z, p.vx, p.vz, -Math.sin(p.aim), -Math.cos(p.aim), p.room, 3.4, p.gun, p.cx ?? p.x, p.cz ?? p.z, p.flight ? 1 : 0], 16); let n = 0
    const zone = (x, z, r, k) => { if (n < 48) f32.set([x, z, r, k], ZONE + 4 * n++) }
    for (const o of zones) if (o.box) {
      // A long fire or a falling pillar is laid down as a row of discs.
      const [x, z, w, d, yaw = 0] = o.box, long = Math.max(w, d), r = Math.min(w, d) + .15, a = yaw + (w > d ? pi / 2 : 0), many = Math.max(1, Math.ceil(long / Math.max(.7, r)))
      for (let i = 0; i < many; i++) { const t = ((i + .5) / many * 2 - 1) * long; zone(x + Math.sin(a) * t, z + Math.cos(a) * t, r, .45 + .55 * (o.k ?? 1)) }
    } else if (!o.wave) zone(o.x, o.z, o.r ?? o.radius ?? 1, .45 + .55 * (o.k ?? 1))
    foes.forEach((f, i) => {
      const o = FOE + i * WIDE, m = minds[i]; f32[o] = f.out ? 0 : 1; if (f.out) return
      const g = gaits[f.kind], busy = m.busy || m.rising, vx = f.mx ?? (Math.sin(f.yaw) * (f.fwd ?? 0) + Math.cos(f.yaw) * (f.side ?? 0)), vz = f.mz ?? (Math.cos(f.yaw) * (f.fwd ?? 0) - Math.sin(f.yaw) * (f.side ?? 0))
      // Nobody stands in front of a brute with its head down.
      if (f.act === 'rush' && !f.landed) for (let k = 1; k < 5; k++) zone(f.x + Math.sin(f.yaw) * k * 1.6, f.z + Math.cos(f.yaw) * k * 1.6, .9, .9)
      let x = f.x, z = f.z; const own = m.kind === 'cantor' || m.role === 'rout' || m.role === 'post'
      if (own && m.spot) [x, z] = m.spot; else if (m.role) {
        // Aim for where the player will be by the time this one arrives.
        const b = m.b, side = m.side ?? 0, soon = Math.min(.9, m.d / (g.run + 1)) * .85, cut = m.role === 'cut' && p.flight, r = cut ? .6 : m.r, ox = cut ? p.cx : p.x + p.vx * soon, oz = cut ? p.cz : p.z + p.vz * soon; x = ox + Math.sin(b) * r + Math.cos(b) * side; z = oz + Math.cos(b) * r - Math.sin(b) * side
        x = clamp(x, .15 - half, half - .15); z = clamp(z, near + .2, end - .2)
        // A place in a tomb or in fire is no place: slide round to the nearest that is.
        if (!free(x, z, g.room)) for (const k of [.3, -.3, .6, -.6, .95, -.95, 1.4, -1.4]) { const u = ox + Math.sin(b + k) * r + Math.cos(b + k) * side, w = oz + Math.cos(b + k) * r - Math.sin(b + k) * side; if (free(u, w, g.room)) { x = u; z = w; break } }
      }
      // A tempting firing lane on the far side of a locked gate is
      // unreachable. Even a failed slot search must stay in this room.
      if (map.bounds && !inside(x, z)) { x = p.x; z = p.z }
      m.tx = x; m.tz = z; const away = Math.hypot(x - f.x, z - f.z), pace = m.pace || stride(m, away), quick = pace > g.walk * 1.35 && away > 1.3
      // Far off, face the way you run. Close in, keep your eyes on the prey.
      const look = m.look && !(quick && m.role !== 'shield') ? 1 : 0
      const size = field ? f.size ?? 1 : 1, room = g.room * size
      const girth = size > 1 ? Math.max(g.girth, 1.1 + room) : g.girth
      f32.set([1, busy ? 1 : 0, f.x, f.z, vx, vz, f.yaw, room, girth, g.mass * size, x, z, pace * able(f) * (m.stuck > .5 ? .8 : 1), m.stuck > .5 ? 0 : m.mode, look, g.nerve, g.acc, g.brake, g.turn, g.fast, g.side, g.back, look ? 0 : g.carve, g.limber], o)
    })
    u32[5] = n; e.hunt(base, 1)
    // Whoever comes from out of sight says so first, and strikes only after that.
    state.threats = []
    const cry = m => { howl = .45; for (const o of live) if (o === m || o.off > .85 && o.d < 9 && Math.abs(wrap(o.a - m.a)) < .5) o.cried = 0; tell('howl', { kind: m.kind, x: m.x, z: m.z, behind: true }) }
    // A blow begun out of sight is always heard, whatever else has just been.
    for (const m of live) if (m.swing && m.off > .85 && m.cried > 1.6) cry(m)
    for (const m of [...live].sort((a, b) => a.d - b.d)) {
      const v = Math.hypot(advice[m.i].vx, advice[m.i].vz), nearing = m.swing || m.d < 3.6 || m.d < 9 && v > 1.5 && (advice[m.i].vx * Math.sin(m.a) + advice[m.i].vz * Math.cos(m.a)) < -.8
      if (m.off < .85 || m.kind === 'cantor' && !m.may && !m.swing || !nearing) { if (m.off < .85) m.told = 0; else m.told = Math.max(0, m.told - dt * .5); continue }
      if (!m.told && m.seen <= 0 && m.cried > 2 && howl <= 0) cry(m)
      // Its time runs only once it has been heard, or was seen a moment ago.
      if (m.told || m.seen > 0 || m.cried <= 2) m.told += dt; state.threats.push({ i: m.i, kind: m.kind, turn: -m.rel, d: m.d, k: m.swing ? 1 : clamp(1 - (m.d - p.touch) / 8, .1, .9) })
    }
    state.threats.sort((a, b) => (b.k === 1) - (a.k === 1) || a.d - b.d); state.threats.length = Math.min(5, state.threats.length)
    foes.forEach((f, i) => {
      const o = FOE + i * WIDE, m = minds[i], a = advice[i]; if (f.out) { a.vx = a.vz = 0; a.wantsToAttack = false; a.role = 'idle'; return }
      a.vx = f32[o + 4]; a.vz = f32[o + 5]; a.face = f32[o + 6]; a.sight = f32[o + 24] > .5; a.left = f32[o + 25]; a.turn = f32[o + 26]; a.danger = f32[o + 28]; a.role = m.rising ? 'rising' : m.role ?? 'idle'; a.slot = m.slot
      if (m.busy || m.rising) a.vx = a.vz = 0
      a.wantsToAttack = !m.busy && !m.rising && m.may && (m.off < .85 || m.seen > 0 || m.told > .55) && (m.kind !== 'cantor' || a.sight); a.urge = m.urge + (m.off > 1.7 ? .3 : 0)
    })
    return advice
  }
  reset()
  // lay(map) after a wall falls or a gate opens; free(x, z) tests a spot for spawning.
  return { step, reset, lay: next => lay(next, false), free, state, minds, plan: begin, seen, distance: (x, z, kind = 1) => f32[HEAT + 2 * FLOOR + (kind - 1) * FLOOR + at(x, z)], danger: (x, z) => [f32[HEAT + at(x, z)], f32[DREAD + at(x, z)]] }
}
