// Three lights, allocated once to avoid compiling shaders in combat.
// Repeated rounds share one light so a burst does not strobe the room.
import * as T from 'three'

export function createFlares(scene, calm = () => false) {
  const lamps = Array.from({ length: 3 }, () => {
    const l = new T.PointLight(0xffb060, 0, 14, 2)
    l.position.y = -50
    scene.add(l)
    return l
  })
  const live = [], best = [null, null, null]
  const shot = { t: 1, life: .26, far: 7, hue: 0xffa552, x: 0, y: 0, z: 0, power: 0 }
  function offer(f, k) {
    f.k = k
    for (let i = 0; i < 3; i++) {
      if (best[i] && best[i].k >= k) continue
      for (let j = 2; j > i; j--) best[j] = best[j-1]
      best[i] = f
      break
    }
  }
  return {
    add(f) {
      if (calm()) return
      live.push({ life: .06, far: 14, hue: 0xffb060, power: 30, ...f, t: 0 })
      if (live.length > 12) live.shift()
    },
    muzzle(x, y, z, power) {
      if (calm()) return
      shot.x = x; shot.y = y; shot.z = z
      shot.t = 0; shot.power = Math.min(2.8, power * .105)
    },
    step(dt) {
      best.fill(null)
      if (calm()) { live.length = 0; shot.t = shot.life }
      // Hold through the next automatic shot, then fade the reflected glow.
      if ((shot.t += dt) < shot.life) {
        const u = Math.max(0, (shot.t - .13) / (shot.life - .13))
        offer(shot, shot.power * (1 - u*u*(3-2*u)))
      }
      for (let i = live.length; i--;) {
        const f = live[i]
        if ((f.t += dt) >= f.life) live.splice(i, 1)
        else offer(f, f.power * (1 - f.t / f.life) ** 1.5)
      }
      lamps.forEach((l, i) => {
        const f = best[i]
        l.intensity = f ? f.k : 0
        if (f) { l.position.set(f.x, f.y, f.z); l.color.set(f.hue); l.distance = f.far }
      })
    }
  }
}
