// What each of the dead wears and how the sea has marked it, by the seed the
// rules gave it: the same body looks the same alive, on the floor and in a replay.
import * as T from 'three'
import { bit } from './castings.js'
const c = hex => new T.Color(hex)
// Working clothes that have been under water: navy, tar, oilskin, undyed wool, rust.
const coats = [0x3d4d61, 0x5a5245, 0x3b5250, 0x74664f, 0x63483d, 0x4c5563].map(c), knits = [0x8f9582, 0x4e637a, 0x9b7f5d, 0x7a544a, 0xa5a591, 0x4a6457].map(c), oils = [0xc49a34, 0xa57f2c, 0x5a5f4c, 0x86905f, 0xb0602f].map(c), legs = [0x474d52, 0x60574a, 0x6d6a5e, 0x3c4e60, 0x7b684f].map(c), skins = [0x9fae9f, 0x8c9b98, 0xb0ab94, 0x7e8f86, 0xa79f9b, 0x93a3a8].map(c)
export const die = (seed, n) => { const x = Math.sin(seed * 12.9898 + n * 78.233 + .37) * 4375.85; return x - Math.floor(x) }
const pick = (list, r) => list[Math.floor(r * list.length * .9999)]
// Twelve numbers: two halves of the wardrobe, skin tone, girth; coat; its slime; legs; how bloody it came.
export function lookOf(kind, seed) {
  const d = n => die(seed, n + 100), on = new Set(), either = (p, n, a, b) => on.add(bit[d(n) < p ? a : b]), may = (p, n, ...a) => { if (d(n) < p) for (const k of a) on.add(bit[k]) }
  let dye = pick(coats, d(1)), leg = pick(legs, d(2)); const wrap = d(3)
  if (kind === 0) {
    const head = Math.floor(d(4) * 3.999); on.add(head)
    if (wrap < .26) { on.add(bit.coat); on.add(bit.tails); on.add(bit.sleeveR); on.add(bit.sleeveL) }
    else if (wrap < .46) { on.add(bit.jersey); dye = pick(knits, d(1)); either(.7, 5, 'sleeveR', 'shortR'); either(.7, 6, 'sleeveL', 'shortL') }
    else if (wrap < .64) { on.add(bit.oilskin); dye = pick(oils, d(1)); may(.8, 7, 'skirts'); on.add(bit.sleeveR); either(.6, 6, 'sleeveL', 'shortL') }
    else if (wrap < .78) { on.add(bit.cork); dye = pick(knits, d(1)); on.add(bit.sleeveR); on.add(bit.sleeveL) }
    else if (wrap < .93) { on.add(bit.shirt); dye = pick([knits[4], knits[2], legs[2]], d(1)); may(.6, 5, 'shortR'); may(.6, 6, 'shortL') }
    const crown = d(8); if (head === 3) may(.35, 9, 'hat'); else if (crown < .16) on.add(bit.knit); else if (crown < .28) on.add(bit.hat); else if (crown < .58) { on.add(bit.hair); may(.7, 9, 'locks') } else if (crown < .74) on.add(bit.weedcap); else if (crown < .84 && head !== 2) on.add(bit.hood)
    may(.24, 13, 'shoulder'); may(.26, 14, 'ridge'); if (crown > .84 || crown < .58 && crown >= .28) may(.30, 15, 'temple'); may(.24, 16, 'forearm'); may(.24, 17, 'thigh')
  } else { if (d(4) < .5) on.add(0); on.add(0); may(.8, 5, 'shortR'); may(.5, 6, 'shortL'); may(.5, 14, 'ridge'); may(.5, 16, 'forearm'); may(.5, 17, 'thigh'); may(.5, 13, 'shoulder'); on.add(bit.locks); may(.6, 7, 'skirts'); if (kind === 4 || kind === 6) { on.add(bit.sleeveR); on.add(bit.sleeveL); on.delete(bit.shortR); on.delete(bit.shortL); dye = pick(kind === 4 ? oils : coats, d(1)) } on.add(bit.ironR); on.add(bit.ironL) }
  for (const s of ['R', 'L']) { const n = s === 'R' ? 20 : 21, r = d(n) * .5 + d(22) * .5; if (r < .52) { on.add(bit['boot' + s]); on.add(bit['leg' + s]) } else { on.add(bit['foot' + s]); on.add(bit['leg' + s]) } }
  if (kind === 2 || kind === 5) { may(.6, 20, 'legR'); may(.5, 21, 'legL'); on.delete(bit.bootR); on.delete(bit.bootL) }
  const hang = d(23); if (hang < .30) on.add(bit.weed); else if (hang < .40) on.add(bit.scrap); may(.26, 24, 'rope')
  let lo = 0, hi = 0; for (const b of on) if (b < 24) lo += 2 ** b; else hi += 2 ** (b - 24)
  const skin = pick(skins, d(25)), shade = .82 + .36 * d(26)
  return { on, data: [lo, hi, d(27), d(28), dye.r * shade, dye.g * shade, dye.b * shade, d(29), leg.r, leg.g, leg.b, d(30) * d(31), skin.r, skin.g, skin.b, d(32)] }
}
