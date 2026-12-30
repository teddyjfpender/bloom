// The move set: six slots, each with a tap and a hold, and the coals a hold
// burns. Pure rules, no rendering. play.js owns the presses, the clips and the
// body; this owns what a ring, a special and a charge do in the hall.
//
// Every hold but the sprint costs coals, quarters of `furnace`. Without one the
// tap plays instead. Upgrades change a slot through `on` and `tune` below.
import { heavy, kinds } from './foes.js'
import { clear, outside } from './arena.js'
export const coal = .25, coalsIn = furnace => Math.floor(furnace / coal + 1e-6)
export const slots = ['dash', 'attack', 'ring', 'special', 'gun', 'parry'], kindsOf = ['tap', 'hold']
// How long a button is down before the tap grows into its hold.
export const grows = .22
// at: when the ring is on the floor. hang: where the body waits while it charges.
export const ring = { name: 'Grave ring', at: .22, hang: .34, long: .75, r: 3.5, life: 4.5, wait: 7, holds: { light: 3.4, warder: 2.6, bearer: 1.6, prior: .8 }, burst: { from: .36, opens: .45, damage: 12, poise: 70 } }
// Seconds from the tap growing into its hold to the ready moment, and how long it may be kept after that.
export const fills = { attack: .62, ring: .42, special: .42 }, keeps = 1.1, costs = { attack: 1, ring: 2, special: 1 }
// What fighting well puts in the furnace, on top of what each enemy is worth dead (foes.js).
// special: for each body the tap of a special touches, so clearing space also pays.
// spoils: the share of that a kill made with a hold pays, so holds cannot feed themselves.
export const earns = { parry: .10, execute: .06, evade: .06, cut: .008, special: .02, stokehold: coal }, spoils = .5
// A heavy blow, by whether a coal went into it and whether the class did what it is good at
// (a red fist, a loaded thrust, a shell set off). shackled: more again on whoever the ring holds, light: what a plain cut gains there,
// harm: how much of its own blow a held body can still put behind it.
export const heavies = { plain: { damage: .7, poise: .45 }, skilled: { damage: 1, poise: .95 }, fed: { damage: 1.2, poise: 1.2 }, master: { damage: 1.35, poise: 1.35 }, shackled: { damage: 1.3, poise: 1.4, light: 1.2, harm: .5 } }
// The strike out of a dash or a sprint skips part of its wind-up and hits its first body harder.
export const driven = { skips: .38, power: 1.5, within: .28 }
// Clip seconds. at: the blow. hang: where a charge waits; later marks count from there.
// cut: in light blows of the weapon in hand.
export const specials = {
  warden: {
    tap: { id: 'haul', name: 'Haul', line: 'Throw the cleaver and drag them to you.', at: .30, long: 1.10, reach: 8.5, wide: .5, out: 34, back: 27, cut: .9, poise: 10, rest: 2.6 },
    hold: { id: 'bell', name: 'Bell swing', line: 'The cleaver goes right round you.', hang: .30, at: .08, to: .66, long: 1.12, reach: 5.4, cut: 2.5, poise: 50 }
  },
  sexton: {
    tap: { id: 'stamp', name: 'Toll', line: 'Strike the stone. Everyone near falls flat.', at: .32, long: .85, reach: 3.4, cut: .3, poise: 24, rest: 3.2 },
    hold: { id: 'graves', name: 'Graves', line: 'Headstones break up in a line.', hang: .30, at: .13, long: .85, first: 1.5, gap: 1.35, count: 7, speed: 20, wide: 1.05, cut: 2.9, poise: 66 }
  },
  vesper: {
    tap: { id: 'backcut', name: 'Backcut', line: 'Cut, leap back, and load the gun.', at: .28, long: .80, reach: 2.3, cone: .1, cut: 1.1, poise: 12, rest: 2.4 },
    hold: { id: 'starfall', name: 'Starfall', line: 'Leap and come down on one.', hang: .30, at: .50, long: 1.12, reach: 9, wide: 2.3, cut: 4.8, near: 2.4, poise: 52 }
  },
  stoker: {
    tap: { id: 'hurl', name: 'Hurl', line: 'Seize one and throw it.', at: .26, throws: .50, long: .92, reach: 1.5, cut: 1.1, poise: 46, speed: 27, rest: 2.4 },
    hold: { id: 'blaze', name: 'Open door', line: 'The furnace pours fire ahead.', hang: .34, at: .12, to: 1.0, long: 1.38, reach: 6.4, cone: .80, ticks: 6, cut: .55, poise: 11 }
  }
}
// A class carrying another's weapon fights its way, as in arsenal.js. Blood numbers them alike.
export const formOf = doc => doc.kit.weapon === 'fist' ? 'stoker' : doc.kit.weapon === 'glaive' ? doc.class === 'vesper' ? 'vesper' : 'sexton' : 'warden'
export const lengths = doc => { const { tap, hold } = specials[formOf(doc)]; return { cast: ring.long, special: tap.long, surge: hold.hang + hold.long } }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), held = f => f.kind === 'prior' ? 'prior' : f.kind === 'bearer' ? 'bearer' : f.kind === 'warder' ? 'warder' : 'light'

