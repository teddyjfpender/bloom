// Draws the dead from the bones the dead module makes. BLOCKOUT: a box a bone, in
// one draw. The dead's owner replaces this and keeps the shape:
// createHorde(ctx) gives { step(frame), marks, gore(list) }.
import * as T from 'three'
import { lookOf } from './looks.js'
// Width and depth of each bone; its length is written into the matrix by hand below.
const sizes = [[.30, .22, .19], [.40, .40, .23], [.12, .12, .12], [.19, .26, .22], [.12, .31, .12], [.10, .29, .10], [.10, .17, .05], [.12, .31, .12], [.10, .29, .10], [.10, .17, .05], [.17, .44, .17], [.13, .44, .13], [.11, .24, .08], [.17, .44, .17], [.13, .44, .13], [.11, .24, .08]], rows = 72, bones = 16
export function createHorde({ scene, dead }) {
  const { pack, run } = dead, mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), new T.MeshStandardMaterial({ roughness: .8 }), rows * bones), m = mesh.instanceMatrix.array, looks = new Map(), c = new T.Color(), warm = new T.Color(1.6, .55, .2); mesh.setColorAt(0, c); const hues = mesh.instanceColor.array; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.instanceColor.setUsage(T.DynamicDrawUsage); scene.add(mesh)
  return {
    marks: pack.marks, mesh,
    step({ dt, water, foes, hits, camera, calm }) {
      pack.foes[0].u.set(foes.u, pack.foes[0].at); pack.dt = dt; pack.water = water; pack.calm = calm ? 1 : 0; camera.position.toArray(pack.eye); pack.hits_n = Math.min(64, hits.length); hits.slice(0, 64).forEach((e, i) => { const h = pack.hits[i]; for (const k in e) h[k] = e[k] }); run()
      const r = pack.rows; let n = 0
      for (let i = 0; i < rows; i++) { const o = i * 368, s = o + 352, fade = r[s + 2]; if (fade <= 0) continue; const seed = r[s + 1]; let look = looks.get(seed); if (!look) looks.set(seed, look = lookOf(seed)); const swing = r[s + 6]
        for (let b = 0; b < bones; b++) { const p = o + b * 16; if (!r[p] && !r[p + 1] && !r[p + 2]) continue; const [w, l, d] = sizes[b], q = n * 16; for (let k = 0; k < 3; k++) { m[q + k] = r[p + k * 4] * w; m[q + 4 + k] = r[p + k * 4 + 1] * l; m[q + 8 + k] = r[p + k * 4 + 2] * d; m[q + 12 + k] = r[p + k * 4 + 3] } m[q + 15] = 1; if (fade < 1) m[q + 13] -= (1 - fade) * .5
          c.copy(b === 3 || b === 2 || b === 6 || b === 9 ? look.skin : b < 2 || b < 10 ? look.coat : look.legs); if (swing && b > 3 && b < 7) c.lerp(warm, Math.min(1, swing * 1.2)); hues[n * 3] = c.r; hues[n * 3 + 1] = c.g; hues[n * 3 + 2] = c.b; n++ } }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; if (looks.size > 400) looks.clear()
    },
    gore: () => pack.gore.slice(0, pack.gore_n)
  }
}
