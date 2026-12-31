// One plan feeds the Blood crowd, hunting grid, camera, landscape and chart.
// +Z is south. The first five circular colliders are the objective structures.
export const fieldRules = Object.freeze({
  approach: 15, pad: 2.6, cache: 2.2, extraction: 5, required: 3, hold: 9, bounty: 8
})
// The socket sits under the keel. Both simulation and view sample the
// same flight path. A shell remembers the position at its own launch.
export function gunshipAt(t) {
  const a = t * .135 - .54
  const x = 57 * Math.sin(a), z = -44 * Math.cos(a)
  return {
    x, z, y: 17.8 + .42 * Math.sin(.66 * t) + 1.34 * Math.cos(2 * a),
    yaw: Math.atan2(-44 * Math.sin(a), 57 * Math.cos(a)),
    bank: .075 + .027 * Math.cos(2 * a), pitch: .024 * Math.cos(t * .49)
  }
}
// Black Keel flies low beneath the relief tender. Its broadside tracks
// the lift, then the crippled craft banks away trailing smoke.
export function keelAt(battle, now) {
  const t = now - battle.start, dive = Math.max(0, now - (battle.hitAt ?? Infinity))
  const yaw = battle.bearing - .23 - t * .079
  const r = 43 + dive * 4.6 + 4 * Math.max(0, dive - 1.5) ** 2
  return {
    x: battle.x - Math.sin(yaw) * r, z: battle.z - Math.cos(yaw) * r,
    y: 8.15 + .38 * Math.sin(t * 1.5) - Math.min(2.65, dive * dive * .47), yaw,
    bank: .08 + Math.min(.82, dive * .51), pitch: -.028 - Math.min(.32, dive * .16)
  }
}
export const fleetRounds = {
  shoals: 'Fleet hits restore a dash.',
  caldera: 'Salvos set the ground on fire.',
  pines: 'Salvos freeze nearby foes.'
}
const captains = {
  shoals: { name: 'The Drowned Bell', kind: 'bearer', hp: 72, size: 1.26, escort: ['wick', 'wick'] },
  pines: { name: 'Rimefang', kind: 'vastling', hp: 55, size: 1.54, escort: ['vastling', 'vastling'] },
  caldera: { name: 'The Iron Widow', kind: 'warder', hp: 64, size: 1.35, escort: ['cantor', 'cantor'] }
}
// Shallows, hot slag and ice share the same elliptical footprints in the
// renderer and rules. The objective pads and extraction stay on solid ground.
const pools = {
  shoals: [[-22,30,12,6,.15],[26,36,15,5,-.5],[39,-13,9,11,.26],[-52,-16,11,6,-.2],[-19,-63,13,8,.6],[4,4,8,5,.4],[61,60,17,16,.8],[-61,68,20,13,.16]],
  caldera: [[-31,14,6,3,.2],[20,33,7,3,-.35],[-43,-16,7,3,.36],[34,-5,6,3,-.7],[5,-27,6,3,.15],[-5,3,3,4,.3],[42,-64,10,5,-.3],[-47,60,8,5,0]],
  pines: [[-35,34,14,8,-.2],[52,4,13,7,.55],[-55,-24,9,13,.1],[4,-50,9,11,.4],[24,-23,12,7,.63],[8,27,8,5,-.5],[56,55,17,12,-.45],[-15,-11,7,9,-.35]]
}
function region(id, name, sites, caches, [x, z], walls, stones) {
  const locations = sites.map(([kind, name, x, z]) => ({
    id: kind, kind, name, x, z,
    ...(kind === 'relay' ? { pads: [-5, 5].map(dx => ({ x: x + dx, z })) } : {})
  }))
  return {
    field: true, id, name, captain: captains[id], start: [0, 68], hall: [86, -86, 86],
    sites: locations, caches: caches.map(([x, z], i) => ({ id: 'cache-' + i, x, z })), exit: { x, z },
    pools: pools[id], walls, stones: [...locations.map(p => [p.x, p.z - 4]), ...stones]
  }
}

