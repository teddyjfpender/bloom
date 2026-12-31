// What each kind of the dead is put together from, and how finely each piece is
// cast. No imports but numbers: the cast tool reads this under Node.
// A piece is [form, [which, part, more], bone, wardrobe bit or null, mirrored].
export const layerNames = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass']
// The wardrobe: one bit for each thing a body may or may not have (looks.js picks).
const words = 'head0 head1 head2 head3 knit hat hair weedcap hood coat jersey oilskin cork shirt tails skirts sleeveR sleeveL shortR shortL legR legL bootR bootL footR footL shoulder ridge temple forearm thigh locks weed rope scrap ironR ironL'.split(' ')
export const bit = Object.fromEntries(words.map((w, i) => [w, i]))
const both = (form, size, right, left, b = null, c = b) => [[form, size, right, b], [form, size, left, c, true]]
const limbs = (big, long = 0) => [...both(207, [big, 0], 3, 5), ...both(208, [big, 0], 4, 6), ...both(208, [long || big, 1], 14, 15), ...both(210, [big, 0], 8, 10)]
const sleeves = big => [...both(207, [big, 1], 3, 5, bit.sleeveR, bit.sleeveL), ...both(208, [big, 2], 4, 6, bit.sleeveR, bit.sleeveL), ...both(207, [big, 2], 3, 5, bit.shortR, bit.shortL)]
const legs = big => [...both(209, [big, 1], 7, 9), ...both(210, [big, 2], 8, 10, bit.legR, bit.legL), ...both(210, [big, 3], 8, 10, bit.bootR, bit.bootL), ...both(210, [big, 4], 12, 13, bit.bootR, bit.bootL), ...both(210, [big, 1], 12, 13, bit.footR, bit.footL)]
const growth = big => [[211, [0, big], 1, bit.shoulder], [211, [1, big], 1, bit.ridge], [211, [3, big], 4, bit.forearm], [211, [4, big], 9, bit.thigh, true]]
const hung = [[212, [1, 0], 19, bit.weed], [212, [2, 0], 21, bit.rope], [212, [3, 0], 19, bit.scrap]]
export const suits = {
  man: [
    ...[0, 1, 2, 3].flatMap(k => [[200, [k], 2, k], [201, [k], 16, k]]), [203, [0], 1, null], [205, [0], 0, null], ...limbs(0), ...legs(0), ...sleeves(0),
    ...[0, 1, 2, 3, 4].map(k => [202, [k], 2, bit.knit + k]), ...[0, 1, 2, 3, 4].map(k => [204, [k, 0], 1, bit.coat + k]), ...[0, 1].flatMap(k => [[206, [k, 1, 0], 17, bit.tails + k], [206, [k, 2, 0], 18, bit.tails + k]]),
    ...growth(0), [211, [2, 0], 2, bit.temple], [212, [0, 0], 11, bit.locks], [212, [0, 1], 20, bit.locks], ...hung],
  tall: [
    [200, [4], 2, 0], [201, [4], 16, 0], [203, [3], 1, null], [205, [0], 0, null], ...limbs(0, 2), ...both(209, [0, 0], 7, 9), ...both(210, [0, 1], 12, 13), ...both(210, [0, 2], 8, 10, bit.legR, bit.legL), [206, [1, 1, 0], 17, bit.skirts], [206, [1, 2, 0], 18, bit.skirts], ...sleeves(0), [212, [0, 0], 11, bit.locks], [212, [0, 1], 20, bit.locks], [211, [1, 0], 1, bit.ridge], [211, [3, 0], 4, bit.forearm], ...hung],
  lantern: [
    [200, [6], 2, null], [201, [6], 16, null], [203, [0], 1, null], [204, [0, 0], 1, null], [205, [0], 0, null], ...limbs(0, 2), ...legs(0), ...sleeves(0), [206, [1, 1, 0], 17, null], [206, [1, 2, 0], 18, null], [213, [5], 11, null], [211, [1, 0], 1, bit.ridge], ...hung],
  plater: [
    [200, [0], 2, null], [201, [0], 16, null], [203, [1], 1, null], [205, [1], 0, null], ...limbs(1), ...legs(1), ...sleeves(1), [213, [0], 1, bit.ironR], [213, [1], 6, bit.ironL, true], [213, [2], 2, bit.ironR], [211, [1, 1], 1, bit.ridge], [211, [3, 1], 4, bit.forearm], [211, [4, 1], 9, bit.thigh, true], ...hung],
  netter: [
    [200, [1], 2, null], [201, [1], 16, null], [202, [4], 2, null], [203, [1], 1, null], [204, [2, 1], 1, null], [205, [1], 0, null], ...both(207, [1, 0], 3, 5), ...both(208, [1, 0], 4, 6), [208, [1, 3], 14, null], [208, [1, 1], 15, null, true], ...both(210, [1, 0], 8, 10), ...legs(1), ...sleeves(1), [206, [1, 1, 1], 17, null], [206, [1, 2, 1], 18, null], [213, [3], 11, null], [213, [4], 1, null], ...growth(1), ...hung],
  buoy: [[215, [0], 1, null], [215, [1], 0, null], [215, [2], 2, null], ...limbs(0), ...both(209, [0, 0], 7, 9), ...both(210, [0, 1], 12, 13), ...both(210, [0, 2], 8, 10, bit.legR, bit.legL), ...hung],
  slip: [[214, [0], 1, null], [214, [1], 0, null], [214, [2], 2, null], ...both(214, [3], 16, 19), ...both(214, [4], 3, 5), ...both(214, [5], 7, 9), ...both(214, [6], 4, 6), ...both(214, [7], 8, 10), ...both(214, [8], 12, 13), ...both(214, [8], 14, 15), [214, [9], 11, null], [214, [10], 17, null], [214, [11], 18, null]],
  diver: [[216, [0], 2, null], [216, [1], 1, null], [216, [2], 0, null], ...both(216, [3], 3, 5), ...both(216, [4], 4, 6), ...both(216, [5], 14, 15), ...both(216, [6], 7, 9), ...both(216, [7], 8, 10), ...both(216, [8], 12, 13), [216, [9], 11, null], [212, [1, 0], 19, null], [212, [3, 0], 21, null], [212, [1, 0], 18, null], [212, [2, 0], 17, null]]
}
// Kind number to suit.
export const wears = ['man', 'slip', 'tall', 'plater', 'netter', 'buoy', 'lantern', 'diver']
// Grain in metres by form and material. Faces and hands need a fine one; broad
// flesh and whatever lies under cloth does not.
const grain = {
  200: { under: .0064, bone: .0055, ember: .0066, trim: .0080, glass: .0080 }, 201: { under: .0072, bone: .0056 }, 202: { plate: .0098, trim: .0100, glass: .0095 },
  203: { under: .0170, bone: .0110, glass: .0100, ember: .018 }, 204: { plate: .0130, steel: .0085, bone: .0140, trim: .0105 }, 205: { plate: .0170, steel: .0105 }, 206: { plate: .0145 },
  207: { under: .0145, plate: .0140 }, 208: { under: .0125, plate: .0130, bone: .0070 }, 209: { under: .0190, plate: .0165 }, 210: { under: .0135, plate: .0135, trim: .0130, bone: .0080 },
  211: { trim: .0150, bone: .0108 }, 212: { trim: .0105, glass: .0100, bone: .0120 }, 213: { steel: .0145, trim: .0150, under: .0150, bone: .0120, ember: .0130, glass: .0230 },
  214: { under: .0125, glass: .0090, plate: .0130, bone: .0058, ember: .0095 }, 215: { under: .0210, trim: .0210, bone: .0180, ember: .0090 }, 216: { plate: .0190, trim: .0150, steel: .0135, bone: .0130, ember: .0200 }
}
const fine = { '208:1': { under: .0090 }, '208:3': { under: .0110 }, '210:1': { under: .0110 }, '213:5': { bone: .0085, under: .0100 }, '214:2': { under: .0085 }, '215:2': { under: .0090 }, '216:0': { trim: .0120, steel: .0110 }, '216:5': { plate: .0140 }, '202:4': { plate: .0120 } }
export const grainOf = (form, size) => ({ ...grain[form], ...fine[form + ':' + (form === 208 || form === 210 ? size[1] ?? 0 : size[0])] })
const of = ([form, size]) => Object.entries(grainOf(form, size)).map(([name, voxel]) => ({ pack: 'dead', form, layer: layerNames.indexOf(name), size: [0, 1, 2].map(i => size[i] ?? 0), voxel }))
// Pieces with a bit in `apart` are meshes of their own, drawn only for those who
// have them on; the rest of the wardrobe is hidden point by point in the shader.
const apart = new Set(['head0', 'head1', 'head2', 'head3', 'knit', 'hat', 'hair', 'weedcap', 'hood', 'coat', 'jersey', 'oilskin', 'cork', 'shirt', 'skirts', 'shortR', 'shortL', 'sleeveR', 'sleeveL', 'shoulder', 'locks', 'scrap', 'weed'].map(w => bit[w])), with_ = { [bit.tails]: bit.coat }
// Keep the original tessellation when moving sleeves and coat panels
// out of the common mesh. Their shared flag now also gates the draw call.
const preserve = new Set([bit.skirts, bit.shortR, bit.shortL, bit.sleeveR, bit.sleeveL])
// { suit: [{ on: bit or null, pieces }] }, what never changes first.
export const groups = Object.fromEntries(Object.entries(suits).map(([name, list]) => {
  const g = new Map([[null, []]])
  for (const p of list) {
    const b = with_[p[3]] ?? p[3]
    // Netters and Lanterns always have both sleeves on. Keep one draw.
    const uniform = (name === 'netter' || name === 'lantern') && (b === bit.sleeveR || b === bit.sleeveL)
    const k = apart.has(b) && !uniform ? b : null
    if (!g.has(k)) g.set(k, [])
    g.get(k).push(k === null || preserve.has(k) ? p : [p[0], p[1], p[2], null, p[4]])
  }
  return [name, [...g].map(([on, pieces]) => ({ on, pieces }))]
}))
export const castings = [...new Map(Object.values(suits).flat().flatMap(of).map(c => [[c.form, c.layer, ...c.size].join(':'), c])).values()]
