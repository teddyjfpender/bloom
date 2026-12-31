// A small directional visibility map for the objects closest to the eye.
// Each column is a horizontal bearing. Sweep a wall, window or prop over
// the elevations it covers instead of casting a ray from every pixel.
// Light and lamp colour stay live in the shader, only the geometry is cached.
import * as T from 'three'
import { edges, floors, blocks, heightAt, floorAt } from '../data/map.js'
import { panes } from '../place/kit.js'

// R = open sky, G = surface reflectance, B = timber coverage,
// A = reciprocal depth. Mip filtering averages all four together.
const width = 128, height = 32
const horizon = Array.from({ length: width }, (_, i) => {
  const phi = (i + .5) * (2 * Math.PI / width)
  return [Math.cos(phi), Math.sin(phi)]
})
// Equal solid angle in every texel. In the shader the vertical coordinate
// is simply the reflected direction's y component remapped to [0,1].
const slope = Float32Array.from({ length: height }, (_, i) => {
  const y = (i + .5) * (2 / height) - 1
  return y / Math.sqrt(1 - y * y)
})
const timber = f => f.id === 'boathouse' || f.id === 'mess' || f.id === 'netSteps' || f.id === 'bunkSteps'
const boundaries = edges.map(e => {
  const f = floors[e.floor], alongX = !!e.nz
  const pane = panes.find(p => p.e === e)
  return {
    alongX, plane: e.box[alongX ? 1 : 0], start: e.box[alongX ? 0 : 1], end: e.box[alongX ? 2 : 3],
    bottom: e.base, top: e.door ? Math.max(e.base + f.wall, e.top) : e.top,
    door: e.door ? 1 << (e.door - 1) : 0, warm: timber(f),
    window: pane && { at: alongX ? pane.x : pane.z, low: pane.h + .75, shift: pane.n * 3 }
  }
})
const covers = floors.filter(f => f.roof).map(f => ({ box: f.box, y: Math.max(f.h0, f.h1) + f.roof, warm: timber(f) }))

export function createReflections() {
  const bytes = new Uint8Array(width * height * 4), depth = new Float32Array(height)
  const texture = new T.DataTexture(bytes, width, height)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.wrapS = T.RepeatWrapping
  const origin = new T.Vector3(0, -99, 0)
  let lastDoors, lastBoards, lastFloor, lastWater
  function update(x, y, z, world) {
    const doorMask = world.open & ~world.shut, boards = world.boards | 0
    const floor = floorAt(x, z), dx = x - origin.x, dy = y - origin.y, dz = z - origin.z
    const water = world.water ?? -1.6
    if (doorMask === lastDoors && boards === lastBoards && floor === lastFloor &&
        (y > water + 2 || Math.abs(water - lastWater) < .1) && dx * dx + dy * dy + dz * dz < .01) return false
    origin.set(x, y, z)
    lastDoors = doorMask; lastBoards = boards; lastFloor = floor; lastWater = water
    const ground = floor < 0 ? water : Math.max(water, heightAt(x, z))
    for (let i = 0; i < width; i++) {
      const axis = horizon[i], ux = axis[0], uz = axis[1]
      for (let j = 0; j < height; j++) {
        const at = (j * width + i) * 4, down = slope[j] < 0
        depth[j] = down ? Math.max(.12, (ground - y) / slope[j]) : 90
        bytes[at] = down ? 0 : 255
        bytes[at + 1] = down ? 67 : 0
        bytes[at + 2] = 0
      }
      // Roof planes leave passage openings visible. The first intersection
      // in each direction wins, including when the eye is outside a doorway.
      for (let k = 0; k < covers.length; k++) {
        const cover = covers[k], box = cover.box, up = cover.y - y
        if (up <= 0) continue
        const left = (box[0] - x) / ux, right = (box[2] - x) / ux
        const near = (box[1] - z) / uz, far = (box[3] - z) / uz
        const enter = Math.max(0, Math.min(left, right), Math.min(near, far))
        const exit = Math.min(Math.max(left, right), Math.max(near, far))
        if (exit <= enter) continue
        for (let j = height / 2; j < height; j++) {
          const d = up / slope[j]
          if (d < enter || d > exit || d >= depth[j]) continue
          const at = (j * width + i) * 4
          depth[j] = d
          bytes[at] = 0; bytes[at + 1] = 94; bytes[at + 2] = cover.warm ? 210 : 68
        }
      }
      for (let k = 0; k < boundaries.length; k++) {
        const wall = boundaries[k]
        const d = wall.alongX ? (wall.plane - z) / uz : (wall.plane - x) / ux
        if (d <= .025 || d > 45) continue
        const pos = wall.alongX ? x + ux * d : z + uz * d
        if (pos < wall.start || pos > wall.end) continue
        const bottom = wall.door & doorMask ? wall.bottom + 2.98 : wall.bottom
        const pane = wall.window, throughPane = pane && Math.abs(pos - pane.at) < .62
        const value = wall.door ? 91 : wall.warm ? 106 : 150
        for (let j = 0; j < height; j++) {
          if (d >= depth[j]) continue
          const h = y + slope[j] * d
          if (h < bottom || h > wall.top) continue
          const at = (j * width + i) * 4
          if (throughPane && h > pane.low && h < pane.low + 1.35) {
            const plank = (h - pane.low) / .27
            if (plank > (boards >> pane.shift & 7) || plank % 1 < .16) continue
          }
          depth[j] = d
          bytes[at] = 0; bytes[at + 1] = value; bytes[at + 2] = wall.warm || throughPane ? 215 : 15
        }
      }
      for (let k = 0; k < blocks.length; k++) {
        const block = blocks[k], b = block.box
        const ax = (b[0] - x) / ux, bx = (b[2] - x) / ux, az = (b[1] - z) / uz, bz = (b[3] - z) / uz
        const d = Math.max(Math.min(ax, bx), Math.min(az, bz))
        if (d <= .025 || d > Math.min(Math.max(ax, bx), Math.max(az, bz))) continue
        for (let j = 0; j < height; j++) {
          if (d >= depth[j]) continue
          const h = y + slope[j] * d
          if (h < block.base || h > block.top) continue
          const at = (j * width + i) * 4
          depth[j] = d
          bytes[at] = 0; bytes[at + 1] = 70; bytes[at + 2] = 67
        }
      }
      // Reciprocal horizontal distance for a small parallax correction
      // from the eye to each point along the length of a held weapon.
      for (let j = 0; j < height; j++) bytes[(j * width + i) * 4 + 3] = Math.round(255 / (1 + depth[j]))
    }
    texture.needsUpdate = true
    return true
  }
  return { texture, origin, update }
}
