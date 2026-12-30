// Lays place/shapes.js out where place/kit.js puts the pieces, and writes the
// list the rules read, data/solids.js. Run it after moving or adding a piece.
//   node breakwater/tools/solids.mjs
import { writeFileSync } from 'node:fs'
import { floorAt, stands } from '../data/map.js'
import { layout, moving } from '../place/kit.js'
import { shapes, thin } from '../place/shapes.js'
const n = v => +v.toFixed(3)
export function solids() {
  const out = [], taken = new Set()
  for (const o of [...layout, ...moving]) {
    const list = typeof shapes[o.name] === 'function' ? shapes[o.name](o) : shapes[o.name]; if (!list) { if (!thin.includes(o.name)) throw Error(`place/shapes.js does not say what of a ${o.name} is solid`); continue }
    const c = Math.cos(o.turn[1]), s = Math.sin(o.turn[1]), stand = stands.find(k => o.at[0] > k.box[0] && o.at[0] < k.box[2] && o.at[2] > k.box[1] && o.at[2] < k.box[3])
    list.forEach((entry, i) => {
      const [x0, z0, x1, z1, top, kind = 'box'] = entry, mx = (x0 + x1) / 2 * o.s[0], mz = (z0 + z1) / 2 * o.s[2], x = o.at[0] + mx * c + mz * s, z = o.at[2] - mx * s + mz * c; let a = (x1 - x0) / 2 * o.s[0], b = (z1 - z0) / 2 * o.s[2]
      // A quarter turn swaps the sides; anything set a little askew keeps its own.
      if (Math.abs(s) > .7) [a, b] = [b, a]
      if (floorAt(x, z) < 0 && floorAt(o.at[0], o.at[2]) < 0) return // out on the rocks
      let id = stand && !taken.has(stand.id) ? stand.id : `${o.id ?? o.name}${i ? '.' + i : ''} ${n(o.at[0])},${n(o.at[2])}`; if (stand) taken.add(stand.id)
      out.push({ id, box: [n(x - a), n(z - b), n(x + a), n(z + b)], base: n(o.at[1]), top: n(o.at[1] + top * o.s[1]), round: kind === 'disc' ? 1 : kind === 'pill' ? 2 : 0, part: o.id === 'boat' ? 1 : 0 })
    })
  }
  // The wireless pole that the storm takes lies across the terrace's edge ever after.
  out.push({ id: 'fallen pole', box: [26.95, -14.75, 27.95, -14.45], base: 3.2, top: 5.2, round: 0, part: 2 })
  return out
}
export const text = list => `// What stands on the floors and stops a body. Written by tools/solids.mjs from\n// place/kit.js and place/shapes.js: change those and run it again.\n// part: 1 goes with the lifeboat on its run, 2 is only there once the storm has been.\nexport const solids = [\n${list.map(o => ` { id: '${o.id}', box: [${o.box.join(', ')}], base: ${o.base}, top: ${o.top}, round: ${o.round}, part: ${o.part} }`).join(',\n')}\n]\n`
if (process.argv[1]?.endsWith('solids.mjs')) { const l = solids(); writeFileSync(new URL('../data/solids.js', import.meta.url), text(l)); console.log(l.length, 'solids') }
