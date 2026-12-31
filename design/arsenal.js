// What makes each class's gun and blade worth choosing. Pure: no rendering, no
// clock of its own, no idea who the enemies are. The rules ask it what a
// trigger pull or a blow does and tell it what landed.
//
// Everything lives on the buttons the player already has. Fire, aim, strike and
// held strike. Each gun pays for its blade and each blade pays for its gun:
//   Warden   gun pins them, cuts keep the barrels turning, and each cut that
//            lands makes the next one wider. The heavy strike spends it.
//   Sexton   shells stick to bodies or bounce, then burst. The glaive runs a
//            whole line through, sets off any shell on it and reloads.
//   Vesper   a tap shoots, a hold charges a shot that goes through everything.
//            Tap again on the beat for more. A thrust that lands loads it.
//   Stoker   firing banks heat. The fist lets all of it out at once. Ride the
//            red, but punch before the gun locks.
// Distances are metres, forward is -Z at yaw 0, as in play.js.
import { weapons } from './schema.js'
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export const arsenal = {
  warden: {
    gun: { kind: 'rotary', name: 'Grinder', line: 'Slow to spin up, then it pins them where they stand.', strength: 'Holds a crowd still', weakness: 'Slow to start and heavy to carry',
      damage: 1, heat: .030, cool: .20, idle: .05, spread: [.075, .022], reach: 24, push: .5,
      // seconds to full speed, half-life of the coast, rate as a share of gun.rate
      spin: { up: .75, coast: 1.8, rate: [.7, 1.75], drag: .18 }, pin: .30 },
    strike: { kind: 'cleaver', name: 'Momentum', line: 'Every cut that lands makes the next one wider.', strength: 'Clears a crowd', weakness: 'A miss loses half of it',
      mend: [2, 6], jolt: 1.15, gain: 4, cone: [.10, -.75], reach: .075, power: .11, spend: .36, lasts: 2.4, pinned: 1.6, spin: .38, cools: .20 },
    skill: 'Feather the trigger so the barrels never stop, and cut what the gun has pinned.'
  },
  sexton: {
    gun: { kind: 'mortar', name: 'Burial mortar', line: 'Shells stick to whoever they hit, or bounce and roll.', strength: 'Kills groups it cannot see', weakness: 'The fuse gives them time, and it is no use up close',
      damage: 1, heat: .30, cool: .17, idle: .10, spread: [0, 0], reach: 18, push: 2.5,
      shell: { lob: 11.5, flat: 24, gravity: 17, stuck: 1.15, loose: 1.15, arm: .10, bounce: .46, stuckPower: 1.8, struckPower: 2, struckWide: 1.35, thump: .3, most: 8 } },
    strike: { kind: 'glaive', name: 'Skewer', line: 'One thrust goes through everyone in a line.', strength: 'Any number deep', weakness: 'Nothing to either side',
      // It staggers a little harder than the rest, or so slow a class is overrun once the groups grow.
      mend: 12, length: 1.25, width: .50, later: .85, heavy: 2.4, jolt: 1.15, cools: .30 },
    skill: 'Plant a shell in one of them, then drive the glaive through it.'
  },
  vesper: {
    gun: { kind: 'longgun', name: 'Last Light', line: 'Tap to shoot. Hold for a shot that goes through everything.', strength: 'Reaches the back row', weakness: 'One at a time unless they line up',
      damage: 1.2, heat: .13, cool: .22, idle: .08, spread: [0, 0], reach: 34, push: 1.2,
      // seconds after a shot when a second tap counts double, and how much
      beat: { from: .31, to: .48, power: 1.7, mend: .5, most: 3, heat: .4 }, charge: { from: .16, full: .62, spare: .25, mend: 1, power: 4.4, crest: 1.25, crestFor: .16, heat: .30, wide: .34, drag: .45 },
      head: { off: .15, power: 1.6 } },
    strike: { kind: 'glaive', name: 'Lunge', line: 'A long thrust. Land it and the gun is charged.', strength: 'Longest reach of any blade', weakness: 'Narrow, and light armour if you miss',
      // jolt: how hard it staggers. Staggers buy executions, and executions buy health,
      // so this, far more than damage, decides how often a class lives.
      length: 1.2, width: .80, later: .9, heavy: 2.4, jolt: 1.08, loads: 2.6, cools: .22 },
    skill: 'Tap on the beat, line them up, and thrust to load the big shot.'
  },
  stoker: {
    gun: { kind: 'rotary', name: 'Bellows gun', line: 'Hits harder the hotter it runs. Short range.', strength: 'Best gun in the game at arm\'s length', weakness: 'Falls away past ten metres',
      damage: .95, heat: .056, cool: .07, idle: 0, spread: [.09, .13], reach: 16, push: .9, warm: .65, falloff: [6, 14, .3] },
    strike: { kind: 'fist', name: 'Release', line: 'Lets out all the heat the gun has banked.', strength: 'The biggest single blow', weakness: 'A cold fist is only a fist',
      mend: 6, ring: [0, 3.9], power: .65, red: .78, redPower: 2, choked: .35, shove: [6, 17], wave: 7.5, jolt: .85, wide: 1.15 },
    skill: 'Let the gauge reach the red, then punch before it locks.'
  }
}
// The maul has no class of its own yet: a cleaver that trades width for weight.
const spare = { cleaver: 'warden', glaive: 'sexton', fist: 'stoker', maul: 'warden', rotary: 'warden', mortar: 'sexton', longgun: 'vesper' }
// Kits are interchangeable, so a class carrying someone else's weapon fights with it their way.
export function identity(doc) {
  const own = arsenal[doc.class], pick = (slot, part) => own?.[slot].kind === part ? own[slot] : arsenal[spare[part]][slot]
  return { gun: pick('gun', doc.kit.gun), strike: pick('strike', doc.kit.weapon), skill: own?.skill ?? '' }
}

