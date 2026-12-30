// Plays a list of beats the way the rules would, without the rules, so the flow
// layer can be measured and drawn. Each beat: { clip, for: seconds, speed, course,
// yaw, tempo, landed, wounded, shot }. Used by design/tests/flow.test.js.
import { contactTime } from '../design/schema.js'
import { createStride, firing } from '../design/flow.js'
import * as motion from '../design/motion.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), roams = ['walk', 'run'], strikes = ['slash', 'return', 'cleave', 'whirl', 'rend', 'crush', 'reap', 'skewer']
export const strideAt = (doc, v) => { const k = doc.body.height / 2.34; return v < 2.1 ? doc.gait.stride * k : Math.min(3, (1.2 + .27 * v) / k) * k }
export function perform({ sample, flow, doc, beats, dt = 1 / 60, foe = null, jitter = null }) {
  const scale = doc.body.height / 2.34, frames = [], length = clip => sample(doc, clip, 0).duration
  let x = 0, z = 0, vx = 0, vz = 0, yaw = beats[0].yaw ?? 0, phase = 0, clock = 0, frame = 0; const stride = createStride(); flow?.reset()
  for (const b of beats) {
    let time = 0, was = 0, spent = 0, hit = false, shots = 0; const tempo = b.tempo ?? (strikes.includes(b.clip) || b.clip === 'hit' || b.clip === 'parry' ? doc.combat.tempo : 1), land = b.land ?? [motion.moments?.(doc)[b.clip]].flat()[0] ?? contactTime(doc), course = b.course ?? yaw
    if (b.turn === undefined && b.yaw !== undefined) yaw = b.yaw
    while (spent < b.for - 1e-9) {
      const h = Math.min(jitter ? jitter(frame) : dt, 1 / 15); frame++; clock += h; spent += h
      if (b.turn) yaw = wrap(yaw + b.turn * h)
      const clip = b.clip === 'run' && Math.hypot(vx, vz) < 2.3 ? 'walk' : b.clip, top = b.speed ?? 0, grip = 1 - Math.exp(-h * (top ? 10 : 14)); vx += (-Math.sin(course) * top - vx) * grip; vz += (-Math.cos(course) * top - vz) * grip
      const before = [x, z]; x += vx * h; z += vz * h; const speed = Math.hypot(vx, vz)
      let own = doc, boot = 0; const long = strideAt(doc, speed), old = phase; phase += speed / long * h
      const gear = { ...doc, gait: { ...doc.gait, stride: long / scale, cadence: Math.max(.2, speed / long) } }
      if (roams.includes(clip)) { own = gear; time = (phase % 1) / gear.gait.cadence; if (Math.floor(phase * 2) !== Math.floor(old * 2)) boot = 1 } else { was = time; time += h * tempo }
      if (b.loop && time > length(b.clip)) time -= length(b.clip)
      if (b.clip === 'charge' && time < .3) { const v = 14 * Math.min(1, time / .05) * (1 - Math.max(0, time - .2) * 5); x -= Math.sin(yaw) * v * h; z -= Math.cos(yaw) * v * h; vx = -Math.sin(yaw) * top; vz = -Math.cos(yaw) * top }
      let raw = sample(own, clip, time)
      if (strikes.includes(b.clip)) { const d = (sample(own, b.clip, was).rootZ - raw.rootZ) * scale; if (d > 0) { x -= Math.sin(yaw) * d; z -= Math.cos(yaw) * d } }
      // Firing on the move borrows the legs of the walk, and legs follow the travel.
      if ([...roams, 'fire'].includes(clip) && speed > .4) raw = stride(raw, { walk: (c, u) => sample(gear, c, u / gear.gait.cadence), clip: clip === 'fire' ? firing(speed) : clip, girth: doc.body.bulk - 1, phase, aside: Math.atan2(-vx, -vz) - yaw, share: clip === 'fire' ? Math.min(1, speed / 1.6) : 1 })
      let landed = 0, shot = 0; if (b.landed && !hit && time >= land) { hit = true; landed = b.landed }
      if (b.shot && time > .28) { const n = Math.floor((time - .28) * doc.gun.rate); if (n >= shots && time < 1.4) { shots = n + 1; shot = b.shot } }
      const ctx = { clip, time, dt: h, x, z, yaw, vx: (x - before[0]) / h, vz: (z - before[1]) / h, speed, scale, doc, landed, shot, boot, wounded: b.wounded && spent <= h + 1e-9 ? { n: b.wounded, x: x + 1, z: z - 1 } : null, land: strikes.includes(b.clip) ? land : 0, foe }
      frames.push({ clock, clip, time, dt: h, x, z, yaw, raw, pose: flow ? flow.blend(raw, ctx) : raw, ctx, cut: frames.length > 0 && (spent <= h + 1e-9 || clip !== frames.at(-1).clip), scale })
    }
  }
  return frames
}
// The cross-fade this layer replaces: .13 s, smoothstep.
export function crossfade(frames) {
  let k = 0, from = null, shown = null
  return frames.map(f => { if (f.cut) { k = 1; from = shown } else k = Math.max(0, k - f.dt / .13)
    const e = k * k * (3 - 2 * k), pose = from && k ? Object.fromEntries(Object.entries(f.raw).map(([n, v]) => [n, ['rootZ', 'rootYaw', 'flash', 'trail', 'spin', 'phase', 'duration', 'fall', 'hips', 'gait'].includes(n) ? v : v + (from[n] - v) * e])) : f.raw; shown = pose; return { ...f, pose } })
}
// The boot's sole mark in the world, which must not move while it is down.
export function mark(frame, side) {
  const p = frame.pose, [x, y, z, r, own] = side === 'L' ? [p.lx, p.ly, p.lz, p.lp, p.lyaw] : [p.rx, p.ry, p.rz, p.rp, p.ryaw], c = Math.cos(r), s = Math.abs(Math.sin(r)), edge = r > 0 ? .22 : .34, back = (r > 0 ? 1 : -1) * (edge * (1 - c) + .15 * s), toe = own ?? p.hips ?? 0, mx = x - Math.sin(toe) * back, mz = z - Math.cos(toe) * back, a = frame.yaw + (p.rootYaw || 0)
  return { x: frame.x + (Math.cos(a) * mx + Math.sin(a) * mz) * frame.scale, z: frame.z + (Math.cos(a) * mz - Math.sin(a) * mx) * frame.scale, up: y - .15 * c - edge * s }
}
