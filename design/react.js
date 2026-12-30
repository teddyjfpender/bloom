// How a body takes a blow it lives through. Pure rules: this decides where the
// blow lands, whether the body is checked in its stride, sent reeling back or
// put on its back, and what it has lost by the end. The bending, the catching
// steps and the getting up are worked out in afterglow/studio/hurt.blood.
//
// Fields it keeps on a foe, which horde.js reads: hit { push, high, side } and
// shy [x, z], both used up on the frame they are set; limp -1 to 1 (its left or
// right leg); lost (limbs in horde.js: 1 2 arms, 4 8 legs); down (1 on the
// floor, falling to 0 as it gets up). For the rules alone: check, lie, up, numb,
// brave, bleed.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// hold: what it can take, in ordinary cuts, before it shows. up: seconds to stand.
export const footing = {
  pilgrim: { hold: 1, up: .95, sheds: true }, wick: { hold: .8, up: .6 }, warder: { hold: 1.9, up: 1.2 }, cantor: { hold: .95, up: 1.1, sheds: true },
  bearer: { hold: 4.2, up: 1.6 }, vastling: { hold: 1, up: .55, sheds: true }, prior: { hold: 12, up: 2 }
}
// force: in ordinary cuts. high: where on the body, 0 the sole and 1 the crown.
// across: which side the edge comes in from, seen by whoever is swinging (1 is
// their right), and how much it drags the body that way. down: driven to earth.
export const blows = {
  slash: { force: 1, high: .78, across: .75 }, return: { force: 1, high: .68, across: -.75 }, whirl: { force: 1.5, high: .62, across: .9 }, cleave: { force: 2.4, high: .95, across: 0, down: .9 },
  haul: { force: 1.2, high: .6, across: 0 }, bell: { force: 2.3, high: .60, across: .9 }, backcut: { force: 1.5, high: .34, across: .8 }, starfall: { force: 2.6, high: .95, across: 0, down: 1 }, toll: { force: 1.8, high: .1, across: 0 }, blaze: { force: .95, high: .62, across: 0 },
  shot: { force: .34, high: .74, across: 0 }, charge: { force: 2.8, high: .60, across: 0 }, thrown: { force: 2.3, high: .50, across: 0 }, burst: { force: 2.8, high: .55, across: 0 },
  blast: { force: 2.3, high: .52, across: 0 }, stone: { force: 1.6, high: .80, across: 0 }, parry: { force: 1.5, high: .84, across: -.3 }, execute: { force: 1.5, high: .56, across: 0 }, fire: { force: .2, high: .3, across: 0 }
}
const blasts = ['wick', 'riposte', 'pyre', 'backdraft']
export const reel = .9, stagger = 1.6, floors = 2.2
export const startleRadius = 5.5, bleedTime = 7
export const crawls = f => (f.lost & 12) > 0 && f.kind !== 'vastling'
// Share of its usual speed it can still manage.
export const pace = f => crawls(f) ? .30 : (1 - .34 * Math.abs(f.limp ?? 0)) * (f.kind === 'vastling' && f.lost ? .74 : 1)
// Nothing about its own legs moves it just now.
export const helpless = f => f.down > 0 || f.check > 0
export const whole = () => ({ hit: null, shy: null, limp: 0, lost: 0, down: 0, check: 0, lie: 0, up: 0, numb: 0, brave: 0, bleed: 0 })

