// Rounds 1 to 20, from section 2 of DESIGN.md. After 20 the ten tides from 11
// repeat. Special: 1 Blackout, 2 Big Water, 3 The Hush, 4 the Diver. The last six
// columns are those with a trade of their own, who come on top of the count; a
// kind that data/kin.js does not have yet is made up with Hands.
const tide = { ebb: 0, half: 1, flood: 2, surge: 3 }
//   tide  dead at-once health lurch run turns cutters special | slip crier plater netter buoy lantern
const rows = `half 6 8 100 .34 .28 2 0 0 0 0 0 0 0 0
half 9 10 128 .38 .36 2 0 0 0 0 0 0 0 0
flood 11 12 156 .34 .48 2 .1 0 2 0 0 0 0 0
half 14 14 184 .30 .56 2 .1 0 0 1 0 0 0 0
ebb 18 16 212 .25 .64 2 .15 1 0 0 0 0 0 1
half 21 18 240 .20 .70 2 .2 0 0 1 1 0 0 0
flood 25 20 268 .19 .71 3 .2 0 3 0 0 1 0 0
surge 29 22 296 .18 .73 3 .2 2 3 0 0 0 3 0
half 33 24 324 .17 .75 3 .25 0 0 1 1 1 0 0
ebb 37 24 352 .16 .76 3 .2 4 0 1 0 0 0 0
half 42 24 380 .15 .78 3 .3 0 1 1 1 1 0 0
flood 47 24 408 .15 .79 3 .3 0 4 1 0 1 2 0
half 52 24 428 .2 .8 3 .3 3 0 0 2 0 0 0
flood 57 24 450 .25 .7 3 .35 0 4 1 1 1 2 0
ebb 63 24 472 .2 .75 4 .3 1 0 1 0 1 0 2
half 69 24 496 .15 .85 4 .35 0 0 2 2 1 0 0
flood 75 24 521 .1 .9 4 .35 0 5 1 1 2 2 0
surge 81 24 547 0 1 4 .35 2 4 2 0 1 4 0
half 88 24 574 0 1 4 .4 0 1 2 2 2 2 0
ebb 95 24 603 0 1 4 .35 4 0 1 1 1 0 0`
export const tally = rows.split('\n').map((row, i) => { const [t, count, alive, hp, lurch, run, turns, cutters, special, slip, crier, plater, netter, buoy, lantern] = row.split(' ').map((v, k) => k ? +v : v); return { count, alive, gap: Math.max(.7, 1.95 - i * .17), hp, lurch, run, tide: tide[t], special, turns, cutters, slip, crier, plater, netter, buoy, lantern } })
