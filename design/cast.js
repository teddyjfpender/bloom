// Runs the Blood sculptor. No imports: workers have no import map.
export const layers = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass']
export const forms = { torso: 0, carapace: 1, pauldron: 2, upperArm: 3, forearm: 4, gauntlet: 5, girdle: 6, thigh: 7, greave: 8, boot: 9, helm: 10, backpack: 11, weapon: 12, gun: 13, barrels: 14,
  pier: 20, rib: 21, buttress: 22, tomb: 23, statue: 24, carcass: 25, crag: 26, lure: 27, polyp: 28, shard: 29, keep: 30, censer: 31, rubble: 32, husk: 33, claw: 34 }
const head = 8, vertexWords = 2400000, indexWords = 1800000, bytes = (head + vertexWords + indexWords) * 4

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
  return Object.assign(cast, { feel })
  function cast({ form, layer, voxel, a = 0, b = 0, c = 0 }) {
    new Uint32Array(e.memory.buffer, base, 2).set([form, layer]); new Float32Array(e.memory.buffer, base + 8, 4).set([voxel, a, b, c])
    e.sculpt(base)
    const [v, i] = new Uint32Array(e.memory.buffer, base + 24, 2)
    if (v === 0xffffffff) throw Error(`The forge could not cast form ${form}, ${layers[layer]}`)
    if (!i) return null
    const raw = new Float32Array(e.memory.buffer, base + head * 4, v * 8), position = new Float32Array(v * 3), normal = new Int8Array(v * 4), wear = new Uint8Array(v * 2)
    for (let n = 0; n < v; n++) {
      for (let k = 0; k < 3; k++) { position[n * 3 + k] = raw[n * 8 + k]; normal[n * 4 + k] = Math.round(raw[n * 8 + 3 + k] * 127) }
      wear[n * 2] = Math.round(raw[n * 8 + 6] * 255); wear[n * 2 + 1] = Math.round((raw[n * 8 + 7] * .5 + .5) * 255)
    }
    const index = new Uint32Array(e.memory.buffer, base + (head + vertexWords) * 4, i)
    return { position, normal, wear, index: v < 65536 ? Uint16Array.from(index) : index.slice() }
  }
}
