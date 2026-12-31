// A player made of rules of thumb, for tests, tuning and the browser drive. It
// sees what a person would (nobody through walls), turns no faster than a thumb
// and aims with a wobble. think() gives { move: [x, z] in the world, yaw, pitch, keys }.
import { blocks, doors, edges, floors, floorAt, heightAt, spots } from '../data/map.js'
import { capacity, guns, RAPID, scoped } from '../data/guns.js'
import { DEAD_LETTERS } from '../data/runs.js'
import { kin } from '../data/kin.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), shut = (open, d) => d > 0 && !(open & 1 << d - 1)
// Worked out once for each set of doors and tide, on quarter-metre squares.
const maps = new Map()
export function openAt(x, z, open, water) {
  const key = open + ':' + (water > -1.2 ? water > -.6 ? 2 : 1 : water < -2 ? -1 : 0); let grid = maps.get(key)
  if (!grid) { grid = new Uint8Array(288 * 232); for (let k = 0; k < grid.length; k++) grid[k] = clearAt(-35.875 + k % 288 / 4, -23.875 + (k / 288 | 0) / 4, open, water); maps.set(key, grid) }
  const c = Math.floor((x + 36) * 4), r = Math.floor((z + 24) * 4); return c >= 0 && r >= 0 && c < 288 && r < 232 && grid[r * 288 + c] > 0
}
function clearAt(x, z, open, water, room = .45) {
  const i = floorAt(x, z); if (i < 0 || shut(open, floors[i].door) || water - heightAt(x, z) > .8) return false
  for (const b of blocks) if (x > b.box[0] - room && x < b.box[2] + room && z > b.box[1] - room && z < b.box[3] + room) { if (!b.round) return false; const r = (b.box[2] - b.box[0]) / 2; if (Math.hypot(x - b.box[0] - r, z - b.box[1] - r) < r + room) return false }
  for (const e of edges) { if (e.door && !shut(open, e.door)) continue; const cx = Math.min(e.box[2], Math.max(e.box[0], x)), cz = Math.min(e.box[3], Math.max(e.box[1], z)); if (Math.hypot(x - cx, z - cz) < room) return false }
  return true
}
export function sees(ax, az, bx, bz, open) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .5)
  for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, f = floorAt(x, z); if (f < 0 || shut(open, floors[f].door)) return false; for (const b of blocks) if (b.top - b.base > 1.4 && x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3]) return false }
  return true }
// Pick once per run, using the caller's seeded dice. Start in the yard, then
// open the passages to a preferred second rack. Numeric IDs include 13–20.
const yardGuns = [2, 13, 18, 20]
const routes = [['D1', 'D3', 3], ['D5', 4], ['D1', 14], ['D1', 'D3', 15],
  ['D2', 'D7', 16], ['D5', 17], ['D6', 19]]
