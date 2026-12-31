// Compare the watch's actual player pushes to rasterised castings. Cover both
// sides of every doorway, every wall and every face of every solid prop.
import { blocks, edges, heightAt } from '../data/map.js'
import { start } from '../tests/rig.js'
import { drawnStill, drawnMoving, join, FINE, W, D, X0, Z0 } from './drawn.mjs'
const radius = .32
export function surfaces() {
  const sides = []
  function side(id, x, z, nx, nz, span, door = 0) { sides.push({ id, x, z, nx, nz, span, door }) }
  for (const [i, e] of edges.entries()) {
    const [x, z, r, b] = e.box
    side('edge' + i, (x + r) / 2, (z + b) / 2, e.nx, e.nz, r - x + b - z, e.door)
  }
  for (const o of blocks) {
    const [x, z, r, b] = o.box, cx = (x + r) / 2, cz = (z + b) / 2
    if (o.round) {
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI / 16, nx = Math.cos(a), nz = Math.sin(a)
        side(o.id, cx + nx * (r - x) / 2, cz + nz * (b - z) / 2, nx, nz, (r - x) * Math.PI / 32)
      }
    } else {
      side(o.id, cx, z, 0, -1, r - x); side(o.id, cx, b, 0, 1, r - x)
      side(o.id, x, cz, -1, 0, b - z); side(o.id, r, cz, 1, 0, b - z)
    }
  }
  return sides
}

export function pushed(r, x, z) {
  const y = heightAt(x, z)
  if (!Number.isFinite(y)) return null
  return [r.e.stand(r.s.ptr, x, z, y, 0), r.e.stand(r.s.ptr, x, z, y, 1)]
}

function visible(grid, x, z, distance) {
  const a = (x - X0) / FINE, b = (z - Z0) / FINE, d = distance / FINE
  for (let j = Math.max(0, Math.floor(b - d)); j < Math.min(b + d, D); j++) {
    for (let i = Math.max(0, Math.floor(a - d)); i < Math.min(a + d, W); i++) {
      if ((i + .5 - a) ** 2 + (j + .5 - b) ** 2 > d * d) continue
      // Skip floor scuffs, walkable lips and anything above a standing body.
      if (grid.bits[j * W + i] & 0x0fffffe0) return true
    }
  }
  return false
}
export function pictures() {
  const still = drawnStill(), all = drawnMoving(o => o), clear = drawnMoving(o => /^(door|board|sheet|stack|aerial|boat)/.test(o.id) ? null : o)
  return [join(still, all), join(still, clear)]
}
export function checkPushes(grids, distance = .24) {
  const r = start(), misses = [], surfacesChecked = new Set()
  let checked = 0
  for (const [mode, grid] of grids.entries()) {
    r.world.open = mode ? 511 : 0
    for (const s of surfaces()) {
      if (mode && s.door) continue
      for (let d = .08; d < s.span; d += .16) {
        const t = d - s.span / 2
        const x = s.x + s.nz * t + s.nx * .22, z = s.z - s.nx * t + s.nz * .22
        const p = pushed(r, x, z)
        if (!p) continue
        const nx = p[0] - x, nz = p[1] - z, lift = Math.hypot(nx, nz)
        if (lift < .03 || lift > .16) continue
        const a = p[0] - nx * radius / lift, b = p[1] - nz * radius / lift
        checked++
        surfacesChecked.add(s.id)
        if (!visible(grid, a, b, distance)) misses.push([mode, s.id, +a.toFixed(2), +b.toFixed(2)])
      }
    }
  }
  return { checked, surfaces: surfacesChecked.size, misses }
}

// Run straight passes along every surface. Restart at each segment so even
// disconnected rooms, opposite sides of gates and the far reef get coverage.
// Feed the ordinary movement input for ten simulated minutes in each view.
export function patrol(grids, view, ticks = 60 * 600) {
  const r = start(3), m = r.me, w = r.world, sides = surfaces(), visited = new Set(), hidden = []
  let elapsed = 0, metres = 0, passes = 0, visibleStops = 0, waterStops = 0, longestBlind = 0
  r.input.view = view
  w.phase_t = 3600
  while (elapsed < ticks) {
    const mode = passes % 2, dir = passes % 4 < 2 ? 1 : -1
    w.open = mode ? 511 : 0
    w.boards = mode ? 0 : 0x2db6d
    const grid = grids[mode]
    for (const s of sides) {
      const dx = s.nz * dir, dz = -s.nx * dir
      w.tide = Math.floor(elapsed * 4 / ticks)
      w.water = w.water_to = r.deck.tide[w.tide]
      let run = s.span
      for (; run > 0; run -= .25) {
        const x = s.x + (s.span / 2 - run + .08) * dx + s.nx * .39
        const z = s.z + (s.span / 2 - run + .08) * dz + s.nz * .39
        const p = pushed(r, x, z)
        if (!p || w.water - heightAt(...p) > .85 || Math.hypot(p[0] - x, p[1] - z) > .12) continue
        m.x = p[0]; m.z = p[1]; m.y = heightAt(m.x, m.z)
        if (Number.isFinite(m.y)) break
      }
      if (run <= 0) continue
      visited.add(s.id)
      m.vx = m.vy = m.vz = 0
      r.input.yaw = Math.atan2(-dx + .09 * s.nx, -dz + .09 * s.nz)
      const x = m.x, z = m.z
      let still = 0, blind = 0
      for (let i = 0; elapsed < ticks && i < 28 + run * 25; i++) {
        const px = m.x, pz = m.z
        r.input.cam_x = px - dx * view * 2
        r.input.cam_y = m.y + m.eye + view * .4
        r.input.cam_z = pz - dz * view * 2
        m.hp = m.hp_max
        r.tick(['sprint'], [0, 1])
        elapsed++
        const moved = Math.hypot(m.x - px, m.z - pz)
        metres += moved
        if (!Number.isFinite(metres) || w.over) throw Error('Lost runner at ' + s.id)
        if ((m.x - x) * dx + (m.z - z) * dz > run + .14) break
        if (i < 8 || moved > .01) { still = blind = 0; continue }
        // The tide itself blocks forward movement into water over the hip.
        // Record these separately from contact with a wall or prop.
        if (w.water - heightAt(m.x + dx * .12, m.z + dz * .12) > .85) { waterStops++; break }
        still++
        // A body is .32 m in radius. Test for actual drawn material just
        // ahead, not a wall to the side or behind the direction of travel.
        if (visible(grid, m.x + dx * .45, m.z + dz * .45, .39)) blind = 0
        else longestBlind = Math.max(longestBlind, ++blind)
        if (blind > 15) { hidden.push([s.id, m.x, m.z, w.tide]); break }
        if (still > 15) { visibleStops++; break }
      }
      if (elapsed === ticks) break
    }
    passes++
  }
  return { view, elapsed, metres: Math.round(metres), visited: visited.size, passes, visibleStops, waterStops, longestBlind, hidden }
}
