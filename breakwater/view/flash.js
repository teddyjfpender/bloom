// The purse for whole-picture flashes. Nothing may brighten or darken the whole
// picture except by asking here: lightning, impact frames, burst lamps. At most
// one a second and never three changes in any second, never saturated red. In
// comfort mode every request is refused, and whoever asked shows it another way.
export function createFlash({ calm = () => false, gap = 1.35 } = {}) {
  let clock = 0, last = -9; const given = []
  return {
    step(dt) { clock += dt }, given,
    // power 0 to 1. Returns what may be spent: 0 is a no.
    ask(power) { if (!(power > 0) || calm() || clock - last < gap) return 0; last = clock; given.push(clock); if (given.length > 64) given.shift(); return Math.min(1, power) }
  }
}
