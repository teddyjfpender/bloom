// This module can run in a worker or in Node for asset validation.
export const names = ['flower', 'vent', 'pack', 'turret', 'barrier', 'ammo', 'health', 'shield', 'scrap']
const words = 196608, indexCapacity = 294912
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
  e.produce(base, 11)
  outputs.sky = new Uint8Array(e.memory.buffer, indexStart, 768 * 384 * 4).slice()
  e.blood_free(base, bytes)
  return outputs
}

// Scratch layout matches light.blood. Process 6,553 triangles at a time so
// a large station never requires resizing the ABI packet in a wasm call.
export async function gather(code, triangles) {
  if (triangles.length % 10 || !triangles.every(Number.isFinite)) throw Error('Invalid light geometry')
  const { instance } = await WebAssembly.instantiate(code)
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(bytes, 16)
  if (!base) throw Error('Could not allocate lighting chart')
  e.produce(base, 12)
  const stream = new Float32Array(e.memory.buffer, base + 8 + 131072 * 4, 65530)
  for (let i=0; i<triangles.length; i+=stream.length) {
    const batch = triangles.subarray(i, i+stream.length)
    stream.set(batch)
    e.produce(base, 14 + batch.length / 10)
  }
  e.produce(base, 13)
  const data = new Uint8Array(e.memory.buffer, base + 8 + words * 4, 256 * 256 * 4).slice()
  e.blood_free(base, bytes)
  return data
}
