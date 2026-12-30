// The place, in metres: +x is east, +z is south. This is the only copy the game
// reads. The rules, the wayfinding, the blockout and the tests all use it.
export const map = {
 cell: 0.5, x: [-36, 36], z: [-24, 34], start: [-8, 5.4, -1.571],
 tide: { ebb: -2.4, half: -1.6, flood: -0.8, surge: -0.4 },
 floors: [
  { id: 'yard', name: 'Signal Yard', box: [-10, 0, 10, 17], h: 0 },
  { id: 'boathouse', name: 'Boathouse', box: [-30, 1, -14, 15], h: -1.2, roof: true },
  { id: 'mess', name: 'Mess', box: [-30, -20, -14, -8], h: 0, roof: true },
  { id: 'generator', name: 'Generator Hall', box: [-8, -21, 8, -7], h: 0, roof: true },
  { id: 'terrace', name: 'Radio Terrace', box: [14, -22, 28, -9], h: 3.2 },
  { id: 'court', name: 'Lighthouse Court', box: [15, -4, 35, 10], h: 1.2 },
  { id: 'cellar', name: 'Ice Cellar', box: [14, 13.5, 30, 22.5], h: -0.9, roof: true },
  { id: 'mole', name: 'The Mole', box: [-34, 27, 34, 33], h: 0.6 },
  { id: 'reef', name: 'The Reef', box: [-32, 18, -10, 23], h: -2.0 },
  { id: 'gallery', name: 'Lamp Gallery', ring: [27, 3, 1.6, 4], h: 18 }
 ],
 ramps: [
  { id: 'netSteps', box: [-14, 5, -10, 8.5], axis: 'x', from: -1.2, to: 0, door: 'D1' },
  { id: 'hallPassage', box: [-1.75, -7, 1.75, 0], axis: 'z', from: 0, to: 0, door: 'D2' },
  { id: 'bunkSteps', box: [-26, -8, -22.5, 1], axis: 'z', from: 0, to: -1.2, door: 'D3' },
  { id: 'pipeRun', box: [-14, -16, -8, -12.5], axis: 'x', from: 0, to: 0, door: 'D4' },
  { id: 'courtSteps', box: [10, 2, 15, 5.5], axis: 'x', from: 0, to: 1.2, door: 'D5' },
  { id: 'cellarRamp', box: [10, 13.5, 14, 17], axis: 'x', from: 0, to: -0.9, door: 'D6' },
  { id: 'aerialStairs', box: [8, -17, 14, -13.5], axis: 'x', from: 0, to: 3.2, door: 'D7' },
  { id: 'terraceSteps', box: [20, -9, 23.5, -4], axis: 'z', from: 3.2, to: 1.2 },
  { id: 'iceStairs', box: [21, 10, 24.5, 13.5], axis: 'z', from: 1.2, to: -0.9 },
  { id: 'moleStairs', box: [23, 22.5, 26.5, 27], axis: 'z', from: -0.9, to: 0.6, door: 'D8' },
  { id: 'seaGate', box: [-2, 17, 2, 27], axis: 'z', from: 0, to: 0.6, door: 'D9' },
  { id: 'slip', box: [-25, 15, -20, 18], axis: 'z', from: -1.2, to: -2.0 },
  { id: 'wreckRamp', box: [-20, 23, -16, 27], axis: 'z', from: -2.0, to: 0.6 }
 ],
 blocks: [
  { id: 'mast', box: [-2, 6.5, 2, 10.5], h: 1.1, note: 'signal mast plinth' },
  { id: 'boatWinch', box: [-7.5, 11.5, -4.5, 13.5], h: 1.2 },
  { id: 'stores', box: [4.5, 10.5, 6.5, 13.5], h: 2.4 },
  { id: 'seaplaneWing', box: [-7, 2.8, -4, 4.3], h: 1.0 },
  { id: 'cradleBoat', box: [-24, 4.8, -20, 11.2], h: 2.6, note: 'lifeboat on its cradle' },
  { id: 'longTable', box: [-26, -15.5, -18, -12.5], h: 0.9 },
  { id: 'stove', box: [-30, -20, -27.5, -17.5], h: 2.2 },
  { id: 'turbineWest', box: [-5, -17.5, -2, -10.5], h: 2.6 },
  { id: 'turbineEast', box: [2, -17.5, 5, -10.5], h: 2.6 },
  { id: 'wirelessHut', box: [18, -18.5, 23.5, -13.5], h: 3.4, note: 'its one door opens for the quest' },
  { id: 'tower', disc: [27, 3, 4], h: 17 },
  { id: 'oilTank', box: [16.5, 6.5, 19, 9], h: 2.0 },
  { id: 'iceStacks', box: [18, 17, 26, 19.5], h: 2.4 },
  { id: 'crane', box: [-3, 29, 0, 31], h: 9 },
  { id: 'moleHutWest', box: [-25, 29, -21, 31], h: 2.4 },
  { id: 'moleHutEast', box: [12, 29, 16, 31], h: 2.4 },
  { id: 'wreckBow', box: [-27, 19.9, -21, 20.9], h: 5, note: 'the Merrow: ribs over a keel' }
 ],
 doors: { D1: 750, D2: 750, D3: 1000, D4: 1000, D5: 750, D6: 1000, D7: 1250, D8: 1250, D9: 1500 },
 links: [
  { id: 'lift', kind: 'lift', from: [22, 0.5], to: [27, 0.2], power: true },
  { id: 'ledgeTerrace', kind: 'drop', from: [16, -9.3], to: [16, -3.5] },
  { id: 'ledgeYard', kind: 'drop', from: [15.4, 8], to: [9.5, 8] }
 ],
 spawns: [
  { id: 'yardWall', kind: 'climb', at: [-6, 16.4] }, { id: 'yardWall2', kind: 'climb', at: [6, 16.4] },
  { id: 'yardDrain', kind: 'hatch', at: [-9, 1.2] }, { id: 'yardRocks', kind: 'climb', at: [9.2, 9.5] }, { id: 'yardStore', kind: 'shutter', at: [-9.3, 14.8] },
  { id: 'slipGate', kind: 'water', at: [-28.5, 14.2] }, { id: 'boatWindow', kind: 'shutter', at: [-29.2, 8] }, { id: 'boatRafters', kind: 'drop', at: [-15.5, 2] },
  { id: 'messWindow', kind: 'shutter', at: [-29.2, -12] }, { id: 'messWindow2', kind: 'shutter', at: [-19, -19.2] }, { id: 'messHatch', kind: 'hatch', at: [-16, -9.5] },
  { id: 'hallWindow', kind: 'shutter', at: [-7.2, -19.5] }, { id: 'hallWindow2', kind: 'shutter', at: [7.2, -8.5] }, { id: 'hallDuct', kind: 'drop', at: [0, -8.4] },
  { id: 'terraceCliff', kind: 'climb', at: [27.2, -12] }, { id: 'terraceCliff2', kind: 'climb', at: [16, -21.2] },
  { id: 'courtSea', kind: 'climb', at: [34.2, 1] }, { id: 'courtSea2', kind: 'climb', at: [31, -3.2] }, { id: 'courtRocks', kind: 'climb', at: [16, 0.5] },
  { id: 'cellarChute', kind: 'drop', at: [15, 21.5] }, { id: 'cellarSluice', kind: 'water', at: [29.2, 18] },
  { id: 'moleSouth', kind: 'climb', at: [-12, 32.2] }, { id: 'moleSouth2', kind: 'climb', at: [8, 32.2] }, { id: 'moleEast', kind: 'climb', at: [32, 29] }, { id: 'moleWest', kind: 'climb', at: [-32, 31] },
  { id: 'reefWest', kind: 'water', at: [-31, 20.5] }, { id: 'reefEast', kind: 'water', at: [-11, 21] }
 ],
 places: [
  { id: 'power', at: [0, -20.2] }, { id: 'tideBoard', at: [4, 0.8] }, { id: 'tank', at: [28.5, 21.6] }, { id: 'hutDoor', at: [20.75, -13] }, { id: 'boat', at: [-33, 28.5] },
  { id: 'gun rifle', at: [-9.2, 12] }, { id: 'gun slam', at: [-23, -19.2] }, { id: 'gun stitcher', at: [17, -3.2] },
  { id: 'bench capstan', at: [-15, 13.5] }, { id: 'bench stormjar', at: [7.2, -19.5] }, { id: 'bench lamplighter', at: [27, -20.5] }, { id: 'bench lodestone', at: [34, -3.2] }, { id: 'bench fathom', at: [29, 14.4] }, { id: 'bench foghorn', at: [14, 28.2] },
  { id: 'ink pig', at: [9.2, 16.7] }, { id: 'ink swallow', at: [-29, 2] }, { id: 'ink shark', at: [-15, -19] }, { id: 'ink rope', at: [-7, -8] }, { id: 'ink star', at: [15, -10] }, { id: 'ink anchor', at: [34, 9] }, { id: 'ink holdfast', at: [15, 18.5] },
  { id: 'shop line', at: [-29, 13] }, { id: 'shop tins', at: [3, 15.8] },
  { id: 'haul west', at: [-28, 32] }, { id: 'haul boat', at: [-16, 14.2] }, { id: 'haul east', at: [30, 32] },
  { id: 'trap glass', at: [3.2, 8.5] }, { id: 'trap stator', at: [0, -9.5] }, { id: 'trap cradle', at: [-18.2, 4.4] }, { id: 'trap ice', at: [17, 21.4] }, { id: 'trap crane', at: [1, 30] }, { id: 'trap wave', at: [6, 28] },
  { id: 'gun signal', at: [-6.1, .8] }, { id: 'gun switchback', at: [-19, 1.8] }, { id: 'gun twins', at: [-26.3, -19.2] },
  { id: 'gun lookout', at: [21, -21.2] }, { id: 'gun riveter', at: [34.2, 5.5] }, { id: 'gun kite', at: [6.2, .8] },
  { id: 'gun line', at: [21, 21.7] }, { id: 'gun picket', at: [-3.03, .8] },
  { id: 'mod extended', mod: 1, at: [9.2, 8.64] }, { id: 'mod rapid', mod: 2, at: [9.2, 10.36] }
 ],
 rings: [[-9, 4, 5], [9, 1, 5], [0, 26, 5], [-30, 12, 4], [-16, 7, 4], [-22, -14, 4], [0, -14, 5], [17, -9.5, 7], [27, -10, 7], [19, 9, 5], [34, 5, 6], [22, 21, 3], [-1.5, 28.5, 7], [-22, 30, 5], [14, 30, 5], [-22, 18.5, 4], [-10.5, 22, 3]]
}

