// The music: one tune, in six-eight like a swell, in D with a raised sixth. It
// climbs four times and stops a step above home; only the ending that brings
// them home lets it finish. Written a bar at a time from what is going on, so it
// is never a loop laid over a fight. bar() is plain arithmetic and is tested.
const base = { bow: 33, keys: 57, choir: 45, brassy: 33, hull: 58, drum: 38 }
// One bar a line, as [note, eighths]; the place in the bar follows from the lengths.
export const tune = [
  [[62, 3], [65, 2], [64, 1]], [[62, 3], [57, 3]], [[62, 2], [64, 1], [65, 2], [67, 1]], [[69, 5], [0, 1]],
  [[72, 3], [71, 2], [69, 1]], [[67, 3], [64, 3]], [[65, 2], [64, 1], [60, 2], [62, 1]], [[64, 6]]
]
// The same eight bars in the light, and this time they arrive.
export const home = [
  [[62, 3], [66, 2], [64, 1]], [[62, 3], [57, 3]], [[62, 2], [64, 1], [66, 2], [67, 1]], [[69, 5], [0, 1]],
  [[74, 3], [71, 2], [69, 1]], [[67, 3], [66, 3]], [[64, 2], [62, 1], [64, 2], [61, 1]], [[62, 6]]
]
const roots = [26, 26, 29, 33, 33, 28, 31, 33], homeRoots = [26, 26, 31, 33, 31, 26, 33, 26]
const under = { menu: 1, slack: 1, end: 1 }
// What sounds in bar n. Each note: { name, at (eighths from the start), pitch, loud, long (eighths) }.
export function bar(mood, heat, n, { round = 1, home: ends = false } = {}) {
  const out = [], b = n % 8, root = (mood === 'end' && ends ? homeRoots : roots)[b], add = (name, at, pitch, loud, long) => out.push({ name, at, pitch, loud, long }), sing = (name, lines, up, loud, i = b) => { let at = 0; for (const [p, l] of lines[i]) { if (p) add(name, at, p + up, loud, l) ; at += l } }
  if (mood === 'hush') { if (b % 4 === 0) add('bow', 0, 26, .16, 12); return out }
  if (mood === 'dark') { if (b % 2 === 0) { add('bow', 0, 26, .4, 11); add('bow', 0, 27, .22 + heat * .2, 11) } if (b % 4 === 2) add('keys', 3, 75, .10, 4); if (b % 4 === 3) add('keys', 0, 74, .09, 5); if (heat > .35) { add('drum', 0, 36, .6 * heat); add('drum', 1, 36, .4 * heat) } if (heat > .6) add('chain', 3, 60, .22); return out }
  if (under[mood]) {
    const arrive = mood === 'end' && ends; add('bow', 0, root, .30, 6); if (b % 2 === 0) add('bow', 0, root + 12, .13, 11)
    // Eight bars of the tune, four of nothing much. The last is left unsaid.
    const turnOf = n % 12; if (arrive) { sing('keys', home, 0, .34); sing('choir', home, -12, .20); if (b % 2 === 0) add('choir', 0, root + 24, .12, 11) } else if (turnOf < 8) sing('keys', tune, mood === 'end' ? -12 : 0, mood === 'slack' ? .19 : .24, turnOf); if (mood === 'menu' && b > 3) add('choir', 0, root + 24, .07, 6); return out
  }
  const boss = mood === 'boss', long = mood === 'long', h = long ? Math.max(.5, heat) : boss ? Math.max(.62, heat) : heat
  // The floor of it: a held bow, and a drum that walks in twos over the three.
  add('bow', 0, root, .26 + .2 * h, 6); add('drum', 0, 36, .5 + .5 * h); if (h > .12) add('drum', 3, 34, .35 + .4 * h); if (h > .45) { add('drum', 2, 38, .22 * h); add('drum', 5, 38, .45 * h) } if (h > .8) { add('drum', 1, 40, .3); add('drum', 4, 40, .35) }
  if (h > .25) { const line = [0, 0, 12, 0, b % 4 === 3 ? 13 : 10, 7]; line.forEach((up, i) => { if (i % 3 || h > .5) add('bow', i, root + 12 + up, (i % 3 ? .20 : .28) * (.5 + h * .7), .8) }) }
  if (h > .4) { add('chain', 1, 60, .10 + .12 * h); add('chain', 4, 60, .14 + .16 * h) } if (h > .6) for (let i = 0; i < 6; i++) add('tick', i, 60 + (i % 3 ? 0 : 5), i % 3 ? .13 : .22)
  if (b % 4 === 0 && h > .3) add('hull', 0, 50, .20 + .22 * h)
  if (h > .72 && !boss) { if (round > 6 || long) sing('brassy', tune, -24, .30); else if (b % 2 === 1) { add('brassy', 3, root + 12, .3, 1.5); add('brassy', 4.5, root + 13, .3, 1.5) } }
  if (long) { sing('choir', tune, -12, .26); sing('choir', tune, -5, .10) }
  // The Diver: a hammer on a hull, and two notes that do not get on.
  if (boss) { add('hull', 0, 46, .5); add('hull', 3, 46, .22); add('brassy', 0, 26 + (b % 4 === 3 ? 6 : 0), .42, 2.6); add('brassy', 3, 27 + (b % 4 === 3 ? 6 : 0), .42, 2.6); if (b > 3) sing('choir', tune, -12, .16) }
  return out
}
export const paceOf = (mood, heat, home) => mood === 'boss' ? .212 : mood === 'long' ? .222 : mood === 'fight' ? .275 - .05 * heat : mood === 'end' ? home ? .36 : .42 : mood === 'dark' ? .30 : .335
export function createScore({ ctx, out, play }) {
  let next = 0, n = 0, was = '', heat = 0; const unpitched = { drum: 1, chain: 1, tick: 1, hull: 1 }
  return { step({ mood, heat: want, round, home: ends }) {
    // Heat climbs at once and cools over a few bars.
    heat = want > heat ? want : heat + (want - heat) * .004; const t = ctx.currentTime; if (next < t - .5) next = t + .06; if (next > t + .22) return
    if (mood !== was) { was = mood; n = 0 } const e = paceOf(mood, heat, ends)
    for (const o of bar(mood, heat, n, { round, home: ends })) play(o.name, { at: next + o.at * e, rate: 2 ** ((o.pitch - (unpitched[o.name] ? { drum: 36, chain: 60, tick: 60, hull: 48 }[o.name] : base[o.name])) / 12), loud: o.loud, long: o.long ? o.long * e : 0, to: out })
    next += 6 * e; n++
  } }
}
