// The sea. BLOCKOUT: the grid the sea module fills, over the place, and one flat
// sheet beyond it to the horizon.
import * as T from 'three'
import { floorAt, heightAt } from '../data/map.js'
export function createWater({ scene, sea }) {
  const cols = 144, rows = 116, { pack, run } = sea
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = i * .5 - 35.75, z = j * .5 - 23.75; pack.ground[j * cols + i] = floorAt(x, z) < 0 ? -7 : heightAt(x, z) }
  const g = new T.PlaneGeometry(71.5, 57.5, cols - 1, rows - 1).rotateX(-Math.PI / 2).translate(0, 0, 5), material = new T.MeshStandardMaterial({ color: 0x16343a, roughness: .28, metalness: .1, transparent: true, opacity: .86 }), near = new T.Mesh(g, material), at = g.attributes.position; at.setUsage(T.DynamicDrawUsage); near.receiveShadow = true; near.frustumCulled = false; scene.add(near)
  const shape = new T.Shape().moveTo(-400, -400).lineTo(400, -400).lineTo(400, 400).lineTo(-400, 400), hole = new T.Path().moveTo(-35.75, -33.75).lineTo(-35.75, 23.75).lineTo(35.75, 23.75).lineTo(35.75, -33.75); shape.holes.push(hole)
  const far = new T.Mesh(new T.ShapeGeometry(shape).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x16343a, roughness: .4, metalness: .1 })); scene.add(far); let beat = 0
  return { step({ dt, clock, state }) {
    far.position.y = state.world.water; if (beat++ % 2) return
    pack.dt = dt * 2; pack.clock = clock; pack.water = state.world.water; pack.storm = state.world.storm; pack.wind[0] = state.world.wind_x; pack.wind[1] = state.world.wind_z; run()
    const a = at.array, h = pack.height; for (let i = 0; i < h.length; i++) a[i * 3 + 1] = h[i]; at.needsUpdate = true
  } }
}