// How high the walls stand round each floor. Low ones are rails and kerbs with
// the sea behind them: a shot and a view pass over, and so can a thrown body.
const walls = { yard: 3.6, boathouse: 5, mess: 3.4, generator: 5.5, terrace: 1.1, court: 1.1, cellar: 3, mole: 1.1, reef: 1.6, netSteps: 3.6, hallPassage: 3.2, bunkSteps: 3.4, pipeRun: 3.4, courtSteps: 2.2, cellarRamp: 3.2, aerialStairs: 4.2, terraceSteps: 1.1, iceStairs: 2.4, moleStairs: 3.2, seaGate: 2.6, slip: 1.6, wreckRamp: 1.6, gallery: 1.1 }
const roofs = { boathouse: 5, mess: 3.4, generator: 5.5, cellar: 3, hallPassage: 3.2, bunkSteps: 3.4, pipeRun: 3.4, cellarRamp: 3.2, moleStairs: 3.2, netSteps: 3.6 }
export const zones = map.floors.map(f => f.id)
export const doors = Object.entries(map.doors).map(([id, price], i) => ({ id, price, bit: i, ramp: map.ramps.find(r => r.door === id) }))
export const kinds = { climb: 1, hatch: 2, shutter: 3, drop: 4, water: 5 }
const places = { power: 10, tideBoard: 11, tank: 12, hutDoor: 13, boat: 14 }, benches = ['capstan', 'lodestone', 'lamplighter', 'stormjar', 'foghorn', 'fathom'], guns = { rifle: 2, slam: 3, stitcher: 4, signal: 13, switchback: 14, twins: 15, lookout: 16, riveter: 17, kite: 18, line: 19, picket: 20 }
const inks = ['pig', 'holdfast', 'swallow', 'shark', 'anchor', 'star', 'rope'], traps = ['glass', 'stator', 'cradle', 'ice', 'crane', 'wave'], hauls = ['west', 'boat', 'east']

