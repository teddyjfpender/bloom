// The lights of the place. BLOCKOUT: sky, one moon with a shadow that follows the
// player, a lamp in each roofed room and the harbour lamp once the power is on.
// The place's owner adds the baked light here. Every light is made at the start:
// adding one later would rebuild every shader in the middle of a fight.
import * as T from 'three'
import { floors, map } from '../data/map.js'
export function createLight({ scene, lens }) {
  const sky = new T.HemisphereLight(0x8fb3bb, 0x55564c, 2.3), moon = new T.DirectionalLight(0xffc68a, 2.6), dir = new T.Vector3(-.62, .46, .40).normalize(); scene.add(sky, moon, moon.target)
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -.0004; moon.shadow.normalBias = .04; Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 110 })
  const rooms = floors.filter(f => f.roof > 3 && !f.axis).map(f => { const l = new T.PointLight(0xffa851, 34, 19, 1.8); l.position.set((f.box[0] + f.box[2]) / 2, f.h0 + f.roof - .6, (f.box[1] + f.box[3]) / 2); scene.add(l); return l })
  const lamp = new T.SpotLight(0xffd9a0, 0, 60, .30, .5, 1.2); lamp.position.set(0, 10.8, 8.5); scene.add(lamp, lamp.target)
  lens.air.dir.value.copy(dir); lens.air.fog.value.setRGB(.075, .115, .13); lens.air.glare.value.setRGB(.30, .15, .05); lens.air.haze.value = .013
  return { key: dir, step({ state, me }) {
    const w = state.world, dark = w.special === 1 && w.phase !== 0
    // The shadow moves in whole texels, so its edges do not crawl.
    const step = 52 / 2048, x = Math.round(me.x / step) * step, z = Math.round(me.z / step) * step; moon.target.position.set(x, 0, z); moon.position.copy(dir).multiplyScalar(55).add(moon.target.position)
    // Dusk in round one, night by the fifth.
    const night = Math.min(1, w.round / 5); sky.intensity = 2.3 - .7 * night - (dark ? .4 : 0); moon.color.setRGB(1 - .45 * night, .60 + .08 * night, .32 + .5 * night); moon.intensity = 2.9 - 1.1 * night; lens.air.glare.value.setRGB(.30 * (1 - night) + .02, .15 * (1 - night) + .03, .05 + .02 * night)
    for (const l of rooms) l.intensity = dark ? 0 : w.power ? 60 : 22
    lamp.intensity = w.power && !dark ? 420 : 0; lamp.target.position.set(Math.sin(w.sweep) * 20, 0, 8.5 + Math.cos(w.sweep) * 20)
  } }
}
