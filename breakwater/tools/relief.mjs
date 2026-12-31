// Offline bake of the actual triangles, after Bloodshot has thinned the mesh.
// All layers share one ray tree. Moving parts which have a single known
// neighbour cast softer contact shadows in their seated positions. Interchangeable
// sights and loose rounds are traced separately so every kit can reuse them.
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const bake = new URL('../../.toolchain/breakwater-bake.wasm', import.meta.url)
const source = new URL('../blood/bake/', import.meta.url)
const vertexLimit = 131072, faceLimit = 262144
const points = 4, triangles = points + vertexLimit * 8, result = triangles + faceLimit * 3
const rest = new Map([
  [301, [300, 0, -10, -54]], [302, [300, 0, 5.3, -17.5]], [303, [300, 0, 8, 30]],
  [306, [305, 0, 18.5, 10]], [311, [310, 0, 0, -300]],
  [316, [314, 16, 26, -40]], [319, [318, 0, 45, -20]],
  [323, [322, 0, 10, -205]], [328, [326, 0, 20, -80]],
  [351, [350, 0, 0, 0]], [353, [350, 0, 0, 30]],
  [372, [371, 0, 0, 0]], [380, [379, 0, 0, 156]]
])

export function openRelief() {
  const built = statSync(bake, { throwIfNoEntry: false })?.mtimeMs ?? 0
  if (readdirSync(source).some(f => statSync(new URL(f, source)).mtimeMs > built)) {
    execFileSync('sh', [fileURLToPath(new URL('build.sh', source))], { stdio: 'inherit' })
  }
  const e = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(bake))).exports
  e.__wasm_call_ctors?.()
  const base = e.blood_alloc(4 * (result + 4 * vertexLimit), 16)
  if (!base) throw Error('Could not allocate the surface tracer')
  return (list, entries) => {
    const groups = new Map()
    for (let i = 0; i < list.length; i++) {
      const mesh = entries[i][1]
      if (!mesh) continue
      const { form, size = [], voxel } = list[i]
      const [assembly, x, y, z] = rest.get(form) ?? [form, 0, 0, 0]
      const key = [assembly, ...size].join(':')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push({ mesh, form, voxel, x, y, z })
    }
    for (const batch of groups.values()) trace(e, base, batch)
  }
}

function trace(e, base, batch) {
  const f = new Float32Array(e.memory.buffer, base), u = new Uint32Array(e.memory.buffer, base)
  let count = 0, indices = 0
  for (const row of batch) {
    const { mesh: { normal, position, index }, form, voxel, x, y, z } = row
    row.first = count
    if (count + position.length / 3 > vertexLimit || indices + index.length > faceLimit * 3) {
      throw Error('Too many triangles in relief pass at form ' + form)
    }
    for (let i = 0; i < index.length; i++) u[triangles + indices++] = index[i] + count
    for (let i = 0; i < position.length / 3; i++, count++) {
      const j = points + 8 * count, k = 4 * i
      f[j] = position[3 * i] * 1000 + x
      f[j + 1] = position[3 * i + 1] * 1000 + y
      f[j + 2] = position[3 * i + 2] * 1000 + z
      const inv = 1 / (Math.hypot(normal[k], normal[k + 1], normal[k + 2]) || 1)
      f[j + 3] = normal[k] * inv
      f[j + 4] = normal[k + 1] * inv
      f[j + 5] = normal[k + 2] * inv
      f[j + 6] = voxel * 1000
      f[j + 7] = form
    }
  }
  u.set([count, indices / 3, 48, 0])
  e.relief(base)
  const raw = new Float32Array(e.memory.buffer, base + 4 * result, count * 4)
  for (const { mesh, first, form } of batch) store(mesh, form, raw.subarray(first * 4))
}

// One edge-aware smoothing step takes out sampling noise without blurring
// wood into a rivet or carrying light over the rim of an eye socket.
function store({ normal, wear, index }, form, raw) {
  const n = wear.length / 2, sum = new Float32Array(n), weight = new Float32Array(n)
  function pair(i, j) {
    const a = 4 * i, b = 4 * j
    const cos = (normal[a] * normal[b] + normal[a + 1] * normal[b + 1] + normal[a + 2] * normal[b + 2]) / 16129
    const w = Math.max(0, cos - .75) * Math.max(0, 1 - Math.abs(raw[a] - raw[b]) * 4)
    sum[i] += raw[b] * w
    sum[j] += raw[a] * w
    weight[i] += w
    weight[j] += w
  }
  for (let i = 0; i < index.length; i += 3) {
    pair(index[i], index[i + 1])
    pair(index[i + 1], index[i + 2])
    pair(index[i + 2], index[i])
  }
  // Keep the forge's sub-voxel SDF contribution. Its signed tangent
  // distances are negative on raised edges, unlike the mesh curvature.
  for (let i = 0; i < n; i++) {
    const a = 4 * i
    const visible = (raw[a] * 4 + sum[i]) / (4 + weight[i])
    const ao = .84 * visible + .16 * wear[2 * i] / 255
    const ridge = .85 * raw[a + 1] + .15 * (1 - wear[2 * i + 1] / 127.5)
    wear[2 * i] = Math.min(255, 4 * Math.round(ao * 64))
    wear[2 * i + 1] = Math.min(255, 128 + 8 * Math.round(ridge * 16))
    if (form === 350 || form === 351 || form === 354) normal[a + 3] = 4 * Math.round(raw[a + 2] * 31)
  }
}
