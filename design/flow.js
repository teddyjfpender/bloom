// The weight between the clips. Blood (afterglow/studio/flow.blood) carries
// each joint's speed through a change of clip, hangs loose parts on springs,
// leans the suit into its own movement and keeps boots where they were put.
// Call blend once per drawn frame, just before the rig is posed.
const ids = Object.fromEntries(['idle', 'walk', 'fire', 'slash', 'hit', 'death', 'combo', 'return', 'charge', 'burst', 'run', 'cleave', 'whirl', 'parry', 'rend', 'crush', 'reap', 'skewer', 'kneel', 'cast', 'special', 'surge'].map((c, i) => [c, i]))
// The clip's channels in Blood's order. rootYaw came later, so it goes last.
const names = ['rootZ', 'px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'spitch', 'syaw', 'sroll', 'hpitch', 'hyaw',
  'lx', 'ly', 'lz', 'lp', 'rx', 'ry', 'rz', 'rp', 'bx', 'by', 'bz', 'bpitch', 'byaw', 'broll',
  'gx', 'gy', 'gz', 'gpitch', 'gyaw', 'spin', 'flash', 'trail', 'heat', 'dust', 'fall', 'phase', 'duration', 'rootYaw']
const HEAD = 26, OUT = HEAD + names.length, WORDS = 1400
const num = (v, or = 0) => Number.isFinite(v) ? v : or
// Legs for a body that need not travel the way it faces: aiming while running,
// or sidestepping. The hips turn toward the travel and the chest turns back to
// its aim, because sideways strides would cross two very thick legs. Past
// square on, the same stride runs backward.
//   body: the pose to put legs under. walk(clip, phase): the gait to borrow.
//   aside: travel direction less facing. share: 0 keeps the body's own legs.
const TWIST = 1.25
// Which gait's legs to borrow while firing. Holding its aim, the suit walks its
// weight across the floor for as long as a walk can keep up.
export const firing = v => v < 3.2 ? 'walk' : 'run'
// A run played backward would set each boot down on the tip of its toe. This
// lays the sole flatter, turning it about the toe it stands on. Sole .15 m
// under the ankle, toe .34 m ahead of it, as vigil.blood has them.
const lay = (y, z, p, most = .5) => { if (p >= -most) return [y, z, p]; const at = q => [.15 * Math.cos(q) + .34 * Math.sin(-q), -.34 * (1 - Math.cos(q)) - .15 * Math.sin(-q)], a = at(p), b = at(-most), drop = Math.max(0, y - a[0]); return [b[0] + drop * .6, z - a[1] + b[1], -most] }
export function createStride() {
  let back = false
  return function stride(body, { walk, clip, phase, aside, girth = 0, share = 1 }) {
    let a = Math.atan2(Math.sin(aside), Math.cos(aside)); back = Math.abs(a) > (back ? 1.45 : 1.80); if (back) a = Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI))
    const u = ((phase % 1) + 1) % 1, q = { ...walk(clip, back ? 1 - u : u) }, p = { ...body }, apart = .19 + .08 * girth, most = Math.max(-TWIST, Math.min(TWIST, a)), rest = a - most, hips = most * share, c = Math.cos(hips), s = Math.sin(hips), mix = (n, v) => p[n] + (v - p[n]) * share
    if (back && clip === 'run') for (const n of ['l', 'r']) [q[n + 'y'], q[n + 'z'], q[n + 'p']] = lay(q[n + 'y'], q[n + 'z'], q[n + 'p'])
    for (const n of ['px', 'py', 'proll', 'dust', 'ly', 'lp', 'ry', 'rp']) p[n] = mix(n, q[n])
    // Placed along the hips first, then swung round with them.
    for (const [n, side] of [['l', -1], ['r', 1]]) { const x = mix(n + 'x', side * Math.max(apart, side * (q[n + 'x'] + Math.sin(rest) * q[n + 'z']))), z = mix(n + 'z', q[n + 'z'] * Math.cos(rest)); p[n + 'x'] = c * x + s * z; p[n + 'z'] = c * z - s * x }
    p.pyaw += hips; p.syaw -= hips; p.hyaw -= .6 * hips; p.hips = hips; p.gait = (clip === 'run' ? 10 : 1) + (back ? 20 : 0)
    return p
  }
}
export function createFlow(code) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the flow solver')
  let f = new Float32Array(e.memory.buffer, base, WORDS), x = 0, z = 0, last = null
  const view = () => { if (!f.length) f = new Float32Array(e.memory.buffer, base, WORDS); return f }
  function reset() { view().fill(0); x = z = 0; last = null }
  // pose: the sampled clip. In the frame of what drives it:
  //   clip, time, dt     what is playing, and seconds of play since last frame
  //   x, z, yaw          where the rig's root stands and faces, in world metres
  //   vx, vz             only used to follow the body when x and z are left out
  //   scale, doc         body height over 2.34, and the live design
  //   landed             0, or how hard a blow just went in (1 light, 1.4 heavy)
  //   shot, boot         0, or the strength of a shot or a footfall this frame
  //   wounded            null, or { n, x, z }: damage taken and where it came from
  //   land, foe          the clip second the strike lands, and { x, y, z, room } it is meant for
  function blend(pose, o) {
    const dt = num(o.dt), s = num(o.scale, 1) || 1, d = o.doc
    // No time has passed, so nothing may move.
    if (dt < 1e-5 && last && last.clip === o.clip) return last.pose
    x = Number.isFinite(o.x) ? o.x : x + num(o.vx) * dt; z = Number.isFinite(o.z) ? o.z : z + num(o.vz) * dt
    const m = view(), w = o.wounded, t = o.land > 0 && o.foe
    m.set([ids[o.clip] ?? 0, num(o.time), dt, num(pose.gait), x / s, z / s, num(o.yaw), num(pose.hips),
      num(+o.landed), num(+o.shot), w ? Math.min(1.4, .35 + num(w.n, 8) / 26) : 0, w ? (x - num(w.x, x)) : 0, w ? (z - num(w.z, z)) : 0, num(+o.boot),
      d?.body.bulk ?? 1, d?.blade.length ?? 1.6, d?.gun.length ?? 1, t ? o.land : 0, t ? t.x / s : 0, t ? t.y / s : 0, t ? t.z / s : 0, t ? num(t.room, .4) / s : 0, d?.combat?.tempo ?? 1, last ? 1 : 0, d?.body.shoulders ?? 1, d?.kit?.weapon === 'fist' ? 1 : d?.kit?.weapon === 'glaive' ? 2 : 0])
    names.forEach((n, i) => { m[HEAD + i] = pose[n] ?? 0 }); e.flow(base)
    const v = view(), out = { ...pose }; names.forEach((n, i) => { const k = v[OUT + i]; if (k !== v[HEAD + i]) out[n] = k }); out.lyaw = v[OUT + 40]; out.ryaw = v[OUT + 41]
    last = { clip: o.clip, pose: out }; return out
  }
  return { blend, reset }
}
// Remembers where a blade was drawn, in the world, over the last few frames of
// one clip, and answers "where was the edge at clip second t" with a curve.
export function createEdge(keep = 40) {
  let list = [], playing = ''
  const spline = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  return {
    clear() { list = []; playing = '' },
    // tip and hilt are objects of a rig standing at the origin; at: { x, z, yaw } is where it is.
    add(clip, time, tip, hilt, trail, at) {
      if (clip !== playing || list.length && time < list.at(-1).time - 1e-6) { list = []; playing = clip }
      const c = Math.cos(at.yaw), s = Math.sin(at.yaw), put = o => { const e = o.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; return [at.x + c * x + s * z, y, at.z + c * z - s * x] }
      const point = { time, tip: put(tip), hilt: put(hilt), trail }; if (list.length && time - list.at(-1).time < 1e-6) list[list.length - 1] = point; else list.push(point); if (list.length > keep) list.shift()
    },
    // A stand-in for stage.js's sampleAt, in the space of `root`.
    reader(root, or) {
      if (list.length < 2) return or; root.updateWorldMatrix(true, false)
      const back = root.matrixWorld.clone().invert(), Point = root.position.constructor, last = list.length - 1
      return t => { let i = last - 1; while (i > 0 && list[i].time > t) i--
        const a = list[Math.max(0, i - 1)], b = list[i], c = list[i + 1], d = list[Math.min(last, i + 2)], k = Math.max(0, Math.min(1, (t - b.time) / (c.time - b.time))), at = n => new Point(spline(a[n][0], b[n][0], c[n][0], d[n][0], k), spline(a[n][1], b[n][1], c[n][1], d[n][1], k), spline(a[n][2], b[n][2], c[n][2], d[n][2], k)).applyMatrix4(back)
        // Before the first frame of the clip there was no swing.
        return { tip: at('tip'), hilt: at('hilt'), pose: { trail: t < list[0].time ? 0 : b.trail + (c.trail - b.trail) * k } } }
    }
  }
}
