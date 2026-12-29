import * as T from 'three'

const { clamp, damp } = T.MathUtils

// Project the tileable Bloodshot maps onto a moving, curved cloud deck.
// The sun disk is lower than the directional key, so the combat floor stays lit.
function skyDome(texture) {
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { field: { value: texture }, clock: { value: 0 }, dusk: { value: 0 } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D field;
      uniform float clock;
      uniform float dusk;
      void main(){
        vec3 d = normalize(ray);
        vec3 sun = normalize(vec3(-.63,.29-.19*dusk,-1.));
        float facing = max(0., dot(d,sun));
        float t = max(0.,d.y);
        vec3 sky = mix(vec3(1.,.61,.43), vec3(.063,.415,.96), smoothstep(-.09,.39,t));
        sky = mix(sky, vec3(.025,.115,.48), smoothstep(.28,1.,t));
        vec2 uv = d.xz * .22 / (t + .16) + vec2(clock*.002,0.);
        vec4 n = texture2D(field, uv);
        vec4 w = texture2D(field, uv*1.83 - vec2(0.,clock*.003));
        float body = n.r*.75 + n.g*.24 + w.g*.12 - n.b*.14;
        float cloud = smoothstep(.49,.59,body) * smoothstep(.02,.18,t);
        float silver = 1. - smoothstep(.51,.70,body);
        vec3 vapor = mix(vec3(.54,.43,.74), vec3(1.,.87,.81),
          clamp(.22+silver*.68+w.r*.34,0.,1.));
        sky = mix(sky, vapor, cloud * .90);
        sky = mix(sky, sky*vec3(.61,.27,.60) + vec3(.13,.03,.12), dusk);
        sky += vec3(.61,.17,.03) * exp(-t*8.) * dusk;
        sky += vec3(1.,.45,.15)*pow(facing,12.)*.55;
        sky += vec3(1.,.76,.43)*(pow(facing,110.)*.34+smoothstep(.9978,.9983,facing));
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(new T.SphereGeometry(160, 32, 16), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 100
  return mesh
}

export function createView(canvas, assets) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.NoToneMapping
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xffc8bb, .013)
  const camera = new T.PerspectiveCamera(58, 1, .055, 280)
  camera.rotation.order = 'YXZ'
  const sky = skyDome(assets.weather)
  const sun = new T.DirectionalLight(0xffe4ba, 3.12)
  sun.position.set(-24,25,-18)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera, {left:-34, right:34, top:34, bottom:-34, near:2, far:88})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -.00016
  sun.shadow.normalBias = .031
  sun.shadow.radius = 1.6
  sun.shadow.autoUpdate = false
  const fill = new T.DirectionalLight(0x97beff, .84)
  fill.position.set(12,9,8)
  scene.add(sky, sun, fill, new T.HemisphereLight(0xc4e6ff,0xffb18f,1.22))

  let quality = 'auto', scale = 1, lastShadow = -1, sample = 0, frames = 0
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(2560*1440/(innerWidth*innerHeight)))
    renderer.setSize(Math.round(innerWidth*ratio*scale), Math.round(innerHeight*ratio*scale), false)
    const size = scale <= .73 ? 1024 : 2048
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
  const daySun = sun.color.clone(), nightSun = new T.Color(0xff9365)
  let dusk=0
  function render(time, frameTime, playing, wave=1) {
    dusk = wave===1 ? 0 : damp(dusk,(wave-1)*.25,1.1,Math.min(.1,frameTime))
    sky.material.uniforms.dusk.value = dusk
    sun.color.lerpColors(daySun,nightSun,dusk)
    scene.fog.color.lerpColors(dayFog,nightFog,dusk)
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
    // Fast caches the sun's projection of the arena, excluding everything
    // mobile. Character and pickup contact shadows still move every frame.
    const cached = scale <= .73
    const hz = quality === 'high' ? 120 : 30
    const refresh = lastShadow < 0 || (!cached && time-lastShadow >= 1/hz-.001)
    if (refresh) {
      sun.shadow.needsUpdate = true
      lastShadow = time
    }
    if (cached && refresh) {
      const restore = []
      scene.traverse(o => {
        if (o.castShadow && (o.isSkinnedMesh || o.parent?.isBone || o.isInstancedMesh)) {
          restore.push(o)
          o.castShadow=false
        }
      })
      renderer.render(scene,camera)
      for (const o of restore) o.castShadow=true
    } else renderer.render(scene, camera)
  }
  return { scene, camera, renderer, render, setQuality, get scale() { return scale } }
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
  let pull = 1, aim = 0, side = 1, height = 1.69
  function follow(p, input, walls, dt) {
    aim = damp(aim, input.aim ? 1 : 0, 19, dt)
    side = damp(side, input.side, 15, dt)
    height = damp(height, 1.69 - p.crouch*.50 - p.slide*.28, 18, dt)
    pivot.set(p.x,p.y + height,p.z)
    const pitch = input.pitch + .014*p.recoil
    camera.rotation.set(pitch, input.yaw, 0, 'YXZ')
    direction.set(0,0,-1).applyQuaternion(camera.quaternion)
    const portrait = Math.max(0, 1-camera.aspect)
    arm.set(side*(.72-.21*aim), .21-.16*aim, 2.48-1.17*aim+.32*p.sprint+portrait).applyQuaternion(camera.quaternion)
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

// Keep the original shader cache key for the different skin, foliage and
// ground programs. All opaque lit surfaces use the same Bloodshot AgX cube.
export function colorPipeline(assets) {
  const installed = new WeakSet()
  const wind = { value:0 }
  function bind(object) {
    const m = object.material
    if (!m || installed.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return
    installed.add(m)
    const prev=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '/afterglow'
    m.onBeforeCompile = (shader, renderer) => {
      prev.call(m,shader,renderer)
      shader.uniforms.agxCube={value:assets.grade}
      shader.uniforms.cloudCover={value:assets.weather}
      shader.uniforms.wind=wind
      shader.vertexShader='varying vec3 locus;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        locus = (vec4(mvPosition.xyz,0.) * viewMatrix).xyz + cameraPosition;
      `)
      shader.fragmentShader=`
        varying vec3 locus;
        uniform highp sampler3D agxCube;
        uniform sampler2D cloudCover;
        uniform float wind;
      `+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
        vec2 coord = (locus.xz + locus.y*vec2(.75,.56))*.014;
        float cloud = texture2D(cloudCover,coord+vec2(wind*.002,0.)).r;
        float shade = smoothstep(.43,.76,cloud);
        vec3 islandLight = gl_FragColor.rgb * mix(vec3(1.33,1.28,1.26),vec3(.74,.85,1.06),shade);
        vec3 uvw = sqrt(clamp(islandLight*(1./6.),0.,1.));
        vec3 graded = texture(agxCube, uvw*(31./32.)+vec3(.5/32.)).rgb;
        gl_FragColor.rgb = graded*graded;
      `)
    }
  }
  return {bind,wind}
}