export function createReactions({ seed = 7, rnd, tell = () => {} } = {}) {
  // Its own dice, so adding a flinch never changes which enemy comes next.
  let q = seed * 7919 % 2147483647 || 1; rnd ??= () => (q = q * 16807 % 2147483647) / 2147483647
  // On its back until it stops moving, then lie seconds more.
  function floor(f, lie = .35) { if (footing[f.kind].hold > 3) return false; f.down = 1; f.lie = Math.max(f.lie ?? 0, lie); f.up = footing[f.kind].up; f.check = 0; tell('floored', { x: f.x, z: f.z, kind: f.kind }); return true }
  function sever(f, limb) { if (f.lost & limb) return false; f.lost |= limb; tell('maimed', { x: f.x, z: f.z, kind: f.kind, limb }); if (limb > 2) { if (f.kind === 'vastling') return true; f.limp = 0; floor(f, .5); f.bleed = bleedTime } return true }
  return {
    floor, sever,
    // Call for every blow that does not kill, after hp has been taken off.
    // blow: { by, clip, style, slug, dx, dz } with dx, dz the way it pushes.
    // Says what it did: null, 'flinch', 'reel', 'stagger' or 'floor'.
    hit(f, { by, clip, style = 0, slug = 1, dx = 0, dz = 1, splash = false }) {
      const cut = by === 'cut', kind = splash && by === 'shot' || blasts.includes(by) ? 'blast' : by === 'returned' || by === 'wake' ? 'parry' : cut ? clip : by, b = blows[kind] ?? blows.shot, k = footing[f.kind], d = Math.hypot(dx, dz) || 1, ax = dx / d, az = dz / d
      let { force, high, across } = b
      if (kind === 'shot') { force *= Math.min(3, slug); const at = rnd(); high = at < .22 ? .28 : at > .86 ? .93 : .62 + .22 * rnd(); across = (rnd() - .5) * .3 }
      // A spear goes in at the belt, a fist finds the jaw.
      if (cut && style === 2 && clip !== 'whirl') { high = .55; across *= .15 } else if (cut && style === 3 && clip !== 'cleave') { high = .92; across *= 1.2; force *= 1.2 }
      // Their right is (-az, ax) looking along the push. Then see it from the foe's side.
      const rx = -az, rz = ax, bx = Math.cos(f.yaw ?? 0), bz = -Math.sin(f.yaw ?? 0), side = clamp((rx * bx + rz * bz) * across + (kind === 'shot' ? (rnd() - .5) * 1.6 : 0), -1, 1), drag = -across * .75, l = Math.hypot(1, drag, b.down ?? 0) || 1
      f.hit = { push: [(ax + rx * drag) / l * force, -(b.down ?? 0) / l * force, (az + rz * drag) / l * force], high, side }
      const r = force / k.hold; if (f.gripped) return null
      // Badly hurt, it favours the leg that was hit, or the side.
      if (f.hp <= f.max * .5 && !f.limp && !f.lost && f.kind !== 'wick' && f.kind !== 'prior') f.limp = (side < 0 ? -1 : 1) * (.55 + .4 * rnd())
      // Nobody who must be finished by hand may bleed out first.
      if (k.sheds && !f.vow && !f.stout && f.hp > 0 && f.hp <= f.max * .5 && !f.lost && !(f.down > 0)) {
        const edge = cut && style !== 3, right = side >= 0
        if (edge && clip !== 'cleave' && rnd() < (clip === 'whirl' ? .55 : .34)) { if (clip === 'whirl' && f.kind !== 'vastling') { sever(f, right ? 4 : 8); if (rnd() < .6) f.lost |= 12; return 'floor' } sever(f, f.kind === 'cantor' ? 2 : right ? 1 : 2) }
        else if (kind === 'shot' && high < .4 && slug > 1 && f.kind === 'pilgrim' && rnd() < .5) { sever(f, right ? 4 : 8); return 'floor' }
      }
      if (f.down > 0) { if (r > .5) { f.down = 1; f.lie = Math.max(f.lie, .25) } return 'floor' }
      if (r >= floors && floor(f, kind === 'blast' || kind === 'burst' ? .45 : .30)) return 'floor'
      if (r >= stagger) { f.check = Math.max(f.check, .75); return 'stagger' }
      if (r < .16) return null
      // Being hit again and again numbs it, so a fast gun cannot hold it still.
      const time = (r >= reel ? .38 : .10 + .16 * r) / (1 + .9 * f.numb); f.numb = Math.min(4, f.numb + (r >= reel ? .5 : .7)); f.check = Math.max(f.check, time); return r >= reel ? 'reel' : 'flinch'
    },
    // Those near a bad death duck and give ground. It buys a breath, once.
    startle(foes, x, z, { radius = startleRadius, but = null } = {}) {
      let n = 0; for (const f of foes) {
        const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1; if (f === but || f.out || d > radius || f.gripped || f.down > 0 || f.brave > 0 || f.rise > .1 || footing[f.kind].hold > 1.5 || f.kind === 'wick') continue
        // Already swinging: too late to be frightened.
        if (f.move && (f.landed || f.t > f.move.wind * .6)) continue
        const k = 1.1 - .5 * d / radius; f.shy = [dx / d * k, dz / d * k]; f.move = null; f.check = Math.max(f.check, .45 + .25 * rnd()); f.wait = Math.max(f.wait ?? 0, .7 + .5 * rnd()); f.brave = 5; f.vx = (f.vx ?? 0) + dx / d * 2.6 * k; f.vz = (f.vz ?? 0) + dz / d * 2.6 * k; n++
      } return n
    },
    // Taken by the throat: hauled up from the floor at once.
    grab(f) { if (f.down > 0) { f.down = Math.min(f.down, .5); f.up = .4; f.lie = 0 } f.check = 0 },
    // Once a tick for each live foe, before it thinks. True while it cannot act.
    // 'dead' when what it lost has killed it.
    step(f, dt) {
      f.numb = Math.max(0, f.numb - dt * .9); f.brave = Math.max(0, f.brave - dt)
      if (f.bleed > 0 && (f.bleed -= dt) <= 0) return 'dead'
      if (f.down > 0) {
        if (f.down >= 1) { if (!(f.flung > 0) && Math.hypot(f.vx ?? 0, f.vz ?? 0) < 1.4 && (f.lie -= dt) <= 0) f.down = .999 } else f.down = Math.max(0, f.down - dt / (crawls(f) ? .5 : f.up))
        if (f.down === 0) { f.lie = 0; f.wait = Math.max(f.wait ?? 0, .25) } return true
      }
      if (f.check > 0) { f.check -= dt; return true } return false
    }
  }
}
