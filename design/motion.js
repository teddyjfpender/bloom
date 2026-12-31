// Typed view of the Blood pose solver in afterglow/studio/vigil.blood.
import { weapons } from './schema.js'
export const clips = ['idle', 'walk', 'fire', 'slash', 'hit', 'death', 'combo', 'return', 'charge', 'burst', 'run', 'cleave', 'whirl', 'parry', 'rend', 'crush', 'reap', 'skewer', 'kneel']
// The moves that finish a glowing enemy. Everything that treats them alike reads this.
export const executions = ['rend', 'crush', 'reap', 'skewer']
// Keep the travelling pose from the waist down. At the wrist, use the
// horizontal cut across all four suits (a hook for the Stoker). Timing
// is shared with the moving blade collision in play.js.
export const cutArc = { wind: .045, end: .20, recover: .34 }
export function attackPose(pose, s, doc, sample) {
  let clip, age, time, weight
  const ramp = t => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }
  if (s.clip === 'charge' && s.dashCut) {
    age = s.time - s.cutStart
    if (age < 0 || age >= cutArc.recover) return pose
    const { windup, strike, recover } = doc.blade
    const { wind, end } = cutArc
    clip = 'slash'
    time = age < wind ? windup * age / wind
      : age < end ? windup + strike * (age - wind) / (end - wind)
        : windup + strike + recover * (age - end) / (cutArc.recover - end)
    weight = ramp(age / wind) * (1 - ramp((age - end) / (cutArc.recover - end)))
    doc = { ...doc, kit: { ...doc.kit, weapon: 'cleaver' } }
  } else if (s.clip === 'idle' || s.clip === 'walk' || s.clip === 'run') {
    const bind = s.gravebind?.age ?? Infinity, blade = s.sunblade?.age ?? Infinity
    age = Math.min(bind, blade)
    if (age >= .36) return pose
    // Snap the forearm out for a throw. The ground spell opens the arms
    // and sinks through the hips. Neither gesture interrupts locomotion.
    if (age === blade) {
      clip = 'return'
      time = doc.blade.windup + doc.blade.strike * ramp(age / .16)
    } else {
      clip = 'burst'
      time = .27 + .64 * age / .36
    }
    weight = .8 * ramp(age / .08) * (1 - ramp((age - .16) / .20))
  } else return pose
  const q = sample(doc, clip, time), out = { ...pose }
  for (const key of ['pyaw', 'proll', 'ppitch', 'spitch', 'syaw', 'sroll', 'hpitch', 'hyaw',
    'bx', 'by', 'bz', 'bpitch', 'byaw', 'broll', 'gx', 'gy', 'gz', 'gpitch', 'gyaw', 'heat']) {
    out[key] += (q[key] - out[key]) * weight
  }
  if (clip === 'burst') out.py -= .085 * weight
  if (clip === 'slash') out.trail = Math.max(pose.trail, weight * q.trail)
  return out
}
const channels = ['rootZ', 'px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'spitch', 'syaw', 'sroll', 'hpitch', 'hyaw',
  'lx', 'ly', 'lz', 'lp', 'rx', 'ry', 'rz', 'rp', 'bx', 'by', 'bz', 'bpitch', 'byaw', 'broll',
  'gx', 'gy', 'gz', 'gpitch', 'gyaw', 'spin', 'flash', 'trail', 'heat', 'dust', 'fall', 'phase', 'duration', 'rootYaw']
// Whose manner of running, waiting and winning to use, as Blood numbers them.
const wearers = ['warden', 'sexton', 'vesper', 'stoker']
const rad = Math.PI / 180
// The heavy moves take longer behind a heavier weapon. This and the marks below
// repeat heft and the strike rows in the Blood code; motion.test.js holds them
// to the poses. Seconds of clip time, before the rules' tempo.
const heft = ({ blade: b }) => Math.min(1.13, Math.max(.87, .87 + .243 * (b.windup + b.strike + b.recover - .94)))
export const moments = doc => { const f = heft(doc); return { cleave: .68 * f, whirl: [.30 * f, .90 * f], parry: [.05, .26], rend: [.41 * f, .93 * f], crush: [.45 * f, 1.02 * f], reap: [.21 * f, .61 * f], skewer: [.32 * f, .62 * f] } }
// Metres covered by one full cycle of the legs at a given speed. Long strides:
// a heavier, faster suit covers more floor with each, it does not patter.
export const strideFor = (doc, v) => (doc.gait.stride - .05 + .38 * v) * doc.body.height / 2.34
// gait.stride describes a stroll. A run asked for without the ground speed of a
// fight (the studio's preview) is shown at the class's running speed.
const running = doc => { const v = doc.gait.run, stride = strideFor(doc, v); return { stride: stride * 2.34 / doc.body.height, cadence: v / stride } }
export async function createWardenMotion(code) {
  const result = await WebAssembly.instantiate(code), e = (result.instance ?? result).exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(72 * 4, 16)
  if (!base) throw Error('Could not allocate the Warden pose')
  return function sample(doc, clip, time) {
    const id = clips.indexOf(clip)
    if (id < 0) throw Error('Unknown clip ' + clip)
    const { body, blade, gun } = doc, gait = clip === 'run' && doc.gait.stride < 1.5 ? { ...doc.gait, ...running(doc) } : doc.gait, data = new Float32Array(e.memory.buffer, base, 72)
    data.set([id, time, body.stance, blade.windup, blade.strike, blade.recover, blade.arc * rad, blade.lunge,
      gun.rate, gun.recoil, gun.climb * rad, gun.spin, gait.stride, gait.cadence, gait.bob, gait.sway, gait.stomp, weapons[doc.kit.weapon].style, body.bulk, blade.length, gun.length, Math.max(0, wearers.indexOf(doc.class))])
    e.vigil(base)
    const out = new Float32Array(e.memory.buffer, base + 96, 44), pose = {}
    channels.forEach((name, i) => { pose[name] = out[i] })
    return pose
  }
}
