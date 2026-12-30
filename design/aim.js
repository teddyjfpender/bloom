// What the crosshair is on. The camera hangs off the suit's right shoulder, so
// its middle line and the gun's never run side by side by themselves: this finds
// the spot in the middle of the picture, and the rules send the round there.
//
//   const look = { x, y, z, dx, dy, dz, from, to }   the camera's middle line
//   sightOn(look, foes)   { x, y, z, foe }           foe is null on bare stone
//   lineTo(me, point)     the way the gun must face to put a round on a point
//
// from and to are metres along the line: from is level with the suit, so nothing
// between it and the camera counts, and to is the stone or floor it ends on.
// foes: [{ x, z, body, tall }], only those that a round could reach.
export const hand = -.4 // the gun hand, metres off the middle
const wide = .35, high = .25
export function sightOn(look, foes) {
  const { x, y, z, dx, dy, dz, from, to } = look, flat = Math.hypot(dx, dz) || 1e-6; let best = null, worth = Infinity
  for (const foe of foes) {
    const t = ((foe.x - x) * dx + (foe.z - z) * dz) / (flat * flat); if (t < from + .2) continue
    const off = Math.abs((foe.x - x) * dz - (foe.z - z) * dx) / flat, at = y + dy * t, top = foe.tall * 1.6, miss = at < 0 ? -at : Math.max(0, at - top); if (off > foe.body + wide || miss / t > high) continue
    // Dead on beats near, and of two dead on the nearer is the one you see.
    const on = off < foe.body && !miss, k = on ? t * .01 : 1 + off / t + miss / t * .3
    if (k < worth) { worth = k; best = { x: on ? x + dx * t : foe.x, y: Math.min(top, Math.max(.3, at)), z: on ? z + dz * t : foe.z, foe } }
  }
  return best ?? { x: x + dx * to, y: Math.max(0, y + dy * to), z: z + dz * to, foe: null }
}
// Facing it, the point stands as far off the middle as the gun hand does.
export function lineTo(me, at) { const d = Math.max(.8, Math.hypot(at.x - me.x, at.z - me.z)); return Math.atan2(me.x - at.x, me.z - at.z) + Math.asin(hand / d) }
