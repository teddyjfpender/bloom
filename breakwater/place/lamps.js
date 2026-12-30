// Every lamp of the station: where its glass is, how far it reaches, its colour
// and when it burns. The tracer follows each one through the rooms, so run
// tools/light.mjs after moving any. `fire` burns always, `cell` runs on its own
// battery (dim, and out in a Blackout), the rest need the generator.
import { heightAt } from '../data/map.js'
const amber = [1, .70, .39], gas = [1, .77, .48], green = [.32, .95, .62], cold = [.55, .85, 1], fire = [1, .42, .12]
const L = (id, x, up, z, { r = 13, hue = amber, power = 9, on = 'power', fitting = 'pendant', yaw = 0 } = {}) => ({ id, x, y: heightAt(x, z) + up, z, r, hue, power, on, fitting, yaw })
export const lamps = [
  L('yardStore', -9.6, 2.75, 10.6, { fitting: 'wall', yaw: Math.PI / 2, on: 'cell', power: 7 }), L('yardHall', 2.5, 2.8, .4, { fitting: 'wall', on: 'cell', power: 8 }), L('yardCourt', 9.6, 2.7, 1.2, { fitting: 'wall', yaw: -Math.PI / 2, power: 9 }), L('yardGate', -2.9, 2.75, 16.6, { fitting: 'wall', yaw: Math.PI, power: 9 }), L('yardCellar', 9.6, 2.7, 12.7, { fitting: 'wall', yaw: -Math.PI / 2, power: 8 }),
  L('boatNorth', -21.8, 4.2, 3.2, { r: 15, power: 15, on: 'cell' }), L('boatSouth', -17, 4.2, 12, { r: 15, power: 14 }),
  L('messTable', -22, 2.35, -14, { r: 12, hue: gas, power: 9, on: 'fire' }), L('messStove', -27.0, .75, -18.6, { r: 9, hue: fire, power: 6, on: 'fire', fitting: 'none' }), L('messBunks', -17, 2.7, -10, { r: 11, power: 7 }),
  L('hallWest', -4.6, 4.6, -9, { r: 15, power: 16 }), L('hallEast', 4.6, 4.6, -16, { r: 15, power: 16 }), L('hallBoard', 0, 2.7, -20.5, { r: 11, fitting: 'wall', on: 'cell', power: 8 }),
  L('hutPorch', 20.75, 2.6, -13.2, { r: 11, hue: gas, power: 7, on: 'fire', fitting: 'wall' }), L('terrace', 26.6, 2.9, -10.4, { r: 14, fitting: 'post', power: 11 }),
  L('towerDoor', 22.6, 2.75, 3, { r: 12, fitting: 'wall', yaw: -Math.PI / 2, on: 'cell', power: 7 }), L('courtSea', 33.6, 2.9, 8.6, { r: 15, fitting: 'post', power: 12 }),
  L('cellarWest', 16.4, 2.5, 15.6, { r: 12, hue: cold, power: 7, on: 'cell' }), L('cellarEast', 27.6, 2.5, 20.4, { r: 12, hue: [.80, .92, 1], power: 8 }),
  L('moleWest', -28.6, 2.9, 27.5, { r: 15, fitting: 'post', power: 12 }), L('moleGate', 3.4, 2.9, 27.5, { r: 15, fitting: 'post', power: 12, on: 'cell' }), L('moleEast', 30.6, 2.9, 27.5, { r: 16, hue: green, fitting: 'post', power: 12 }),
  L('netSteps', -12, 2.6, 5.35, { r: 8, fitting: 'wall', power: 5 }), L('hallPassage', -1.4, 2.6, -3.5, { r: 8, fitting: 'wall', yaw: Math.PI / 2, power: 5 }), L('bunkSteps', -22.9, 2.6, -3.5, { r: 9, fitting: 'wall', yaw: -Math.PI / 2, power: 5 }), L('pipeRun', -11, 2.6, -12.9, { r: 8, fitting: 'wall', yaw: Math.PI, power: 5 }), L('cellarRamp', 12, 2.3, 13.9, { r: 8, fitting: 'wall', power: 5 }), L('aerialStairs', 11, 2.7, -13.9, { r: 9, fitting: 'wall', yaw: Math.PI, power: 5 }), L('moleStairs', 23.4, 2.4, 24.8, { r: 8, fitting: 'wall', yaw: Math.PI / 2, power: 5 }),
  L('lighthouse', 27, 20.2, 3, { r: 40, hue: [1, .86, .62], power: 0, on: 'quest', fitting: 'none' })
]
export const lampAt = Object.fromEntries(lamps.map((l, i) => [l.id, i]))
// The harbour lamp on its mast turns once in 12 s. Its pool lies this far out.
export const harbour = { x: 0, y: 11.05, z: 8.5, out: 17, angle: .27 }
// Where the light of the sky comes from: the last of the sun, then the moon behind the cloud.
export const sunWay = [-.86, .205, .467], moonWay = [-.42, .72, .55]
