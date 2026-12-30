// The camera in play: where it may hang, where it would see best a moment from
// now, and how it gets there. Pure sums on the plan in afterglow/maps.js, so it
// costs little and tests can walk it everywhere without a screen.
//
//   const lookout = createLookout(map)
//   lookout.cast(state, from, way, far)   metres along unit `way` before stone, or far
//   lookout.ride(state, { play, view, tall, bulk, aspect, dt, snap, still, kills })
//
// state is createArena().state: what stands now. play is createPlay().state and
// view the player's own { azimuth, elevation, distance, shoulder, calm }. ride
// answers where to stand (eye) and what to aim at (look), how far into an
// execution it is (close), how much of the frame's allowance is left for a shake
// (spare), how much of each pillar and great block to thin away (posts, sides)
// and which attackers to draw through the suit (hidden).
//
// It works in three steps. A planner tries several hundred places in turn, a few
// each frame, where the fighter will be in a moment: round to either side, higher,
// nearer, further, over the other shoulder. It marks each for stone, for attackers
// the suit would hide or the edge would cut off, and for straying from the view
// the player chose. Critically damped springs then carry the camera to the best,
// so it never overshoots. Last, no frame may move it faster than LIMIT, whatever
// the plan says. It never has to leap out of a block: a block that would fill the
// picture thins away down to its foot instead, and the camera passes through.
//
// The player's own turn is added untouched. While a thumb turns the view the
// camera's own swing may help a little or give back under half of it, no more, so the
// picture always turns the way the thumb does. While the gun fires the camera does
// not swing or tilt by itself at all: the crosshair is the player's.
import { heavy, kinds } from './foes.js'
const rad = Math.PI / 180, lens = .30, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), always = 99
// How tall each thing stands, in metres, as sculpted in design/forge/land.blood.
export const tall = { tomb: 1.45, altar: 1.9, foot: .85, keystone: 1.5, drum: 1.55, screen: 2.2, rim: 2.1 }
export const brazier = 5.2
// The stick means directions in the picture, so what counts as `up` turns with the
// camera's own swing. While the stick is held one way it only follows at 60
// degrees a second, so that a straight walk does not bend sharply; letting go,
// pushing another way, or taking aim (exact) brings it level at once.
export function createHeading() {
  let at = 0, held = null
  return (swing, x, y, exact, dt) => { const way = Math.hypot(x, y) > .15 ? Math.atan2(x, y) : null, off = way === null || held === null ? 9 : Math.abs(Math.atan2(Math.sin(way - held), Math.cos(way - held))); if (off > .45 || exact) { at = swing; held = way } else at += clamp(swing - at, -60 * dt, 60 * dt); return at }
}
export function createLookout(map) {
  const [half, near, far] = map.hall, props = map.props ?? [], shut = new Set(props.filter(p => p.kind === 'screens').flatMap(p => p.walls))
  const blocks = (map.walls ?? []).filter((_, i) => !shut.has(i))
  // The outer wall and the yard beyond it. Nothing past the bounds is the
  // camera's business: the aisles stand there.
  const rim = [[-half - 1.5, (near + far) / 2, .65, (far - near) / 2 + 2, 0, tall.rim], [half + 1.5, (near + far) / 2, .65, (far - near) / 2 + 2, 0, tall.rim], [0, near - 1.5, half + 2, .65, 0, tall.rim], [0, far + 1.5, half + 2, .65, 0, tall.rim]], bounds = [half + 5, near - 5.5, far + 5.5]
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
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }, degrees = a => a - 360 * Math.round(a / 360)
  // How far a point on the plan stands from a box, less than nothing inside it.
  // This and `cross` run many thousand times a second, so they make no lists.
  function gap(b, px, pz) { const c = Math.cos(b[4]), e = Math.sin(b[4]), x = px - b[0], z = pz - b[1], u = Math.abs(c * x - e * z) - b[2], v = Math.abs(e * x + c * z) - b[3]; return u > 0 ? v > 0 ? Math.sqrt(u * u + v * v) : u : Math.max(u, v) }
  // Whether a line crosses a box on the plan; from and to where is left in enter
  // and leave, counted in lengths of (dx, dz).
  let enter = 0, leave = 0
  function cross(b, ox, oz, dx, dz, pad) {
    const c = Math.cos(b[4]), e = Math.sin(b[4]), x = ox - b[0], z = oz - b[1], o = c * x - e * z, p = e * x + c * z, v = (c * dx - e * dz) || 1e-9, w = (e * dx + c * dz) || 1e-9, h = b[2] + pad, k = b[3] + pad
    const a = (-h - o) / v, d = (h - o) / v, f = (-k - p) / w, g = (k - p) / w; enter = Math.max(Math.min(a, d), Math.min(f, g)); leave = Math.min(Math.max(a, d), Math.max(f, g)); return enter < leave && leave > 0
  }
  // Pillars in front of the fighter, or so near the lens that they would fill a
  // side of the picture. It follows from where things stand, so it cannot pop.
  const posts = props.filter(p => p.kind === 'pillar').map(p => [p.x, p.z, 0]), sides = blocks.map(() => 0)
  function part(ex, ez, bx, bz, ease) {
    const dx = bx - ex, dz = bz - ez, l = Math.hypot(dx, dz) || 1
    for (const o of posts) { let k = 0; if (discs.some(s => s[4] && s[0] === o[0] && s[1] === o[1])) { const x = o[0] - ex, z = o[1] - ez, along = (x * dx + z * dz) / l, off = Math.abs(x * dz - z * dx) / l; k = Math.max(smooth(1.9, 1.2, off), smooth(5.2, 3.8, Math.hypot(x, z))) * smooth(l + .5, l - .4, along) } o[2] += (k - o[2]) * ease }
  }

  // Where a set of the camera's own numbers puts it, for a view of az, el degrees.
  // sw and up turn it round and over the fighter, side is metres to the right of
  // him, far metres back, and x, y, z what it turns about.
  const seat = { ex: 0, ey: 0, ez: 0, px: 0, py: 0, pz: 0, s: 0, c: 0, se: 0, ce: 0 }
  function place(q, az, el, o = seat) {
    const a = (az + q.sw) * rad, e = clamp(el + q.up, -14, 60) * rad; o.s = Math.sin(a); o.c = Math.cos(a); o.se = Math.sin(e); o.ce = Math.cos(e)
    o.px = q.x - o.c * q.side; o.py = q.y; o.pz = q.z - o.s * q.side; o.ex = o.px + o.s * o.ce * q.far; o.ey = Math.max(.2, o.py + o.se * q.far); o.ez = o.pz - o.c * o.ce * q.far; return o
  }
  // The share of the picture's width one block fills in front of the fighter,
  // whose middle is `deep` metres in front of the lens.
  // Looking down, whatever stands tall comes nearer the glass than its foot does,
  // so the line it must stay behind moves back.
  const RAYS = 13, front = (o, deep) => deep - .8 + Math.max(0, o.ey - 1.4) * .6 * o.se / o.ce
  function filled(box, o, deep) {
    if (gap(box, o.ex, o.ez) > deep) return 0; let n = 0; for (let i = 0; i < RAYS; i++) { const u = ((i + .5) / RAYS * 2 - 1) * wide, hit = cross(box, o.ex, o.ez, -o.s - o.c * u, o.c - o.s * u, 0); if (hit && enter < deep) n++ } return n / RAYS
  }
  // How deep the camera stands in things it cannot pass: low stone, and the edge
  // of the ruin. Lone pillars and the great blocks thin away, so they only count
  // a little; see worth().
  function stuck(o) {
    let n = Math.max(0, Math.abs(o.ex) - bounds[0], bounds[1] - o.ez, o.ez - bounds[2]) * 2
    for (const b of boxes) if (b[5] < always && o.ey < b[5] + .3) n += Math.max(0, .4 - gap(b, o.ex, o.ez)) * 2
    for (const d of discs) if (!d[4] && o.ey < d[3] + .3 && o.ey > (d[5] ?? -9) - .3) n += Math.max(0, d[2] + .35 - Math.hypot(o.ex - d[0], o.ez - d[1])) * 2
    return n
  }
  // Low stone across the foot of the picture, close to the lens, or tall enough
  // to come between a low camera and the fighter at (x, z).
  function low(o, deep, x, z) {
    let n = 0; const near = Math.min(4, deep - 1); for (const b of boxes) if (b[5] < always && gap(b, o.ex, o.ez) < deep) { if (o.ey < b[5] + 1 && cross(b, o.ex, o.ez, x - o.ex, z - o.ez, 0) && enter < 1) { const t = clamp(o.ey < 1.7 ? enter : leave, 0, 1); n += 3 * smooth(.1, -.4, o.ey + (1.7 - o.ey) * t - b[5]) } if (cross(b, o.ex, o.ez, -o.s, o.c, 1.2) && enter < near) n += (1 - Math.max(0, enter) / near) * Math.min(1, b[5] / Math.max(1, o.ey - 1)) }
    for (const d of discs) if (!d[4] && !d[5] && d[3] > 1) { const x = d[0] - o.ex, z = d[1] - o.ez, on = z * o.c - x * o.s, off = Math.abs(x * o.c + z * o.s); if (on > -1 && on < near && off < 2.1) n += (1 - Math.max(0, on) / near) * Math.min(1, d[3] / Math.max(1, o.ey - 1)) }
    return n
  }
  // How much of a body cannot be seen past the suit, or is off the picture.
  let wide = .8, high = .51, girth = .8, stature = 2.5
  function lost(o, bx, bz, f) {
    const rx = bx - o.ex, rz = bz - o.ez, sh = -rx * o.s + rz * o.c, ss = -(rx * o.c + rz * o.s), sz = sh * o.ce + (o.ey - stature * .5) * o.se, top = ((stature - o.ey) * o.ce + sh * o.se) / Math.max(.4, sh * o.ce - (stature - o.ey) * o.se)
    const x = f.x - o.ex, z = f.z - o.ez, dh = -x * o.s + z * o.c, ds = -(x * o.c + z * o.s); let n = 0
    for (let i = 0; i < 5; i++) { const y = f.h * [.3, .6, .92, .7, .7][i] - o.ey, u = ds + (i === 3 ? -.8 : i === 4 ? .8 : 0) * f.r, w = dh * o.ce - y * o.se, v = (y * o.ce + dh * o.se) / w; if (w < .5) { n++; continue }
      n += Math.max(smooth(.88, 1, Math.abs(u) / w / wide), smooth(.90, 1, Math.abs(v) / high), w > sz ? smooth(1.2, .9, Math.abs(u / w - ss / sz) * sz / girth) * smooth(.06, -.03, v - top) : 0) }
    return n / 5
  }

  // What the planner may ask for: places along one arc round the fighter, from far
  // out over one shoulder to far out over the other, [degrees round, times the
  // shoulder], each at several heights and distances. cost is what straying that
  // far from the player's own view counts for.
  const arc = [[0, 1], [0, 1.4], [0, 1.8], [-12, 1.8], [-25, 1.8], [-38, 1.8], [-54, 1.8], [0, .45], [0, -1], [0, -1.5], [12, -1.6], [26, -1.7], [40, -1.7], [54, -1.7]], tries = []
  for (const up of [0, 12, 26, 48]) for (const far of [1, 1.25, 1.55, 1.9, .76, .56]) for (const [sw, side] of arc) tries.push({ sw, side, up, far, cost: sw * sw * .0004 + Math.abs(sw) * .008 + (side < 0 ? .4 - side * .3 : Math.abs(side - 1) * .3) + up * up * .0005 + (far > 1 ? (far - 1) * 1.3 : (1 - far) * 1.7) })
  const SHARE = 100, AHEAD = [.12, .3, .6], LIMIT = 22, SHAKEN = 24.5
  let q = null, v = null, plan = tries[0], turnAt = 0, was = null, faced = 0, tilt = 0, spin = 0, pace = [0, 0], gun = 0, wider = 0, close = 0, kill = null, chair = null
  let calmly = false, firing = null, spare = 0, last = null, from_ = null; const watched = [], goal = { x: 0, y: 0, z: 0, sw: 0, up: 0, side: 0, far: 0 }, trial = { ...goal }, aimed = { ...goal }, there = { ...seat }, keys = Object.keys(goal)
  // Turns a try into the camera's own numbers, on top of what the moment calls for.
  function wish(c, base, out) { out.x = base.x; out.y = base.y; out.z = base.z; out.sw = firing ? firing.sw : c.sw; out.up = firing ? firing.up : base.up + c.up; out.side = base.side * c.side; out.far = Math.min(base.far * c.far, 12.5); return out }
  // How fast, in degrees a second, the camera's own swing may go while the thumb
  // turns the view at `thumb`: under half of that against it, more along with it.
  const SLOW = 25, give = (thumb, mine) => mine * thumb > 0 ? 70 + Math.abs(thumb) * .2 : Math.abs(thumb) * .45
  // How stiff each spring is while somebody is winding up, and its top speed.
  const ways = ['sw', 'up', 'side', 'far', 'y'], quick = { sw: 14, up: 16, side: 14, far: 9, y: 9 }, caps = { sw: 260, up: 170, side: 14, far: 14, y: 5 }
  // Low is good. ahead: where the fighter and the view will be, at each moment.
  function judge(c, base, ahead, limit = Infinity) {
    let sum = c.cost + (calmly ? c.up * c.up * .0012 : 0); wish(c, base, aimed)
    for (const m of ahead) {
      // Where the camera will have got to by then, not where it is bound for.
      if (q) for (const k of ways) { const rate = quick[k], d = q[k] - aimed[k], e = Math.exp(-rate * m.t), most = (k === 'sw' ? Math.min(caps.sw, LIMIT * .85 / rad / q.far) : caps[k]) * m.t; trial[k] = q[k] + clamp(aimed[k] + (d + (v[k] + rate * d) * m.t) * e - q[k], -most, most) } else for (const k of ways) trial[k] = aimed[k]
      if (q && Math.abs(spin) > SLOW) { const d = trial.sw - q.sw, most = give(spin, d) * m.t; trial.sw = q.sw + clamp(d, -most, most) } trial.x = m.x; trial.z = m.z; const o = place(trial, m.az, m.el, there), deep = Math.hypot(m.x - o.ex, m.z - o.ez); let bad = stuck(o); if (bad > 0) bad = 3 + 6 * bad; bad += low(o, deep, m.x, m.z) * 1.2 + 6 * Math.max(0, Math.abs(trial.side) / trial.far - .56) // and the suit stays off the edge of the picture

      for (const b of blocks) { const g = gap(b, o.ex, o.ez); if (g > deep + 2) continue; if (g < .3) bad += .9 + .5 * (.3 - g); bad += 5 * Math.max(0, filled(b, o, front(o, deep)) - .06); if (cross(b, o.ex, o.ez, m.x - o.ex, m.z - o.ez, .1) && enter < 1) bad += .8 }
      for (const f of watched) {
        // Whoever is striking comes close to do it.
        let g = f; if (f.weight > 3) { const x = f.x - p_.x, z = f.z - p_.z, d = Math.hypot(x, z) || 1, to = Math.max(Math.min(d, 1.35), d - 1.6 * m.t) / d; near_.x = m.x + x * to; near_.z = m.z + z * to; near_.h = f.h; near_.r = f.r; g = near_ }
        const n = lost(o, m.x, m.z, g); bad += f.weight * (n + smooth(.35, .6, n) * .5) }
      // A great body in front of the suit is as bad as a wall.
      for (const f of watched) if (f.great) { const dx = f.x - m.x, dz = f.z - m.z, d = dx * o.s - dz * o.c; if (d > .8 && d < deep && Math.abs(dx * o.c + dz * o.s) < 1.5 && o.ey < f.h + 2) bad += .3 }
      sum += bad / ahead.length; if (sum >= limit) return sum
    }
    return sum
  }
  // An execution is watched from one seat, picked as it starts and kept: side on
  // to the two of them where there is clear air, by the shorter way round.
  // One that is held up is seen best from the side of the hand that has it, a
  // little from in front.
  function sit(p, f, az, held) {
    const axis = Math.atan2(f.x - p.x, p.z - f.z) / rad, x = (p.x + f.x) / 2, z = (p.z + f.z) / 2; let best = null, most = -1e9
    for (const side of [1, -1]) for (const off of [98, 82, 114, 66, 130, 52]) for (const rise of [0, 30]) {
      const at = axis + side * off, o = place({ x, y: 1.6, z, sw: 0, up: 0, side: 0, far: 5.1 }, at, rise || 7, there); let bad = stuck(o) * 3 + low(o, 5.1, x, z) * 2.5; for (const b of blocks) bad += filled(b, o, 4.3) * 8 + (gap(b, o.ex, o.ez) < .3 ? 2 : 0)
      // Whoever stands ready to strike next should be in the picture too.
      for (const g of p.foes) if (g !== f && !g.out && g.move && !g.landed && Math.hypot(g.x - p.x, g.z - p.z) < 6) { const kind = kinds[g.kind] ?? kinds.pilgrim; bad += .8 * lost(o, p.x, p.z, { x: g.x, z: g.z, h: kind.tall * 1.6, r: kind.body }) }
      const worth = -bad - (rise ? 1.1 : 0) - Math.abs(off - (held ? 74 : 92)) * .012 - Math.abs(degrees(at - az)) * .022 + (held && side < 0 ? .9 : 0); if (worth > most) { most = worth; best = { az: at, rise } }
    }
    return best
  }
  // One critically damped step towards `to`, never faster than `cap` a second.
  function spring(k, to, rate, cap, dt) { const most = 2 * cap / rate, x = clamp(q[k] - to, -most, most), at = q[k] - x, j = v[k] + rate * x, e = Math.exp(-rate * dt); q[k] = at + (x + j * dt) * e; v[k] = (v[k] - rate * j * dt) * e }

  function ride(state, { play: p, view, tall: height, bulk = 1.2, aspect = 1.54, dt = 1 / 60, snap = false, still = false, clip = p.clip, kills = [] }) {
    lay(state); const az = view.azimuth, el = view.elevation; dt = Math.max(1e-4, dt)
    // Moved by the story and not on foot: that is a cut, not a flight.
    if (!q || was && Math.hypot(p.x - was[0], p.z - was[1]) > 4) snap = true; if (snap) { q = null; plan = tries[0] }
    wide = Math.tan(27 * rad) * aspect; high = Math.tan(27 * rad); stature = height * 1.06; girth = .57 * bulk * height / 2.5 + .22
    const ease = rate => snap ? 1 : 1 - Math.exp(-dt * rate), near = f => Math.hypot(f.x - p.x, f.z - p.z)
    const killing = kills.includes(clip) && !p.over, prey = killing && p.foes.find(f => f.act === 'gripped' && !f.out) || null, alive = p.foes.reduce((n, f) => n + !f.out, 0), boss = p.boss && !p.boss.out ? p.boss : null
    gun += ((clip === 'fire' ? 1 : 0) - gun) * ease(clip === 'fire' ? 5 : 2.2); close += ((killing ? 1 : 0) - close) * ease(killing ? 12 : 3.2); wider += ((boss ? 1 : alive > 9 ? .4 : 0) - wider) * ease(1.6)
    // How the fighter is going and how the thumb is turning.
    const turned = snap ? 0 : degrees(az - faced), tipped = snap ? 0 : el - tilt, k = ease(12); if (snap) { pace = [0, 0]; spin = 0 } else { const cap = d => clamp(d / dt, -16, 16); pace = [pace[0] + (cap(p.x - was[0]) - pace[0]) * k, pace[1] + (cap(p.z - was[1]) - pace[1]) * k]; spin += (clamp(turned / dt, -260, 260) - spin) * ease(16) }
    from_ = was ?? [p.x, p.z]; p_.x = p.x; p_.z = p.z; faced = az; tilt = el; was = [p.x, p.z]

    // Who has to be seen: whoever is winding up, then the one about to be struck,
    // then anybody near enough to be next.
    watched.length = 0; const due = killing ? [] : p.foes.filter(f => !f.out && f.move && !f.landed && !f.move.far && !f.move.call && near(f) < 6.5 && f.move.wind * f.pace + (f.move.air ?? 0) - f.t < .95).sort((a, b) => near(a) - near(b)).slice(0, 2)
    const first = p.foes.reduce((a, f) => !f.out && !(f.rise > .7) && near(f) < (a ? near(a) : 4.5) ? f : a, null)
    if (!killing && !still) for (const f of p.foes) {
      if (f.out || f.rise > .7) continue; const d = near(f); if (d > 9) continue; const cue = p.cues.some(c => p.foes[c.i] === f), kind = kinds[f.kind] ?? { tall: 1, body: .4 }
      const soon = d < 3.2 && f.wait < .4 && f.act === 'roam', weight = cue ? 35 : f.move && !f.landed ? 6 : f === p.mark || f === p.prey || f === boss || f === first || soon ? 2.4 : d < 5.5 ? .9 : .1
      watched.push({ x: f.x, z: f.z, h: kind.tall * 1.6, r: kind.body, great: heavy(f), weight })
    }

    calmly = !watched.some(f => f.weight > 3)
    // Where the shot was being looked at from when the trigger went down. It also
    // hangs no further to the side than it has to, or the gun could not turn far
    // enough to reach what is in the middle of the picture up close.
    if (clip !== 'fire' || killing || still || !q) firing = null; else firing ??= { sw: q.sw, up: Math.min(q.up, 12), hand: Math.sign(q.side) || 1 }

    // What this moment calls for before anything stands in the way.
    const shoulder = view.shoulder, base = goal_, aiming = p.aiming ?? 0; base.x = p.x; base.z = p.z; base.up = 0
    base.side = shoulder * (still ? 1 : 1.2 + .3 * gun); const beside = base.side > 0; base.y = height * .78 + (beside ? .85 + .25 * wider + .30 * gun : 0); base.far = view.distance * (1 - .36 * aiming) * (1 + .30 * wider)
    if (!still && alive && p.tale?.phase === 'fight') base.up = view.calm ? 1.5 : 3
    // As the last lamp catches, the picture is of the slab as much as the suit.
    if (p.tale?.phase === 'dawn' && clip !== 'kneel' && !view.calm) { base.z -= 1.7; base.y -= .45 }

    if (killing) {
      if (prey && prey !== kill) { kill = prey; chair = view.calm ? null : sit(p, prey, az + (q?.sw ?? 0), clip === 'skewer' || clip === 'rend') }
      if (prey) { goal.dx = (prey.x - p.x) * .45; goal.dz = (prey.z - p.z) * .45 }
      goal.x = p.x + (goal.dx ?? 0); goal.z = p.z + (goal.dz ?? 0); goal.y = height * .62 + .1; goal.side = shoulder * .08; goal.far = 5.1; goal.up = ((chair?.rise || 7) - el) * .9; goal.sw = chair ? degrees(chair.az - az) : 0
    } else {
      kill = chair = null; goal.dx = goal.dz = 0
      const fast = Math.hypot(...pace), go = fast > .5 ? [pace[0] / fast, 0, pace[1] / fast] : null
      // A player who turns quickly is turning to face somebody, and will stop there.
      const to = watched.reduce((a, f) => { if (f.weight < 2) return a; const d = degrees(180 - Math.atan2(p.x - f.x, p.z - f.z) / rad - az - (q?.sw ?? 0)); return d * spin > 0 && Math.abs(d) < 150 && f.weight - Math.abs(d) * .02 > a.w ? { d, w: f.weight - Math.abs(d) * .02 } : a }, { d: 0, w: -9 }).d, turn = t => to ? Math.sign(spin) * Math.min(Math.abs(to), Math.abs(spin) * t) : spin * t * .3
      const ahead = AHEAD.map(t => { const d = go ? meet([p.x, 1, p.z], go, Math.min(fast, 9) * t, lens) : 0; return { x: base.x + (go ? go[0] * d : 0), z: base.z + (go ? go[2] * d : 0), az: az + turn(t), el, t } })
      const may = c => firing ? !c.sw && !c.up && Math.abs(c.side) <= 1 && Math.sign(c.side * shoulder) === firing.hand : still ? !c.sw && !c.up && c.side > 0 && c.side <= 1 && c.far <= 1 : aiming > .2 ? !c.sw && c.side > 0 && c.far <= 1 : !view.calm || Math.abs(c.sw) <= 12 && c.side > 0 && c.up <= 26
      let best = may(plan) ? judge(plan, base, ahead) - .35 : Infinity; for (let i = 0; i < (snap ? tries.length : SHARE); i++) { const c = tries[turnAt = (turnAt + 1) % tries.length]; if (c.cost >= best || !may(c)) continue; const n = judge(c, base, ahead, best); if (n < best) { best = n; plan = c } }
      wish(plan, base, goal)
    }
    if (snap) { q = { ...goal }; v = Object.fromEntries(keys.map(k => [k, 0])) }
    else {
      const old = { ...q }, urgent = due.length > 0;
      spring('x', goal.x, 20, 24, dt); spring('z', goal.z, 20, 24, dt); spring('y', goal.y, 9, 5, dt); spring('side', goal.side, urgent ? 14 : 7, 14, dt); spring('far', goal.far, urgent ? 9 : 6, urgent ? 14 : 8, dt); spring('up', goal.up, urgent ? 16 : 7, 170, dt)
      spring('sw', goal.sw, killing ? 13 : urgent ? 14 : 7, killing ? 200 : urgent ? 260 : 110, dt)
      // The thumb is never fought, and never overtaken by much.
      const mine = q.sw - old.sw; if (Math.abs(turned) > SLOW * dt && mine) { const most = give(turned / dt, mine) * dt; if (Math.abs(mine) > most) { q.sw = old.sw + Math.sign(mine) * most; v.sw = Math.sign(mine) * most / dt } }
      // Whatever was asked, this is as far as one frame may carry it. The player's
      // own turn is not counted: it goes round at exactly the pace of the thumb.
      const t = turned * rad, x = last[0] - from_[0], z = last[2] - from_[1], ax = from_[0] + x * Math.cos(t) - z * Math.sin(t), az_ = from_[1] + x * Math.sin(t) + z * Math.cos(t), most = LIMIT * dt, new_ = { ...q }
      for (let i = 0, share = 1; i < 5; i++) { const b = place(q, az, el), step = Math.hypot(b.ex - ax, b.ey - last[1], b.ez - az_); spare = Math.max(0, SHAKEN * dt - step); if (step <= most || i === 4) break; const s = most / step; share *= s; for (const k of keys) { q[k] = old[k] + (new_[k] - old[k]) * share; v[k] *= s } }
    }
    const o = place(q, az, el), eye = last = [o.ex, o.ey, o.ez]

    // Thin away what is in the way, starting a moment before it is.
    part(o.ex, o.ez, p.x, p.z, ease(12)); const next = { ...q }; for (const k of keys) next[k] += clamp(v[k], -60, 60) * .22
    const soon = place(next, az + spin * .15, el, there); blocks.forEach((b, i) => {
      let k = 0; for (const e of [o, soon]) { const x = p.x + (e === o ? 0 : pace[0] * .22), z = p.z + (e === o ? 0 : pace[1] * .22), deep = Math.hypot(x - e.ex, z - e.ez), cut = cross(b, e.ex, e.ez, x - e.ex, z - e.ez, .15) && enter < 1; k = Math.max(k, smooth(sides[i] > .5 ? .06 : .10, .17, filled(b, e, front(e, deep))), smooth(1.1, .5, gap(b, e.ex, e.ez)), cut ? 1 : 0) }
      sides[i] = snap ? k : sides[i] + clamp(k - sides[i], -dt / .5, dt / .2) })

    // Whatever still cannot be seen is drawn through the suit.
    const hidden = []; if (prey && !chair) hidden.push({ i: prey.i, k: .5, red: false }); for (const f of due) { const cue = p.cues.find(c => c.i === f.i); hidden.push({ i: f.i, k: cue ? .6 + .6 * cue.k : .28, red: !!f.move.red }) }
    return { eye, look: [o.px, o.py, o.pz], close, rise: !!chair?.rise, near: smooth(4.4, 2.8, q.far) * (1 - close), swing: q.sw, spare, posts, sides, hidden, check }
  }
  // For tests and tools: how much of a body is lost from where the camera is now,
  // and how much of the picture's width solid blocks fill.
  const check = { lost(f) { const o = place(q, faced, tilt), kind = kinds[f.kind], g = { x: f.x, z: f.z, h: kind.tall * 1.6, r: kind.body }, n = lost(o, was[0], was[1], g), kept = girth; girth = 1e-6; const edge = lost(o, was[0], was[1], g) > .5; girth = kept; return { n, edge } },
    stone() { const o = place(q, faced, tilt), deep = Math.hypot(was[0] - o.ex, was[1] - o.ez) - .8; return blocks.reduce((n, b, i) => n + filled(b, o, deep) * (1 - sides[i]), 0) } }
  const p_ = { x: 0, z: 0 }, near_ = { x: 0, z: 0, h: 0, r: 0 }, goal_ = { x: 0, y: 0, z: 0, up: 0, side: 0, far: 0 }
  return { cast, ride, blocks, reset() { q = null; laid = -1; was = null; plan = tries[0]; kill = chair = null; sides.fill(0) } }
}