// ---- Shapes -------------------------------------------------------------
// Who a blow or a shot touches. me: { x, z, yaw, room }, foe: { x, z, body }.
export const seen = (me, f, yaw = me.yaw) => { const dx = f.x - me.x, dz = f.z - me.z; return { ahead: -dx * Math.sin(yaw) - dz * Math.cos(yaw), side: dx * Math.cos(yaw) - dz * Math.sin(yaw), far: Math.hypot(dx, dz) } }
export function touches(blow, me, foe) {
  const v = seen(me, foe), body = foe.body ?? .4, room = me.room ?? .8
  if (v.far < room + body + .05 && v.ahead > 0) return true
  if (blow.shape === 'ring') return v.far < blow.reach + body
  if (blow.shape === 'line') return v.ahead > -.1 && v.ahead < room + body + blow.reach && Math.abs(v.side) < blow.width + body
  return v.far < room + body + blow.reach && v.ahead > blow.cone * v.far
}
// Everything one shot passes through, nearest first. Shots leave from the left
// hand, .4 m off the middle, and forgive a little to either side.
export function trace(shot, me, foes, { yaw = me.yaw, offset = -.4, ease = .36, wall = Infinity, aim } = {}) {
  const list = [], a = yaw + (shot.stray ?? 0)
  for (const foe of foes) { const v = seen(me, foe, a), off = Math.abs(v.side - offset); if (v.ahead > 0 && v.ahead < Math.min(shot.reach, wall) && off < (foe.body ?? .4) + ease + (shot.wide ?? 0)) list.push({ foe, along: v.ahead, off }) }
  list.sort((p, q) => p.along - q.along); list.length = Math.min(list.length, shot.pierce ?? 1)
  return list.map(({ foe, along, off }, n) => {
    // The player's own aim has to be on the head: the gun's help does not count.
    const head = !!shot.head && aim !== undefined && Math.abs(wrap(Math.atan2(me.x - foe.x, me.z - foe.z) - aim)) * along < shot.head.off, f = shot.falloff
    const fade = f ? mix(1, f[2], clamp((along - f[0]) / (f[1] - f[0]))) : 1
    return { foe, along, head, damage: shot.damage * fade * (head ? shot.head.power : 1) * (n ? .85 : 1) }
  })
}
// Rounds from the rotary gun hold a foe in place. Kept on the foe as `pin`, 0 to 1.
export const pinned = f => (f.pin ?? 0) > .55, pinDrag = f => 1 - .72 * clamp(f.pin ?? 0)
export const press = (f, amount, mass = 1) => { f.pin = clamp((f.pin ?? 0) + amount / Math.max(1, mass) ** .7) }
export const ease = (f, dt) => { if (f.pin) f.pin = Math.max(0, f.pin - dt * .35) }

