// Prices, and how a night is set up: how hard, which kit, the day's own tides.
// arrange() writes it all into the Deck before the rules read it, in the places
// the tables leave free: doors[9] kit, doors[10] how the night was set (bits 0 to
// 1 how hard, 2 the day's own, 3 the second book), doors[11] oaths, inks[0] what
// is in the pocket, spots[0].price the bulkhead.
import { inks } from './ink.js'
export const prices = { bench: 1500, tank: 4000, line: 750, tins: 200, haul: 800, bulkhead: 150, trap: [1000, 1000, 1250, 750, 1250, 750] }
// Weapons and machines by id, for the signs, the log and the prompts. guns.js has the numbers.
export const machines = {
  5: { name: 'The Capstan', part: 'winch drum', line: 'Run a cable round them and pull it tight', room: 'Boathouse' },
  6: { name: 'The Lodestone', part: 'copper coil', line: 'Gather loose iron and throw it', room: 'Lighthouse Court' },
  7: { name: 'The Lamplighter', part: 'glass prism', line: 'A hand-held lighthouse', room: 'Radio Terrace' },
  8: { name: 'The Storm Jar', part: 'storm jar', line: 'Lightning between two stakes', room: 'Generator Hall' },
  9: { name: 'The Foghorn', part: 'brass throat', line: 'A shove, or a note that breaks bone', room: 'The Mole' },
  10: { name: 'The Fathom', part: 'sounding lead', line: 'A ball of deep water that drags them in', room: 'Ice Cellar' }
}
export const names = { 1: "Keeper's Revolver", 2: 'Boat Rifle', 3: 'Slam Gun', 4: 'Stitcher', 11: 'Wreck gun', 12: 'Port and Starboard', 13: "Purser's Carbine", 14: 'Ballast Gun', 15: 'Long Watch', 16: 'The Sisters', 17: 'Distress Pistol', 18: 'Limpet Gun', 19: 'The Shipwright', 22: 'Ice axe', 23: 'Blasting sticks', ...Object.fromEntries(Object.entries(machines).map(([id, m]) => [id, m.name])) }
export const refits = { 1: 'Fair Warning', 2: 'Long Sounding', 3: 'Double Tide', 4: 'Bootlace', 12: 'Crossfire', 13: 'Long Odds', 14: 'Deadweight', 15: 'Unbroken Watch', 16: 'Chain Shot', 17: 'Star Shell', 18: 'Undertow', 19: 'Hot Rivets', 5: 'Keelhaul', 6: 'North', 7: 'High Noon', 8: 'Black Squall', 9: 'Undertone', 10: 'Moonpull' }
// The second rack in a line each: what it does, and what its second trigger does if that is not its sights.
export const says = {
  12: { line: 'A pistol in each hand', aim: 'fires the left' }, 13: { line: 'Hold to fan the lever. A head puts a round back' }, 14: { line: 'Crouch, or stand still and aim: it needs a firm stand' },
  15: { line: 'A real glass, and iron does not stop it', aim: 'looks through it; sprint holds your breath' }, 16: { line: 'One barrel at a time', aim: 'fires both' }, 17: { line: 'Sets one alight. Everything hurts it half as much again' },
  18: { line: 'Sticks where it lands. Three at most', aim: 'sets them off' }, 19: { line: 'Three in one body hold it. A dead one hangs on the wall' }, 22: { line: 'Slower than the boathook, wider, and goes through' }, 23: { line: 'Hold to burn the fuse, let go to throw' }
}
export const traps = ['Burning Glass', 'Stator', 'Cradle', 'Deep Freeze', 'The Hook', 'Sea Valve']
export const left = { 1: ['Cartridges', 'Everything loaded'], 2: ['Black bottle', 'Every blow kills'], 3: ['Undertow', 'The sea takes them'], 4: ["Paymaster's bag", 'Double pay'] }
// Four ways to begin, none better than another.
export const kits = [
  { name: 'Keeper', line: '500 salvage' },
  { name: 'Mender', line: '250 salvage, three tins' },
  { name: 'Rigger', line: '100 salvage, the rescue line' },
  { name: 'Gambler', line: 'Boat Rifle, 24 rounds, no salvage' }
]
// How hard. harm: a blow's weight. hp, gap (between arrivals), windup (the warning) and run are shares of the table's.
export const winds = [
  { name: 'Calm', line: 'Five blows, longer warnings', harm: .62, hp: .85, gap: 1.2, windup: 1.3, run: .75, turns: 0, purse: 750 },
  { name: 'Squall', line: 'Three blows. The night as it was meant', harm: 1, hp: 1, gap: 1, windup: 1, run: 1, turns: 0, purse: 500 },
  { name: 'Gale', line: 'More of them strike at once', harm: 1.2, hp: 1.12, gap: .82, windup: .9, run: 1.25, turns: 1, purse: 500 }
]
export const oaths = [
  { name: 'Short slack', line: '14 seconds between rounds. Kills pay 25 more' },
  { name: 'Clean hands', line: 'Heads pay 40 more. Bodies pay 20 less' },
  { name: 'No mending', line: 'Wounds stay open. A boathook kill closes 20' },
  { name: 'Crowded', line: 'Four more at once, and sooner. Rounds pay double' },
  { name: 'Heavy water', line: 'They hit a third harder. Kills pay 25 more' },
  { name: 'Long memory', line: 'More of them cut you off. Rounds pay double' }
]
const dice = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// The day's own night: the same date gives everyone the same seed, tides, kit and oath.
export const dayOf = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
export function daily(day = dayOf()) { const r = dice(day); return { day, seed: day, wind: 1, kit: Math.floor(r() * 4), oaths: 1 << Math.floor(r() * 6), tides: [2, 3, 5, 6, 8].map(row => [row, r() < .5 ? 1 : 2]) } }
// night: { wind 0..2, kit 0..3, day, oaths, tides, second }
export function arrange(deck, { wind = 1, kit = 0, day = 0, oaths = 0, tides = [], second = false } = {}) {
  const w = winds[wind] ?? winds[1]
  for (let i = 0; i < deck.spots_n; i++) { const s = deck.spots[i]; if (s.kind === 21) s.price = prices.bench; if (s.kind === 12) s.price = prices.tank; if (s.kind === 23) s.price = prices.line; if (s.kind === 24) s.price = prices.tins; if (s.kind === 25) s.price = prices.haul; if (s.kind === 26) s.price = prices.trap[s.id] }
  deck.spots[0].price = prices.bulkhead; deck.inks[0] = w.purse; inks.forEach((k, i) => { deck.inks[i + 1] = k.price })
  for (let i = 0; i < 20; i++) { const t = deck.tally[i]; t.hp *= w.hp; t.gap *= w.gap; t.run = Math.min(1, t.run * w.run); if (i > 2) t.turns += w.turns }
  for (let i = 0; i < 8; i++) { const k = deck.kin[i]; k.harm *= w.harm; k.windup *= w.windup }
  for (const [row, tide] of tides) deck.tally[row].tide = tide
  deck.doors[9] = kit; deck.doors[10] = wind | (day ? 4 : 0) | (second ? 8 : 0); deck.doors[11] = oaths; return deck
}
