// The state between two ticks. The rules run at 60 a second whatever the screen
// does; the picture shows where things are between the last two ticks.
import { sizeOf, structs, view, wide } from '../abi.js'
const smooth = { me: ['stride', 'wade'], foe: ['x', 'y', 'z', 'fwd', 'side', 'reel', 'nh', 'look'] }
const at = (kind, names) => { const list = []; let o = 0; for (const [n, , c] of structs[kind]) { if (names.includes(n)) list.push(o); o += c } return list }
const slot = (kind, name) => { let o = 0; for (const [n, , c] of structs[kind]) { if (n === name) return o; o += c } }
export function createRecall(state, stand) {
  const f0 = new Float32Array(sizeOf('State')), u0 = new Uint32Array(f0.buffer), f1 = new Float32Array(sizeOf('State')), u1 = new Uint32Array(f1.buffer), out = view('State', f1, u1), live = sizeOf('State'), meAt = at('Me', smooth.me), foeAt = at('Foe', smooth.foe), yaw = slot('Foe', 'yaw'), seed = slot('Foe', 'seed'), on = slot('Foe', 'on'), px = slot('Foe', 'x'), pz = slot('Foe', 'z'), step = wide('Foe')
  const phase = slot('Foe', 'state'), act = slot('Foe', 'act'), timer = slot('Foe', 'u')
  return {
    out,
    // Before each tick.
    keep() { u0.set(state.u.subarray(0, live)) },
    // k: how far from the last tick to this one, 0 to 1.
    blend(k, moving = true) {
      u1.set(state.u.subarray(0, live)); const m = state.at.me; if (Math.hypot(f1[m] - f0[m], f1[m + 2] - f0[m + 2]) < 1.5) for (const o of meAt) f1[m + o] = f0[m + o] + (f1[m + o] - f0[m + o]) * k
      // The player sees their own input on this tick. On a faster panel
      // advance just the fractional remainder, bounded by the same wall
      // and prop tests the simulation uses. Ignore teleports and mantles.
      const me = out.me
      if (moving && stand && k > .001 && me.stance !== 3) {
        const dx = me.x-f0[m], dz = me.z-f0[m+2], d2 = dx*dx+dz*dz
        if (d2 > .000001 && d2 < .05) {
          const x = me.x + k*dx, z = me.z + k*dz
          me.x = stand(state.ptr,x,z,me.y,0)
          me.z = stand(state.ptr,x,z,me.y,1)
        }
      }
      for (let i = 0; i < 32; i++) { const a = state.at.foes + i * step; if (!u1[a + on] || !u0[a + on] || u0[a + seed] !== u1[a + seed] || Math.hypot(f1[a + px] - f0[a + px], f1[a + pz] - f0[a + pz]) > 1.5) continue
        // A late attack and the beginning of a fall use the same clock.
        // Blending those values can put a new fall straight into the rise.
        if (u0[a + phase] === u1[a + phase] && u0[a + act] === u1[a + act]) {
          f1[a + timer] = f0[a + timer] + (f1[a + timer] - f0[a + timer]) * k
        }
        for (const o of foeAt) f1[a + o] = f0[a + o] + (f1[a + o] - f0[a + o]) * k
        const d = f1[a + yaw] - f0[a + yaw]; f1[a + yaw] = f0[a + yaw] + Math.atan2(Math.sin(d), Math.cos(d)) * k }
      return out
    }
  }
}
