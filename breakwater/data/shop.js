// Prices, and how a night is set up: how hard, which kit, the day's own tides.
// arrange() writes it all into the Deck before the rules read it, in the places
// the tables leave free: doors[9] kit, doors[10] how the night was set (bits 0 to
// 1 how hard, 2 the day's own, 3 the second book, 8 to 15 the modern starter), doors[11] oaths, inks[0] what
// is in the pocket, spots[0].price the bulkhead.
import { inks } from './ink.js'
import { EXTENDED, RAPID, RELOAD, BRAKE, BANDOLIER, MATCH, QUICKDRAW, PENETRATOR, STOCK, HOLLOW, capacity, reserveCapacity, modPrices, guns, modern, replacement } from './guns.js'
export const prices = { bench: 1500, tank: 4000, line: 750, tins: 200, haul: 800, bulkhead: 150, trap: [1000, 1000, 1250, 750, 1250, 750], mod: modPrices }
export const mods = {
  [EXTENDED]: { name: 'Extended mags', mark: 'MAG' },
  [RAPID]: { name: 'Rapid fire', mark: 'FAST' },
  [RELOAD]: { name: 'Fast reload', mark: 'LOAD', effect: '30% less reload time' },
  [BRAKE]: { name: 'Muzzle brake', mark: 'BRAKE', effect: '40% less recoil' },
  [BANDOLIER]: { name: 'Bandolier', mark: 'AMMO' },
  [MATCH]: { name: 'Match barrel', mark: 'MATCH', effect: '40% less spread' },
  [QUICKDRAW]: { name: 'Quickdraw', mark: 'DRAW', effect: 'Aim 33 ms sooner' },
  [PENETRATOR]: { name: 'Penetrator', mark: 'PIERCE', effect: 'Pierce one more body' },
  [STOCK]: { name: 'Light stock', mark: 'STOCK', effect: 'Move 25% faster while aiming' },
  [HOLLOW]: { name: 'Hollow points', mark: 'HEAD', effect: '+30% headshot damage' }
}
export function modEffect(arm, mod) {
  const gun = guns[arm.id]
  if (mod === RAPID) {
    const chain = arm.id === 20 && !arm.refit && !(arm.mods & RAPID)
    return '+' + Math.round((gun.boost - 1) * 100) + '% fire rate' + (chain ? ' · Hold fire to chain bursts' : '')
  }
  if (mod === BANDOLIER) {
    const total = reserveCapacity({ id: arm.id, mods: BANDOLIER })
    return arm.mods & mod ? total + ' reserve capacity' : 'Refill reserve to ' + total + ' (+50%)'
  }
  if (mod !== EXTENDED) return mods[mod].effect
  const extended = capacity({ id: arm.id, refit: arm.refit, mods: EXTENDED })
  return (arm.mods & EXTENDED ? '' : capacity(arm) + ' → ') + extended + ' rounds'
}
// Weapons and machines by id, for the signs, the log and the prompts. guns.js has the numbers.
export const machines = {
  5: { name: 'The Capstan', part: 'winch drum', line: 'Run a cable round them and pull it tight', room: 'Boathouse' },
  6: { name: 'The Lodestone', part: 'copper coil', line: 'Gather loose iron and throw it', room: 'Lighthouse Court' },
  7: { name: 'The Lamplighter', part: 'glass prism', line: 'A hand-held lighthouse', room: 'Radio Terrace' },
  8: { name: 'The Storm Jar', part: 'storm jar', line: 'Lightning between two stakes', room: 'Generator Hall' },
  9: { name: 'The Foghorn', part: 'brass throat', line: 'A shove, or a note that breaks bone', room: 'The Mole' },
  10: { name: 'The Fathom', part: 'sounding lead', line: 'A ball of deep water that drags them in', room: 'Ice Cellar' }
}
export const names = Object.fromEntries(guns.flatMap((gun, id) => id ? [[id, gun.name]] : []))
export const refits = { 1: 'Fair Warning', 2: 'Long Sounding', 3: 'Double Tide', 4: 'Bootlace', 5: 'Keelhaul', 6: 'North', 7: 'High Noon', 8: 'Black Squall', 9: 'Undertone', 10: 'Moonpull',
  13: 'Last Word', 14: 'Return Ticket', 15: 'Broadside', 16: 'Dead Reckoning', 17: 'Hot Iron', 18: 'Mayday', 19: 'Harbour Chain', 20: 'Roll Call', 21: 'Double Take', 22: 'Hush', 23: 'Zenith', 24: 'Sightline', 25: 'Cinder Belt', 26: 'Break Point' }
export const mastery = {
  21: 'Fed from reserve', 22: 'Crowd stagger', 23: 'Piercing follow-up',
  24: 'Steady scope', 25: 'Cinder belt', 26: 'Wall launch'
}
export const refitEffects = {
  21: 'Head hits feed one reserve round, cut recoil and ready the next shot sooner.',
  22: 'Every sixth round staggers. Move at speed to catch up to two neighbours.',
  23: 'Every third round staggers. Pause ¼ s. Land an aimed headshot and stay aimed for two quick piercing shots.',
  24: 'Aim fully to pierce the whole line. Hit two or more to steady the scope.',
  25: 'Sustained fire ignites dry targets. Crouch to light them sooner.',
  26: 'Four hip pellets inside 5 m launch a light enemy or the next in line on a kill. Walls can finish them.'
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
export function arrange(deck, { wind = 1, kit = 0, day = 0, oaths = 0, tides = [], second = false, weapon = 1 } = {}) {
  const w = winds[wind] ?? winds[1]
  for (let i = 0; i < deck.spots_n; i++) { const s = deck.spots[i]; if (s.kind === 21) s.price = prices.bench; if (s.kind === 12) s.price = prices.tank; if (s.kind === 23) s.price = prices.line; if (s.kind === 24) s.price = prices.tins; if (s.kind === 25) s.price = prices.haul; if (s.kind === 26) s.price = prices.trap[s.id]; if (s.kind === 28) s.price = prices.mod[s.id] }
  const issue = !day && modern.includes(weapon) ? weapon : 0
  if (issue) for (let i = 0; i < deck.spots_n; i++) {
    const s = deck.spots[i]
    if (s.kind !== 20 || !replacement[s.id]) continue
    s.id = replacement[s.id]
    s.price = guns[s.id].price
  }
  deck.spots[0].price = prices.bulkhead; deck.inks[0] = w.purse; inks.forEach((k, i) => { deck.inks[i + 1] = k.price })
  for (let i = 0; i < 20; i++) { const t = deck.tally[i]; t.hp *= w.hp; t.gap *= w.gap; t.run = Math.min(1, t.run * w.run); if (i > 2) t.turns += w.turns }
  for (let i = 0; i < 8; i++) { const k = deck.kin[i]; k.harm *= w.harm; k.windup *= w.windup }
  for (const [row, tide] of tides) deck.tally[row].tide = tide
  deck.doors[9] = kit; deck.doors[10] = wind | (day ? 4 : 0) | (second ? 8 : 0) | issue << 8; deck.doors[11] = oaths; return deck
}
