// Typed view of the Blood pose solver in afterglow/studio/vigil.blood.
import { weapons } from './schema.js'
export const clips = ['idle', 'walk', 'fire', 'slash', 'hit', 'death', 'combo', 'return', 'charge', 'burst']
const channels = ['rootZ', 'px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'spitch', 'syaw', 'sroll', 'hpitch', 'hyaw',
  'lx', 'ly', 'lz', 'lp', 'rx', 'ry', 'rz', 'rp', 'bx', 'by', 'bz', 'bpitch', 'byaw', 'broll',
  'gx', 'gy', 'gz', 'gpitch', 'gyaw', 'spin', 'flash', 'trail', 'heat', 'dust', 'fall', 'phase', 'duration']
const rad = Math.PI / 180
export async function createWardenMotion(code) {
  const result = await WebAssembly.instantiate(code), e = (result.instance ?? result).exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(72 * 4, 16)
  if (!base) throw Error('Could not allocate the Warden pose')
  return function sample(doc, clip, time) {
    const id = clips.indexOf(clip)
    if (id < 0) throw Error('Unknown clip ' + clip)
    const { body, blade, gun, gait } = doc, data = new Float32Array(e.memory.buffer, base, 72)
    data.set([id, time, body.stance, blade.windup, blade.strike, blade.recover, blade.arc * rad, blade.lunge,
      gun.rate, gun.recoil, gun.climb * rad, gun.spin, gait.stride, gait.cadence, gait.bob, gait.sway, gait.stomp, weapons[doc.kit.weapon].style, body.bulk, blade.length, gun.length])
    e.vigil(base)
    const out = new Float32Array(e.memory.buffer, base + 96, 44), pose = {}
    channels.forEach((name, i) => { pose[name] = out[i] })
    return pose
  }
}
