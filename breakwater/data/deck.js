// Packs every table into the Deck that watch.boot reads once.
import { sizeOf, view } from '../abi.js'
import { blocks, doors, edges, floors, map, spots } from './map.js'
import { guns, modDeck } from './guns.js'
import { kin } from './kin.js'
import { tally } from './tally.js'
import { arrange } from './shop.js'
import { packRun, SIX_NAMES, DEAD_LETTERS, openingPair, letterGun } from './runs.js'
// night: how hard, which kit, the day's own tides; see arrange in shop.js.
export function packDeck(deck, seed = 1, night) {
  deck.u.fill(0); deck.seed = seed >>> 0
  const fill = (rows, list, what) => { if (list.length > rows.length) throw Error(`Too many ${what}: ${list.length} of ${rows.length}`); list.forEach((from, i) => { for (const k in from) if (typeof from[k] === 'number' && k in rows[i]) rows[i][k] = from[k] }) }
  const boxed = o => ({ ...o, x0: o.box[0], z0: o.box[1], x1: o.box[2], z1: o.box[3] })
  deck.floors_n = floors.length; fill(deck.floors, floors.map(boxed), 'floors')
  deck.walls_n = edges.length; fill(deck.walls, edges.map(boxed), 'walls')
  deck.blocks_n = blocks.length; fill(deck.blocks, blocks.map(boxed), 'blocks')
  deck.spots_n = spots.length; fill(deck.spots, spots.map(s => ({ ...s, x: s.at[0], z: s.at[1], price: s.kind === 20 ? guns[s.id].price : s.price })), 'spots')
  const kinds = { lift: 1, drop: 2 }; deck.links_n = map.links.length; fill(deck.links, map.links.map(l => ({ kind: kinds[l.kind], needs: l.power ? 1 : 0, ax: l.from[0], az: l.from[1], bx: l.to[0], bz: l.to[1] })), 'links')
  fill(deck.guns, guns, 'guns'); fill(deck.kin, kin, 'kinds'); fill(deck.tally, tally, 'rounds')
  fill(deck.mods, modDeck, 'modifications')
  deck.tide.set([map.tide.ebb, map.tide.half, map.tide.flood, map.tide.surge]); deck.start.set(map.start); doors.forEach((d, i) => { deck.doors[i] = d.price })
  packRun(deck, night)
  if (deck.mode===SIX_NAMES) return arrange(deck,{...night,weapon:openingPair(night.weapon)[0]})
  if (deck.mode===DEAD_LETTERS) return arrange(deck,{...night,kit:0,weapon:letterGun(night.weapon)})
  return arrange(deck, night)
}
export const makeDeck = (seed, night) => { const u = new Uint32Array(sizeOf('Deck')); return packDeck(view('Deck', new Float32Array(u.buffer), u), seed, night) }
