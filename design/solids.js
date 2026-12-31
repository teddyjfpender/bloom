// Typed view of the Blood body solver at the end of afterglow/studio/vigil.blood.
const head = 8, stones = 64, stride = 8, most = 32, boxes = head + stones + most * stride, words = boxes + 16 * 5
export function createSolids(code, map) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(words * 4, 16); if (!base) throw Error('Could not allocate the crowd')
  const f = new Float32Array(e.memory.buffer, base, words), u = new Uint32Array(e.memory.buffer, base, head), [half, near, far] = map.hall
  f.fill(0); f.set([half, near, far], 3)
  // Bodies are { x, z, room, girth, mass, slip, solid }: solid is 1 to push and
  // be pushed, 0 to be stopped by stone alone and -1 to pass through everything.
  function press(bodies, moving, lean) {
    if (bodies.length > most) throw RangeError('Too many bodies')
    u[0] = bodies.length; f[2] = moving ? 1 : 0; f[6] = lean
    bodies.forEach((b, i) => { const at = head + stones + i * stride; f[at] = b.x; f[at + 1] = b.z; f[at + 2] = b.room; f[at + 3] = b.girth; f[at + 4] = b.mass; f[at + 5] = b.slip; f[at + 6] = b.solid })
    e.crowd(base)
    bodies.forEach((b, i) => { if (b.solid < 0) return; const at = head + stones + i * stride; b.x = f[at]; b.z = f[at + 1] })
  }
  // What stands in the hall. Call it again whenever stone falls or is cleared.
  press.lay = ({ stones: discs, walls = [] }) => {
    if (discs.length > 32 || walls.length > 16) throw RangeError('The hall holds at most 32 stones and 16 walls')
    u[1] = discs.length; discs.forEach(([x, z], i) => f.set([x, z], head + i * 2)); u[7] = walls.length; walls.forEach(([x, z, w, d, yaw = 0], i) => f.set([x, z, w, d, yaw], boxes + i * 5))
  }
  press.lay(map); return press
}
