// One survey per landscape. Free the WebAssembly instance after packing the
// result into a single-channel texture, shared by all four suits.
export const surveySize = 512
export function survey(code, map, light) {
  const shapes = [
    ...map.stones.map(([x, z], i) => [x, z, 1.1, 0, 0, i < map.sites.length ? 4.5 : 2.4]),
    ...map.walls.map(([x, z, w, d, yaw = 0]) => [x, z, w, d, yaw, 4])
  ]
  if (shapes.length > 48) throw new RangeError('Too many survey obstacles')
  const e = new WebAssembly.Instance(code).exports
  e.__wasm_call_ctors?.()
  const offset = 4 + 48 * 6, words = offset + surveySize ** 2
  const base = e.blood_alloc(words * 4, 16)
  if (!base) throw new Error('Could not allocate the landscape survey')
  const buffer = new Float32Array(e.memory.buffer, base, words)
  new Uint32Array(e.memory.buffer, base, 1)[0] = shapes.length
  buffer.set([map.hall[0], light.x, light.z], 1)
  shapes.forEach((shape, i) => buffer.set(shape, 4 + i * 6))
  e.survey(base)
  return Uint8Array.from(buffer.subarray(offset), v => Math.round(255 * v))
}
