// Where the camera is. In first person it is the player's eye exactly, so the
// middle of the picture is the line a round flies. In third person it hangs off
// the right shoulder, is drawn in by walls, and is handed back to the rules,
// which send the round to whatever is in the middle.
import * as T from 'three'
import { blocks, edges, floors, floorAt, heightAt } from '../data/map.js'
const ease = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }, back = 2.6, aside = .45
// Is a ball of .3 m at this point clear of the place? Low rails do not stop a view.
export function clearAt(x, y, z, open) {
  const i = floorAt(x, z)
  if (i < 0) { for (const e of edges) { const near = Math.hypot(x - Math.min(e.box[2], Math.max(e.box[0], x)), z - Math.min(e.box[3], Math.max(e.box[1], z))); if (near < 3.5 && y < e.top + .3) return false } return y > -1 }
  const f = floors[i], h = heightAt(x, z); if (f.door && !(open & 1 << f.door - 1) || y < h + .3 || f.roof && y > h + f.roof - .25) return false
  for (const e of edges) { if (e.door && open & 1 << e.door - 1 || y > e.top + .3 || y < e.base - .3) continue; if (Math.hypot(x - Math.min(e.box[2], Math.max(e.box[0], x)), z - Math.min(e.box[3], Math.max(e.box[1], z))) < .3) return false }
  for (const b of blocks) { if (y > b.top + .3 || y < b.base - .3) continue; const cx = (b.box[0] + b.box[2]) / 2, cz = (b.box[1] + b.box[3]) / 2; if (b.round ? Math.hypot(x - cx, z - cz) < (b.box[2] - b.box[0]) / 2 + .3 : x > b.box[0] - .3 && x < b.box[2] + .3 && z > b.box[1] - .3 && z < b.box[3] + .3) return false }
  return true
}
export function createEye(camera) {
  let reach = back, third = 0, roll = 0, wide = 80, fall = 0; const dir = new T.Vector3(), right = new T.Vector3()
  return {
    // How much of the view is third person, 0 to 1. Under 0.9 m of boom the body is not drawn.
    get third() { return third }, get reach() { return reach },
    get body() { return third > .5 && reach > .9 },
    // me: the blended player. look: { yaw, pitch } this instant. fov: degrees across.
    step(dt, me, look, { over = false, asked = false, open = 0, fov = 80, zoom = 1, calm = false } = {}) {
      third += Math.sign((asked ? 1 : 0) - third) * Math.min(Math.abs((asked ? 1 : 0) - third), dt / .22)
      const yaw = look.yaw + me.kick_x, pitch = Math.max(-1.54, Math.min(1.54, look.pitch + me.kick_y)), c = Math.cos(pitch); dir.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); right.set(Math.cos(yaw), 0, -Math.sin(yaw))
      const ex = me.x, ey = me.y + me.eye - me.dip, ez = me.z, k = ease(third)
      if (k > 0) {
        // Out to the side first, then back, stopping where the place does.
        const near = (aside + .15 * me.aim) * k, far = (back - 1 * me.aim) * k, up = .12 * k; let side = near, got = far
        while (side > .05 && !clearAt(ex + right.x * side, ey + up, ez + right.z * side, open)) side -= .08
        const ox = ex + right.x * side, oy = ey + up, oz = ez + right.z * side; for (let t = .15; t <= far + .01; t += .15) if (!clearAt(ox - dir.x * t, oy - dir.y * t, oz - dir.z * t, open)) { got = Math.max(.1, t - .2); break }
        reach = got < reach ? got : reach + (got - reach) * (1 - Math.exp(-dt * 5)); reach = Math.min(reach, far)
        camera.position.set(ox - dir.x * reach, oy - dir.y * reach, oz - dir.z * reach)
      } else { reach = .1; camera.position.set(ex, ey, ez) }
      // A lean into a sidestep and a slide. It turns the picture about its middle, so the aim stays put.
      const across = me.vx * Math.cos(yaw) - me.vz * Math.sin(yaw), lean = calm ? 0 : -across * .0032 + (me.stance === 2 ? .045 : 0); roll += (lean - roll) * (1 - Math.exp(-dt * 9))
      fall = over ? Math.min(1, fall + dt / 1.1) : 0; if (fall) camera.position.y += (me.y + .25 - camera.position.y) * ease(fall) * (1 - k)
      camera.rotation.set(pitch + .25 * ease(fall), yaw, roll + .9 * ease(fall) * (1 - k), 'YXZ')
      const speed = Math.hypot(me.vx, me.vz), want = fov / zoom + (calm ? 0 : speed > 5.4 ? 5 : 0); wide += (want - wide) * (1 - Math.exp(-dt * 14))
      camera.fov = 2 * Math.atan(Math.tan(wide * Math.PI / 360) / camera.aspect) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return camera
    },
    get wide() { return wide }
  }
}
