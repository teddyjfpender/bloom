// Cinderkin: burnt-out pilgrims. A charred robe hangs from a bowed back, a coal
// still burns in the open ribs, and the long arms reach before the feet arrive.
// Bearers are the same dead, swollen, hauling an iron yoke.
import * as T from 'three'
import { forms, layers } from './forge.js'
import { surface } from './surface.js'
const request = (form, layer, big) => ({ form: forms[form], layer, voxel: form === 'husk' ? .019 : .013, a: big, b: 0, c: 0 })
export const foeCastings = () => [0, 1].flatMap(big => ['husk', 'claw'].flatMap(form => layers.map((_, i) => request(form, i, big))))
export function createCinderkin(x, z, seed, ember, foundry, kind = 'pilgrim') {
  const root = new T.Group(), arms = [], big = kind === 'bearer' ? 1 : 0, wick = kind === 'wick', body = new T.Group(); root.add(body)
  const m = { under: surface('char', { color: big ? 0x2b2422 : wick ? 0x3a2019 : 0x383030, roughness: .94, wear: 1 }), bone: surface('bone', { color: 0x8f8069, roughness: .72, wear: 1 }), steel: surface('trim', { color: 0x3f3a36, roughness: .55, metalness: .9, wear: 1 }), ember: new T.MeshStandardMaterial({ color: 0x100603, emissive: ember, emissiveIntensity: 5 }) }; if (wick) { m.under.emissive.set(ember); m.under.emissiveIntensity = .04 }
  const names = { under: big ? 'bearer robe' : 'pilgrim robe', bone: 'open ribs', steel: 'iron yoke', ember: 'last coal' }
  const cast = (form, to) => layers.forEach((layer, i) => { const g = foundry.take(request(form, i, big)); if (!g) return; const o = new T.Mesh(g, m[layer]); o.castShadow = layer !== 'ember'; o.receiveShadow = true; o.userData = { part: form === 'claw' ? (layer === 'bone' ? 'claw' : 'long arm') : names[layer], joint: 'target', material: layer, settings: ['palette.ember'], source: 'design/forge/land.blood' }; to.add(o) })
  cast('husk', body)
  for (const s of [-1, 1]) { const arm = new T.Group(); arm.position.set(s * (big ? .36 : .27), 1.20, .02); arm.scale.x = s; body.add(arm); arms.push(arm); cast('claw', arm) }
  // Raise is 0 while walking and 1 as the blow falls. Heat flares the coal.
  root.userData.reach = (raise, sway, heat = 0) => { arms.forEach((a, i) => { a.rotation.x = -.25 - (big ? 2.0 : 1.15) * raise + sway * (i ? .22 : -.22); a.rotation.z = (i ? 1 : -1) * .35 * raise }); body.rotation.x = .10 * Math.abs(sway) - .20 * raise; m.ember.emissiveIntensity = 5 + 14 * heat; if (wick) m.under.emissiveIntensity = .04 + .22 * heat * heat }
  root.userData.reach(0, 0); root.userData.kind = kind
  root.scale.setScalar((big ? 1.62 : wick ? .92 : 1.12) + .05 * Math.sin(seed * 2.4)); root.position.set(x, 0, z); root.userData.home = new T.Vector3(x, 0, z)
  return Object.assign(root, { dispose: () => Object.values(m).forEach(q => q.dispose()) })
}
