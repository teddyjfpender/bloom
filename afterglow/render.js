import * as T from 'three'

const { clamp, damp } = T.MathUtils

import { optics } from './optics.js'
import { skyDome, lighting, staticSun, squall } from './daylight.js'
export { colorPipeline } from './daylight.js'

export function createView(canvas, assets) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.NoToneMapping
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0x8fc4f9, .0107)
  const camera = new T.PerspectiveCamera(58, 1, .055, 280)
  camera.rotation.order = 'YXZ'
  const uniforms = lighting(assets)
  const expose = optics(renderer,camera,uniforms,assets)
  const sky = skyDome(assets,uniforms)
  const sun = new T.DirectionalLight(0xffdbab, 5.45)
  sun.position.copy(assets.sun).multiplyScalar(48)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera, {left:-31, right:31, top:22, bottom:-22, near:2, far:88})
  sun.shadow.camera.layers.enable(1)
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -.00025
  sun.shadow.normalBias = .038
  sun.shadow.radius = 1.24
  sun.shadow.autoUpdate = false
  const rain = squall(assets,uniforms)
  scene.add(sky, sun, rain)

  let quality = 'auto', scale = 1, lastShadow = -1, sample = 0, frames = 0
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(2560*1440/(innerWidth*innerHeight)))
    renderer.setSize(Math.round(innerWidth*ratio*scale), Math.round(innerHeight*ratio*scale), false)
    const size = scale <= .73 ? 512 : 1024
    uniforms.economy.value = scale <= .73
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(size,size)
      lastShadow = -1
    }
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  function setQuality(mode) {
    quality = mode
    scale = mode === 'fast' ? .72 : 1
    lastShadow = -1
    frames = sample = 0
    resize()
  }
  const dayFog = scene.fog.color.clone(), nightFog = new T.Color(0xc59ac6)
  const daySun = sun.color.clone(), nightSun = new T.Color(0xff8559)
  const rainFog = new T.Color(0x425c9a), rainKey = new T.Color(0x708ddc)
  let dusk=0
  function render(time, frameTime, playing, wave=1) {
    dusk = wave===1 ? 0 : damp(dusk,(wave-1)*.25,1.1,Math.min(.1,frameTime))
    uniforms.evening.value = dusk
    sun.color.lerpColors(daySun,nightSun,dusk)
    scene.fog.color.lerpColors(dayFog,nightFog,dusk)
    const storm=uniforms.storm.value
    scene.fog.density=.0107+.006*storm
    scene.fog.color.lerp(rainFog,storm)
    sun.color.lerp(rainKey,storm)
    rain.visible=storm>0
    rain.geometry.setDrawRange(0,uniforms.economy.value?2100:5600)
    sky.position.copy(camera.position)
    sky.material.uniforms.clock.value = time
    if (playing && quality === 'auto' && frameTime > 0) {
      sample += Math.min(.1,frameTime)
      if (++frames >= 55 || (frames >= 8 && sample > .45)) {
        const avg = sample/frames
        const next = clamp(scale + (avg > .020 ? -.12 : avg < .0172 ? .04 : 0), .55, 1)
        if (next !== scale) { scale = next; resize() }
        sample = frames = 0
      }
    }
    const hz = scale<=.73 ? 24 : quality==='high' ? 120 : 60
    if (lastShadow < 0 || time-lastShadow >= 1/hz-.001) {
      sun.shadow.needsUpdate = true
      lastShadow = time
    }
    expose.draw(scene)
  }
  function freeze() {
    return staticSun(renderer,scene,uniforms)
  }
  return { scene, camera, renderer, render, setQuality, uniforms, freeze, warm:expose.warm, get scale() { return scale } }
}

// Slab intersection in segment coordinates. Expand by the camera's near-plane
// radius so looking around a corner never reveals the interior of a crate.
export function obstruction(p, delta, x, z, width, depth, height) {
  let near = 0, far = 1
  for (let i=0; i<3; i++) {
    const s = i===0 ? p.x-x : i===1 ? p.y-height*.5 : p.z-z
    const d = i===0 ? delta.x : i===1 ? delta.y : delta.z
    const r = (i===0 ? width : i===1 ? height : depth)*.5 + .14
    if (Math.abs(d)<1e-6) {
      if (Math.abs(s)>r) return 1
    } else {
      const a = (-r-s)/d, b = (r-s)/d
      near = Math.max(near, Math.min(a,b))
      far = Math.min(far, Math.max(a,b))
      if (near > far) return 1
    }
  }
  return near
}

export function shoulderCamera(camera, cover) {
  const pivot = new T.Vector3(), arm = new T.Vector3(), direction = new T.Vector3()
  let pull = 1, aim = 0, side = 1, height = 1.249
  let landing=0, lift=0
  function follow(p, input, walls, dt) {
    aim = damp(aim, input.aim ? 1 : 0, 19, dt)
    side = damp(side, input.side, 15, dt)
    height = damp(height, 1.69 - p.crouch*.50 - p.slide*.28, 18, dt)
    // Cushion hard landings and the pull over a ledge without detaching
    // the combat ray from the centered reticle or crossing nearby cover.
    if(dt>0){
      landing=Math.max(landing*Math.exp(-dt*12),Math.min(.155,(p.landedSpeed||0)*.011))
      const rise=clamp((p.vy||0)*.019,-.1,.18)
      lift=damp(lift,rise,16,dt)
    }
    pivot.set(p.x,p.y+height-lift-landing,p.z)
    const pitch = input.pitch + .014*p.recoil
    camera.rotation.set(pitch, input.yaw, 0, 'YXZ')
    direction.set(0,0,-1).applyQuaternion(camera.quaternion)
    const portrait = Math.max(0, 1-camera.aspect)
    const mantle=Math.sin(Math.PI*(p.mantle||0))
    arm.set(side*(.72-.21*aim), .21-.16*aim, 2.32-1.01*aim+.32*p.sprint+portrait+.4*mantle).applyQuaternion(camera.quaternion)
    let limit = arm.y < 0 ? Math.min(1, (.14-pivot.y)/arm.y) : 1
    for (const b of cover) limit = Math.min(limit, obstruction(pivot, arm, ...b))
    for (const w of walls) if (w.active) {
      limit = Math.min(limit, obstruction(pivot, arm, w.x,w.z,w.width,w.depth,w.height))
    }
    pull = Math.min(limit, damp(pull,limit,10,dt))
    camera.position.copy(pivot).addScaledVector(arm,pull)
    const fov = 57 - 17*aim + 5*p.sprint + 14*portrait + 6*Math.sin(Math.PI*(p.dash||0))
    if (Math.abs(camera.fov - fov) > .005) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    input.direction = direction
    input.camera = camera.position
    return pull * arm.length() > .78
  }
  return { follow, get aim() { return aim } }
}
