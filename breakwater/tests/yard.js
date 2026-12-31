import { wide } from '../abi.js'
import { guns } from '../data/guns.js'
import { heightAt } from '../data/map.js'
import { start } from './rig.js'
// A quiet yard: no round begins, nobody comes but who is put there.
export function yard(id = 0, { x = 0, z = 14, yaw = 0, refit = 0, seed = 5 } = {}) {
  const r = start(seed); r.world.phase_t = 1e6; r.world.left = 9; Object.assign(r.me, { x, z, y: heightAt(x, z) }); r.input.yaw = yaw; r.input.pitch = 0
  r.hold = (id, refit = 0) => { const a = r.s.arms[0], g = guns[id]; a.u.fill(0, a.at, a.at + wide('Arm')); Object.assign(a, { id, refit, mag: refit ? g.refit_mag : g.mag, reserve: g.reserve, charge: 1 }); r.me.slot = 0; r.me.act = 0 }
  r.foe = (x, z, o = {}) => { const i = r.s.foes.findIndex(f => !f.on), f = r.s.foes[i]; f.u.fill(0, f.at, f.at + wide('Foe')); Object.assign(f, { on: 1, state: 1, hp: 100, hp_max: 100, size: 1, x, z, y: heightAt(x, z), yaw: 0, seed: i + 1, ...o }); return f }
  r.events_of = (list, tag) => list.filter(e => e.tag === tag); if (id) r.hold(id, refit); r.run(20); return r
}
