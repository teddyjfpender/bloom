// Exact conservative occlusion against the wall rectangles, with window
// openings subtracted. A prop is skipped only if all eight corners are
// behind the same uninterrupted rectangle as seen from the player's eye.
import { edges, floors } from '../data/map.js'
import { panes } from './kit.js'
export function createSight() {
  const walls = [], active = []
  for (const e of edges) {
    if (floors[e.floor].wall < 2.8 || e.door && floors[e.floor].door) continue
    const x = !!e.nx, line = e.box[x ? 0 : 1]
    let from = e.box[x ? 1 : 0]
    const end = e.box[x ? 3 : 2]
    const add = (a, b) => {
      if (b - a < .75) return
      walls.push({ x, line, lo: a + .06, hi: b - .06, bottom: e.base + .03, top: e.top - .1, bit: e.door && 1 << (e.door - 1) })
    }
    for (const cut of panes.filter(p => p.e === e).map(p => x ? p.z : p.x).sort((a, b) => a - b)) {
      add(from, cut - .87)
      from = cut + .87
    }
    add(from, end)
  }
  return {
    update(eye, w, sliding = 0) {
      active.length = 0
      for (const e of walls) {
        if (e.bit & (sliding | (w.open & ~w.shut))) continue
        const d = e.line - (e.x ? eye.x : eye.z), across = e.x ? eye.z : eye.x
        if (Math.abs(d) > 16 || Math.abs(d) < .08 || across + 13 < e.lo || across - 13 > e.hi) continue
        e.dir = Math.sign(d)
        e.a = (e.lo - across) / Math.abs(d)
        e.b = (e.hi - across) / Math.abs(d)
        e.c = (e.bottom - eye.y) / Math.abs(d)
        e.d = (e.top - eye.y) / Math.abs(d)
        active.push(e)
      }
    },
    hidden(eye, box) {
      const { min, max } = box
      for (let i = 0; i < active.length; i++) {
        const e = active[i]
        const n = e.x ? eye.x : eye.z, u = e.x ? eye.z : eye.x
        const a = ((e.x ? min.x : min.z) - n) * e.dir, b = ((e.x ? max.x : max.z) - n) * e.dir
        const near = Math.min(a, b), far = Math.max(a, b)
        if (near < (e.line - n) * e.dir + .12) continue
        if ((e.x ? min.z : min.x) - u < e.a * (e.a > 0 ? far : near)) continue
        if ((e.x ? max.z : max.x) - u > e.b * (e.b > 0 ? near : far)) continue
        if (min.y - eye.y < e.c * (e.c > 0 ? far : near)) continue
        if (max.y - eye.y > e.d * (e.d > 0 ? near : far)) continue
        return true
      }
      return false
    }
  }
}
