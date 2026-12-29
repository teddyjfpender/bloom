import * as T from 'three'
import { names, compileStudio } from './generate.js'

function bake(code,input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onerror = e => { worker.terminate(); reject(Error(e.message)) }
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.postMessage({code,input}, input ? [input.triangles.buffer,...input.weapons.map(w=>w.buffer)] : [])
  })
}

export async function buildAssets(code) {
  return unpack(await bake(code ?? await compileStudio(),null))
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
  const sky = new T.DataTexture(packet.sky, 768, 384)
  sky.wrapS = T.RepeatWrapping
  sky.magFilter = T.LinearFilter
  sky.minFilter = T.LinearMipmapLinearFilter
  sky.generateMipmaps = true
  sky.needsUpdate = true
  const tide = new T.Data3DTexture(packet.tide,64,64,16)
  tide.wrapS = tide.wrapT = tide.wrapR = T.RepeatWrapping
  tide.magFilter = tide.minFilter = T.LinearFilter
  tide.needsUpdate = true
  const kit = { weather, grade, sky, tide, sun:new T.Vector3().fromArray(packet.sun) }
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

// Only static occluders exist when the station is frozen. Use true vertex
// positions (including any parent transforms) and one linear RGB per face.
export function collectTriangles(scene) {
  scene.updateMatrixWorld(true)
  const meshes = []
  let count = 0
  scene.traverseVisible(o => {
    if (!o.isMesh || o.material.alphaTest || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh) return
    count += o.geometry.index?.count ?? o.geometry.attributes.position.count
    meshes.push(o)
  })
  const point = new T.Vector3()
  const faces = new Float32Array(count / 3 * 10)
  let dst = 0
  const pack = x => Math.round(Math.min(1,Math.max(0,x))*255)
  for (const mesh of meshes) {
    const {index,attributes:{position,color}} = mesh.geometry
    const n = index?.count ?? position.count
    for (let j=0; j<n; j+=3) {
      let r=0, g=0, b=0
      for (let k=0; k<3; k++) {
        const v = index ? index.getX(j+k) : j+k
        point.fromBufferAttribute(position,v).applyMatrix4(mesh.matrixWorld).toArray(faces,dst)
        dst+=3
        if (color) {
          r+=color.getX(v)
          g+=color.getY(v)
          b+=color.getZ(v)
        }
      }
      faces[dst++] = color ? pack(r/3) | pack(g/3)<<8 | pack(b/3)<<16 : 0x505050
    }
  }
  return faces
}

export function weaponFaces(guns) {
  const proxy=new T.Mesh()
  proxy.castShadow=true
  return guns.map(g=>{
    proxy.geometry=g
    return collectTriangles(proxy)
  })
}

export async function bakeStation(scene,guns,code) {
  const data = await bake(code ?? await compileStudio(),{triangles:collectTriangles(scene),weapons:weaponFaces(guns)})
  const transfer = new T.DataTexture(data.transfer,256,256)
  transfer.magFilter = transfer.minFilter = T.LinearFilter
  transfer.needsUpdate = true
  function volume(bytes) {
    const grid = new T.Data3DTexture(bytes,40,40,8)
    grid.magFilter = grid.minFilter = T.LinearFilter
    grid.needsUpdate = true
    return grid
  }
  const mirror = new T.DataArrayTexture(data.mirror,128,64,15)
  mirror.generateMipmaps=true
  mirror.minFilter=T.LinearMipmapLinearFilter
  mirror.magFilter=T.LinearFilter
  mirror.wrapS=T.RepeatWrapping
  mirror.needsUpdate=true
  return { transfer, mirror, light:volume(data.light), direction:volume(data.direction),
    map:data.map, cards:data.cards }
}
