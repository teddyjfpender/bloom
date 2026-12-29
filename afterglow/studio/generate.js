// This module can run in a worker or in Node for asset validation.
export const names = ['flower', 'vent', 'pack', 'turret', 'barrier', 'ammo', 'health', 'shield', 'scrap']
const words = 196608, indexCapacity = 98304
const bytes = (2 + words + indexCapacity) * 4

export async function generate(code) {
  const { instance } = await WebAssembly.instantiate(code)
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(bytes, 16)
  if (!base) throw Error('Could not allocate Bloodshot mesh buffer')
  const start = base + 8, indexStart = start + words * 4
  const outputs = {}
  for (let id = 0; id < names.length; id++) {
    e.produce(base, id)
    // Mesh allocation can grow memory, invalidating earlier views.
    const heap = e.memory.buffer
    const [count, n] = new Uint32Array(heap, base, 2)
    if (!count || count * 8 > words || !n || n % 3 || n > indexCapacity) {
      throw Error('Invalid Bloodshot output for ' + names[id])
    }
    const vertices = new Float32Array(heap, start, count * 8).slice()
    const indices = Uint16Array.from(new Uint32Array(heap, indexStart, n))
    outputs[names[id]] = { vertices, indices }
  }
  e.produce(base, names.length)
  outputs.weather = new Uint8Array(e.memory.buffer, indexStart, 256 * 256 * 4).slice()
  e.produce(base, names.length + 1)
  outputs.grade = new Uint8Array(e.memory.buffer, indexStart, 32 ** 3 * 4).slice()
  e.blood_free(base, bytes)
  return outputs
}
