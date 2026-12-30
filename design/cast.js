// Runs the Blood sculptor. No imports: workers have no import map.
export const layers = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass']
export const forms = { torso: 0, carapace: 1, pauldron: 2, upperArm: 3, forearm: 4, gauntlet: 5, girdle: 6, thigh: 7, greave: 8, boot: 9, helm: 10, backpack: 11, weapon: 12, gun: 13, barrels: 14,
  pier: 20, rib: 21, buttress: 22, tomb: 23, statue: 24, carcass: 25, crag: 26, lure: 27, polyp: 28, shard: 29, keep: 30, censer: 31, rubble: 32, husk: 33, claw: 34, skull: 35, loin: 36, arm: 37, thew: 38, shank: 39, burden: 40,
  bellhouse: 50, kiln: 51, ossuary: 52, saint: 53, pillar: 54, screen: 55, rampart: 56, front: 57, window: 58, sealed: 59, chain: 60, brazier: 61, creeper: 62, graves: 63, keystone: 64, altar: 65, bell: 66, hive: 67, grate: 68, heap: 69 }
const head = 10, vertexWords = 2400000, indexWords = 1800000, bytes = (head + vertexWords + indexWords) * 4

export async function openForge(code) {
  const result = await WebAssembly.instantiate(code), e = (result.instance ?? result).exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(bytes, 16); if (!base) throw Error('Could not allocate the forge')
  // Returns null when a form has nothing in that material.
  // Signed distance from each point (x, y, z in the form's own metres) to the form.
  function feel({ form, a = 0, b = 0, c = 0 }, points) {
    const n = points.length / 3; if (n > 400000) throw Error('Too many points to feel at once')
    new Uint32Array(e.memory.buffer, base, 2).set([form, 0]); new Float32Array(e.memory.buffer, base + 8, 4).set([.01, a, b, c]); new Uint32Array(e.memory.buffer, base + 24, 1)[0] = n
    new Float32Array(e.memory.buffer, base + head * 4, points.length).set(points); e.feel(base)
    return new Float32Array(e.memory.buffer, base + (head + 1200000) * 4, n).slice()
  }
  // One sheet of fine grain, 512 texels each way; see forge/grain.blood.
  function sheet(k) { new Uint32Array(e.memory.buffer, base, 2).set([0, k]); e.grain(base); return new Uint8Array(e.memory.buffer, base + (head + vertexWords) * 4, 512 * 512 * 4).slice() }
  return Object.assign(cast, { feel })
  function cast({ form, layer, voxel, a = 0, b = 0, c = 0, sheet: k }) {
    if (k !== undefined) return { texels: sheet(k) }
    new Uint32Array(e.memory.buffer, base, 2).set([form, layer]); new Float32Array(e.memory.buffer, base + 8, 4).set([voxel, a, b, c])
    e.sculpt(base)
    const [v, i, lean, far] = new Uint32Array(e.memory.buffer, base + 24, 4)
    if (v === 0xffffffff) throw Error(`The forge could not cast form ${form}, ${layers[layer]}`)
    if (!i) return null
    const raw = new Float32Array(e.memory.buffer, base + head * 4, v * 8), position = new Float32Array(v * 3), normal = new Int8Array(v * 4), wear = new Uint8Array(v * 2)
    for (let n = 0; n < v; n++) {
      for (let k = 0; k < 3; k++) { position[n * 3 + k] = raw[n * 8 + k]; normal[n * 4 + k] = Math.round(raw[n * 8 + 3 + k] * 127) }
      // The shade comes with the firelight that reaches the point, in 127 whole steps above it.
      const lit = Math.floor(raw[n * 8 + 6]); normal[n * 4 + 3] = lit; wear[n * 2] = Math.round(Math.min(1, (raw[n * 8 + 6] - lit) / .998) * 255); wear[n * 2 + 1] = Math.round((raw[n * 8 + 7] * .5 + .5) * 255)
    }
    const word = v < 65536 ? Uint16Array : Uint32Array, list = (at, n) => word.from(new Uint32Array(e.memory.buffer, base + (head + vertexWords + at) * 4, n))
    // Enemies also get two leaner lists of triangles over the same points.
    return { position, normal, wear, index: list(0, i), ...lean && { lean: list(i, lean), far: list(i + lean, far) } }
  }
}
