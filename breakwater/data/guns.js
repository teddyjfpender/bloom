// The weapons' numbers. id is the place in the list. damage is for one pellet,
// rate in shots a second, cone in radians either side, kick in radians a shot,
// reload in seconds: for the whole gun, or for one round where `single` is set.
const none = { damage: 0, head: 1, rate: 1, mag: 0, reserve: 0, reload: 0, pellets: 0, cone: 0, kick: 0, pierce: 0, range: 0, fall: 0, fuel: 0, refit_damage: 1, refit_mag: 0, price: 0, auto: 0, single: 0 }
export const guns = [
  { name: '' },
  { name: "Keeper's Revolver", damage: 55, head: 2.5, rate: 4, mag: 6, reserve: 48, reload: .24, pellets: 1, cone: 0, kick: .034, pierce: 1, range: 70, fall: 30, refit_damage: 2.6, refit_mag: 6, single: 1 },
  { name: 'Boat Rifle', damage: 230, head: 3, rate: 1.05, mag: 8, reserve: 48, reload: 2.1, pellets: 1, cone: 0, kick: .062, pierce: 3, range: 90, fall: 60, refit_damage: 2.6, refit_mag: 10, price: 600 },
  { name: 'Slam Gun', damage: 32, head: 1.5, rate: 1.5, mag: 6, reserve: 36, reload: .42, pellets: 9, cone: .062, kick: .075, pierce: 1, range: 24, fall: 7, refit_damage: 2.6, refit_mag: 8, price: 1000, auto: 1, single: 1 },
  { name: 'Stitcher', damage: 36, head: 2, rate: 11, mag: 32, reserve: 192, reload: 1.9, pellets: 1, cone: .011, kick: .0095, pierce: 1, range: 50, fall: 16, refit_damage: 2.6, refit_mag: 48, price: 1250, auto: 1 },
  // The six machines. mag is what each counts: pins, pieces hanging, light in hundredths, stakes, breaths, leads.
  { name: 'The Capstan', machine: 1, unit: 'pins', rate: 2, mag: 6, refit_mag: 6 },
  { name: 'The Lodestone', machine: 1, unit: 'pieces', rate: 3, mag: 12, cone: .1, refit_mag: 40, refit_damage: 1.6 },
  { name: 'The Lamplighter', machine: 1, unit: 'light', rate: 10, mag: 100, refit_mag: 100, refit_damage: 1.7 },
  { name: 'The Storm Jar', machine: 1, unit: 'stakes', rate: 3, mag: 2, refit_mag: 4, refit_damage: 1.7 },
  { name: 'The Foghorn', machine: 1, unit: 'breaths', rate: 2, mag: 5, refit_mag: 5 },
  { name: 'The Fathom', machine: 1, unit: 'leads', rate: 1.4, mag: 5, refit_mag: 5, refit_damage: 1.6 },
  // Off a drowned floatplane: two hundred rounds, and then nothing.
  { name: 'Wreck Gun', damage: 60, head: 2, rate: 18, mag: 200, reserve: 0, reload: 9, pellets: 1, cone: .022, kick: .010, pierce: 2, range: 60, fall: 30, refit_damage: 1, refit_mag: 200, auto: 1 },
  , // 12 is the trap kill counter in saved logbooks.
  { name: 'Signal .45', damage: 82, head: 2.25, rate: 5.6, mag: 8, reserve: 64, reload: 1.18, pellets: 1, cone: 0, kick: .039, pierce: 1, range: 43, fall: 12, refit_damage: 2.4, refit_mag: 12, price: 350 },
  { name: 'Switchback', damage: 138, head: 2.6, rate: 3.6, mag: 10, reserve: 70, reload: .28, pellets: 1, cone: 0, kick: .045, pierce: 2, range: 70, fall: 32, refit_damage: 2.45, refit_mag: 12, price: 750, single: 1 },
  { name: 'Twins', damage: 41, head: 1.4, rate: 5, mag: 2, reserve: 44, reload: 1.4, pellets: 12, cone: .103, kick: .089, pierce: 1, range: 15, fall: 4, refit_damage: 2.2, refit_mag: 2, price: 900 },
  { name: 'Lookout', damage: 290, head: 4, rate: 1.45, mag: 5, reserve: 35, reload: 1.85, pellets: 1, cone: 0, kick: .067, pierce: 2, range: 110, fall: 78, refit_damage: 2.35, refit_mag: 7, price: 1350 },
  { name: 'Riveter', damage: 43, head: 1.75, rate: 13, mag: 60, reserve: 180, reload: 2.95, pellets: 1, cone: .016, kick: .012, pierce: 2, range: 65, fall: 21, refit_damage: 2.1, refit_mag: 90, price: 1800, single: 0, auto: 1 },
  { name: 'Red Kite', damage: 95, head: 1.5, rate: 1, mag: 1, reserve: 15, reload: .9, pellets: 1, cone: 0, kick: .05, pierce: 1, range: 39, fall: 20, refit_damage: 2, refit_mag: 1, price: 650 },
  { name: 'Line Gun', damage: 158, head: 1.7, rate: 1.75, mag: 4, reserve: 28, reload: .35, pellets: 1, cone: 0, kick: .057, pierce: 2, range: 42, fall: 24, refit_damage: 2.4, refit_mag: 6, price: 1200, single: 1 },
  { name: 'Picket', damage: 76, head: 2.35, rate: 15, mag: 30, reserve: 180, reload: 1.45, pellets: 1, cone: .006, kick: .0105, pierce: 1, range: 63, fall: 27, refit_damage: 2.25, refit_mag: 42, price: 750 },
  // Modern issue. A rack keeps its physical location and changes its stock
  // at the start of the night. The classic and daily decks stay independent.
  { name: 'Kestrel', role: 'Reflex pistol', rack: 13, damage: 77, head: 2.8, rate: 7, mag: 15, reserve: 90, reload: 1.05, pellets: 1, cone: .003, kick: .026, pierce: 1, range: 46, fall: 15, refit_damage: 2.35, refit_mag: 22, price: 400 },
  { name: 'Vectorline', role: 'Suppressed PDW', rack: 4, damage: 44, head: 2, rate: 16, mag: 32, reserve: 224, reload: 1.33, pellets: 1, cone: .010, kick: .007, pierce: 1, range: 45, fall: 12, refit_damage: 2.25, refit_mag: 48, price: 1100, auto: 1 },
  { name: 'Meridian', role: 'Assault rifle', rack: 20, damage: 73, head: 2.35, rate: 10.5, mag: 30, reserve: 180, reload: 1.41, pellets: 1, cone: .004, kick: .0125, pierce: 1, range: 76, fall: 34, refit_damage: 2.25, refit_mag: 42, price: 950, auto: 1 },
  { name: 'Osprey', role: 'Marksman rifle', rack: 16, damage: 210, head: 3.6, rate: 3.8, mag: 10, reserve: 70, reload: 1.62, pellets: 1, cone: .001, kick: .045, pierce: 3, range: 110, fall: 75, refit_damage: 2.35, refit_mag: 16, price: 1450 },
  { name: 'Bastion', role: 'Belt-fed LMG', rack: 17, damage: 64, head: 1.85, rate: 12, mag: 72, reserve: 216, reload: 2.68, pellets: 1, cone: .014, kick: .015, pierce: 2, range: 77, fall: 28, refit_damage: 2.15, refit_mag: 96, price: 1950, auto: 1 },
  { name: 'Barrage', role: 'Auto shotgun', rack: 3, damage: 34, head: 1.45, rate: 4.25, mag: 8, reserve: 56, reload: 1.68, pellets: 8, cone: .084, kick: .052, pierce: 1, range: 21, fall: 6, refit_damage: 2.25, refit_mag: 12, price: 1450, auto: 1 }
].map((g,id) => ({
  ...none, ...g,
  extra: ({ 2: 4, 3: 3, 4: 16, 13: 4, 14: 5, 16: 3, 17: 30, 19: 2, 20: 15, 21: 7, 22: 16, 23: 15, 24: 5, 25: 36, 26: 4 })[id] ?? 0,
  boost: (id >= 1 && id <= 4 || id >= 13 && id <= 26) ? 1.25 : 1
}))

