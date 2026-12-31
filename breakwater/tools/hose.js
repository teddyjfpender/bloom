// Optional sight test for pairs.mjs. Only consider hose nodes in a
// first-person 80° horizontal view at 16:9, narrowed by the current sight.
// Geometry is conservative. Watch's reticle still has to confirm the hose.
import { blocks, edges, heightAt } from '../data/map.js'
import { guns, zoomFor } from '../data/guns.js'
import { kin } from '../data/kin.js'

function clear(s, x, y, z, d) {
  const { me, world } = s, eye = me.y + me.eye - me.dip
  const dx = x - me.x, dy = y - eye, dz = z - me.z
  for (const e of edges) {
    if (e.door && ((world.open & ~world.shut) & (1 << (e.door - 1)))) continue
    const [x0, z0, x1, z1] = e.box
    const t = e.nx ? (x0 - me.x) / dx : (z0 - me.z) / dz
    if (!(t > 0 && t < 1) || eye + dy*t < e.base || eye + dy*t > e.top) continue
    const along = e.nx ? me.z + dz*t : me.x + dx*t
    if (along >= (e.nx ? z0 : x0) && along <= (e.nx ? z1 : x1)) return false
  }
  const n = Math.ceil(d * 4)
  for (let i = 1; i <= n; i++) {
    const px = me.x + dx*i/n, pz = me.z + dz*i/n, py = eye + dy*i/n
    if (py <= heightAt(px, pz)) return false
    for (const b of blocks) {
      if (py <= b.top && py >= b.base && px >= b.box[0] && px <= b.box[2] && pz >= b.box[1] && pz <= b.box[3]) return false
    }
  }
  for (const f of s.foes) {
    if (!f.on || f.state === 8) continue
    const t = Math.min(1, ((f.x-me.x)*dx + (f.z-me.z)*dz) / (d*d))
    if (t <= 0 || eye + dy*t > f.y + kin[f.kind].tall*f.size || eye + dy*t < f.y) continue
    if (Math.hypot(me.x + dx*t - f.x, me.z + dz*t - f.z) < kin[f.kind].girth*f.size + .08) return false
  }
  return true
}

function coil(s, last) {
  const { me, world } = s, c = s.cables[1], yaw = me.yaw + me.kick_x, pitch = me.pitch + me.kick_y
  const width = Math.tan(40 * Math.PI/180 / (1 + zoomFor(s.arms[me.slot].id) * me.aim))
  let best = Infinity, point
  for (let i = 1; i < c.spare; i++) {
    const x = c.node[i*3], y = c.node[i*3 + 1], z = c.node[i*3 + 2]
    if (y < world.water) continue
    const dx = x - me.x, dz = z - me.z, dy = y - me.y - me.eye + me.dip, d = Math.hypot(dx, dz)
    if (d < .7 || d > 21) continue
    const level = -dx*Math.sin(yaw) - dz*Math.cos(yaw)
    const reach = level*Math.cos(pitch) + dy*Math.sin(pitch)
    const side = dx*Math.cos(yaw) - dz*Math.sin(yaw)
    const up = dy*Math.cos(pitch) - level*Math.sin(pitch)
    if (reach < .1 || Math.abs(side) > reach*width || Math.abs(up) > reach*width*9/16) continue
    // Stick with the moving stretch we noticed, avoiding a jump to
    // another loop each time two nodes cross the centre of the sight.
    const same = last && Math.hypot(x-last.x, y-last.y, z-last.z) < 1.5
    const cost = Math.abs(6-d)*.35 + Math.hypot(side, up)/reach*5 - (same ? 4 : 0)
    if (cost < best && clear(s, x, y, z, d)) {
      best = cost
      point = { x, y, z, same, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, d) }
    }
  }
  return point
}

export function createHosePilot() {
  let target, ready = 0, pause = false, last = -12
  return (r, p, tick) => {
    const { s, world, me } = r, boss = s.foes[world.boss - 1], arm = s.arms[me.slot]
    const skip = !boss?.state || s.cables[1].state || !s.cables[1].on || me.down ||
      p.keys.has('sprint') || p.keys.has('use') || p.keys.has('gaff')
    if (skip) { target = null; return }
    const shield = p.target?.f === boss
    if (tick % 4 === 0) {
      // At the keeper's 15 Hz decision rate, prefer nearby attackers
      // and give the same patch of hose 12 ticks to come into focus.
      const close = r.foes().some(f => f !== boss && f.state && Math.hypot(f.x-me.x, f.z-me.z) < 4)
      target = close ? null : coil(s, target)
      if (target && !target.same) ready = tick + 12
      pause = target && Math.hypot(me.x-boss.x, me.z-boss.z) > 6
    }
    // If the keeper was about to fire into intact armour, lower the
    // sight to look for the hose. Leave shots at other enemies alone.
    const seen = target && tick >= ready
    if (!seen && !shield) return
    p.keys.delete('fire')
    if (!seen) {
      p.keys.delete('aim')
      p.pitch = Math.atan2(boss.y + .35 - me.y - me.eye, p.target.d)
      return
    }
    p.keys.add('aim')
    if (pause) p.move = [0, 0]
    // About the ordinary keeper's angular error, with no recoil offset.
    p.yaw = target.yaw + .011*Math.cos(tick*.097)
    p.pitch = target.pitch + .007*Math.sin(tick*.081)
    if (me.target === 4 && me.aim > .7 && (guns[arm.id].auto || tick - last >= 8)) {
      p.keys.add('fire')
      last = tick
    }
  }
}
