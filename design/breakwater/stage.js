import * as T from 'three'
import { createFoundry } from '../../breakwater/view/foundry.js'
import { createIsland } from './island.js'
import { isModel } from './review.js'

const setups = {
  studio:   [0xffead1, 0xadcffb, 0xb7e8ff, '#414c56', '#1a1f25'],
  daylight: [0xfff4e0, 0xd6eafe, 0xffffff, '#929da7', '#424f5b'],
  dusk:     [0xffaa63, 0x749dd6, 0xffbc7d, '#513b35', '#151822']
}

// A soft photographic backdrop. Use the same texture for captures so the
// exported pixels match the viewport, including when the clip is paused.
function backdrop() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 768
  const ctx = c.getContext('2d'), texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  let last
  return light => {
    if (light === last) return texture
    last = light
    const [, , , bright, dark] = setups[light]
    const g = ctx.createRadialGradient(515, 274, 12, 512, 304, 597)
    g.addColorStop(0, bright)
    g.addColorStop(1, dark)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, c.width, c.height)
    texture.needsUpdate = true
    return texture
  }
}

function lightRig(scene, floor) {
  const key = new T.DirectionalLight(), fill = new T.DirectionalLight(), rim = new T.DirectionalLight()
  const sky = new T.HemisphereLight(0xc8d5e6, 0x95857a)
  key.position.set(3, 5, 3)
  fill.position.set(-5, 2, 1)
  rim.position.set(-1, 3, -4)
  scene.add(key, fill, rim, sky)
  if (floor) {
    const plane = new T.Mesh(new T.PlaneGeometry(24, 24), new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;
        void main() {
          vec2 d=abs(fract(p*2.+.5)-.5)/max(fwidth(p*2.),vec2(.001));
          float line=1.-clamp(min(d.x,d.y),0.,1.);
          float falloff=1.-smoothstep(.1,5.,length(p));
          float contact=exp(-dot(p,p)*2.);
          gl_FragColor=vec4(vec3(line*.52),falloff*(.24+.16*line+.44*contact));
        }`
    }))
    plane.rotation.x = -Math.PI / 2
    plane.position.y = -.005
    scene.add(plane)
    key.castShadow = true
    Object.assign(key.shadow.camera, { left:-3, right:3, top:3, bottom:-3, near:.1, far:16 })
    key.shadow.mapSize.set(1024,1024)
    key.shadow.normalBias = .008
    const shadow = new T.Mesh(plane.geometry, new T.ShadowMaterial({ opacity: .36, depthWrite: false }))
    shadow.rotation.copy(plane.rotation)
    shadow.position.y = -.003
    shadow.renderOrder = 1
    shadow.receiveShadow = true
    scene.add(shadow)
  }
  const background = backdrop()
  return ({ light, intensity }) => {
    const [a, b, c] = setups[light]
    scene.background = background(light)
    key.color.setHex(a); fill.color.setHex(b); rim.color.setHex(c)
    key.intensity = 3.1 * intensity
    fill.intensity = 1.8 * intensity
    rim.intensity = 3 * intensity
    sky.intensity = (light === 'dusk' ? .6 : 1.25) * intensity
  }
}

export function createViewport(canvas, frame) {
  let renderer, foundry
  const stages = new Map()
  // A normalized pin needs the original camera aspect to keep pointing at
  // the same part on a different display. Fit that frame inside the stage.
  const bounds = canvas.parentElement, box = bounds.parentElement
  function resize(aspect) {
    const width = box.clientWidth, height = box.clientHeight
    bounds.style.width = aspect ? Math.min(width, height * aspect) + 'px' : ''
    bounds.style.height = aspect ? Math.min(height, width / aspect) + 'px' : ''
    if (!renderer || canvas.hidden) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(4200000 / (w * h)))
    if (canvas.width === Math.floor(w * ratio) && canvas.height === Math.floor(h * ratio)) return
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
  }
  async function create(subject) {
    if (subject === 'island') return createIsland({ frame })
    if (!renderer) {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFShadowMap
      foundry = createFoundry()
      resize()
    }
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, .02, 80)
    const illuminate = lightRig(scene, subject === 'zombie')
    const build = subject === 'weapon' ? (await import('./weapons.js')).createWeapons : (await import('./zombies.js')).createZombies
    const stage = await build({ scene, camera, renderer, foundry })
    return {
      ...stage,
      pose(v) {
        camera.aspect = canvas.width / canvas.height
        illuminate(v)
        stage.pose(v)
        renderer.render(scene, camera)
      },
      capture(width) {
        renderer.render(scene, camera)
        const c = document.createElement('canvas')
        c.width = width
        c.height = Math.max(1, Math.round(width * canvas.height / canvas.width))
        const ctx = c.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(canvas, 0, 0, c.width, c.height)
        return c
      }
    }
  }
  return {
    resize,
    load(v) {
      const key = isModel(v) ? v.subject : 'island'
      canvas.hidden = key === 'island'
      frame.hidden = !canvas.hidden
      if (!stages.has(key)) stages.set(key, create(key))
      return stages.get(key)
    }
  }
}