export const modern = guns.flatMap((g, id) => g.rack ? [id] : [])
export const replacement = Object.fromEntries(modern.map(id => [guns[id].rack, id]))
export const modernNight = world => !!(world?.spare?.[6] >>> 8)
export const scoped = id => id === 16 || id === 24
export const zoomFor = id => id === 24 ? 1.6 : id === 16 ? 1.15 : .28

// These rows also feed the Blood shop, shooting and reload rules.
export const EXTENDED = 1, RAPID = 2, RELOAD = 4, BRAKE = 8, BANDOLIER = 16
export const MATCH = 32, QUICKDRAW = 64, PENETRATOR = 128, STOCK = 256, HOLLOW = 512
export const modRows = [
  [EXTENDED, RELOAD, BANDOLIER, QUICKDRAW, STOCK],
  [RAPID, BRAKE, MATCH, PENETRATOR, HOLLOW]
]
export const modPrices = {
  [EXTENDED]: 500, [RAPID]: 750, [RELOAD]: 500, [BRAKE]: 500, [BANDOLIER]: 450,
  [MATCH]: 650, [QUICKDRAW]: 400, [PENETRATOR]: 900, [STOCK]: 550, [HOLLOW]: 900
}
export const modStation = bit => modRows.findIndex(row => row.includes(bit)) + 1
export function acceptsMod(id, mod) {
  const g = guns[id]
  if (!g?.damage || !g.reserve || !modPrices[mod]) return false
  if (mod === EXTENDED) return g.extra > 0
  if (mod === RAPID) return g.boost > 1
  if (mod === MATCH) return g.cone > 0
  if (mod === PENETRATOR) return g.pellets === 1
  return true
}
// The rules and signs share the order, cost and compatibility of each fitting.
export const modDeck = modRows.flatMap((row, i) => row.map((bit, k) => ({
  bit, station: i + 1, next: row[(k + 1) % row.length], price: modPrices[bit],
  fits: guns.reduce((mask, gun, id) => acceptsMod(id, bit) ? mask | (1 << id) : mask, 0)
})))
export function reserveCapacity({ id, mods }) {
  const n = guns[id]?.reserve ?? 0
  return n + (mods & BANDOLIER ? Math.floor(n / 2) : 0)
}
export function capacity({ id, refit, mods }) {
  const g = guns[id]
  return g ? (refit ? g.refit_mag : g.mag) + (mods & EXTENDED ? g.extra : 0) : 0
}
