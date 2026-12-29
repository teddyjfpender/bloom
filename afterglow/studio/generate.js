// This module can run in a worker or in Node for asset validation.
export const names = ['flower', 'vent', 'pack', 'turret', 'barrier', 'ammo', 'health', 'shield', 'scrap','aerostat']
const meshIds = [0,1,2,3,4,5,6,7,8,14000]
const words = 196608, indexCapacity = 294912
const bytes = (2 + words + indexCapacity) * 4

// Compile once per page. Workers receive a structured clone of the compiled
// module, never a shared heap. Node tests also accept uncompiled bytes.
export async function compileStudio() {
  const response = await fetch(new URL('./studio.wasm',import.meta.url))
  if (!response.ok) throw Error('Could not load studio.wasm')
  return WebAssembly.compile(await response.arrayBuffer())
}

export async function instantiate(code) {
  const result=await WebAssembly.instantiate(code)
  const e=(result.instance || result).exports
  e.__wasm_call_ctors?.()
  return e
}

export async function generate(code) {
  const e = await instantiate(code)
  const base = e.blood_alloc(bytes, 16)
  if (!base) throw Error('Could not allocate Bloodshot mesh buffer')
  const start = base + 8, indexStart = start + words * 4
  const outputs = {}
  for (let id = 0; id < names.length; id++) {
    e.produce(base, meshIds[id])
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
  e.produce(base, 9)
  outputs.weather = new Uint8Array(e.memory.buffer, indexStart, 256 * 256 * 4).slice()
  e.produce(base, 10)
  outputs.grade = new Uint8Array(e.memory.buffer, indexStart, 32 ** 3 * 4).slice()
  e.produce(base, 11)
  outputs.sun = new Float32Array(e.memory.buffer, start, 3).slice()
  outputs.sky = new Uint8Array(e.memory.buffer, indexStart, 768 * 384 * 4).slice()
  e.produce(base, 14001)
  outputs.tide = new Uint8Array(e.memory.buffer, indexStart, 64 * 64 * 16 * 4).slice()
  e.blood_free(base, bytes)
  return outputs
}

// Scratch layout matches light.blood. Process 6,553 triangles at a time so
// a large station never requires resizing the ABI packet in a wasm call.
export async function gather(code, triangles, weapons=[]) {
  const e = await instantiate(code)
  const base = e.blood_alloc(bytes, 16)
  if (!base) throw Error('Could not allocate lighting chart')
  const stream = new Float32Array(e.memory.buffer, base+8+131072*4,65530)
  const indexStart=base+8+words*4
  const mapBytes=256*256*4
  function draw(faces,card) {
    if (faces.length%10 || !faces.every(Number.isFinite)) throw Error('Invalid light geometry')
    e.produce(base,12)
    for (let i=0; i<faces.length; i+=stream.length) {
      const batch = faces.subarray(i, i+stream.length)
      stream.set(batch)
      e.produce(base, (card?6568:14) + batch.length/10)
    }
    e.produce(base,card?6568:13)
    return new Uint8Array(e.memory.buffer,indexStart+mapBytes,mapBytes).slice()
  }
  const map=draw(triangles,false)
  const transfer=new Uint8Array(e.memory.buffer,indexStart,mapBytes).slice()
  const cards=weapons.map(faces=>draw(faces,true))
  e.blood_free(base,bytes)
  return {transfer,map,cards}
}

// The packet holds the solid scene once, followed by two 40×40×8 RGBA8
// volumes in X,Z,Y order. Copy after the call as BVH construction grows memory.
export async function traceProbes(code, triangles) {
  const capacity = 131072 * 10
  const volume = 40 * 40 * 8 * 4
  if (triangles.length > capacity || triangles.length % 10 || !triangles.every(Number.isFinite)) {
    throw Error('Invalid probe geometry')
  }
  const e = await instantiate(code)
  const mirrorBytes = 128 * 64 * 15 * 4
  const size = capacity * 4 + 2 * volume + mirrorBytes
  const base = e.blood_alloc(size, 16)
  if (!base) throw Error('Could not allocate station probes')
  new Float32Array(e.memory.buffer,base,triangles.length).set(triangles)
  e.probe(base,triangles.length/10)
  const offset = base+capacity*4
  const light = new Uint8Array(e.memory.buffer,offset,volume).slice()
  const direction = new Uint8Array(e.memory.buffer,offset+volume,volume).slice()
  const mirror = new Uint8Array(e.memory.buffer,offset+2*volume,mirrorBytes).slice()
  e.blood_free(base,size)
  return { light, direction, mirror }
}
