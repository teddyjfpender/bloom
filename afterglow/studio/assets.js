import * as T from 'three'
import { names } from './generate.js'

export function buildAssets() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onerror = e => { worker.terminate(); reject(Error(e.message)) }
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
  }).then(unpack)
}

export function unpack(packet) {
  const weather = new T.DataTexture(packet.weather, 256, 256)
  weather.wrapS = weather.wrapT = T.RepeatWrapping
  weather.magFilter = T.LinearFilter
  weather.minFilter = T.LinearMipmapLinearFilter
  weather.generateMipmaps = true
  weather.needsUpdate = true
  const grade = new T.Data3DTexture(packet.grade, 32, 32, 32)
  grade.magFilter = grade.minFilter = T.LinearFilter
  grade.needsUpdate = true
  const kit = { weather, grade }
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53, metalness: 0.09 })
  const color = new T.Color()
  for (const name of names) {
    const { vertices, indices } = packet[name]
    const length = vertices.length / 8 * 3
    const p = new Float32Array(length), n = new Float32Array(length), c = new Float32Array(length)
    for (let i = 0, j = 0; i < vertices.length; i += 8, j += 3) {
      for (let k = 0; k < 3; k++) {
        p[j+k] = vertices[i+k]
        n[j+k] = vertices[i+3+k]
      }
      color.setHex(vertices[i+6]).multiplyScalar(vertices[i+7]).toArray(c, j)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('normal', new T.BufferAttribute(n, 3))
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    g.setIndex(new T.BufferAttribute(indices, 1))
    const mesh = new T.Mesh(g, paint)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    kit[name] = mesh
  }
  return kit
}
