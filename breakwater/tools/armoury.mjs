// Photograph the shipped casts once, off the gameplay thread. Run with
// node breakwater/tools/armoury.mjs after changing the kit or its finish.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { modern } from '../data/guns.js'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const out = new URL('../stills/', import.meta.url)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  // Only serve the local game modules and castings, even offline.
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>' })
    if (!/^\/(design|afterglow|breakwater|node_modules\/three)\//.test(path)) return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL('../..' + path, import.meta.url)) })
  })
  await page.goto('http://localhost/')
  const stills = await page.evaluate(async ids => {
    const T = await import('three')
    const { build, staticKit } = await import('/breakwater/arms/weapons.js')
    const { unpack } = await import('/design/casts.js')
    const casts = new Map()
    for (const name of ['hands','arms']) {
      const file = await fetch('/breakwater/casts/' + name + '.bin')
      const raw = new Response(file.body.pipeThrough(new DecompressionStream('gzip')))
      for (const pair of unpack(new Uint8Array(await raw.arrayBuffer())).casts) casts.set(...pair)
    }
    const get = (f,l) => casts.get([f,l,0,0,0].join(':'))
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setSize(864, 304)
    renderer.toneMapping = T.ACESFilmicToneMapping
    const scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, .1, 10)
    scene.add(new T.HemisphereLight(0xe7f6ff,0xc8ac93,1.9))
    for (const [x,y,z,color,intensity] of [[-2,4,2,0xffefdb,3.4],[0,1,-2,0x9ce9ff,4.6],[1,-1,2,0xd9eaff,1.3]]) {
      const lamp = new T.DirectionalLight(color, intensity)
      lamp.position.set(x,y,z)
      scene.add(lamp)
    }
    eye.position.z = 3
    return ids.map(id => {
      const { solid, table } = staticKit(id, get)
      const g = build(solid), { rig, wear, normal } = g.attributes
      const rgb = [], normals = []
      for (let i = 0; i < rig.count; i++) {
        const { hue, metal } = table[rig.getW(i) & 15]
        const light = .38 + .78 * wear.getX(i)
        const edge = Math.max(0, wear.getY(i) - .57) * metal * .45
        rgb.push(...hue.map(v => v * light + edge))
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      }
      g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      // Show the side-fed magazine clear of the upright spare on the
      // Vectorline and Barrage. Keep the same projection and scale.
      const side = id===22 || id===26
      g.rotateY(Math.PI / 2 - (side ? .53 : .26)).rotateX(side ? .31 : .24).rotateZ(side ? .048 : -.055).center()
      const size = g.boundingBox.getSize(new T.Vector3()), aspect = 864 / 304
      const half = Math.max(size.x / aspect, size.y, .172) * .528
      eye.left = -(eye.right = half * aspect)
      eye.bottom = -(eye.top = half)
      eye.updateProjectionMatrix()
      const mesh = new T.Mesh(g, new T.MeshPhongMaterial({ vertexColors: true, specular: 0x585a5b, shininess: 42 }))
      scene.add(mesh)
      renderer.render(scene, eye)
      const url = renderer.domElement.toDataURL('image/webp', .93)
      scene.remove(mesh)
      g.dispose()
      mesh.material.dispose()
      return url.split(',')[1]
    })
  }, [1, ...modern])
  stills.forEach((data, i) => writeFileSync(new URL('gun-' + [1, ...modern][i] + '.webp', out), Buffer.from(data, 'base64')))
} finally { await browser.close() }
