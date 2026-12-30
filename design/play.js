// The Vigil's rules, independent of rendering so they can be tested. Distances
// are metres and forward is -Z at yaw 0.
//
// The loop: the gun is strong but heats up and locks; every cut that lands
// cools it, and every melee kill mends armour. Kills stoke the furnace, which
// can be thrown open for a blast. A shoulder charge breaks out of a crowd.
import { weapons, shotsPerBurst } from './schema.js'
export const tombs = [[-4.6, -9], [4.4, -13], [-4.8, 7], [4.9, 5], [-3.9, -20]]
export const kinds = {
  pilgrim: { hp: 3, speed: 1.55, reach: 1.35, wait: 1.7, hit: 9, girth: 1.5, worth: 10, stoke: .07 },
  // Bearers wind up in plain sight, then slam a wide ring. Hit them or leave.
  bearer: { hp: 16, speed: 1.05, reach: 2.2, wait: 2.6, hit: 28, girth: 1.75, worth: 50, stoke: .22, windup: 1.05, ring: 3.1 },
  // Wicks sprint, then burst, and the blast does not care whose side it is on.
  wick: { hp: 1, speed: 3.3, reach: 1.7, wait: 0, hit: 16, girth: 1.4, worth: 15, stoke: .05, windup: .55, ring: 2.5 }
}
export const slots = ['pilgrim', 'pilgrim', 'pilgrim', 'pilgrim', 'bearer', 'pilgrim', 'pilgrim', 'wick', 'wick', 'bearer', 'wick']
// What each vesper sends, by kind.
export const vesper = n => ({ pilgrim: 3 + 2 * n, bearer: Math.floor(n / 2), wick: n < 2 ? 0 : n })
export const charge = { time: .58, moving: .42, speed: 10.5, wait: 2.4 }, burst = { opens: .45, radius: 6, damage: 8 }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export function createPlay({ timing, contact, seed = 5 }) {
  let q = seed; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647
  let full = 100
  const s = { foes: slots.map(kind => ({ kind, out: true, x: 0, z: -40, hp: 0, dead: 0, wait: 0, jolt: 0, wind: 0, vx: 0, vz: 0 })), best: 0 }
  // Things that just happened, for sound, sparks and the camera. Drained by the view.
  const tell = (type, more = {}) => { s.events.push({ type, ...more }); if (s.events.length > 60) s.events.shift() }
  function enter(f) {
    const a = rnd() * Math.PI * 2, r = 9 + rnd() * 5, k = kinds[f.kind]
    Object.assign(f, { out: false, x: Math.max(-5.6, Math.min(5.6, s.x + Math.sin(a) * r)), z: Math.max(-26, Math.min(21, s.z + Math.cos(a) * r)), hp: k.hp, dead: 0, wait: k.wait * .5, jolt: 0, wind: 0, vx: 0, vz: 0, rise: 1 }); return f
  }
  function call(n) { s.vesper = n; s.due = vesper(n); s.rest = 0; tell('vesper', { n }); fill() }
  function fill() { for (const f of s.foes) if (f.out && s.due[f.kind] > 0) { s.due[f.kind]--; enter(f) } }
  function reset() {
    Object.assign(s, { x: 0, z: 0, yaw: 0, clip: 'idle', time: 0, health: full, full, felled: 0, shots: 0, blasts: [], blendFrom: 0, heat: 0, locked: false, furnace: 0, ready: 0, streak: 0, chain: 0, score: 0, freeze: 0, shake: 0, hurt: 0, side: 1, dash: 0, events: [] })
    for (const f of s.foes) Object.assign(f, { out: true, dead: 0, wind: 0 }); call(1)
  }
  const start = clip => { s.clip = clip; s.time = 0; s.shots = 0; s.blendFrom = 1 }
  const jar = (freeze, shake) => { s.freeze = Math.max(s.freeze, freeze); s.shake = Math.min(1, Math.max(s.shake, shake)) }
  const shove = (f, x, z, power) => { const d = Math.hypot(x, z) || 1, m = f.kind === 'bearer' ? .3 : 1; f.vx += x / d * power * m; f.vz += z / d * power * m }
  function blast(x, z, radius, damage, by) {
    s.blasts.push({ x, z, age: 0, radius }); tell('blast', { x, z, radius }); jar(0, .55)
    for (const o of s.foes) if (!o.out && !o.dead && Math.hypot(o.x - x, o.z - z) < radius) { shove(o, o.x - x, o.z - z, 6); hurt(o, damage, by) }
  }
  function hurt(f, n, by) {
    if (f.dead) return
    f.hp -= n; f.jolt = 1; tell('struck', { x: f.x, z: f.z, kind: f.kind, by })
    // Only a heavy blow breaks a bearer's wind-up.
    if (f.wind && f.kind === 'bearer' && n >= 3) { f.wind = 0; f.wait = 1.2 }
    if (f.hp > 0) return
    const k = kinds[f.kind]; f.dead = 1e-6; f.wind = 0; s.felled++; s.streak++; s.chain = 4; s.score += k.worth * Math.min(8, 1 + Math.floor(s.streak / 5)); s.best = Math.max(s.best, s.score); s.furnace = Math.min(1, s.furnace + k.stoke)
    tell('felled', { x: f.x, z: f.z, kind: f.kind, by })
    if (by === 'cut') s.health = Math.min(full, s.health + (f.kind === 'bearer' ? 14 : 4))
    // A wick shot at range still goes off, among its own.
    if (f.kind === 'wick' && by === 'cut') wound(8, f.x, f.z)
    if (f.kind === 'wick') blast(f.x, f.z, k.ring, 6, 'wick')
  }
  function wound(n, x, z) {
    if (s.clip === 'death' || s.clip === 'charge' && s.time < charge.moving || s.clip === 'burst') return
    n = Math.round(n * (1 + .09 * (s.vesper - 1))); s.health = Math.max(0, s.health - n); s.hurt = 1; s.streak = 0; jar(.05, n > 15 ? .9 : .5); tell('wounded', { n, x, z })
    if (!s.health) start('death'); else if (['idle', 'walk'].includes(s.clip) || n > 15 && s.clip === 'fire') start('hit')
  }
  function step(real, input, doc) {
    if (doc.combat.health !== full) { s.health = Math.max(1, Math.round(s.health / full * doc.combat.health)); full = s.full = doc.combat.health }
    // A landed blow holds the world still for an instant.
    const dt = s.freeze > 0 ? real * .06 : real; s.freeze = Math.max(0, s.freeze - real); s.shake = Math.max(0, s.shake - real * 2.2); s.hurt = Math.max(0, s.hurt - real * 1.8)
    const t = { charge: charge.time, burst: 1.15, ...timing() }, scale = doc.body.height / 2.34, before = s.time, cutting = s.clip === 'slash' || s.clip === 'return'
    s.time += dt; s.blendFrom = Math.max(0, s.blendFrom - dt / .14); s.ready = Math.max(0, s.ready - dt); if ((s.chain -= dt) <= 0) s.streak = 0
    s.heat = Math.max(0, s.heat - dt * (s.clip === 'fire' ? .04 : .17)); if (s.locked && s.heat < .35) { s.locked = false; tell('cooled') }
    // Late in a cut's recovery the next one can already begin.
    const land = contact(), again = cutting && s.time > land + .45 * (t[s.clip === 'return' ? 'slash' : s.clip] - land), length = t[s.clip] ?? t.slash
    const busy = cutting || ['hit', 'death', 'charge', 'burst'].includes(s.clip) || s.clip === 'fire' && s.time < .5
    const settle = () => { if (cutting) { const d = doc.blade.lunge * scale * Math.min(1, s.time / (land + .1)); s.x -= Math.sin(s.yaw) * d; s.z -= Math.cos(s.yaw) * d } }
    const cut = () => { s.side = cutting && doc.kit.weapon === 'cleaver' ? -s.side : 1; settle(); s.mark = null; start(s.side < 0 ? 'return' : 'slash'); tell('swing') }
    const free = !busy || again || s.clip === 'fire'
    if (s.clip !== 'death' && input.burst && s.furnace >= 1 && free) { settle(); start('burst'); s.furnace = 0; tell('gather') }
    else if (s.clip !== 'death' && input.charge && !s.ready && (free || cutting && s.time < doc.blade.windup)) {
      if (again) settle(); start('charge'); s.ready = charge.wait; s.dash = input.x || input.y ? input.aim + Math.atan2(-input.x, input.y) : s.yaw; s.yaw = wrap(s.dash); s.rammed = new Set(); tell('charge')
    } else if (s.time >= length) {
      if (s.clip === 'death') reset()
      // Keep the walk phase; every other clip returns to the guard.
      else if (s.clip === 'walk') s.time -= t.walk; else if (cutting && input.slash) cut(); else { settle(); start('idle'); s.blendFrom = 0 }
    } else if (again && input.slash) cut()
    else if (!busy) {
      const moving = input.x || input.y
      if (input.slash) cut()
      else if (input.fire && !s.locked) { if (s.clip !== 'fire') start('fire') }
      else if (s.clip !== 'fire' || moving) { const next = moving ? 'walk' : 'idle'; if (s.clip !== next) start(next) }
    }
    const swinging = s.clip === 'slash' || s.clip === 'return', live = s.foes.filter(f => !f.out && !f.dead)
    // A cut turns toward the closest foe in reach, whichever way the camera faces.
    // It keeps that foe for the whole swing, so a slow weapon never dithers.
    if (swinging && (!s.mark || s.mark.dead || s.mark.out)) s.mark = live.map(f => [Math.hypot(f.x - s.x, f.z - s.z), f]).filter(([d]) => d < 3.6 * scale).sort((a, b) => a[0] - b[0])[0]?.[1]
    const near = swinging && s.mark
    const heading = near ? Math.atan2(s.x - near.x, s.z - near.z) : s.clip === 'walk' ? input.aim + Math.atan2(-input.x, input.y) : input.aim
    if (s.clip === 'walk' || s.clip === 'fire' || swinging && s.time < doc.blade.windup) s.yaw = wrap(s.yaw + wrap(heading - s.yaw) * (1 - Math.exp(-dt * doc.gait.turn)))
    if (s.clip === 'walk') { const v = doc.gait.stride * doc.gait.cadence * scale; s.x -= Math.sin(s.yaw) * v * dt; s.z -= Math.cos(s.yaw) * v * dt; if (Math.floor((s.time) * doc.gait.cadence * 2) !== Math.floor(before * doc.gait.cadence * 2)) tell('boot') }
    if (s.clip === 'charge' && s.time < charge.moving) {
      const v = charge.speed * Math.min(1, s.time / .08) * (1 - Math.max(0, s.time - .3) * 4); s.x -= Math.sin(s.dash) * v * dt; s.z -= Math.cos(s.dash) * v * dt
      for (const f of live) if (!s.rammed.has(f) && Math.hypot(f.x - s.x, f.z - s.z) < 1.5 * scale) { s.rammed.add(f); shove(f, f.x - s.x - Math.sin(s.dash), f.z - s.z - Math.cos(s.dash), 11); f.wait = Math.max(f.wait, 1); f.wind = 0; hurt(f, 2, 'charge'); jar(.05, .5) }
    }
    if (s.clip === 'burst' && before < burst.opens && s.time >= burst.opens) { s.blasts.push({ x: s.x, z: s.z, age: 0, radius: burst.radius }); tell('burst', { x: s.x, z: s.z, radius: burst.radius }); jar(.10, 1); s.heat = 0; s.locked = false; for (const f of live) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (d < burst.radius) { shove(f, f.x - s.x, f.z - s.z, 9); hurt(f, burst.damage, 'burst') } } }
    // Foes slide around a tomb toward the Warden instead of pushing into it.
    const block = (o, r, slip = 0) => { o.x = Math.max(-6, Math.min(6, o.x)); o.z = Math.max(-27, Math.min(22, o.z)); for (const [x, z] of tombs) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || .01; if (d < r) { const nx = dx / d, nz = dz / d
      // No gap is wide enough on the wall side, so leave it toward the aisle.
      const outer = nx * x > 0, turn = slip * Math.sign((outer ? nz * x : dx * (s.z - z) - dz * (s.x - x)) || 1)
      o.x = x + nx * r - nz * turn; o.z = z + nz * r + nx * turn } } }
    block(s, 1.75)
    const seen = f => { const dx = f.x - s.x, dz = f.z - s.z; return { ahead: -dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw), side: dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), far: Math.hypot(dx, dz) } }
    if (swinging && before < land && s.time >= land) {
      let hits = 0; for (const f of live) { const v = seen(f); if (!f.dead && v.far < (1.15 + doc.blade.length + doc.blade.lunge) * scale && v.ahead > weapons[doc.kit.weapon].cone * v.far) { hits++; shove(f, f.x - s.x, f.z - s.z, 5); hurt(f, doc.combat.cut, 'cut') } }
      if (hits) { jar(.045 + .02 * Math.min(3, hits) + .008 * doc.combat.cut, .35 + .1 * Math.min(4, hits)); s.heat = Math.max(0, s.heat - .22 * hits); tell('landed', { hits }) }
    }
    if (s.clip === 'fire') { const due = s.time < .28 ? 0 : Math.min(shotsPerBurst(doc), Math.floor((s.time - .28) * doc.gun.rate) + 1)
      while (s.shots < due && !s.locked) { s.shots++; s.heat += .42 / Math.max(1, doc.gun.rate); s.shake = Math.max(s.shake, .10 + .05 * doc.combat.slug); tell('shot'); if (s.heat >= 1) { s.heat = 1; s.locked = true; tell('locked') }
        const f = s.foes.filter(f => !f.out && !f.dead).map(f => [f, seen(f)]).filter(([, v]) => v.ahead > 0 && Math.abs(v.side + .4) < .75).sort((a, b) => a[1].ahead - b[1].ahead)[0]; if (!f) continue
        const r = doc.combat.splash, { x, z } = f[0]; shove(f[0], -Math.sin(s.yaw), -Math.cos(s.yaw), 1.2 * doc.combat.slug); hurt(f[0], doc.combat.slug, 'shot')
        if (r) { s.blasts.push({ x, z, age: 0, radius: r }); tell('blast', { x, z, radius: r }); for (const o of s.foes) if (o !== f[0] && !o.out && !o.dead && Math.hypot(o.x - x, o.z - z) < r) { shove(o, o.x - x, o.z - z, 5); hurt(o, doc.combat.slug, 'shot') } } }
      if (s.locked && s.time > .5) start('idle') }
    s.blasts = s.blasts.filter(b => (b.age += dt) < .6)
    for (const f of s.foes) {
      if (f.out) continue
      const k = kinds[f.kind]; f.jolt = Math.max(0, f.jolt - dt * 5); f.rise = Math.max(0, f.rise - dt / .8)
      f.x += f.vx * dt; f.z += f.vz * dt; const drag = Math.exp(-dt * 7); f.vx *= drag; f.vz *= drag
      if (f.dead) { f.dead += dt; if (f.dead > 1.6) f.out = true; continue }
      const dx = s.x - f.x, dz = s.z - f.z, d = Math.hypot(dx, dz) || .01, pace = k.speed * Math.min(1.6, 1 + .05 * (s.vesper - 1)) * (1 - f.jolt) * (1 - f.rise)
      if (f.wind) {
        f.wind += dt; if (f.wind >= k.windup) { f.wind = 0; f.wait = k.wait; if (f.kind === 'wick') { f.dead = 1e-6; blast(f.x, f.z, k.ring, 6, 'wick') } else { s.blasts.push({ x: f.x, z: f.z, age: .25, radius: k.ring }); tell('slam', { x: f.x, z: f.z }); jar(0, .6) } if (d < k.ring) wound(k.hit, f.x, f.z) }
      } else if (d > k.reach) { f.x += dx / d * pace * dt; f.z += dz / d * pace * dt; f.wait = Math.max(f.wait, k.windup ? 0 : .5); if (k.windup && f.wait > 0) f.wait -= dt }
      else if ((f.wait -= dt) <= 0 && s.clip !== 'death') { if (k.windup) { f.wind = 1e-6; tell('windup', { x: f.x, z: f.z, kind: f.kind }) } else { f.wait = k.wait; wound(k.hit, f.x, f.z) } }
      // Keep the crowd from standing inside itself.
      for (const o of s.foes) if (o !== f && !o.out && !o.dead) { const ox = f.x - o.x, oz = f.z - o.z, od = Math.hypot(ox, oz) || .01; if (od < .8) { f.x += ox / od * (.8 - od) * .12; f.z += oz / od * (.8 - od) * .12 } }
      block(f, k.girth, k.speed * dt)
    }
    fill()
    if (s.foes.every(f => f.out || f.dead) && !Object.values(s.due).some(n => n > 0)) { if (!s.rest) { s.rest = 1e-6; s.health = Math.min(full, s.health + Math.round(full * .25)); tell('silence', { n: s.vesper }) } else if ((s.rest += dt) > 3.5) call(s.vesper + 1) }
    return s
  }
  reset(); return { state: s, step, reset }
}
