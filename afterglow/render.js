import * as T from 'three'

const { clamp, damp } = T.MathUtils

import { createCarriage } from './studio/mount.js'
import { movingShadows } from './shadows.js'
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
  const fit=movingShadows(sun,uniforms)
  const rain = squall(assets,uniforms)
  scene.add(sky, sun, rain)

  const budget=frameBudget()
  let quality = 'auto', scale = 1, lastShadow = -1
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
    budget.reset()
    resize()
  }
  const dayFog = scene.fog.color.clone(), nightFog = new T.Color(0xc59ac6)
  const daySun = sun.color.clone(), nightSun = new T.Color(0xff8559)
  const rainFog = new T.Color(0x425c9a), rainKey = new T.Color(0x708ddc)
  let dusk=0
  function render(time,frameTime,playing,wave=1,angle=0,casters) {
    dusk = wave===1 ? 0 : damp(dusk,(wave-1)*.25,1.1,Math.min(.1,frameTime))
    uniforms.evening.value = dusk
    sun.color.lerpColors(daySun,nightSun,dusk)
    scene.fog.color.lerpColors(dayFog,nightFog,dusk)
    const storm=uniforms.storm.value
    scene.fog.density=.0107+.006*storm
    scene.fog.color.lerp(rainFog,storm)
    sun.color.lerp(rainKey,storm)
    rain.visible=storm>0
    sky.position.copy(camera.position)
    sky.material.uniforms.clock.value = time
    if (playing && quality==='auto') {
      const next=budget.sample(frameTime)
      if(next!==scale) { scale=next; resize() }
    }
    rain.geometry.setDrawRange(0,uniforms.economy.value?2100:5600)
    const hz = scale<=.73 ? 24 : quality==='high' ? 120 : 60
    if (lastShadow < 0 || time-lastShadow >= 1/hz-.001) {
      if(casters) fit(casters)
      sun.shadow.needsUpdate = true
      lastShadow = time
    }
    expose.draw(scene,frameTime,playing?angle:0)
  }
  function freeze() {
    return staticSun(renderer,scene,uniforms)
  }
  return { scene, camera, renderer, render, setQuality, uniforms, freeze, warm:expose.warm, cut:expose.cut, get scale() { return scale } }
}

// A CPU hitch must not evict the two full-frame targets. Adapt to repeated
// misses, ignore the single worst frame, and require headroom before
// re-enabling High. If a probe fails, back off before trying it again.
export function frameBudget() {
  const steps=[.55,.63,.72,.8,.88,.94,1]
  let index,elapsed,count,worst,misses,healthy,clock,retry,wait
  function reset() {
    index=steps.length-1
    elapsed=count=worst=misses=healthy=clock=retry=0
    wait=3
  }
  reset()
  function sample(seconds) {
    if(!(seconds>0)) return steps[index]
    const dt=Math.min(.1,seconds)
    clock+=dt
    elapsed+=dt
    count++
    if(dt>.0205) misses++
    worst=Math.max(worst,dt)
    if(count<9 || elapsed<.34) return steps[index]
    const avg=(elapsed-worst)/(count-1)
    if(avg>.0194 || misses>=count*.24) {
      const next=Math.max(0,index-(avg>.034?2:1))
      if(index>2 && next<=2) {
        retry=clock+wait
        wait=Math.min(30,wait*2)
      }
      healthy=0
      index=next
    } else if(avg<.01735 && misses<=1){
      healthy+=elapsed
      if(index>2 && healthy>=4) wait=3
      if(healthy>=1.4 && index<steps.length-1 && (index!==2 || clock>=retry)) {
        index++
        healthy=0
      }
    } else healthy=0
    elapsed=count=worst=misses=0
    return steps[index]
  }
  return {sample,reset}
}

// Slab intersection in segment coordinates. Expand by the camera's near-plane
// radius so looking around a corner never reveals the interior of a crate.
export function obstruction(p, delta, x, z, width, depth, height, padding=.14) {
  let near = 0, far = 1
  for (let i=0; i<3; i++) {
    const s = i===0 ? p.x-x : i===1 ? p.y-height*.5 : p.z-z
    const d = i===0 ? delta.x : i===1 ? delta.y : delta.z
    const r = (i===0 ? width : i===1 ? height : depth)*.5 + padding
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

export function shoulderCamera(camera,cover,code) {
  const mount=createCarriage(code)
  const previous=mount.pose.slice(), output=mount.pose.slice()
  const pivot=new T.Vector3(), arm=new T.Vector3(), direction=new T.Vector3()
  const lateral=new T.Vector3(), centered=new T.Vector3()
  let pull=1, shoulder=1, visible=true, amount=1
  function reset() {
    pull=shoulder=1
    visible=true
    mount.reset()
    previous.set(mount.pose)
    output.set(mount.pose)
  }

  function sweep(walls, scale) {
    arm.copy(centered).addScaledVector(lateral,scale)
    let limit = arm.y<0 ? Math.min(1,(.14-pivot.y)/arm.y) : 1
    for(const b of cover) limit=Math.min(limit,obstruction(pivot,arm,b[0],b[1],b[2],b[3],b[4]))
    for(const w of walls) if(w.active) {
      limit=Math.min(limit,obstruction(pivot,arm,w.x,w.z,w.width,w.depth,w.height))
    }
    return Math.max(0,limit)
  }

  function follow(p,input,walls,dt,alpha=1) {
    // A render-only query may interpolate the carriage. It must never
    // advance the impact clocks or filter the player's aim input.
    if(dt>0) {
      previous.set(mount.pose)
      mount.step(p,input,dt,amount)
    }
    for(let i=0;i<output.length;i++) {
      output[i]=previous[i]+alpha*(mount.pose[i]-previous[i])
    }
    const pitch=input.pitch+.014*p.recoil
    camera.rotation.set(pitch,input.yaw,output[4]*Math.PI/180,'YXZ')
    direction.set(0,0,-1).applyQuaternion(camera.quaternion)
    const portrait=Math.max(0,1-camera.aspect)
    pivot.set(p.x,p.y+output[1],p.z)
    centered.set(0,output[2],output[3]+portrait).applyQuaternion(camera.quaternion)
    lateral.set(output[0],0,0).applyQuaternion(camera.quaternion)

    // When shoulder room is tight on just one side, slide toward the
    // spine before sacrificing distance. Test the actual final arm too.
    let limit=sweep(walls,1), target=1
    if(limit<.995 && sweep(walls,0)>.998) {
      let lo=0, hi=1
      for(let i=0;i<5;i++) {
        const middle=(lo+hi)*.5
        if(sweep(walls,middle)>.998) lo=middle
        else hi=middle
      }
      target=lo
    }
    const next=Math.min(target,damp(shoulder,target,10,dt))
    if(next<.9999 || limit<.995) limit=sweep(walls,next)
    const distance=Math.min(limit,damp(pull,limit,10,dt))
    if(dt>0) {
      shoulder=next
      pull=distance
    }
    camera.position.copy(pivot).addScaledVector(arm,distance)
    const fov=output[5]+14*portrait
    if(camera.fov!==fov) {
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    input.direction=direction
    input.camera=camera.position
    // Hysteresis avoids flickering in and out of first person at a corner.
    visible=distance*arm.length()>(visible ? .73 : .87)
    return visible
  }
  return {follow,reset,event:mount.event,
    get aim(){return output[6]},
    get shutter(){return amount===0?0:output[7]},
    set amount(value){amount=clamp(value,0,1)}
  }
}
