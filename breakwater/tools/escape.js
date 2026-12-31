// Optional movement for pairs.mjs. The keeper still chooses whom to shoot,
// where to aim and when to reload. In a pack it can give up a shot, face
// a way out and sprint. Every action goes through the ordinary input tick.
import { kin } from '../data/kin.js'
import { openAt } from './keeper.js'

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const headings = Array.from({ length: 24 }, (_, i) => {
  const yaw = i * Math.PI / 12
  return { yaw, dx: -Math.sin(yaw), dz: -Math.cos(yaw) }
})

function lane(r, near, heading) {
  const { me, world } = r, open = world.open & ~world.shut
  let best = -Infinity, way
  for (const h of headings) {
    const { dx, dz, yaw } = h
    let width = 0, length = 0
    for (let d = .5; d <= 12; d += d < 6 ? .5 : 1) {
      const x = me.x + dx*d, z = me.z + dz*d
      if (!openAt(x, z, open, world.water)) {
        // The navigation map leaves a wider margin than the player's
        // shoulder. Allow a step away from a wall if already against it.
        if (!length && d <= 1) continue
        break
      }
      length = d
      if (d > 1 && d <= 8) {
        if (openAt(x + dz*.9, z - dx*.9, open, world.water)) width++
        if (openAt(x - dz*.9, z + dx*.9, open, world.water)) width++
      }
    }
    let risk = 0
    for (const { f, x, z, gap, down } of near) {
      const ahead = x*dx + z*dz
      if (ahead <= 0 || ahead > length + .5) continue
      const time = Math.min(.32, ahead/7)
      const now = Math.abs(x*dz - z*dx)
      const then = Math.abs((x + f.vx*time)*dz - (z + f.vz*time)*dx)
      const miss = Math.min(now, then + .1)
      const cost = miss < gap*.82 ? 3 : miss < gap + .13 ? 2 : miss < gap + .65 ? .5 : miss < gap + 1 ? .1 : 0
      const weight = kin[f.kind].mass > 150 ? 2 : down ? .25 : 1
      risk += cost * weight * Math.max(.3, 1.3 - ahead/5)
    }
    // Count the first four metres heavily. Cap the crowd penalty so
    // a short path straight into a corner cannot win by avoiding it.
    const score = Math.min(length, 4)*1.7 + Math.min(length, 8)*.35 + length*.09 +
      width*.065 - .4*Math.abs(wrap(yaw - heading)) - Math.min(risk, 9) - (length < 1.1 ? 15 : 0)
    if (score > best) { best = score; way = h }
  }
  return way
}

export function createEscape() {
  let way, running = false, until = 0, jump = 0, slide = 0
  return function escape(r, p, row, t) {
    const m = r.me
    // Like the regular keeper, choose a new direction every four ticks.
    if (t % 4 === 0) {
      const near = []
      for (const f of r.s.foes) {
        if (!f.on || !f.state || f.state === 8 || Math.abs(f.y - m.y) > 1.45) continue
        const x = f.x - m.x, z = f.z - m.z, d = Math.hypot(x, z)
        if (d > 9) continue
        const down = f.kind === 0 && f.state === 7 && f.k < 1.25
        near.push({ f, x, z, d, down, gap: .326 + kin[f.kind].girth*f.size })
      }
      near.sort((a, b) => a.d - b.d)
      const closest = near[0]?.d ?? Infinity, speed = Math.hypot(m.vx, m.vz)
      if (!running && (closest < 1.8 && near[1]?.d < 3.1 || closest < 1.65 && m.act === 2 ||
          closest < 2.25 && speed < 1)) {
        running = true
        until = t + 42
        row.breaks++
      }
      if (t >= until && (closest > 1.65 || t >= until + 54)) running = false
      const steer = running || near[1]?.d < 6 || speed < 1.45 && closest < 8
      way = steer ? lane(r, near, way?.yaw ?? Math.atan2(-p.move[0], -p.move[1])) : null
      if (running) {
        const { dx, dz, yaw } = way, off = Math.abs(wrap(yaw - m.yaw))
        const front = near.find(n => n.x*dx + n.z*dz > .1 && Math.abs(n.x*dz - n.z*dx) < n.gap + .2)
        const over = front?.down && front.d < 2.45
        const reach = near.some(n => n.d < 2.8 && n.x*dx + n.z*dz > .4*n.d && !n.down)
        // The hook takes twelve ticks to land. Wait for the body to fall
        // before jumping. Only start a slide with room to carry the speed.
        p.keys.delete('gaff')
        if (!over && off < 1 && reach && m.gaff_cool < .04 && m.act !== 4) p.keys.add('gaff')
        if (over && off < .8 && front.f.k > .12 && !m.air && t > jump) {
          p.keys.add('jump')
          jump = t + 34
        }
        if (!over && off < .9 && !m.air && !m.stance && speed > 4.5 && t > slide && (front || closest < 1.9)) {
          p.keys.add('slide')
          slide = t + 110
        }
      }
    } else if (running) p.keys.delete('gaff')
    if (!way) return
    p.move = [way.dx, way.dz]
    if (!running) return
    p.yaw = way.yaw
    p.pitch = -.06
    p.keys.delete('aim')
    p.keys.delete('fire')
    p.keys.add('sprint')
  }
}
