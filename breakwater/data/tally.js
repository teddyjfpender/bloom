// Rounds 1 to 20, from section 2 of DESIGN.md. After 20 the ten tides from 11 repeat.
const tide = { ebb: 0, half: 1, flood: 2, surge: 3 }
//   tide  dead at-once health lurch run turns cutters special
const rows = `half 6 8 100 0 0 2 0
half 9 10 128 .3 0 2 0
flood 11 12 156 .5 0 2 .1
half 14 14 184 .6 .1 2 .1
ebb 18 16 212 .6 .2 3 .15 1
half 21 18 240 .5 .35 3 .2
flood 25 20 268 .5 .4 3 .2
surge 29 22 296 .4 .5 3 .2 2
half 33 24 324 .4 .5 3 .25
ebb 37 24 352 .3 .6 3 .2 4
half 42 24 380 .2 .75 3 .3
flood 47 24 408 .2 .8 3 .3
half 52 24 428 0 1 3 .3 3
flood 57 24 450 .1 .9 4 .35
ebb 63 24 472 .1 .9 4 .3 1
half 69 24 496 0 1 4 .35
flood 75 24 521 0 1 4 .35
surge 81 24 547 0 1 4 .35 2
half 88 24 574 0 1 4 .4
ebb 95 24 603 0 1 4 .35 4`
export const tally = rows.split('\n').map((row, i) => { const [t, count, alive, hp, lurch, run, turns, cutters, special = 0] = row.split(' '); return { count: +count, alive: +alive, gap: Math.max(.7, 2.4 - i * .19), hp: +hp, lurch: +lurch, run: +run, tide: tide[t], special: +special, turns: +turns, cutters: +cutters } })