// Every floor and ramp as the rules see it: { id, box, h0, h1, axis, door, zone, roof }.
// axis 0 is flat, 1 slopes along x, 2 along z. door is 1 to 9, or 0 for none.
export const floors = [...map.floors.map((f, i) => f.box
  ? { id: f.id, box: f.box, h0: f.h, h1: f.h, axis: 0, door: 0, zone: i, roof: roofs[f.id] ?? 0, wall: walls[f.id], hole: 0, reach: 0 }
  : { id: f.id, box: [f.ring[0] - f.ring[3], f.ring[1] - f.ring[3], f.ring[0] + f.ring[3], f.ring[1] + f.ring[3]], h0: f.h, h1: f.h, axis: 0, door: 0, zone: i, roof: 0, wall: walls[f.id], hole: f.ring[2], reach: f.ring[3] }),
...map.ramps.map((r, i) => ({ id: r.id, box: r.box, h0: r.from, h1: r.to, axis: r.axis === 'x' ? 1 : 2, door: r.door ? doors.find(d => d.id === r.door).bit + 1 : 0, zone: map.floors.length + i, roof: roofs[r.id] ?? 0, wall: walls[r.id], hole: 0, reach: 0 }))]

export function heightAt(x, z) {
  for (const f of floors) { const b = f.box; if (f.reach || x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue
    return f.axis ? f.h0 + (f.h1 - f.h0) * (f.axis === 1 ? (x - b[0]) / (b[2] - b[0]) : (z - b[1]) / (b[3] - b[1])) : f.h0 }
  return NaN
}
export const floorAt = (x, z) => floors.findIndex(f => !f.reach && x >= f.box[0] && x <= f.box[2] && z >= f.box[1] && z <= f.box[3])

// The walls are whatever is left of each floor's edges once the openings to its
// neighbours are taken out. Where the neighbour is a passage with a door, the
// opening gets a wall too, solid only while that door is shut.
export const wallsOf = (list = floors) => {
  const out = []
  list.forEach((f, i) => { if (f.reach) return
    const [x0, z0, x1, z1] = f.box, sides = [[x0, z0, x0, z1, 1, 0], [x1, z0, x1, z1, -1, 0], [x0, z0, x1, z0, 0, 1], [x0, z1, x1, z1, 0, -1]]
    for (const [ax, az, bx, bz, nx, nz] of sides) {
      const along = nx ? 1 : 0, lo = nx ? az : ax, hi = nx ? bz : bx, at = nx ? ax : az, gaps = []
      for (const g of list) { if (g === f || g.reach) continue; const b = g.box, face = nx ? (nx > 0 ? b[2] : b[0]) : (nz > 0 ? b[3] : b[1]); if (Math.abs(face - at) > .01) continue
        const s = Math.max(lo, b[along]), e = Math.min(hi, b[along + 2]); if (e - s > .5) gaps.push({ s, e, door: f.door || g.door }) }
      gaps.sort((a, b) => a.s - b.s); let from = lo
      const add = (s, e, door) => { if (e - s < .01) return; const p = nx ? [at, s, at, e] : [s, at, e, at], h = [heightAt(...inside(p[0], p[1])), heightAt(...inside(p[2], p[3]))].filter(v => !Number.isNaN(v)), base = Math.min(...h, f.h0, f.h1), high = Math.max(...h)
        out.push({ box: p, base: Math.min(...h), top: door ? base + 3 : Math.max(high, Math.min(...h)) + f.wall, door, floor: i, nx, nz }) }
      const inside = (x, z) => [Math.min(x1 - .01, Math.max(x0 + .01, x)), Math.min(z1 - .01, Math.max(z0 + .01, z))]
      for (const g of gaps) { add(from, g.s, 0); if (g.door) add(g.s, g.e, g.door); from = Math.max(from, g.e) } add(from, hi, 0)
    } })
  return out
}
export const edges = wallsOf()
export const blocks = map.blocks.map(b => { const box = b.box ?? [b.disc[0] - b.disc[2], b.disc[1] - b.disc[2], b.disc[0] + b.disc[2], b.disc[1] + b.disc[2]], base = heightAt((box[0] + box[2]) / 2, (box[1] + box[3]) / 2); return { id: b.id, box, base, top: base + b.h, round: b.disc ? 1 : 0 } })

// Ways in first, in the order of map.spawns, so a spot's number is its place in that list.
export const spots = [...map.spawns.map((s, i) => ({ name: s.id, kind: kinds[s.kind], id: i, at: s.at, price: 0 })),
...map.places.filter(p => !p.mod).map(p => { const [what, which] = p.id.split(' '); const [kind, id] = places[p.id] ? [places[p.id], 0] : what === 'gun' ? [20, guns[which]] : what === 'bench' ? [21, benches.indexOf(which) + 5] : what === 'ink' ? [22, inks.indexOf(which) + 1] : which === 'line' ? [23, 1] : which === 'tins' ? [24, 2] : what === 'haul' ? [25, hauls.indexOf(which)] : [26, traps.indexOf(which)]; return { name: p.id, kind, id, at: p.at, price: 0 } }),
// Keep rescue-line indices stable. The ring price is the height above the floor in cm.
...map.rings.map((r, i) => ({ name: 'ring' + i, kind: 27, id: i, at: [r[0], r[1]], price: Math.round(r[2] * 100) })),
...map.places.filter(p => p.mod).map(p => ({ name: p.id, kind: 28, id: p.mod, at: p.at, price: 0 }))]
for (const s of spots) s.zone = floors[floorAt(...s.at)].zone
export const shutters = spots.filter(s => s.kind === 3)
