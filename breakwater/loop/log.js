// The keeper's log: time stops while it is open. BLOCKOUT: the map, where you
// are, what is shut. The systems' owner adds the pages and the plans.
import { blocks, edges, floors, map, spots } from '../data/map.js'
export function createLog(root) {
  return {
    open(state) {
      const o = state.world.open, box = (b, fill, more = '') => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${fill}" ${more}/>`, me = state.me
      root.innerHTML = `<svg viewBox="-37 -26 74 62" role="img" aria-label="Map">${floors.filter(f => !f.reach).map(f => box(f.box, f.door && !(o & 1 << f.door - 1) ? '#3a2b22' : f.h0 < 0 ? '#234247' : '#33454a', 'stroke="#0b1416" stroke-width=".2"')).join('')}${blocks.map(b => box(b.box, '#5d6f73')).join('')}${edges.filter(e => e.door && !(o & 1 << e.door - 1)).map(e => `<line x1="${e.box[0]}" y1="${e.box[1]}" x2="${e.box[2]}" y2="${e.box[3]}" stroke="#ffbf5e" stroke-width=".5"/>`).join('')}${map.floors.filter(f => f.box).map(f => `<text x="${(f.box[0] + f.box[2]) / 2}" y="${f.box[1] + 2}" font-size="1.5" text-anchor="middle" fill="#efe9da">${f.name}</text>`).join('')}${spots.filter(s => s.kind === 20 || s.kind === 10).map(s => `<circle cx="${s.at[0]}" cy="${s.at[1]}" r=".5" fill="#ffbf5e"/>`).join('')}<path d="M0 -1.3L.8 .9H-.8Z" fill="#fff" transform="translate(${me.x} ${me.z}) rotate(${-me.yaw * 180 / Math.PI})"/></svg>`; root.hidden = false
    }, close() { root.hidden = true }
  }
}
