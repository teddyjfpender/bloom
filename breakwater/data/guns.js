// The weapons' numbers. id is the place in the list. damage is for one pellet,
// rate in shots a second, cone in radians either side, kick in radians a shot,
// reload in seconds: for the whole gun, or for one round where `single` is set.
const none = { damage: 0, head: 1, rate: 1, mag: 0, reserve: 0, reload: 0, pellets: 0, cone: 0, kick: 0, pierce: 0, range: 0, fall: 0, fuel: 0, refit_damage: 1, refit_mag: 0, price: 0, auto: 0, single: 0 }
export const guns = [
  { name: '' },
  { name: "Keeper's Revolver", damage: 55, head: 2.5, rate: 4, mag: 6, reserve: 48, reload: .24, pellets: 1, cone: 0, kick: .034, pierce: 1, range: 70, fall: 30, refit_damage: 2.6, refit_mag: 6, single: 1 },
  { name: 'Boat Rifle', damage: 230, head: 3, rate: 1.05, mag: 8, reserve: 48, reload: 2.1, pellets: 1, cone: 0, kick: .062, pierce: 3, range: 90, fall: 60, refit_damage: 2.6, refit_mag: 10, price: 600 },
  { name: 'Slam Gun', damage: 32, head: 1.5, rate: 1.5, mag: 6, reserve: 36, reload: .42, pellets: 9, cone: .062, kick: .075, pierce: 1, range: 24, fall: 7, refit_damage: 2.6, refit_mag: 8, price: 1000, auto: 1, single: 1 },
  { name: 'Stitcher', damage: 36, head: 2, rate: 11, mag: 32, reserve: 192, reload: 1.9, pellets: 1, cone: .011, kick: .0095, pierce: 1, range: 50, fall: 16, refit_damage: 2.6, refit_mag: 48, price: 1250, auto: 1 }
].map(g => ({ ...none, ...g }))
