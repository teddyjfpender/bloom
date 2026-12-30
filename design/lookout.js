// Where the camera can hang without entering stone or losing the fighter. Pure
// sums on the plan in afterglow/maps.js, so it costs almost nothing a frame and
// tests can walk it everywhere without a screen.
//
//   const lookout = createLookout(map)
//   lookout.cast(state, from, way, far)   metres along unit `way` before stone, or far
//   lookout.seat(state, { body, pivot, eye, dt, snap })
//
// state is createArena().state: what stands now. body is the fighter's [x, z],
// pivot what the camera looks at, eye where it would like to be, both [x, y, z].
// seat answers { pivot, eye, look, posts }: look is what to aim at, which differs
// from the pivot only when there is no room behind and the camera has to climb.
// posts are the pillars, [x, z, k], where k is how much of one to thin away: a
// lone pillar never stops the camera or pushes it in, it stands aside instead.
// lens is the radius of the ball the camera must fit in.
const CLOSING = 10, RUSH = 34, lens = .30, roomy = 1.9, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), always = 99
// How tall each thing stands, in metres, as sculpted in design/forge/land.blood.
export const tall = { tomb: 1.45, altar: 1.9, foot: .85, keystone: 1.5, drum: 1.55, screen: 2.2, rim: 2.1 }
export const brazier = 5.2
export function createLookout(map) {
  const [half, near, far] = map.hall, props = map.props ?? [], shut = new Set(props.filter(p => p.kind === 'screens').flatMap(p => p.walls))
  // The outer wall and the yard beyond it. Nothing past the bounds is the
  // camera's business: the aisles stand there.
  const rim = [[-half - 1.5, (near + far) / 2, .65, (far - near) / 2 + 2, 0, tall.rim], [half + 1.5, (near + far) / 2, .65, (far - near) / 2 + 2, 0, tall.rim], [0, near - 1.5, half + 2, .65, 0, tall.rim], [0, far + 1.5, half + 2, .65, 0, tall.rim]], bounds = [half + 4.4, near - 5, far + 5]
  // Hung out of reach: braziers on the walls and the bell in its niche. The last
  // number is how high their undersides are.
  const hung = [...(map.braziers ?? []).filter(([x]) => Math.abs(x) > 1).map(([x, z]) => [x + (x < 0 ? .62 : -.62), z, .55, brazier + .9, false, brazier - 1]), ...props.filter(p => p.kind === 'bell').map(p => [p.x, p.z - .68, 1, 4.7, false, 2.5])]
  let laid = -1, from = null, boxes = [], discs = []
  // Anything that turns state.turn over is noticed; so is a different night.
  function lay(state) {
    if (state.turn === laid && state.stones === from) return; laid = state.turn; from = state.stones; discs = []
    boxes = [...rim, ...(map.walls ?? []).flatMap((w, i) => shut.has(i) ? state.walls.includes(w) ? [[...w, tall.screen]] : [] : [[...w, always]])]
    map.stones.forEach(([x, z], i) => discs.push([x, z, 1.1, i === map.stones.length - 1 ? tall.altar : tall.tomb]))
    for (const w of state.walls) if (!map.walls?.includes(w)) boxes.push([...w, tall.drum]) // a fallen pillar
    for (const b of hung) discs.push(b)
    for (const p of props) { const s = state.props.find(q => q.id === p.id)?.state; if (p.kind === 'pillar') { discs.push([p.x, p.z, 1.1, tall.foot]); if (s === 'standing' || s === 'cracked' || s === 'falling') discs.push([p.x, p.z, .84, always, true]) } if (p.kind === 'keystone' && s === 'fallen') discs.push([p.x, p.z, 1.1, tall.keystone]) }
  }
  // Discs are [x, z, radius, top, lone pillar?, underside], boxes [x, z, half
  // width, half depth, yaw, top]. The stretch of a line over a shape's plan, or null.
  function across(s, box, ox, oz, dx, dz, pad) {
    if (!box) { const x = ox - s[0], z = oz - s[1], r = s[2] + pad, a = dx * dx + dz * dz; if (a < 1e-9) return x * x + z * z < r * r ? [-1e9, 1e9] : null; const b = x * dx + z * dz, d = b * b - a * (x * x + z * z - r * r); if (d <= 0) return null; const q = Math.sqrt(d); return [(-b - q) / a, (-b + q) / a] }
    const [x, z, w, d, yaw] = s, c = Math.cos(yaw), e = Math.sin(yaw), px = ox - x, pz = oz - z; let a = -1e9, b = 1e9
    for (const [o, v, h] of [[c * px - e * pz, c * dx - e * dz, w + pad], [e * px + c * pz, e * dx + c * dz, d + pad]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(o) >= h) return null; continue } const m = (-h - o) / v, n = (h - o) / v; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)) }
    return a < b ? [a, b] : null
  }
  // First touch of one shape by a ball moving from o along the unit way.
  function touch(s, box, [ox, oy, oz], [dx, dy, dz], pad) {
    const span = across(s, box, ox, oz, dx, dz, pad); if (!span || span[1] <= 0) return Infinity
    const top = (box ? s[5] : s[3]) + pad * .5 - oy, low = (box ? -9 : (s[5] ?? -9) - pad * .5) - oy; let [a, b] = span
    if (Math.abs(dy) < 1e-9) { if (top <= 0 || low >= 0) return Infinity } else { a = Math.max(a, Math.min(top / dy, low / dy)); b = Math.min(b, Math.max(top / dy, low / dy)) }
    return a < b && b > 0 ? Math.max(0, a) : Infinity
  }
  function meet(o, way, far, pad, shafts = true) { let best = far; for (const s of boxes) best = Math.min(best, touch(s, true, o, way, pad)); for (const s of discs) if (shafts || !s[4]) best = Math.min(best, touch(s, false, o, way, pad)); return best }
  const list = v => Array.isArray(v) ? v : [v.x, v.y, v.z]
  // shafts: whether lone pillars stop the line.
  function cast(state, o, way, far, pad = lens, shafts = true) { lay(state); return meet(list(o), list(way), far, pad, shafts) }
  // How far a point stands from the nearest wall tall enough to fill the picture.
  function gap(x, y, z) { let g = roomy; for (const [a, b, w, d, yaw, top] of boxes) { if (top < y) continue; const c = Math.cos(yaw), e = Math.sin(yaw), u = Math.abs(c * (x - a) - e * (z - b)) - w, v = Math.abs(e * (x - a) + c * (z - b)) - d; g = Math.min(g, Math.hypot(Math.max(0, u), Math.max(0, v))) } return g }
  // Pillars in front of the fighter, or so near the lens that they would fill a
  // side of the picture. It follows from where things stand, so it cannot pop.
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }, posts = props.filter(p => p.kind === 'pillar').map(p => [p.x, p.z, 0])
  function part([ex, , ez], bx, bz, ease) {
    const dx = bx - ex, dz = bz - ez, l = Math.hypot(dx, dz) || 1
    for (const o of posts) { let k = 0; if (discs.some(s => s[4] && s[0] === o[0] && s[1] === o[1])) { const x = o[0] - ex, z = o[1] - ez, along = (x * dx + z * dz) / l, off = Math.abs(x * dz - z * dx) / l; k = Math.max(smooth(1.9, 1.2, off), smooth(4.4, 3.1, Math.hypot(x, z))) * smooth(l + .5, l - .4, along) } o[2] += (k - o[2]) * ease }
    return posts
  }
  // The camera's own memory: how much of its reach it is using.
  let reach = 1, side = 1, chosen = 1, was = null, pace = [0, 0], faced = 0, swing = 0
  function seat(state, { body: [bx, bz], pivot, eye, dt = 1 / 60, snap = false }) {
    lay(state); const ease = rate => snap ? 1 : 1 - Math.exp(-dt * rate), back = eye.map((v, i) => v - pivot[i])
    // How far back from a point the walls and the bounds let it go, lone pillars aside.
    const long = Math.hypot(...back) || 1, way = back.map(v => v / long), level = Math.hypot(way[0], way[2])
    const behind = (p, way_ = way) => { let d = meet(p, way_, long, lens, false); for (let i = 0; i < 3; i++) { const o = p[i], v = way_[i], [lo, hi] = i ? i === 1 ? [.2, 99] : [bounds[1], bounds[2]] : [-bounds[0], bounds[0]]; if (v > 1e-6) d = Math.min(d, (hi - o) / v); if (v < -1e-6) d = Math.min(d, (lo - o) / v) } return Math.max(0, d) }
    // First out to the shoulder, which may be up against a wall. Where that side
    // has no room behind it either, or a wall would fill that side of the picture,
    // the camera comes in over the head instead.
    const out = [pivot[0] - bx, pivot[2] - bz], wide = Math.hypot(...out), over = k => [bx + out[0] * k, pivot[1], bz + out[1] * k], room = wide > 1e-4 ? Math.min(1, meet(over(0), [out[0] / wide, 0, out[1] / wide], wide, lens) / wide) : 1
    let most = -1, pick = 1; for (const k of [1, .8, .6, .4, .2, 0]) { const q = over(room * k), d = behind(q), e = q.map((v, i) => v + way[i] * Math.min(d, long)), worth = Math.min(d * level, 3.2) + 2.6 * Math.min(gap(...e), gap(...q.map((v, i) => (v + e[i]) / 2))) + .5 * k + (k === chosen ? .15 : 0); if (worth > most + 1e-6) { most = worth; pick = k } }
    chosen = pick; const lean = room * pick
    side += (lean - side) * ease(lean < side ? 12 : 4); side = Math.min(side, room)
    // Where the shoulder grazes a corner, slide it in just far enough at once: a
    // hand's width sideways is far less of a jolt than losing the whole distance.
    const from = side, free = behind(over(lean)); for (let i = 1; i <= 10 && behind(over(side)) < free - .6; i++) side = from + (lean - from) * i / 10
    const p = over(side), hard = behind(p)
    // The fighter stands beside that line, so ask that it is seen as well.
    const seen = r => { const to = p.map((v, i) => v + way[i] * r - [bx, p[1] - .5, bz][i]), l = Math.hypot(...to) || 1; return meet([bx, p[1] - .5, bz], to.map(v => v / l), l, .06, false) >= l - 1e-6 }
    const open = r => { for (let i = 0; i < 14 && !seen(r); i++) r *= .8; return r }
    let want = open(hard) / long
    // Look half a second ahead along the way the fighter is going and the way
    // the view is turning, so the camera is already coming in when a corner cuts
    // across behind it. It starts just early enough to come in at a steady pace.
    const facing = Math.atan2(way[0], way[2]); if (snap || !was) { pace = [0, 0]; swing = 0 } else { const by = Math.atan2(Math.sin(facing - faced), Math.cos(facing - faced)); swing += (clamp(by / dt, -8, 8) - swing) * (1 - Math.exp(-dt * 18)); const k = 1 - Math.exp(-dt * 12), cap = v => clamp(v / dt, -9, 9); pace = [pace[0] + (cap(bx - was[0]) - pace[0]) * k, pace[1] + (cap(bz - was[1]) - pace[1]) * k] }
    was = [bx, bz]; faced = facing; const fast = Math.hypot(...pace)
    if (fast > .5 || Math.abs(swing) > .4) for (const t of [.09, .18, .27, .36, .46, .56]) {
      const go = fast > .5 ? [pace[0] / fast, 0, pace[1] / fast] : [0, 0, 0], d = fast > .5 ? Math.min(fast * t, meet(over(0), go, fast * t, lens)) : 0, c = Math.cos(swing * t), e = Math.sin(swing * t), about = (x, z) => [x * c + z * e, z * c - x * e]
      const [ox, oz] = about(out[0] * side, out[1] * side), [wx, wz] = about(way[0], way[2]), q = [bx + ox + go[0] * d, pivot[1], bz + oz + go[2] * d]; want = Math.min(want, Math.max(.12, (behind(q, [wx, way[1], wz]) + CLOSING * t) / long)) }
    const before = reach; reach = want < reach ? reach + (want - reach) * ease(16) : reach + (want - reach) * ease(5);
    // Where a corner cuts across too late to see coming, the camera still comes in
    // at a pace the eye can follow. It may be inside the block for a few frames, and
    // the great blocks thin away near the lens, so what is seen is the fight.
    const least = hard / long; if (reach > least) reach = snap ? least : Math.max(least, Math.min(reach, before - RUSH * dt / long))
    // No room behind? Climb, and look down past the shoulder at what is ahead.
    const flat = reach * long * level, k = clamp((2.5 - flat) / 1.9, 0, 1), lift = k * k * (3 - 2 * k), l = Math.hypot(back[0], back[2]) || 1, at = p.map((v, i) => v + way[i] * reach * long)
    at[1] = Math.max(at[1], .2); at[1] += lift * clamp(3.9 - at[1], 0, 1.35)
    // Whatever else, the fighter's head stays in the picture. The view should open
    // by 16 degrees as tight goes to 1, which is what lets it look further ahead.
    const look = [p[0] - back[0] / l * .9 * lift, p[1] - .35 * lift, p[2] - back[2] / l * .9 * lift], unit = q => { const v = q.map((c, i) => c - at[i]), n = Math.hypot(...v) || 1; return v.map(c => c / n) }
    if (lift > 0) { const a = unit(look), b = unit([bx, p[1] - .35, bz]), turn = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)), most = .35 + .14 * lift, k = turn > most ? 1 - most / turn : 0; if (k) { const m = Math.sin(turn) || 1, u = Math.sin((1 - k) * turn) / m, w = Math.sin(k * turn) / m; for (let i = 0; i < 3; i++) look[i] = at[i] + a[i] * u + b[i] * w } }
    return { pivot: p, eye: at, look, tight: lift, posts: part(at, bx, bz, ease(12)) }
  }
  return { cast, seat, reset() { reach = side = chosen = 1; laid = -1; was = null } }
}
