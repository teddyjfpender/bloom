// Runs the Blood sculptor; adapted from design/cast.js. No imports: workers have
// no import map. Numbers: 100 to 199 place, 200 to 299 the dead, 300 to 399 arms.
export const layers = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass']
const head = 10, vertexWords = 2400000, indexWords = 1800000, bytes = (head + vertexWords + indexWords) * 4

// code: a compiled WebAssembly.Module.
export function openForge(code) {
  const e = new WebAssembly.Instance(code, {}).exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(bytes, 16); if (!base) throw Error('Could not allocate the forge')
  // Returns null when a form has nothing in that material.
  // Signed distance from each point (x, y, z in the form's own metres) to the form.
  function feel({ form, size: [a, b, c] = [0, 0, 0] }, points) {
    const n = points.length / 3; if (n > 400000) throw Error('Too many points to feel at once')
    new Uint32Array(e.memory.buffer, base, 2).set([form, 0]); new Float32Array(e.memory.buffer, base + 8, 4).set([.01, a, b, c]); new Uint32Array(e.memory.buffer, base + 24, 1)[0] = n
    new Float32Array(e.memory.buffer, base + head * 4, points.length).set(points); e.feel(base)
    return new Float32Array(e.memory.buffer, base + (head + 1200000) * 4, n).slice()
  }
  return Object.assign(cast, { feel })
  function cast({ form, layer, voxel = .02, size: [a, b, c] = [0, 0, 0] }) {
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
