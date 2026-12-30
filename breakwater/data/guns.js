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
  // The second rack. What sets each apart is in blood/watch/armoury.blood; the numbers are here.
  { name: 'Port and Starboard', damage: 52, head: 2.2, rate: 5.2, mag: 16, reserve: 112, reload: 2.2, pellets: 1, cone: .014, kick: .030, pierce: 1, range: 45, fall: 14, refit_damage: 2.6, refit_mag: 20, price: 1100 },
  { name: "Purser's Carbine", damage: 78, head: 2.6, rate: 4.4, mag: 10, reserve: 70, reload: .27, pellets: 1, cone: .021, kick: .026, pierce: 1, range: 60, fall: 24, refit_damage: 2.1, refit_mag: 14, price: 500, auto: 1, single: 1 },
  { name: 'Ballast Gun', damage: 54, head: 1.8, rate: 10, mag: 90, reserve: 270, reload: 4.4, pellets: 1, cone: .03, kick: .016, pierce: 2, range: 80, fall: 40, refit_damage: 2.6, refit_mag: 140, price: 2000, auto: 1 },
  { name: 'Long Watch', damage: 460, head: 3.5, rate: .85, mag: 5, reserve: 45, reload: 2.6, pellets: 1, cone: .034, kick: .095, pierce: 5, range: 140, fall: 120, refit_damage: 2.6, refit_mag: 7, price: 1600 },
  { name: 'The Sisters', damage: 27, head: 1.4, rate: 3.2, mag: 2, reserve: 40, reload: 1.35, pellets: 12, cone: .088, kick: .085, pierce: 1, range: 16, fall: 4.5, refit_damage: 2.6, refit_mag: 2, price: 750 },
  { name: 'Distress Pistol', damage: 95, head: 1, rate: 2, mag: 1, reserve: 26, reload: .95, pellets: 1, cone: 0, kick: .045, pierce: 1, range: 60, fall: 60, refit_damage: 2.2, refit_mag: 1, price: 700 },
  { name: 'Limpet Gun', damage: 400, head: 1, rate: 2.4, mag: 3, reserve: 21, reload: .72, pellets: 1, cone: 0, kick: .055, pierce: 1, range: 60, fall: 60, refit_damage: 1.8, refit_mag: 3, price: 1800, single: 1 },
  { name: 'The Shipwright', damage: 64, head: 1.8, rate: 6.2, mag: 24, reserve: 168, reload: 1.7, pellets: 1, cone: .008, kick: .012, pierce: 1, range: 40, fall: 14, refit_damage: 2.6, refit_mag: 36, price: 1400, auto: 1 },
  // 20 and 21 are what the net calls rounds and tins. 22 and 23 hang on a wall and are bought like guns, but are not held like them.
  { name: '', rate: 0 }, { name: '', rate: 0 },
  { name: 'Ice axe', rate: 0, price: 900, melee: 1 },
  { name: 'Blasting sticks', rate: 0, price: 350, belt: 3 }
].map(g => ({ ...none, ...g }))
