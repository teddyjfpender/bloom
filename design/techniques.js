// The Sunblade and Gravebind belong to the suit. They are available before
// any boon is picked, including in Siege. Their clock stops with the fight.
import { clear } from './arena.js'
import { kinds } from './foes.js'

export const sun = { wait: 1.35, flight: .42, speed: 27, returning: 32, damage: 3.25 }
export const grave = { wait: 4, radius: 4.4, life: 1.6, damage: 4.5 }
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const target = f => !f.out && !f.gripped && !f.bound && f.rise < .75
const chest = f => ({ x: f.x, y: kinds[f.kind].tall * f.size, z: f.z, i: f.i })

export function createTechniques({ s, solid, tell, hurt, shove, jar, mend, collapse, hall }) {
  const has = id => s.journey && s.boons.includes(id)
  const open = (a, b) => clear(solid, a.x, a.z, b.x, b.z, .92)
  const [half, near, end] = hall
  function clearField() {
    s.sunblade = s.gravebind = null
    for (const f of s.foes) f.snared = false
  }
  function reset() {
    clearField()
    s.sunWait = s.bindWait = 0
  }
  // The stick sets a lane. Assist within a narrow cone so the player can
  // throw while keeping their right thumb on the face buttons.
  function launch(yaw, precise, echo = false) {
    let best = .32, aim = yaw
    if (!precise) for (const f of s.foes) {
      if (!target(f)) continue
      const d = distance(s, f)
      if (d > sun.speed * sun.flight + .65) continue
      const angle = Math.atan2(s.x - f.x, s.z - f.z)
      const score = Math.abs(Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw))) + .005 * d
      if (score < best && open(s, f)) { best = score; aim = angle }
    }
    const ray = { x: s.x, y: 1.32, z: s.z, dx: -Math.sin(aim), dz: -Math.cos(aim) }
    s.sunblade = { ...ray, age: 0, returning: false, met: new Set(), echo }
    if (!echo) s.sunWait = sun.wait
    if (echo) tell('fusion', { id: 'solstice' })
    tell('sunblade', { ...ray, echo })
  }
  function dash() {
    const b = s.sunblade
    if (b && !b.echo && has('solstice') && has('bellfall') && has('sundial')) b.rethrow = true
  }
  function inscribe() {
    const field = { x: s.x, z: s.z, r: grave.radius }
    s.gravebind = { ...field, age: 0, life: grave.life }
    s.bindWait = grave.wait
    if (has('undertaker')) for (const f of s.foes) {
      const d = distance(s, f)
      if (!target(f) || d <= field.r - .3 || d > field.r + 3 || !open(s, f)) continue
      shove(f, s.x - f.x, s.z - f.z, 8 * (d - field.r + .7))
      tell('undertow', { ...chest(f), to: { x: s.x, y: .4, z: s.z } })
    }
    tell('gravebind', field)
  }
  function bind(dt) {
    const g = s.gravebind
    g.age += dt
    const over = g.age >= g.life
    let caught = 0
    for (const f of s.foes) {
      const inside = target(f) && distance(g, f) <= g.r + kinds[f.kind].body * .5 && open(g, f)
      if (inside && !f.snared) tell('bound', chest(f))
      f.snared = inside && !over
      if (!inside || !over) continue
      // A short pull towards the centre at collapse sets up the next cut.
      const dx = g.x - f.x, dz = g.z - f.z
      shove(f, dx, dz, 5)
      if (hurt(f, grave.damage, 'gravebind', { dx, dz, poise: 25, reaction: 'blast' })) {
        if (!caught) collapse(f)
        caught++
      }
    }
    if (over) {
      if (caught && has('reliquary')) mend(caught * 4)
      if (caught) jar(.038)
      tell('gravebreak', { x: g.x, z: g.z, r: g.r, hits: caught })
      s.gravebind = null
    }
  }
  function turn(b) {
    if (has('dawnfire')) {
      s.fires.push({ x: b.x, z: b.z, r: 3.4, age: 0 })
      tell('blast', { x: b.x, z: b.z, radius: 3.4 })
    }
    b.returning = true
    b.met.clear()
  }
  function fly(dt, yaw, precise) {
    const b = s.sunblade
    const home = distance(s, b)
    // Aim the return at the *moving* player. A side dash after the throw
    // can cut a second lane through a pack.
    if (b.returning && home > 1e-6) {
      b.dx = (s.x - b.x) / home
      b.dz = (s.z - b.z) / home
    }
    const travel = b.returning ? Math.min(home, dt * sun.returning) : Math.min(dt, sun.flight - b.age) * sun.speed
    const next = { x: b.x + b.dx * travel, z: b.z + b.dz * travel }
    const wall = Math.abs(next.x) > half || next.z < near || next.z > end || !open(b, next)
    b.age += dt
    if (!wall) {
      // Sweep the segment, so crossing a body between frames still counts.
      for (const f of s.foes) {
        if (!target(f) || b.met.has(f)) continue
        const t = Math.max(0, Math.min(travel, (f.x - b.x) * b.dx + (f.z - b.z) * b.dz))
        const d = Math.hypot(f.x - b.x - t * b.dx, f.z - b.z - t * b.dz)
        if (d > .63 + kinds[f.kind].body || !open(b, f)) continue
        b.met.add(f)
        const noon = b.returning && has('sundial')
        if (noon && f.kind === 'warder' && !f.bare) {
          f.bare = true
          tell('guard', { x: f.x, z: f.z })
        }
        const amplified = b.returning && f.snared
        if (hurt(f, sun.damage * (amplified ? 2 : 1) * (noon ? 2 : 1), 'sunblade', { dx: b.dx, dz: b.dz, poise: amplified ? 24 : 8, reaction: 'cut', clip: 'whirl' })) {
          tell('sunhit', { ...chest(f), returning: b.returning, amplified })
          if (amplified) jar(.026)
        }
      }
      Object.assign(b, next)
    }
    if (!b.returning) {
      if (wall || b.age >= sun.flight) turn(b)
    } else if (wall || travel >= home || b.age > sun.wait) {
      // A wall that comes between the suit and the returning blade stops it.
      tell('catch', { x: b.x, y: b.y, z: b.z, blocked: wall })
      s.sunblade = null
      if (!wall && travel >= home && b.rethrow) launch(yaw, precise, true)
    }
  }
  function step(dt, input, yaw, canAct) {
    s.sunWait = Math.max(0, s.sunWait - dt)
    s.bindWait = Math.max(0, s.bindWait - dt)
    if (s.clip === 'death' || s.clip === 'kneel') {
      if (s.sunblade || s.gravebind) clearField()
      return
    }
    if (canAct && input.cast && !s.bindWait) inscribe()
    if (canAct && input.special && !s.sunWait && !s.sunblade) launch(yaw, input.hold)
    if (s.gravebind) bind(dt)
    if (s.sunblade) fly(dt, yaw, input.hold)
  }
  return { reset, step, dash }
}
