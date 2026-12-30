// Typed view of the Blood pose solver in afterglow/studio/vigil.blood.
import { weapons } from './schema.js'
export const clips = ['idle', 'walk', 'fire', 'slash', 'hit', 'death', 'combo', 'return', 'charge', 'burst', 'run', 'cleave', 'whirl', 'parry', 'rend', 'crush', 'reap', 'skewer', 'kneel', 'cast', 'special', 'surge']
// The moves that finish a glowing enemy. Everything that treats them alike reads this.
export const executions = ['rend', 'crush', 'reap', 'skewer']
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