// w: what play.js lends: { s, live, far, toward, hurt, shove, stagger, floor, grab, tell, jar, impact, way, solid, smite, arms, doc, girth, edge, blast }
export function createMoves(w) {
  const { s, live, far, toward, hurt, shove, tell, jar } = w, hooks = new Map(); let tunes = {}, form = 'warden'
  const name = (slot, kind) => { const id = kind ? `${slot}.${kind}` : slot, [a, b] = id.split('.'); if (!slots.includes(a) || !kindsOf.includes(b)) throw Error(`There is no move slot "${id}"`); return id }
  const tuned = (slot, kind) => tunes[`${slot}.${kind}`] ?? {}, by = (slot, kind, k) => tuned(slot, kind)[k] ?? 1
  const cost = slot => tuned(slot, 'hold').cost ?? costs[slot] ?? 0, coals = () => coalsIn(s.furnace), can = slot => coals() >= cost(slot)
  // The one place every move goes through as it lands.
  // quiet: rounds from the gun, too many to tell of one by one.
  function done(slot, kind, more = {}, quiet = false) { if (slot === 'special' && kind === 'tap') stoke(earns.special * Math.min(5, more.foes?.length ?? 0)); const move = { slot, kind, x: s.x, z: s.z, yaw: s.yaw, foes: [], coals: 0, ...more }; if (!quiet) tell('move', { slot, kind, x: move.x, z: move.z, n: move.foes.length }); for (const f of hooks.get(`${slot}.${kind}`) ?? []) f(move); return move }
  function stoke(n) { const was = coals(); s.furnace = Math.max(0, Math.min(1, s.furnace + n)); if (coals() > was) tell('coal', { n: coals() }) }
  const spec = () => specials[form], open = (x, z) => clear({ stones: [], walls: w.solid.walls }, s.x, s.z, x, z)
  // Whoever the camera points at, near before far; failing that, whoever is closest by.
  // beyond: a hook is for whoever is out of reach, so anyone nearer than that is looked past while there is somebody further.
  function ahead(reach, close = 4.5, beyond = 0) {
    let best = null, least = 1e9; for (const f of live()) { if (f.gripped) continue; const d = far(f), a = Math.abs(wrap(toward(f) - s.aim)); if (d < reach && a < .75 && open(f.x, f.z)) { const k = a * Math.min(6, d) + d * .22 - (f.mark ? 1 : 0) + (d < beyond ? 9 : 0); if (k < least) { least = k; best = f } } }
    if (!best) for (const f of live()) if (!f.gripped && far(f) < close && far(f) < least && open(f.x, f.z)) { least = far(f); best = f } return best
  }
  // One light survivor of a great blow is left ready to be finished by hand.
  const leave = foes => { const f = foes.filter(f => !f.out && !heavy(f) && !(f.reel > 0)).sort((a, b) => far(a) - far(b))[0]; if (f) w.stagger(f, 2.6, 'special') }

  // ---- The ring
  function lay() {
    const size = ring.r * by('ring', 'tap', 'size'); let x, z
    // Where the crosshair rests while aiming, or else under whoever is coming, never far from your feet.
    const f = ahead(6, 5), p = s.aiming > .3 && s.point; if (p) { const d = Math.hypot(p.x - s.x, p.z - s.z), k = Math.min(1, 11 / (d || 1)); x = s.x + (p.x - s.x) * k; z = s.z + (p.z - s.z) * k }
    else { const d = f ? Math.max(1.2, Math.min(3.2, far(f))) : 2, yaw = f ? toward(f) : s.aim; x = s.x - Math.sin(yaw) * d; z = s.z - Math.cos(yaw) * d }
    if (!open(x, z)) { x = s.x; z = s.z }
    s.ring = { x, z, r: size, age: 0, life: ring.life * by('ring', 'tap', 'power'), used: new Map(), k: 0 }; s.ringWait = ring.wait * by('ring', 'tap', 'wait'); tell('ringlaid', { x, z, radius: size }); done('ring', 'tap', { x, z, foes: inside() })
  }
  const inside = () => { const o = s.ring; return o ? live().filter(f => !f.gripped && Math.hypot(f.x - o.x, f.z - o.z) < o.r) : [] }
  // Held feet do not walk, leap, rush or turn. Hands still reach whoever stands too near.
  function hold(dt) {
    const o = s.ring; for (const f of s.foes) f.bound = 0; if (!o) return
    o.age += dt; if (o.age >= o.life && s.winding?.slot !== 'ring') { tell('ringend', { x: o.x, z: o.z }); s.ring = null; return }
    for (const f of inside()) {
      if (f.rise > .1) continue; const most = ring.holds[held(f)]; let u = o.used.get(f); if (!u) { o.used.set(f, u = { t: 0, yaw: f.yaw, seed: f.seed }); tell('caught', { x: f.x, z: f.z, kind: f.kind }); if (f.move?.run && !f.landed) f.daze = Math.max(f.daze, .5) }
      if (u.seed !== f.seed) Object.assign(u, { t: 0, yaw: f.yaw, seed: f.seed }); if ((u.t += dt) > most) continue
      f.bound = 1 - u.t / most * .4; if (f.move && !f.landed && (f.move.run || f.move.air)) { f.move = null; f.wait = Math.max(f.wait, .4) }
      const k = f.kind === 'prior' ? .45 : 0; f.mx *= k; f.mz *= k; f.vx *= Math.exp(-dt * 16); f.vz *= Math.exp(-dt * 16); if (f.kind === 'warder') f.yaw = u.yaw
    }
  }
  function burst() {
    const o = s.ring ?? { x: s.x, z: s.z, r: ring.r }, r = o.r * by('ring', 'hold', 'size') + .4, b = ring.burst, hit = []; for (const f of s.foes) f.bound = 0; s.ring = null
    s.blasts.push({ x: o.x, z: o.z, age: 0, radius: r }); tell('burst', { x: o.x, z: o.z, radius: r }); jar(.07); s.bolts = s.bolts.filter(b => b.mine || Math.hypot(b.x - o.x, b.z - o.z) > r + 1.5); s.heat = 0; s.locked = false; w.smite(o.x, o.z, r * .8, 4, 'player')
    for (const f of live()) if (!f.gripped && Math.hypot(f.x - o.x, f.z - o.z) < r + kinds[f.kind].body) { const x = f.x - o.x || .01, z = f.z - o.z; hit.push(f); shove(f, x, z, 14); f.flung = kinds[f.kind].mass < 3 ? .5 : 0; hurt(f, b.damage * by('ring', 'hold', 'power'), 'burst', { dx: x, dz: z, poise: b.poise, paid: true }) }
    if (hit.length) w.impact(.9, 'slam', o.x, 1.2, o.z, 0); leave(hit); done('ring', 'hold', { x: o.x, z: o.z, foes: hit, coals: cost('ring') })
  }

  // ---- The specials. Each is told the clip second before and after this step.
  const crossed = (was, now, at) => was < at && now >= at
  const sweep = (reach, cone, n, id, poise, power, more = {}) => { const hit = []; for (const f of live()) { if (f.gripped || far(f) > w.girth() + reach + kinds[f.kind].body || Math.cos(toward(f) - s.yaw) < cone) continue; hit.push(f); shove(f, f.x - s.x, f.z - s.z, power); hurt(f, n, more.by ?? 'cut', { clip: id, side: 1, dx: f.x - s.x, dz: f.z - s.z, poise, ...more }) } return hit }
  const landed = (hit, x = s.x, z = s.z, big = true) => { if (hit.length) { jar(Math.min(.09, .04 + .012 * hit.length)); tell('landed', { hits: hit.length, heavy: big, ...(big && { x, z }) }) } }
  const taps = {
    haul(m, was, now, dt, k) {
      const o = s.haul; if (crossed(was, now, m.at)) { s.haul = { yaw: s.yaw, d: w.girth() + .4, x: s.x, z: s.z, back: false, got: [], hit: new Set() }; s.specialWait = m.rest * by('special', 'tap', 'wait'); tell('haul', { x: s.x, z: s.z }); return }
      if (!o) return; const sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), old = o.d, reach = m.reach * by('special', 'tap', 'size')
      if (!o.back) {
        o.d = Math.min(reach, o.d + m.out * dt); let stop = o.d >= reach || !open(s.x - sn * o.d, s.z - cs * o.d)
        for (const f of live().sort((a, b) => far(a) - far(b))) { if (o.hit.has(f) || f.gripped) continue; const dx = f.x - s.x, dz = f.z - s.z, a = -dx * sn - dz * cs, side = dx * cs - dz * sn; if (a < old - 1.2 || a > o.d + kinds[f.kind].body || Math.abs(side) > m.wide * by('special', 'tap', 'size') + kinds[f.kind].body) continue
          o.hit.add(f); const whole = hurt(f, m.cut * w.edge() * k, 'cut', { clip: 'haul', side: 1, dx: -dx, dz: -dz, poise: m.poise }); if (!whole) { stop = true; o.d = a; break } if (!f.out && kinds[f.kind].mass < 2.2 && !(f.reel > 0)) { o.got.push(f); f.move = null; f.vx = f.vz = 0 } }
        if (stop) { o.back = true; w.swung(o.hit.size); landed([...o.hit], 0, 0, false); done('special', 'tap', { foes: [...o.hit] }) }
      } else {
        o.d -= m.back * dt; const near = w.girth() + .95; for (const f of [...o.got]) {
          const dx = s.x - f.x, dz = s.z - f.z, d = Math.hypot(dx, dz) || 1, caught = s.ring && Math.hypot(f.x - s.ring.x, f.z - s.ring.z) < s.ring.r * .6
          if (f.out || d < near + kinds[f.kind].body || o.d < near && d - o.d > 1.6 || caught) { o.got.splice(o.got.indexOf(f), 1); if (!f.out) { f.daze = Math.max(f.daze, .85); f.move = null } continue }
          const go = Math.min(d - near - kinds[f.kind].body, Math.max(m.back * dt, d - Math.max(near, o.d))); f.x += dx / d * go; f.z += dz / d * go; f.daze = Math.max(f.daze, .5); f.move = null }
        if (o.d < near) { for (const f of o.got) if (!f.out) f.daze = Math.max(f.daze, .7); s.haul = null; tell('hauled', { x: s.x, z: s.z, n: o.hit.size }) }
      }
      if (s.haul) { o.x = s.x - sn * o.d; o.z = s.z - cs * o.d }
    },
    stamp(m, was, now, dt, k) {
      if (!crossed(was, now, m.at)) return; s.specialWait = m.rest * by('special', 'tap', 'wait'); const r = m.reach * by('special', 'tap', 'size'), hit = sweep(r, -2, m.cut * w.edge() * k, 'stamp', m.poise, 5, { by: 'toll' }); tell('stamp', { x: s.x, z: s.z, radius: w.girth() + r }); jar(.05); w.smite(s.x, s.z, r * .8, 1, 'player')
      for (const f of hit) if (!f.out && !heavy(f)) { f.move = null; w.floor(f, .5) } else if (!f.out && f.kind === 'warder') { f.move = null; f.daze = Math.max(f.daze, .6) } done('special', 'tap', { foes: hit })
    },
    backcut(m, was, now, dt, k) {
      if (!crossed(was, now, m.at)) return; s.specialWait = m.rest * by('special', 'tap', 'wait'); const hit = sweep(m.reach * by('special', 'tap', 'size'), m.cone, m.cut * w.edge() * k, 'backcut', m.poise, 9), a = w.arms(); tell('backcut', { x: s.x, z: s.z, yaw: s.yaw }); landed(hit, 0, 0, false)
      if (!s.locked || hit.length) { a.state.loaded = 2.6; s.locked = a.state.locked = false; tell('loaded', { x: s.x, z: s.z }) } done('special', 'tap', { foes: hit })
    },
    hurl(m, was, now, dt, k) {
      if (crossed(was, now, m.at)) {
        s.specialWait = m.rest * by('special', 'tap', 'wait'); const f = live().filter(f => !f.gripped && far(f) < w.girth() + kinds[f.kind].body + m.reach && Math.cos(toward(f) - s.yaw) > .3).sort((a, b) => far(a) - far(b) + (kinds[a.kind].mass > 2 ? 2 : 0) - (kinds[b.kind].mass > 2 ? 2 : 0))[0]
        if (!f) return tell('missed', { x: s.x, z: s.z })
        if (kinds[f.kind].mass > 2 || f.vow) { shove(f, f.x - s.x, f.z - s.z, 13); if (f.kind !== 'prior') { if (f.move && !f.landed && !f.move.red) f.move = null; f.daze = Math.max(f.daze, .5) } hurt(f, m.cut * w.edge() * k, 'thrown', { clip: 'hurl', dx: f.x - s.x, dz: f.z - s.z, poise: m.poise }); tell('rammed', { x: f.x, z: f.z }); jar(.05); return void done('special', 'tap', { foes: [f] }) }
        s.grab = f; f.gripped = true; f.held = 0; f.move = null; f.reel = 0; f.daze = 0; f.flung = 0; f.vx = f.vz = 0; f.act = 'gripped'; w.grab(f); tell('seized', { x: f.x, z: f.z, kind: f.kind })
      }
      const f = s.grab; if (!f) return; if (f.out) { s.grab = null; return }
      const d = w.girth() + kinds[f.kind].body + .10, q = 1 - Math.exp(-dt * 22); f.x += (s.x - Math.sin(s.yaw) * d - f.x) * q; f.z += (s.z - Math.cos(s.yaw) * d - f.z) * q; f.held = Math.min(.3, f.held + dt)
      if (now < m.throws) return; drop(); const v = m.speed * by('special', 'tap', 'size'), to = ahead(14, 0), yaw = to && to !== f ? toward(to) : s.aim; s.yaw = yaw; f.vx = -Math.sin(yaw) * v; f.vz = -Math.cos(yaw) * v; f.blow[0] += f.vx * .3; f.blow[2] += f.vz * .3; f.blow[1] += 2; f.flung = .85; f.hurled = 4; f.power = k; f.struck = null; if (f.kind === 'wick') f.fuse = .7
      tell('hurled', { x: f.x, z: f.z, kind: f.kind }); jar(.04); done('special', 'tap', { x: f.x, z: f.z, foes: [f] })
    }
  }
  const holds = {
    bell(m, was, now, dt, k) {
      const from = m.hang + m.at, to = m.hang + m.to, at = t => -1.1 + (Math.PI * 2 + .3) * Math.max(0, Math.min(1, (t - from) / (to - from))); if (crossed(was, now, from)) { s.swept = []; tell('bell', { x: s.x, z: s.z }) } if (now < from || was >= to || !s.swept?.push) return
      const a = at(was), b = at(now), reach = w.girth() + m.reach * by('special', 'hold', 'size'); s.bell = Math.max(0, Math.min(1, (now - from) / (to - from)))
      for (const f of live()) { if (s.swept.includes(f) || f.gripped || far(f) > reach + kinds[f.kind].body || !open(f.x, f.z)) continue; let v = wrap(toward(f) - s.yaw); while (v < a) v += Math.PI * 2; if (v > b) continue; s.swept.push(f); shove(f, f.x - s.x, f.z - s.z, 11); if (kinds[f.kind].mass < 2) f.flung = .3; hurt(f, m.cut * w.edge() * k, 'cut', { clip: 'bell', side: 1, dx: f.x - s.x, dz: f.z - s.z, poise: m.poise, paid: true }); if (s.swept.length < 4) jar(.03) }
      if (was < to && now >= to) { s.bell = 0; const hit = s.swept; s.swept = -9; if (hit.length) tell('landed', { hits: hit.length, heavy: true }); if (hit.filter(f => f.out).length > 2) w.impact(.85, 'cut', s.x, 1.3, s.z, w.way(-1, 0, 0)); leave(hit); done('special', 'hold', { foes: hit, coals: cost('special') }) }
    },
    graves(m, was, now, dt, k) {
      if (!crossed(was, now, m.hang + m.at)) return; const size = by('special', 'hold', 'size'), sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), hit = new Set(), twice = new Set(), list = []; tell('stamp', { x: s.x - sn, z: s.z - cs, radius: 1.6 }); jar(.05)
      for (let i = 0; i < Math.round(m.count * size); i++) { const d = m.first + i * m.gap, x = s.x - sn * d, z = s.z - cs * d; if (!open(x, z)) break; list.push({ x: x + cs * (i % 2 ? .16 : -.16), z: z - sn * (i % 2 ? .16 : -.16), yaw: s.yaw + (i % 2 ? .22 : -.18), wait: (d - m.first) / m.speed, age: -1, n: i, last: false, k, hit, twice }) }
      if (list.length) list.at(-1).last = true; s.graves.push(...list); if (!list.length) done('special', 'hold', { coals: cost('special') })
    },
    starfall(m, was, now, dt, k) {
      const land = m.hang + m.at; if (was <= m.hang && now > m.hang && !s.leap) { const f = ahead(m.reach * by('special', 'hold', 'size'), 6), d = f ? Math.max(0, far(f) - w.girth() * .7) : 4.5, yaw = f ? toward(f) : s.aim; let [x, z] = outside(w.solid, s.x - Math.sin(yaw) * d, s.z - Math.cos(yaw) * d, 1.1 + w.girth()); if (!open(x, z)) { x = s.x; z = s.z } s.yaw = yaw; s.leap = { x: s.x, z: s.z, tx: x, tz: z, foe: f }; tell('leapt', { x: s.x, z: s.z }) }
      const o = s.leap; if (!o) return; const u = Math.min(1, Math.max(0, (now - m.hang) / m.at)), e = u * u * (3 - 2 * u); s.x = o.x + (o.tx - o.x) * e; s.z = o.z + (o.tz - o.z) * e; s.vx = s.vz = 0
      if (!crossed(was, now, land)) return; s.leap = null; s.grace = Math.max(s.grace, .25); const hit = [], r = m.wide * by('special', 'hold', 'size'); tell('starfall', { x: s.x, z: s.z, radius: r + .6 }); jar(.07); w.smite(s.x, s.z, r, 3, 'player')
      for (const f of live()) if (!f.gripped && far(f) < w.girth() + r + kinds[f.kind].body - .4) { hit.push(f); const own = f === o.foe || !o.foe && hit.length === 1; shove(f, f.x - s.x || .01, f.z - s.z, own ? 4 : 11); if (!own && kinds[f.kind].mass < 2) f.flung = .35; hurt(f, (own ? m.cut : m.near) * w.edge() * k, 'cut', { clip: 'starfall', side: 1, dx: f.x - s.x, dz: f.z - s.z, poise: own ? m.poise * 1.3 : m.poise, pierce: true, paid: true }) }
      if (hit.length) { w.swung(hit.length); tell('landed', { hits: hit.length, heavy: true, x: s.x - Math.sin(s.yaw), z: s.z - Math.cos(s.yaw) }); w.impact(.85, 'slam', s.x, 1.1, s.z, w.way(0, -1, .2)) } leave(hit); done('special', 'hold', { foes: hit, coals: cost('special') })
    },
    blaze(m, was, now, dt, k) {
      const from = m.hang + m.at, to = m.hang + m.to; s.mouth = now >= from && now < to ? 1 : 0; if (crossed(was, now, from)) { s.swept = []; tell('blaze', { x: s.x, z: s.z, yaw: s.yaw }); jar(.05) } if (!s.swept?.push || now < from || was >= to) return
      const step = (to - from) / m.ticks, reach = m.reach * by('special', 'hold', 'size'); if (Math.floor((was - from) / step) !== Math.floor((now - from) / step) && now < to) for (const f of live()) if (!f.gripped && far(f) < w.girth() + reach + kinds[f.kind].body && Math.cos(toward(f) - s.yaw) > m.cone && open(f.x, f.z)) { if (!s.swept.includes(f)) s.swept.push(f); if (!heavy(f)) f.move = null; shove(f, f.x - s.x, f.z - s.z, 2.2); hurt(f, m.cut * w.edge() * k, 'blaze', { dx: f.x - s.x, dz: f.z - s.z, poise: m.poise, paid: true }) }
      if (was < to && now >= to) { const hit = s.swept; s.swept = -9; for (const d of [2.4, 4.4]) { const x = s.x - Math.sin(s.yaw) * d, z = s.z - Math.cos(s.yaw) * d; if (open(x, z)) s.fires.push({ x, z, r: 1.3, age: 0 }) } leave(hit); done('special', 'hold', { foes: hit, coals: cost('special') }) }
    }
  }
  // A great body stands on more than one of them, so it is struck twice.
  // Stones come up one after another, whatever the suit is doing by then.
  function rise(dt) {
    for (const g of s.graves) { if (g.age >= 0) { g.age += dt; continue } if ((g.wait -= dt) > 0) continue; g.age = 0; const m = specials.sexton.hold; tell('grave', { x: g.x, z: g.z, n: g.n }); w.smite(g.x, g.z, .8, 2, 'player')
      for (const f of live()) if (!(heavy(f) ? g.twice : g.hit).has(f) && !f.gripped && Math.hypot(f.x - g.x, f.z - g.z) < m.wide + kinds[f.kind].body) { if (g.hit.has(f)) g.twice.add(f); g.hit.add(f); shove(f, f.x - s.x, f.z - s.z, 6); f.blow[1] += 5; if (!heavy(f)) { f.move = null; f.flung = .3 } hurt(f, m.cut * w.edge() * g.k, 'stone', { clip: 'graves', dx: f.x - s.x, dz: f.z - s.z, poise: m.poise, paid: true }); if (!f.out && !heavy(f)) w.floor(f, .4) }
      if (g.last) { const hit = [...g.hit]; if (hit.length > 1) w.impact(.8, 'slam', g.x, 1, g.z, w.way(0, 1, .4)); leave(hit); done('special', 'hold', { x: g.x, z: g.z, foes: hit, coals: cost('special') }) } }
    s.graves = s.graves.filter(g => g.age < 1.7)
  }
  const drop = () => { const f = s.grab; s.grab = null; if (f) { f.gripped = false; f.held = 0; f.wait = Math.max(f.wait, .4) } }
  return {
    done, stoke, cost, coals, can, lay, burst, hold, ahead, by, rise,
    get form() { return form }, get spec() { return spec() },
    // Which class's specials these are. A change of class forgets what was tuned.
    wear(doc) { const next = formOf(doc); if (next !== form) { form = next; tunes = {} } s.form = form },
    // Nothing in the air, on the chain or in the fist survives the move being cut short.
    drop() { if (s.haul) for (const f of s.haul.got) if (!f.out) f.daze = Math.max(f.daze, .4); s.haul = null; s.leap = null; s.mouth = 0; s.bell = 0; drop() },
    step(clip, was, now, dt) { const hold = clip === 'surge', m = spec()[hold ? 'hold' : 'tap']; (hold ? holds : taps)[m.id](m, was, now, dt, by('special', hold ? 'hold' : 'tap', 'power')) },
    reset() { hooks.clear(); tunes = {}; Object.assign(s, { winding: null, ringAsk: 0, specialAsk: 0, casting: false, ring: null, ringWait: 0, specialWait: 0, haul: null, grab: null, leap: null, graves: [], mouth: 0, bell: 0, fed: false, driven: false, sprinting: false }) },
    on(slot, f) { const id = name(slot), list = hooks.get(id) ?? hooks.set(id, new Set()).get(id); list.add(f); return () => list.delete(f) },
    tune(slot, more) { const id = name(slot), was = tunes[id] ??= {}; for (const [k, v] of Object.entries(more)) { if (!['wait', 'power', 'size', 'cost'].includes(k)) throw Error(`A move has no "${k}" to tune`); was[k] = k === 'cost' ? v : (was[k] ?? 1) * v } return { ...was } }
  }
}
