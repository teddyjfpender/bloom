// What the forge makes for the place, worked out from the list of what stands
// where (kit.js): yard, west, north, east, south. A piece wanted by the yard
// goes in the yard's pack, because that one is there from the start.
import { layout, moving, pieces } from './kit.js'
export const packs = ['yard', 'west', 'north', 'east', 'south']
export const nameOf = o => [o.form, ...o.size].join(':')
const seen = new Map()
for (const pack of packs) for (const o of [...layout, ...moving]) if (o.pack === pack && !seen.has(nameOf(o))) seen.set(nameOf(o), { pack, name: o.name, form: o.form, size: o.size })
export const wanted = [...seen.values()]
export const castings = wanted.flatMap(({ pack, name, form, size }) => Object.entries(pieces[name][1]).map(([layer, voxel]) => ({ pack, form, layer: +layer, size: [...size], voxel })))
