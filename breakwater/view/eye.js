// Where the camera is. In first person it is the player's eye exactly, so the
// middle of the picture is the line a round flies. In third person it hangs off
// the right shoulder, is drawn in by walls, and is handed back to the rules,
// which send the round to whatever is in the middle.
//
// How the head rides a run, a landing or a blow is blood/eye/eye.blood's to say. It
// moves the eye a few centimetres and rolls the picture about its middle, never
// turns it; the rules fire from where the eye was, so the cross stays true.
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
// ride: { pack, run } of the eye module; without it the eye is simply carried.
export function createEye(camera, ride) {
  let reach = back, third = 0, roll = 0, wide = 80, fall = 0, yawWas = 0, turn = 0, fresh = 1; const dir = new T.Vector3(), right = new T.Vector3()
  return {
    // How much of the view is third person, 0 to 1. Under 0.9 m of boom the body is not drawn.
    get third() { return third }, get reach() { return reach },
    // How hard the air goes by, 0 to 1.
    get rush() { return ride?.pack.rush ?? 0 }, reset() { fresh = 1 },
    get body() { return third > .5 && reach > .9 },
    // me: the blended player. look: { yaw, pitch } this instant. fov: degrees across.
    step(dt, me, look, { over = false, asked = false, open = 0, fov = 80, zoom = 1, calm = false, sway = 1, events = [] } = {}) {
      third += Math.sign((asked ? 1 : 0) - third) * Math.min(Math.abs((asked ? 1 : 0) - third), dt / .22)
      const yaw = look.yaw + me.kick_x, pitch = Math.max(-1.54, Math.min(1.54, look.pitch + me.kick_y)), c = Math.cos(pitch); dir.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); right.set(Math.cos(yaw), 0, -Math.sin(yaw))
      const k = ease(third); let ex = me.x, ey = me.y + me.eye - me.dip, ez = me.z, p = null
      if (ride) {
        p = ride.pack; const d = Math.atan2(Math.sin(look.yaw - yawWas), Math.cos(look.yaw - yawWas)) / Math.max(dt, .004); yawWas = look.yaw; turn += (Math.max(-7, Math.min(7, d)) - turn) * (1 - Math.exp(-dt * 16))
        p.dt = dt; p.calm = calm ? 1 : 0; p.sway = over ? 0 : sway; p.third = k; p.turn = turn; p.fresh = fresh; fresh = 0; p.me.f.set(me.f.subarray(me.at, me.at + 63), p.me.at); p.me.yaw = yaw
        let n = 0; for (const e of events) if (n < 16 && (e.tag === 1 || e.tag === 50 || e.tag > 53 && e.tag < 57 || e.tag === 59)) { const h = p.hits[n++]; h.tag = e.tag; h.value = e.value; h.nx = e.nx; h.nz = e.nz; h.a = e.a } p.hits_n = n; ride.run()
        const [ax, ay, az] = p.at, sy = Math.sin(yaw), cy = Math.cos(yaw); ey += ay + (calm ? 0 : me.dip); ex += cy * ax + sy * az; ez += -sy * ax + cy * az
      }
      if (k > 0) {
        // Out to the side first, then back, stopping where the place does.
        const near = (aside + .15 * me.aim) * k, far = (back - 1 * me.aim) * k, up = .12 * k; let side = near, got = far
        while (side > .05 && !clearAt(ex + right.x * side, ey + up, ez + right.z * side, open)) side -= .08
        const ox = ex + right.x * side, oy = ey + up, oz = ez + right.z * side; for (let t = .15; t <= far + .01; t += .15) if (!clearAt(ox - dir.x * t, oy - dir.y * t, oz - dir.z * t, open)) { got = Math.max(.1, t - .2); break }
        reach = got < reach ? got : reach + (got - reach) * (1 - Math.exp(-dt * 5)); reach = Math.min(reach, far)
        camera.position.set(ox - dir.x * reach, oy - dir.y * reach, oz - dir.z * reach)
      } else { reach = .1; camera.position.set(ex, ey, ez) }
      // A lean into a sidestep and a slide. It turns the picture about its middle, so the aim stays put.
      if (p) roll = p.roll; else { const across = me.vx * Math.cos(yaw) - me.vz * Math.sin(yaw), lean = calm ? 0 : -across * .0032 + (me.stance === 2 ? .045 : 0); roll += (lean - roll) * (1 - Math.exp(-dt * 9)) }
      fall = over ? Math.min(1, fall + dt / 1.1) : 0; if (fall) camera.position.y += (me.y + .25 - camera.position.y) * ease(fall) * (1 - k)
      camera.rotation.set(pitch + .25 * ease(fall), yaw, roll + .9 * ease(fall) * (1 - k), 'YXZ')
      const want = fov / zoom; wide += (want - wide) * (1 - Math.exp(-dt * 14))
      camera.fov = 2 * Math.atan(Math.tan(Math.min(124, wide + (p ? p.wide : 0)) * Math.PI / 360) / camera.aspect) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return camera
    },
    get wide() { return wide }
  }
}
