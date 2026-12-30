// Short lights: muzzle flash, sparks, lightning at a stake. A pool of three real
// lights, always in the scene, so nothing is rebuilt when one flares. The
// brightest three win.   flares.add({ x, y, z, hue: 0xffb060, power: 30, life: .06, far: 14 })
import * as T from 'three'
export function createFlares(scene) {
  const lamps = Array.from({ length: 3 }, () => { const l = new T.PointLight(0xffb060, 0, 14, 2); l.position.y = -50; scene.add(l); return l }), live = []
  return {
    add(f) { live.push({ life: .06, far: 14, hue: 0xffb060, power: 30, ...f, t: 0 }); if (live.length > 12) live.shift() },
    step(dt) {
      for (let i = live.length; i--;) if ((live[i].t += dt) > live[i].life) live.splice(i, 1)
      const now = live.map(f => ({ f, k: f.power * (1 - f.t / f.life) ** 1.5 })).sort((a, b) => b.k - a.k)
      lamps.forEach((l, i) => { const n = now[i]; l.intensity = n ? n.k : 0; if (n) { l.position.set(n.f.x, n.f.y, n.f.z); l.color.set(n.f.hue); l.distance = n.f.far } })
    }
  }
}