// ---- The player's two hands --------------------------------------------
export function createArms(doc, { rnd = Math.random } = {}) {
  let id = identity(doc)
  const a = { events: [] }, tell = (type, more = {}) => { const e = { type, ...more }; a.events.push(e); if (a.events.length > 40) a.events.shift(); return e }
  // What the HUD and the sound need to know about the kit in hand.
  const name = () => Object.assign(a, { gun: id.gun.kind, strike: id.strike.kind, gains: id.strike.gain ?? 0, red: id.strike.red ?? 0, tempo: id.gun.beat ? [id.gun.beat.from, id.gun.beat.to] : null })
  function reset() { name(); Object.assign(a, { heat: 0, locked: false, spin: 0, turn: 0, age: 9, wait: 0, charge: 0, held: 0, down: false, loaded: 0, want: 0, early: false, crest: 0, beat: 0, run: 0, runFor: 0, shells: [], next: 1, drag: 1, power: 0 }); a.events.length = 0 }
  reset()
  const G = () => id.gun, S = () => id.strike
  function warm(n) { a.heat += n; if (a.heat >= 1) { a.heat = 1; a.locked = true; a.charge = a.held = 0; tell('locked') } }
  function cool(n) { a.heat = Math.max(0, a.heat - n); if (a.locked && a.heat < .35) { a.locked = false; tell('cooled') } }
  // One round. power 0..1 is how big the view should make it.
  function round(more, power, extra = {}) {
    const g = G(), cold = 1 - a.spin, wander = g.spin ? mix(g.spread[1], g.spread[0], cold) : mix(g.spread[0], g.spread[1], a.heat)
    a.age = 0; const shot = { gun: g.kind, damage: g.damage * doc.combat.slug, reach: g.reach, push: g.push, poise: g.damage * doc.combat.slug * 2.2, pierce: 1, stray: (rnd() - .5) * wander, pin: g.pin ?? 0, falloff: g.falloff, head: g.head, power, ...more }
    // The rules write where it went into `told.to`, so the tracer ends on whoever was hit.
    shot.told = tell('shot', { gun: g.kind, warm: !!g.warm, power, spin: a.spin, heat: a.heat, ...extra }); return shot
  }
  // One step of the gun. up: the gun is at the shoulder. hold: aiming.
  // Returns the rounds fired; `a.age` drives the recoil in the fire clip.
  function step(dt, { fire = false, up = false, hold = false } = {}, next = doc) {
    if (next !== doc) { doc = next; id = identity(doc); name() }
    const g = G(), out = [], pull = fire && !a.locked, pressed = pull && !a.down, freed = !fire && a.down; a.age += dt; a.wait -= dt; a.drag = 1
    if (a.run && (a.runFor -= dt) <= 0) { a.run = 0; tell('spent') }
    a.loaded = Math.max(0, a.loaded - dt)
    if (g.spin) {
      a.spin = pull ? Math.min(1, a.spin + dt / g.spin.up) : a.spin * 2 ** (-dt / g.spin.coast); if (!pull && a.spin < .01) a.spin = 0
      a.turn = (a.turn + dt * (doc.gun.spin * 1.9 * a.spin + (pull ? 1.5 : 0))) % (Math.PI * 2); a.drag = 1 - g.spin.drag * (pull ? a.spin : 0)
    } else if (g.kind === 'rotary') { a.spin += ((pull ? 1 : 0) - a.spin) * (1 - Math.exp(-dt * (pull ? 14 : 2.4))); a.turn = (a.turn + dt * doc.gun.spin * a.spin) % (Math.PI * 2) }
    const rate = doc.gun.rate * (g.spin ? mix(...g.spin.rate, a.spin) : 1)
    if (g.charge) {
      // A tap shoots at once, so the gun never feels late. Keep hold and the second barrel charges.
      const c = g.charge, b = g.beat; if (pressed && !up) a.want = .5; if (a.want > 0) a.want -= dt
      if (up && (pressed || a.want > 0)) {
        a.want = 0; a.held = 0
        if (a.loaded) { a.loaded = 0; out.push(lance(1, true)) }
        else if (a.age >= .97 / rate || !a.early && a.age > b.from && a.age < b.to) {
          const on = !a.early && a.age > b.from && a.age < b.to; a.early = false; a.beat = on ? Math.min(b.most, a.beat + 1) : 0
          out.push(round({ damage: g.damage * doc.combat.slug * (on ? b.power + .15 * (a.beat - 1) : 1), beat: on, mend: on ? b.mend : 0 }, on ? .55 : .35, { beat: on })); if (on) tell('onbeat', { n: a.beat }); warm(g.heat * (on ? b.heat : 1))
        } else { a.beat = 0; a.early = true } // Mashing spoils the beat.
      } else if (up && pull) {
        a.held += dt; const was = a.charge; a.charge = clamp((a.held - c.from) / c.full); if (a.charge) { a.drag = 1 - c.drag; if (!was) tell('charging') }
        if (was < 1 && a.charge >= 1) { a.crest = c.crestFor; tell('charged') } else a.crest = Math.max(0, a.crest - dt)
        // Holding on for ever still works: it goes off by itself, without the bonus.
        if (a.held > c.from + c.full + c.spare) { out.push(lance(1, false)); a.held = 0 }
      } else if (freed && a.charge > .25) out.push(lance(a.charge, a.crest > 0))
      if (!pull || !up) { a.charge = 0; if (!pull) a.held = 0 }
    } else if (up && pull && a.wait <= 0) {
      a.wait = Math.max(0, a.wait + 1 / rate); if (g.shell) { out.push(round({ shell: true, flat: hold, damage: g.damage * doc.combat.slug, splash: doc.combat.splash || 2.2 }, 1)) }
      else out.push(round(g.warm ? { damage: g.damage * doc.combat.slug * (.8 + g.warm * a.heat) } : {}, g.spin ? .3 + .4 * a.spin : .35 + .5 * a.heat)); warm(g.heat)
    }
    a.wait = Math.max(a.wait, -1 / 60)
    // Heat leaks slowly while firing and faster at rest, except where it is being saved up.
    cool(dt * (pull && up ? g.idle : a.locked ? Math.max(g.cool, .22) : g.cool)); a.down = fire
    a.power = g.charge ? a.charge : g.warm ? a.heat : a.spin; return out
  }
  function lance(k, crest) {
    const g = G(), c = g.charge; a.charge = a.held = 0; warm(c.heat * k)
    return round({ damage: g.damage * doc.combat.slug * mix(1.2, c.power, k) * (crest ? c.crest : 1), pierce: k > .9 ? 99 : 1 + Math.floor(k * 3), wide: c.wide * k, lance: k, mend: k > .9 ? c.mend : 0, push: 3 * k }, .6 + .4 * k, { lance: k, crest: !!crest })
  }
  // A heavy thrust with the gun loaded fires it through whoever is on the blade.
  const volley = () => { a.loaded = 0; return lance(1, false) }
  // Should the gun be at the shoulder? A quick tap still raises it, and it
  // stays up long enough to tap again on the beat.
  const wants = fire => !a.locked && (fire || !!G().charge && (a.want > 0 || a.age < G().charge.from + .45))
  // The fire clip's time: raise first, then recoil from the last round. It
  // follows any rate of fire without skipping a kick.
  const clip = () => .28 + Math.min(a.age, .98 / doc.gun.rate)

  // What a blow with this name does if it lands now. scale is the suit's size.
  function blow(name, scale = 1) {
    const s = S(), heavy = name === 'cleave', whirl = name === 'whirl', cut = doc.combat.cut * (weapons[doc.kit.weapon].bite ?? 1), long = doc.blade.length
    const base = { name, heavy, damage: cut * (heavy ? 2.4 : whirl ? 1.7 : 1), poise: cut * (s.jolt ?? 1) * (heavy ? 14 : whirl ? 12 : 4), shove: heavy ? 10 : whirl ? 9 : 5, later: 1 }
    if (s.ring) {
      // The fist: how much is banked decides everything.
      const h = a.locked ? a.heat * s.choked : a.heat, red = !a.locked && a.heat >= s.red, k = h ** 1.5 * (red ? 1 : .85)
      const more = { heat: h, red, damage: base.damage * (1 + s.power * k) * (red ? s.redPower : 1), poise: base.poise * (1 + 1.5 * k), shove: mix(...s.shove, h) }
      if (heavy) return { ...base, ...more, shape: 'line', width: s.wide, reach: mix(.35 + long * scale, s.wave, h), later: .7 }
      return { ...base, ...more, shape: h > .3 || whirl ? 'ring' : 'arc', cone: .55, reach: Math.max(.35 + long * scale + (whirl ? .4 : 0), s.ring[1] * h), later: .6 }
    }
    if (s.length) return whirl ? { ...base, shape: 'ring', reach: .35 + long * scale * .8 } : { ...base, damage: base.damage * (heavy ? s.heavy / 2.4 : 1), shape: 'line', width: s.width * (heavy ? 1.25 : 1), reach: long * scale * s.length * (heavy ? 1.35 : 1) + .35, later: s.later, shove: 4, lance: heavy && s.loads && a.loaded > 0 }
    const n = Math.min(a.run, s.gain), wide = n / s.gain
    return { ...base, shape: whirl ? 'ring' : 'arc', cone: heavy ? .45 : mix(s.cone[0], s.cone[1], wide), reach: .35 + long * scale * (1 + s.reach * n), damage: base.damage * (1 + (heavy ? s.spend : s.power) * n), shove: base.shove + n, run: n, pinned: s.pinned }
  }
  // Armour won back by using a weapon the way it asks. Counts at most four foes.
  // foes: those the blow touched. shells: how many it set off.
  function earned(b, foes, shells = 0) {
    const s = S(), n = Math.min(4, foes.length); if (s.gain) return Math.min(4, foes.filter(pinned).length) * s.mend[0] + (b.heavy && b.run >= s.gain ? n * s.mend[1] : 0)
    return s.ring ? b.red ? n * s.mend : 0 : s.mend ? Math.min(3, shells) * s.mend : 0
  }
  // Damage one foe takes: the first in line takes it all, the rest a little less.
  const share = (b, n, foe) => b.damage * (n ? b.later ?? 1 : 1) * (b.pinned && pinned(foe) ? b.pinned : 1)
  // Tell the arms how the blow went. hits: how many it touched.
  function landed(b, hits) {
    const s = S()
    if (s.ring) { if (b.heat > .12) tell('vented', { power: b.heat, red: b.red, reach: b.reach, heavy: b.heavy }); if (hits || b.heat > .12) { a.heat = 0; if (a.locked) { a.locked = false; tell('cooled') } } return }
    if (s.gain) {
      if (!hits) { if (a.run) tell('spent'); a.run = Math.floor(a.run / 2); return }
      if (b.heavy) { a.run = 0 } else { a.run = Math.min(s.gain, a.run + 1); a.runFor = s.lasts; tell('momentum', { n: a.run }) }
      if (G().spin) a.spin = Math.min(1, a.spin + s.spin)
    }
    if (hits) { cool(s.cools * hits); if (s.loads && G().charge && !b.heavy) { a.loaded = s.loads; tell('loaded') } }
    if (hits && G().shell) tell('reloaded', { n: hits })
  }

  // ---- Shells -----------------------------------------------------------
  // from: { x, y, z }, yaw: the way it goes, far: how far off the target is.
  function launch(shot, from, yaw, far = 9) {
    const c = G().shell ?? arsenal.sexton.gun.shell; const live = a.shells.filter(s => !s.dead); if (live.length >= c.most) go(live[0])
    // Lobbed so that it comes down where it was meant to. Held aim throws it flat.
    const v = shot.flat ? c.flat : c.lob, d = clamp(far, 3, 16), t = shot.flat ? d / v : Math.max(.45, d / v), up = shot.flat ? 1.2 : (c.gravity * t * t / 2 - from.y + .9) / t
    const s = { id: a.next++, ...from, vx: -Math.sin(yaw) * d / t, vy: up, vz: -Math.cos(yaw) * d / t, age: 0, fuse: 9, on: null, dx: 0, dz: 0, damage: shot.damage, splash: shot.splash, bounced: 0, dead: false, hot: 0 }
    a.shells.push(s); return s
  }
  function go(s, struck = false) {
    if (s.dead) return; const c = G().shell ?? arsenal.sexton.gun.shell; s.dead = true
    a.bursts.push({ x: s.x, y: s.y, z: s.z, radius: s.splash * (struck ? c.struckWide : 1), damage: s.damage * (struck ? c.struckPower : 1), on: s.on, onPower: c.stuckPower, struck })
  }
  a.bursts = []
  // A shell whose host has died drops where it is.
  // foes: [{ x, z, body, tall }], live only. hall and stones as in maps.js.
  // Returns what burst: the rules deal the damage with `splashOn`.
  function fly(dt, foes, { hall = [6, -24, 20], stones = [], walls = [] } = {}) {
    const c = G().shell ?? arsenal.sexton.gun.shell
    for (const s of a.shells) {
      if (s.dead) continue; s.age += dt; s.fuse -= dt; s.hot = clamp(1 - s.fuse / (s.on ? c.stuck : c.loose))
      if (s.on) { if (s.on.out) { s.on = null; s.vx = s.vy = s.vz = 0 } else { s.x = s.on.x + s.dx; s.z = s.on.z + s.dz } }
      if (s.fuse <= 0) { go(s); continue } if (s.on) continue
      s.vy -= c.gravity * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
      const speed = Math.hypot(s.vx, s.vz)
      const hit = foes.find(f => Math.hypot(f.x - s.x, f.z - s.z) < (f.body ?? .4) + .16 && s.y < (f.tall ?? 1.2) * 1.55)
      if (hit) {
        // Too close to arm: it thumps them and drops at their feet.
        if (s.age < c.arm && !s.bounced) { a.events.push({ type: 'thump', x: s.x, z: s.z, foe: hit, damage: s.damage * c.thump }); s.vx *= -.12; s.vz *= -.12; s.vy = 1; s.bounced = 1; s.fuse = c.loose; continue }
        s.on = hit; const d = Math.hypot(s.x - hit.x, s.z - hit.z) || 1, r = (hit.body ?? .4) * .85; s.dx = (s.x - hit.x) / d * r; s.dz = (s.z - hit.z) / d * r; s.y = clamp(s.y, .5, (hit.tall ?? 1.2) * 1.3); s.fuse = Math.min(s.fuse, c.stuck); tell('stuck', { x: s.x, y: s.y, z: s.z }); continue
      }
      const bounce = (nx, nz) => { const d = s.vx * nx + s.vz * nz; if (d < 0) { s.vx -= 1.5 * d * nx; s.vz -= 1.5 * d * nz; tell('shellhop', { x: s.x, y: s.y, z: s.z, speed }) } }
      const [half, near, end] = hall; if (Math.abs(s.x) > half + .7) { s.x = Math.sign(s.x) * (half + .7); bounce(-Math.sign(s.x), 0) } if (s.z < near - .7) { s.z = near - .7; bounce(0, 1) } if (s.z > end + .7) { s.z = end + .7; bounce(0, -1) }
      for (const [x, z] of stones) { const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz) || 1; if (d < 1.05 && s.y < 1.3) { s.x = x + dx / d * 1.05; s.z = z + dz / d * 1.05; bounce(dx / d, dz / d) } }
      // Walls are boxes, [x, z, half width, half depth, yaw]. Out by the nearest face.
      for (const [x, z, w, d, yaw = 0] of walls) {
        const c = Math.cos(yaw), e = Math.sin(yaw), u = c * (s.x - x) - e * (s.z - z), v = e * (s.x - x) + c * (s.z - z), du = w + .14 - Math.abs(u), dv = d + .14 - Math.abs(v); if (du < 0 || dv < 0) continue
        const nu = du < dv ? Math.sign(u) || 1 : 0, nv = du < dv ? 0 : Math.sign(v) || 1, nx = c * nu + e * nv, nz = c * nv - e * nu, out = Math.min(du, dv); s.x += nx * out; s.z += nz * out; bounce(nx, nz)
      }
      if (s.y < .11 && s.vy < 0) { s.y = .11; if (!s.bounced++) s.fuse = c.loose; if (s.vy < -1.2) tell('shellhop', { x: s.x, y: .1, z: s.z, speed }); s.vy *= -c.bounce; s.vx *= .62; s.vz *= .62; if (s.vy < .8) s.vy = 0 }
    }
    const list = a.bursts.splice(0); a.shells = a.shells.filter(s => !s.dead); return list
  }
  // A blade driven into a live shell sets it off, bigger, and away from you.
  function strikeShells(b, me) { let n = 0; for (const s of a.shells) if (touches({ ...b, width: (b.width ?? .4) + .25 }, me, { x: s.x, z: s.z, body: .2 })) { go(s, true); n++ } return n }
  return { state: a, reset, step, clip, wants, volley, blow, share, earned, landed, launch, fly, strikeShells, get identity() { return id } }
}
// Full at the middle, half at the edge, more for the one wearing it.
export function splashOn(burst, foe) {
  const d = Math.hypot(foe.x - burst.x, foe.z - burst.z) - (foe.body ?? .4); if (foe === burst.on) return burst.damage * burst.onPower
  return d > burst.radius ? 0 : burst.damage * mix(1, .5, clamp(d / burst.radius))
}
