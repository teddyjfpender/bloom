// The off hand taking hold of an enemy for an execution. The clips know nothing
// of who is in front of them, so the hand is placed here, each drawn frame, on
// the neck that is really there; and the enemy is drawn to the hand, off its feet
// if it is light enough. Only the picture moves: the rules keep their own places.
import * as T from 'three'
import { moments } from './motion.js'
import { kinds } from './foes.js'
const soft = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
// In clip seconds before heft: when the hand closes and lets go, and where it
// holds what it has, in metres on a 2.34 m suit (x, height, z ahead is minus).
const holds = {
  skewer: { mark: .32, on: [.03, .13], off: [.60, .70], at: [-.02, 1.94, -1.29], square: .85, rise: [.18, .32, .56, .64] },
  rend: { mark: .41, on: [.26, .40], off: [.72, .84], at: [-.06, 1.42, -1.14], square: 0 }
}
const light = f => kinds[f.kind].mass < 5
// From the palm to the middle of what it holds, along the arm and across it.
const PAST = .122, ACROSS = .079
// Where the left shoulder is in this pose, as warden.js hangs it, and how far
// from it a neck can be and still be in the hand.
const REACH = .945, NEAR = .58, turn = new T.Euler(0, 0, 0, 'YXZ'), hips = new T.Matrix4(), spine = new T.Matrix4(), one = new T.Vector3(1, 1, 1), spun = new T.Quaternion(), at_ = new T.Vector3()
function shoulder(p, bulk, out) {
  hips.compose(at_.set(p.px, p.py, p.pz), spun.setFromEuler(turn.set(p.ppitch, p.pyaw, p.proll)), one); spine.compose(at_.set(0, .12, 0), spun.setFromEuler(turn.set(p.spitch, p.syaw, p.sroll)), one)
  return out.set(-.47 - .10 * (bulk - 1), .60, 0).applyMatrix4(spine).applyMatrix4(hips)
}
export function createGrip() {
  const root = new T.Vector3(), goal = new T.Vector3()
  let who = null, slung = 0, last = null
  const reset = () => { if (who) who.pull = null; who = null; slung = 0; last = null }
  // The gun stays aside after the hand lets go, or it would swing up through the
  // one just dropped. It comes back as the clip ends, at once if another begins.
  function stow(pose, t, h, dt) {
    if (!last) return pose; slung = h && t < h.off[1] + .34 ? slung : slung - dt / .12; if (slung <= 0) { slung = 0; last = null; return pose }
    return { ...pose, palm: last, grasp: 0, sling: slung }
  }
  // at: where the suit stands { x, z, yaw }. neck: that of the one held, in the world.
  function hold(pose, { clip, time, dt, doc, scale, at, foe, neck }) {
    const h = holds[clip]; if (who && who !== foe) { if (!who.out) who.pull = null; who = null }
    const t = h ? time * h.mark / moments(doc)[clip][0] : 0; if (!h || !foe || !neck) return stow(pose, t, h, dt)
    const k = soft(t, ...h.on) * (1 - soft(t, ...h.off)); who = foe; if (!(k > 0)) return stow(pose, t, h, dt)
    const c = Math.cos(at.yaw), s = Math.sin(at.yaw), pull = foe.pull ??= [0, 0, 0], up = light(foe), p = { ...pose }
    // Square to it, so the shoulder does not carry the hand away.
    p.pyaw *= 1 - h.square * k; p.syaw *= 1 - h.square * k
    const x = (neck[0] - at.x) / scale, z = (neck[2] - at.z) / scale, n = [c * x - s * z, neck[1] / scale, s * x + c * z]
    // One held off the floor is run through where it hangs, not under its feet.
    if (up && h.rise) { const v = soft(t, h.rise[0], h.rise[1]) * (1 - soft(t, h.rise[2], h.rise[3])); p.by += .34 * v; p.bz -= .18 * v; p.bpitch += .52 * v; p.byaw -= .17 * v }
    // The enemy comes to the hand. A great one is
    // held off at arm's length, so its head does not come down on the shoulder.
    shoulder(p, doc.body.bulk, root); goal.set(h.at[0], up ? h.at[1] : n[1], h.at[2]).sub(root).clampLength(0, REACH).add(root); const to = goal.toArray(), e = [to[0] - n[0], to[1] - n[1], to[2] - n[2]], quick = 1 - Math.exp(-dt * 34 * k), most = up ? .6 : .5
    if (dt > 0) { pull[0] += (c * e[0] + s * e[2]) * scale * quick; pull[2] += (c * e[2] - s * e[0]) * scale * quick; if (up && h.square) pull[1] = Math.max(0, Math.min(1.1, pull[1] + e[1] * scale * quick)); const far = Math.hypot(pull[0], pull[2]); if (far > most) { pull[0] *= most / far; pull[2] *= most / far } }
    const d = [n[0] - root.x, n[1] - root.y, n[2] - root.z], l = Math.hypot(...d) || 1, a = d.map(v => v / l), flat = Math.hypot(a[0], a[2]) || 1, side = [-a[2] / flat, 0, a[0] / flat]
    const put = i => n[i] - a[i] * PAST - side[i] * ACROSS
    // Nor is the arm folded into its own shoulder plate while it gets there.
    goal.set(put(0), put(1), put(2)).sub(root); if (goal.length() < NEAR) goal.setLength(NEAR); goal.add(root)
    // On its way there the forearm swings round the breastplate, not through it.
    p.gz -= .3 * Math.sin(Math.PI * k);
    p.gx += (goal.x - p.gx) * k; p.gy += (goal.y - p.gy) * k; p.gz += (goal.z - p.gz) * k; p.palm = last = a; p.grasp = k; p.sling = slung = Math.max(slung, k)
    return p
  }
  return { hold, reset }
}