export const fronts = {
  // A long embarkation quay cuts across the direct north road. Cut inland
  // through the harbour mouth or take the broad basin down either flank.
  shoals: region('shoals', 'Salt Reach', [
    ['relay', 'Shipbreaker Pier', 0, 50],
    ['hunt', 'Old Customs', -49, 18],
    ['convoy', 'The Lifeboats', 46, 11],
    ['choir', 'Drowned Chapel', -38, -43],
    ['forge', 'Anchor Foundry', 38, -52]
  ], [[-26, 34], [26, 37], [-50, -15], [54, -26]], [0, -32], [
    [-32, 57, 12, 2, -.24], [36, 55, 15, 2.5, .53], [-11, 26, 8, 2, .12],
    [18, 18, 8, 3, -.63], [-23, 7, 3, 9, .12], [67, 33, 4, 12, .26],
    [-65, -6, 7, 2, -.25], [-32, -16, 11, 3, -.22], [24, -15, 10, 2.5, .27],
    [5, -4, 5, 2.5, .1], [65, -10, 2, 12, 0], [20, -38, 2.5, 8, -.08],
    [-15, -51, 3, 10, -.18], [-60, -48, 3, 12, -.31], [53, -67, 10, 2, .24],
    [-4, -71, 18, 3, .1]
  ], [
    [-12, 66], [16, 70], [-14, 41], [19, 46], [-42, 39], [-60, 53], [57, 41],
    [31, 24], [7, 31], [-34, 19], [-63, 26], [67, 9], [-47, -2], [-16, -7],
    [-9, 4], [42, -6], [49, -11], [37, -23], [-21, -24], [-10, -35], [7, -48],
    [-54, -32], [59, -45], [-31, -63], [-46, -69], [26, -69], [64, -56]
  ]),
  // Two furnace courts and a narrow central crucible. The lift is on the
  // west lip, so clearing the more dangerous vault last costs a longer run.
  caldera: region('caldera', 'Ember Vale', [
    ['hunt', 'Slag Steps', 0, 49],
    ['forge', 'Red Bastion', 50, 21],
    ['relay', 'Chain Tower', -48, 30],
    ['choir', 'Cinder Vault', 21, -41],
    ['convoy', 'Bellows Road', -43, -42]
  ], [[-24, 4], [24, 35], [54, -20], [-6, -57]], [-61, -7], [
    [-25, 51, 3, 14, -.42], [27, 55, 4, 10, .55], [8, 23, 9, 3, .42],
    [-18, 24, 3, 9, .5], [27, 10, 3.5, 10, -.55], [54, 0, 12, 3, 0],
    [-48, 7, 10, 2, -.11], [-69, 39, 3, 13, .2], [-9, -8, 9, 3, .66],
    [8, -8, 7, 3, -.65], [-32, -15, 3, 10, -.21], [-66, -33, 11, 3, .4],
    [-16, -43, 4, 11, .17], [46, -45, 4, 14, .31], [12, -67, 12, 3, -.25],
    [72, 27, 3, 11, -.19]
  ], [
    [-16, 70], [18, 69], [33, 37], [-36, 54], [58, 42], [-60, 57], [16, 40],
    [-14, 35], [-38, 16], [0, 8], [-11, 9], [18, 1], [-45, -10], [34, -11],
    [-19, -23], [-54, -24], [-7, -27], [13, -21], [42, -25], [68, -21],
    [2, -42], [-63, -52], [-38, -61], [-54, -67], [32, -60], [60, -54], [-27, -70]
  ]),
  // A pass on the east and a westward deer trail split around the high wood.
  pines: region('pines', 'Crownwood', [
    ['convoy', 'Sleigh Track', 0, 50],
    ['choir', 'Hollow Crown', -45, 5],
    ['relay', 'Watchfire', 43, 27],
    ['forge', 'Winter Keep', -30, -50],
    ['hunt', 'Wolf Run', 46, -40]
  ], [[-37, 37], [59, 2], [-58, -30], [5, -50]], [4, -7], [
    [-23, 44, 2.5, 13, .44], [29, 52, 3, 11, -.46], [-58, 41, 12, 4, .28],
    [-9, 21, 9, 3, -.65], [17, 19, 3, 7, .28], [66, 35, 4, 10, -.19],
    [-21, 0, 3, 9, -.22], [-68, -6, 4, 9, .39], [33, 1, 9, 3, -.3],
    [-39, -23, 10, 3, .14], [-8, -31, 3, 12, .42], [34, -17, 9, 3, .17],
    [22, -49, 3, 12, -.12], [-55, -53, 3, 12, .34], [67, -35, 4, 12, -.19],
    [0, -71, 14, 3, .23]
  ], [
    [-18, 65], [20, 61], [-40, 56], [56, 60], [-53, 28], [27, 37], [15, 31],
    [-29, 24], [3, 15], [-59, 16], [53, 10], [19, 1], [-33, -8], [49, -15],
    [-13, -11], [7, -24], [-64, -18], [15, -33], [63, -14], [-50, -39],
    [33, -54], [-11, -53], [61, -53], [-41, -68], [-24, -70], [28, -68], [52, -66]
  ])
}
export const frontOf = id => Object.hasOwn(fronts, id) ? fronts[id] : null

export const siteIntel = {
  relay: { tactic: 'Light both seals. Dash through to ignite them instantly.', prize: 'Dash', benefit: 'Two extra fleet strikes' },
  hunt: { tactic: 'Slay the marked pack mother.', prize: 'Blade', benefit: 'Disperse hunting packs' },
  choir: { tactic: 'Hunt both singers. Lure their curses into the crowd.', prize: 'Gun', benefit: 'Silence enemy curses' },
  convoy: { tactic: 'Break the two guards, then reach the convoy.', prize: 'Gravebind', benefit: 'Field medics and a reroll' },
  forge: { tactic: 'Stagger the keeper, then strike up close to execute.', prize: 'Sunblade', benefit: 'Stop armoured patrols' }
}
