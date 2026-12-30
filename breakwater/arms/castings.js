// What the forge makes for hands and weapons, by form number (blood/forge/arms.blood).
// `voxel` is the finest thing each can show, in metres. Everything held close to
// the eye is cut at a millimetre or so.
const layers = { plate: 0, trim: 1, under: 2, steel: 3, bone: 4, ember: 5, edge: 6, glass: 7 }
const row = (pack, form, voxel, ...names) => names.map(n => ({ pack, form, layer: layers[n], voxel }))
// Most of the arms can be cut a little coarser than their table says and not show it.
const fine = new Set([302, 324, 325, 348, 349, 306, 335, 307, 312, 317])
const list = [
  // The keeper: hand, forearm, sleeve, strap, body.
  ...row('hands', 350, .00074, 'under', 'edge'), ...row('hands', 351, .00235, 'under'), ...row('hands', 352, .0026, 'under'), ...row('hands', 353, .0009, 'under', 'trim', 'glass', 'edge'),
  ...row('hands', 354, .0085, 'plate'), ...row('hands', 354, .0062, 'steel'), ...row('hands', 354, .010, 'under', 'bone', 'edge'), ...row('hands', 354, .006, 'trim'),
  // The gaff, the revolver and its rounds: everything the first minute needs.
  ...row('hands', 344, .0034, 'bone', 'under'), ...row('hands', 344, .0026, 'steel', 'edge'),
  ...row('hands', 300, .00098, 'steel', 'bone', 'trim', 'edge'), ...row('hands', 301, .00092, 'steel', 'trim', 'edge', 'plate'), ...row('hands', 302, .0007, 'steel', 'edge'), ...row('hands', 303, .0006, 'edge'), ...row('hands', 347, .0004, 'trim', 'edge'),
  ...row('arms', 305, .00170, 'bone', 'steel', 'under'), ...row('arms', 305, .0016, 'trim', 'edge'), ...row('arms', 306, .0009, 'edge'), ...row('arms', 348, .0005, 'trim', 'edge'),
  ...row('arms', 310, .00161, 'steel', 'bone', 'under'), ...row('arms', 310, .0016, 'trim', 'edge'), ...row('arms', 311, .0012, 'bone', 'edge'), ...row('arms', 349, .0006, 'trim', 'under'),
  ...row('arms', 314, .00118, 'plate', 'steel', 'bone', 'under', 'edge'), ...row('arms', 315, .0010, 'steel', 'trim'), ...row('arms', 316, .0007, 'edge'),
  ...row('arms', 318, .0017, 'plate', 'steel', 'edge', 'bone', 'under', 'trim'), ...row('arms', 319, .00145, 'edge', 'steel'), ...row('arms', 320, .0014, 'edge'), ...row('arms', 321, .0010, 'edge', 'bone', 'trim'),
  ...row('arms', 322, .0018, 'trim', 'steel', 'plate', 'ember', 'under', 'edge', 'bone'), ...row('arms', 323, .0012, 'steel', 'edge'), ...row('arms', 324, .0007, 'trim', 'plate'), ...row('arms', 325, .0004, 'edge'),
  ...row('arms', 326, .0017, 'trim', 'steel', 'edge', 'bone', 'under'), ...row('arms', 326, .0014, 'glass'), ...row('arms', 327, .0009, 'trim'), ...row('arms', 328, .0008, 'ember'),
  ...row('arms', 330, .0017, 'glass', 'trim', 'edge', 'bone', 'ember', 'under'), ...row('arms', 331, .0022, 'steel', 'glass', 'trim', 'under'),
  ...row('arms', 334, .0021, 'trim', 'plate', 'steel', 'edge', 'bone', 'under'), ...row('arms', 335, .0008, 'edge', 'bone'),
  ...row('arms', 338, .0016, 'steel', 'bone', 'trim', 'edge'), ...row('arms', 339, .0016, 'trim', 'steel', 'bone', 'ember'), ...row('arms', 340, .0010, 'steel', 'ember', 'trim'),
  ...row('arms', 342, .0026, 'steel', 'plate', 'trim', 'edge', 'bone', 'under'), ...row('arms', 346, .0015, 'plate', 'trim', 'under'),
  // Shared actions, sight furniture and the later finds.
  ...row('hands', 304, .00065, 'edge'),
  ...row('arms', 307, .00059, 'steel', 'plate', 'edge'),
  ...row('arms', 312, .00056, 'steel', 'plate', 'edge'),
  ...row('arms', 317, .00055, 'steel', 'trim'),
  ...row('arms', 371, .00120, 'steel', 'bone', 'trim', 'edge'),
  ...row('arms', 372, .00091, 'steel', 'edge', 'trim'),
  ...row('arms', 373, .00225, 'steel', 'trim'),
  ...row('arms', 374, .0028, 'steel', 'bone', 'trim'),
  ...row('arms', 375, .0025, 'steel', 'trim'),
  ...row('arms', 376, .0023, 'steel', 'trim'),
  ...row('arms', 377, .0028, 'plate', 'steel', 'trim'),
  ...row('arms', 378, .00125, 'steel', 'trim'),
  ...row('arms', 379, .00168, 'plate', 'steel', 'bone', 'under'),
  ...row('arms', 379, .00122, 'trim', 'edge'),
  ...row('arms', 380, .00182, 'steel', 'trim'),
  ...row('hands', 381, .00127, 'trim', 'plate'),
  ...row('arms', 382, .00097, 'plate', 'steel'),
  // What each refit adds.
  ...row('hands', 361, .0011, 'trim', 'ember', 'steel'), ...row('arms', 362, .0013, 'trim', 'ember', 'steel'), ...row('arms', 363, .0014, 'trim', 'ember', 'steel'), ...row('arms', 364, .0011, 'trim', 'edge', 'steel'), ...row('arms', 365, .0010, 'edge', 'trim', 'ember'), ...row('arms', 366, .0016, 'edge', 'trim', 'ember'), ...row('arms', 367, .0015, 'trim', 'ember'), ...row('arms', 368, .0015, 'trim', 'edge', 'ember'), ...row('arms', 369, .0015, 'trim', 'ember', 'steel'), ...row('arms', 370, .0014, 'trim', 'ember', 'edge')
]
export const castings = list.map(c => c.pack === 'arms' && c.form <= 370 && !fine.has(c.form) ? { ...c, voxel: +(c.voxel * (c.form > 317 && c.form < 341 ? 1.65 : 1.45)).toFixed(5) } : c)
