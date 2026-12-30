// What of each sculpted piece stops a body, in the piece's own metres and seen
// from above: [x0, z0, x1, z1, top, kind]. kind: 'box' if not said, 'disc', or
// 'pill', a box whose two short ends are round.
// These are read off the castings; tools/stuck.mjs holds them against what is
// really drawn, so a piece that is resculpted or added and forgotten here fails
// tests/stuck.test.js. After a change here or in kit.js:
//   node breakwater/tools/solids.mjs
// Up to .4 m a boot steps on to it, up to 1.32 m hands and the dead climb it, and
// anything higher is a wall to everybody. So nothing a person could be safe on
// top of may be given as low.
const disc = (r, top, x = 0, z = 0) => [x - r, z - r, x + r, z + r, top, 'disc']
export const shapes = {
  // A pier is shallow and as wide as a door: a wide round swell, so that running along the wall slides over it.
  pier: [[-.52, -.30, .52, .22, 3.2, 'pill']],
  bollard: [disc(.22, .50)], tower: [disc(4.12, 17), [-4.45, -.80, -3.9, .80, .38]], plinth: [[-2, -2, 2, 2, .62], [-1.74, -1.80, 1.74, 1.80, 1.10], [-.62, -.62, .62, .62, 1.32]], mast: [[-.48, -.48, .48, .56, 9]],
  crane: [[-1.42, -.94, 1.42, .94, 4.1]], hut: [[-2.76, -2.50, 2.76, 2.53, 3.4], [-.80, 2.5, .80, 2.85, .14]], moleHut: [[-1.98, -1, 1.98, 1.06, 2.4]], chimney: [[-.46, -.46, .46, .46, 7.9]],
  // The lifeboat narrows to both ends. 1 is the boat, which can run off down the slip; 2 what it stands in.
  boat: ({ size: [part] }) => part < 2 ? [[-.98, -2.05, .98, 2.05, 2.6, 'pill'], [-.68, -2.75, .68, 2.75, 2.6, 'pill'], [-.34, -3.22, .34, 3.22, 2.6, 'pill']] : [[-1.72, -1.66, 1.72, -1.44, 1.8], [-1.72, 1.44, 1.72, 1.66, 1.8], [-1.42, -2.95, -1.18, 2.95, .24], [1.18, -2.95, 1.42, 2.95, .24]],
  winch: [[-1.12, -.74, 1.45, .74, 1.2], [-1.48, .50, 1.48, .74, 1.2]], stores: [[-1.03, -1.52, 1.03, 1.52, 2.2]], wing: [[-1.88, -.72, 1.74, .72, 1.1]],
  table: [[-3.85, -.72, 3.85, .72, .90], [-3.6, -1.38, 3.6, -1.02, .5], [-3.6, 1.02, 3.6, 1.38, .5]], stove: [[-1.25, -1.25, 1.22, .62, 2.2], [-1.25, .62, 1.22, 1.15, .24]],
  turbine: [[-1.42, -3.42, 1.42, 3.42, .34], [-1.52, -2.75, 1.52, 2.76, 2.5], [-.8, 2.7, .8, 3.07, 2.3]], tank: [[-1.25, -1.25, 1.25, 1.25, .37], disc(1.15, 2)], ice: [[-1.02, -1.28, 1.02, 1.28, 2.1]],
  wreck: [[-3.42, -.84, .3, .84, 5], [.3, -.74, 1.6, .74, 5], [1.6, -.55, 2.7, .55, 5], [2.7, -.28, 3.52, .28, 5]],
  switches: [[-1.6, 0, 1.6, .42, 2.4]], bath: [[-.81, 0, .81, .67, 1.7]], bench: [[-.90, 0, .90, .57, .92]], shelf: ({ size: [kind] }) => kind === 2 ? [] : [[-.66, 0, .66, kind ? .43 : .34, 1.9]],
  lever: [disc(.17, 1.6, 0, .12)], bunk: [[-1.01, 0, 1.01, .90, 1.75]], cask: ({ size: [kind] }) => [kind > 1 ? [-.44, -.33, .44, .33, .59] : disc(kind ? .31 : .35, .91)],
  bags: [[-1.04, -.20, 1.04, .20, .66, 'pill']], coil: [disc(.35, .29)], anchor: [[-.64, -.13, .64, .13, 1.75, 'pill']], pole: ({ size: [tall] }) => [disc(.16, tall)], props: ({ size: [wide, tall] }) => [disc(.13, tall, .05 - wide / 2), disc(.13, tall, wide / 2 - .05)],
  fitting: ({ size: [kind] }) => kind === 2 ? [disc(.10, 2.9)] : []
}
// Walls are data/map.js's own; these lie flat on one, hang over head height, or give.
export const thin = ['concrete', 'timber', 'plaster', 'hall', 'cellar', 'parapet', 'window', 'roof', 'truss', 'ceiling', 'vault', 'crag', 'boulders', 'gallery', 'lens', 'door', 'board', 'lamphead', 'jib', 'hook', 'wheel', 'rack', 'tideboard', 'steps', 'net', 'ringbuoy', 'pipes', 'coats']