const pick = (list, dice) => list[Math.floor(dice() * list.length)]
const automatic = arm => guns[arm.id]?.auto || arm.id === 20 && (arm.refit || arm.mods & RAPID)
function seeded(seed) {
  let n = seed | 0
  return () => ((n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296
}
// skill: 0 clumsy to 1 good. classic retains the previous shopping plan,
// movement estimates, trigger taps and aiming rules for comparison runs.
export function createKeeper({ skill = .6, buys = true, seed, dice = seed === undefined ? Math.random : seeded(seed), classic = false } = {}) {
  let head = 0, t = 0, wobble = [0, 0], goal = null, fireAt = 0, mark = -1
  const list = !buys ? [] : classic ? [2, 'D1', 'D2', 4, 'D7', 'D3', 'D5']
    : [pick(yardGuns, dice), ...pick(routes, dice), 'D1', 'D2', 'D7', 'D3', 'D5']
  let last = null, wait = 0
  return {
    // A person decides about fifteen times a second; between, the hands go on as they were.
    plan: list.slice(),
    think(s, dt) {
      t += dt
      wait -= dt
      if (!last || wait <= 0) { wait = .066; last = this.decide(s, .066) }
      else if (classic || !automatic(s.arms[s.me.slot])) last.keys.delete('fire')
      return last
    },
    decide(s, dt) {
      const { me, world } = s, open = world.open, keys = new Set(), foes = s.foes.filter(f => f.on && f.state !== 8), aim = [me.yaw, me.pitch]
      const arm = s.arms[me.slot], gun = guns[arm.id]
      if (t % .4 < dt) wobble = [(dice() - .5) * (.09 - .075 * skill), (dice() - .5) * (.06 - .05 * skill)]
      const near = foes.map(f => ({ f, d: Math.hypot(f.x - me.x, f.z - me.z) })).sort((a, b) => a.d - b.d), press = near.filter(n => n.f.state !== 0 && n.d < 9)
      // Shopping when it is quiet, or when rich and not pressed.
      goal = null; if (buys && press.length < 2 && (world.phase === 0 || near[0]?.d > 12)) for (const want of list) {
        if (typeof want === 'string') { const d = doors.find(d => d.id === want); if (open & 1 << d.bit) continue; if (me.salvage < d.price) break; const e = edges.filter(e => e.door === d.bit + 1).map(e => ({ x: (e.box[0] + e.box[2]) / 2 + e.nx, z: (e.box[1] + e.box[3]) / 2 + e.nz, lx: (e.box[0] + e.box[2]) / 2, lz: (e.box[1] + e.box[3]) / 2 })).filter(e => openAt(e.x, e.z, open, world.water)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (e) goal = e; break }
        const id = want, spot = spots.find(p => p.kind === 20 && p.id === id), own = s.arms.find(a => a.id === id)
        if (!spot || own && own.reserve > (classic ? 12 : Math.min(12, guns[id].reserve * .25))) continue
        if (classic && id === 4 && !(open & 16)) continue
        const price = own?.refit ? 4500 : (s.price?.(id) ?? guns[id].price) / (own ? 2 : 1)
        if (me.salvage < price) break
        goal = { x: spot.at[0], z: spot.at[1], lx: spot.at[0], lz: spot.at[1] }
        break
      }
      if (goal && Math.hypot(goal.x - me.x, goal.z - me.z) < 1.6 && me.use_kind) keys.add('use')
      // Which way to run: look a second and a half ahead along 24 ways.
      let best = -1e9, way = null; const pace = me.sprint > .3 && press.some(p => p.d < 4.5) ? (classic ? 6.2 : 8.4) : 4.5
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let score = Math.cos(wrap(a - head)) * .7, far = 0
        for (let k = 1; k <= 6; k++) {
          const x = me.x + dx * pace * k * .25, z = me.z + dz * pace * k * .25
          if (!openAt(x, z, open, world.water)) { score -= (7 - k) * (!classic && goal ? .35 : 1.3); break }
          far = k
          // Stop the forecast at a rack. The wall behind it does not make
          // a perfectly good shopping route a dead end.
          if (!classic && goal && Math.hypot(x - goal.x, z - goal.z) < 1.4) break
          for (const { f, d } of near) { if (f.state === 0 && f.act === 16 || d > 14) continue; const v = Math.hypot(f.vx, f.vz) + .5, gap = Math.max(0, Math.hypot(f.x - x, f.z - z) - Math.max(0, k * .25 - .1) * v * .6); score -= gap < 1 ? 2.2 : gap < 2.2 ? .8 : gap < 4 ? .2 : 0 } }
        const ex = me.x + dx * pace * far * .25, ez = me.z + dz * pace * far * .25; if (goal) score -= Math.hypot(goal.x - ex, goal.z - ez) * .55; else score -= Math.hypot(ex, ez - 8) * .02
        if (score > best) { best = score; way = a } }
      const danger = press.length > 0 && press[0].d < 5.5 + press.length * .35, there = goal && Math.hypot(goal.x - me.x, goal.z - me.z) < .8; if (way !== null) head = way
      if (goal && !danger && Math.hypot(goal.x - me.x, goal.z - me.z) < 3.5 && sees(me.x, me.z, goal.x, goal.z, open)) {
        const direct = Math.atan2(goal.x - me.x, goal.z - me.z)
        if (classic || openAt(me.x + Math.sin(direct) * .65, me.z + Math.cos(direct) * .65, open, world.water)) head = direct
      }
      const move = there && !danger ? [0, 0] : danger || goal || near.length ? [Math.sin(head), Math.cos(head)] : [0, 0]
      const forward = -move[0] * Math.sin(me.yaw) - move[1] * Math.cos(me.yaw)
      if (danger && press[0].d < 3.6 && pace > 5 && (classic || forward > .25)) keys.add('sprint')
      // Whom to shoot: near, in view, already in the open; the head, when steady.
      let target = null, worth = 1e9
      for (const { f, d } of near) {
        if (f.state === 0 && f.k < .5 && f.act !== 16) continue
        if (d > 26 || !sees(me.x, me.z, f.x, f.z, open)) continue
        const turn = Math.abs(wrap(Math.atan2(-(f.x - me.x), -(f.z - me.z)) - me.yaw)), w = d + turn * 3 + (f.at === mark ? -2 : 0)
        if (w < worth) { worth = w; target = { f, d } }
      }
      if (goal && !target) { aim[0] = Math.atan2(-(goal.lx - me.x), -(goal.lz - me.z)); aim[1] = 0; if (there) aim[0] = Math.atan2(-(goal.lx - me.x + 1e-3), -(goal.lz - me.z)) }
      else if (target) {
        const { f, d } = target
        mark = f.at
        // Hitscan needs only half a decision interval of lead. Estimate
        // height from the visible silhouette, with the same aim wobble.
        const lead = classic ? d / 60 : dt / 2
        const low = f.lost & 12 || f.state === 7 && f.k < 1.4
        const steady = skill > .4 && gun.pellets === 1 && d > 2 && f.state !== 2
        const high = classic ? (f.lost & 12 ? .42 : f.fwd > 3 ? 1.5 : 1.6)
          : low ? .36 : kin[f.kind].tall * (steady ? (f.fwd > 3 ? .79 : .89) : .62) + (f.kind === 5 ? f.look : 0)
        const lean = low ? .62 : .1 + .2 * Math.min(1, Math.max(0, f.fwd - 1.2) / 4)
        const x = f.x + Math.sin(f.yaw) * lean + f.vx * lead, z = f.z + Math.cos(f.yaw) * lean + f.vz * lead
        aim[0] = Math.atan2(-(x - me.x), -(z - me.z)) + wobble[0]; aim[1] = Math.atan2(f.y + high * f.size - .02 - me.y - me.eye, Math.hypot(x - me.x, z - me.z)) + wobble[1]
        if (d < 1.9 && (near[1]?.d ?? 9) > 1.6 || d < 1.5) { if (dice() < .1 + skill * .2) keys.add('gaff') }
        else if (!keys.has('sprint')) {
          if (d > 6 && skill > .4 || !classic && scoped(arm.id)) keys.add('aim')
          const ready = classic ? me.target >= (d < 6 ? 2 : 3) : me.target >= 2 && d <= (gun.range || 26)
          if (ready && t > fireAt) {
            keys.add('fire')
            fireAt = t + (!classic && automatic(arm) ? 0 : arm.id === 4 ? .02 : arm.id === 1 ? .3 - .08 * skill : .12)
          }
        }
      }
      else if (near.length) { const f = near[0].f; aim[0] = Math.atan2(-(f.x - me.x), -(f.z - me.z)); aim[1] = 0 }
      else { aim[0] = me.yaw + .6 * dt; aim[1] = 0 }
      if (!target && arm.mag < (classic ? 4 : .65 * capacity(arm)) && arm.reserve && t % .5 < .1) keys.add('reload')
      const other = s.arms[1 - me.slot]
      if (arm.mag + arm.reserve === 0 && other.id && other.mag + other.reserve && t % .6 < .1) keys.add('swap')
      if (danger && press[0].d < 1.9 && press.length > 1 && me.sprint < .9 && t % 1.1 < .1) keys.add('slide')
      // Pursue the posted challenge using ordinary stick and button input.
      // Keep the same aim error, trigger discipline and reaction time.
      if (s.mission?.mode===DEAD_LETTERS && !me.down) {
        if (arm.id===23 && target?.d>2.7 && !keys.has('sprint')) keys.add('aim')
        if (arm.id===25 && me.stance<=1 && t%0.32<dt) {
          const brace=!!target && !danger && target.d>=6 && arm.mag>0 && me.act!==2
          if (brace!==(me.stance===1)) keys.add('slide')
        }
        if (arm.id===26 && target?.d>4 && target.d<9 && press.length<3) keys.delete('fire')
      }
      return { move, yaw: aim[0], pitch: aim[1], keys, target }
    }
  }
}
export const turnTo = (was, to, most) => was + Math.max(-most, Math.min(most, wrap(to - was)))
