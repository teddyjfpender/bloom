import * as T from 'three'

// Short, non-musical cues. Reuse the noise buffer for every weapon and
// compress overlapping transients during a close-range fight.
export function audioBus() {
  let ac, gain, buffer, enabled = true, lastFire = -1, lastHit = -1
  function start() {
    if (!window.AudioContext || !enabled) return
    if (!ac) {
      ac = new AudioContext()
      buffer = ac.createBuffer(1,ac.sampleRate,ac.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let i=0; i<samples.length; i++) samples[i] = 2*Math.random()-1
      gain = ac.createGain()
      gain.gain.value = .34
      gain.connect(ac.createDynamicsCompressor()).connect(ac.destination)
    }
    ac.resume().catch(()=>{})
  }
  function burst(hz,end,seconds,level,noise=false,delay=0) {
    const t = ac.currentTime + delay
    const source = noise ? ac.createBufferSource() : ac.createOscillator()
    const amp = ac.createGain()
    const mod = noise ? ac.createBiquadFilter() : source
    if (noise) {
      source.buffer = buffer
      mod.type = 'lowpass'
      source.connect(mod)
    }
    mod.frequency.setValueAtTime(hz,t)
    mod.frequency.exponentialRampToValueAtTime(end,t+seconds)
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.linearRampToValueAtTime(level,t+.004)
    amp.gain.exponentialRampToValueAtTime(.0001,t+seconds)
    mod.connect(amp).connect(gain)
    source.start(t)
    source.stop(t+seconds+.01)
  }
  function cue(e) {
    if (!ac || !enabled) return
    const t = ac.currentTime
    if (e.type === 'shot' && t-lastFire>.03) {
      lastFire=t
      const scatter = e.kind===1, plasma = e.kind===2
      burst(plasma ? 750 : 155,plasma ? 44 : 32,plasma ? .34 : .165,.75)
      burst(scatter ? 7500 : 4700,150,scatter ? .53 : .28,e.kind===3 ? .35 : 1.1,true)
      burst(4900,1600,.08,.24,true,.086)
    } else if ((e.type==='hit'||e.type==='crit') && t-lastHit>.04) {
      lastHit=t
      burst(e.type==='crit'?1900:1020,520,.077,.23,false,.025)
    } else if (e.type==='hurt') burst(240,42,.36,.86,true)
    else if (e.type==='spore') burst(280,1350,.23,.20,true)
    else if (e.type==='burst') burst(1450,75,.17,.38,true)
    else if (e.type==='jump'||e.type==='mantle') burst(460,1600,.22,.16,true)
    else if (e.type==='land'&&e.value>=5) burst(460,72,.13,.36,true)
    else if (e.type==='pulse') { burst(70,250,.55,.78); burst(4700,90,.7,.82,true) }
    else if (e.type==='kill') burst(440,54,.27,.57,true)
    else if (e.type==='upgrade') burst(150,1800,.42,.3)
    else if (e.type==='dash'||e.type==='slash') burst(5100,120,.26,.55,true)
    else if (e.type==='pickup') burst(430,1400,.13,.18)
    else if (e.type==='reload'||e.type==='build'||e.type==='repair') {
      burst(2700,560,.14,.46,true)
      burst(4300,510,.15,.62,true,.29)
    }
  }
  return { start, cue, toggle() {
    enabled = !enabled
    if (gain) gain.gain.value = enabled ? .34 : 0
    return enabled
  } }
}

const V = T.Vector3
const dye = new T.Color(), temp = new T.Object3D()
const max = 384, along = new V(0,1,0), dir = new V(), tip = new V()
const paints = [0xffd559,0xff8940,0x56ffff,0x96ffbe]
function pool(scene, geometry, material, size) {
  const mesh = new T.InstancedMesh(geometry,material,size)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  return mesh
}
function put(batch, color) {
  temp.updateMatrix()
  if (color !== undefined) batch.setColorAt(batch.count, dye.setHex(color))
  batch.setMatrixAt(batch.count++,temp.matrix)
}
function stream(attribute, count) {
  // Instances are packed at the head. A short burst shouldn't upload
  // every inactive matrix and color in the particle pool.
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate=true
}
export function uploadInstances(batch) {
  batch.visible = batch.count > 0
  if (batch.visible) {
    stream(batch.instanceMatrix,batch.count)
    if (batch.instanceColor) stream(batch.instanceColor,batch.count)
  }
}

export function effects(scene, kit, hero, sim, cover) {
  // Windborne seeds. The Bloodshot field supplies an independent phase and
  // height per seed. One static buffer and one clock feed the vertex shader.
  const seeds = new Float32Array(256*3)
  const field=kit.weather.image.data
  for(let i=0; i<256; i++) {
    seeds[3*i] = 48*(field[i*28+3]/255-.5)
    seeds[3*i+1] = field[i*28+2]/20
    seeds[3*i+2] = 48*(field[i*44+3]/255-.5)
  }
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(seeds,3)),
    new T.ShaderMaterial({
      uniforms:{clock:{value:0}},transparent:true,depthWrite:false,
      vertexShader:`
        uniform float clock;
        varying float fade;
        void main() {
          vec3 p = position;
          float phase = clock + p.x*3.;
          p.x = mod(p.x+clock*.78+24.,48.)-24.;
          p.y += .56*sin(phase*.77);
          p.z += .92*cos(phase*.56);
          vec4 v = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix*v;
          gl_PointSize = clamp(46./max(.1,-v.z),1.,5.);
          fade = smoothstep(1.,4.,-v.z)*(1.-smoothstep(10.,25.,-v.z))*(.41+.32*sin(phase));
        }`,
      fragmentShader:`
        varying float fade;
        void main() {
          float a = 1. - smoothstep(.14,.5,length(gl_PointCoord-.5));
          gl_FragColor = vec4(1.,.88,.58,a*fade);
        }`
    })
  )
  scene.add(dust)
  const bright = new T.MeshBasicMaterial({toneMapped:false, fog:false})
  const sparks = pool(scene, new T.OctahedronGeometry(1),bright,max)
  const rays = pool(scene,new T.CylinderGeometry(.003,.007,1,5),new T.MeshBasicMaterial({
    transparent:true,opacity:.92,fog:false,depthWrite:false,blending:T.AdditiveBlending
  }),36)
  // Camera-facing flare with six feathered diffraction spikes and an
  // incandescent core. It follows the Muzzle bone even during a shoulder swap.
  const flare=new T.Sprite(new T.SpriteMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false
  }))
  const disc=document.createElement('canvas')
  disc.width=disc.height=128
  const paint=disc.getContext('2d')
  const glow=paint.createRadialGradient(64,64,0,64,64,64)
  for(const [r,col] of [[0,'#fff'],[.12,'#fffff4ef'],[.3,'#fff9c08c'],[.71,'#ffe78321'],[1,'#fffa8600']])
    glow.addColorStop(r,col)
  paint.fillStyle=glow
  paint.fillRect(0,0,128,128)
  paint.translate(64,64)
  for(let i=0;i<6;i++){
    paint.rotate(Math.PI/3)
    paint.beginPath()
    paint.moveTo(-8,1)
    paint.lineTo(0,i%2 ? 38 : 58)
    paint.lineTo(8,1)
    paint.fillStyle='#fffee5cd'
    paint.fill()
  }
  flare.material.map=new T.CanvasTexture(disc)
  flare.visible=false
  scene.add(flare)
  const plan=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:new T.Color()},phase:{value:0}},
    vertexShader:`
      varying float edge;
      varying float y;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
        y=(modelMatrix*vec4(position,1.)).y;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float edge;
      varying float y;
      uniform vec3 tint;
      uniform float phase;
      void main(){
        float line=smoothstep(.69,.98,sin(y*73.-phase*5.));
        gl_FragColor=vec4(tint+edge*edge*.45,.21+.43*line+.42*edge);
        #include <colorspace_fragment>
      }`
  })
  const ghosts=[kit.barrier,kit.turret].map(source=>{
    const ghost=new T.Mesh(source.geometry,plan)
    ghost.visible=false
    scene.add(ghost)
    return ghost
  })
  const flame = new T.PointLight(0xff9a45,0,3,2)
  const shock = new T.Mesh(new T.TorusGeometry(1,.018,6,64),new T.MeshBasicMaterial({
    color:0x9cfff7,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }))
  shock.rotation.x=Math.PI/2
  scene.add(flame,shock)
  const items = ['ammo','health','shield','scrap','barrier','turret'].map((name,i) => {
    const m = pool(scene,kit[name].geometry,kit[name].material,i<4?32:12)
    m.castShadow = i>=4
    m.receiveShadow = true
    return m
  })
  // One batch for the entire volley. A hot core and a pulsing outer rim
  // make the threat legible even when looking straight into the sky.
  const spores=pool(scene,new T.IcosahedronGeometry(1,1),new T.ShaderMaterial({
    vertexShader:`
      varying float edge;
      void main(){
        vec4 v=modelViewMatrix*instanceMatrix*vec4(position,1.);
        edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float edge;
      void main(){
        vec3 c=mix(vec3(1.,.91,.24),vec3(1.,.035,.012),smoothstep(.015,.29,edge));
        gl_FragColor=vec4(mix(c,vec3(.32,.005,.13),smoothstep(.25,.73,edge)),1.);
        #include <colorspace_fragment>
      }`
  }),sim.spores.length)
  const gradient = document.createElement('canvas')
  gradient.width = gradient.height = 64
  const g = gradient.getContext('2d')
  const shadow = g.createRadialGradient(32,32,1,32,32,32)
  shadow.addColorStop(0,'#100928a0')
  shadow.addColorStop(.6,'#1009284a')
  shadow.addColorStop(1,'#10092800')
  g.fillStyle = shadow
  g.fillRect(0,0,64,64)
  const contacts = pool(scene,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({ map:new T.CanvasTexture(gradient),transparent:true,depthWrite:false }),80)
  const parts = Array.from({length:max},()=>({pos:new V(),vel:new V(),life:0}))
  const lines = Array.from({length:36},()=>({a:new V(),b:new V(),life:0}))
  let next = 0, tracer = 0, shockAge = 1
  function spray(e,n,color,power) {
    for (let i=0; i<n; i++) {
      const particle = parts[next++%max]
      particle.pos.set(e.x,e.y,e.z)
      particle.vel.set(Math.random()-.5, Math.random()-.16, Math.random()-.5).multiplyScalar(power)
      if(e.nx || e.ny || e.nz){
        const v=particle.vel
        const lift=Math.abs(v.x*e.nx+v.y*e.ny+v.z*e.nz)+power*.25
        v.x+=lift*e.nx
        v.y+=lift*e.ny
        v.z+=lift*e.nz
      }
      particle.life = .16+Math.random()*.4
      particle.color = i%4 ? color : 0xfff5c9
    }
  }
  function event(e) {
    if (e.type==='shot' || e.type==='pierce') {
      const ray = lines[tracer++%lines.length]
      if (e.kind===3 || e.type==='pierce') tip.set(e.fromX,e.fromY,e.fromZ)
      else {
        hero.muzzle.getWorldPosition(tip)
        flame.position.copy(tip)
        flame.color.setHex(paints[e.kind])
        flame.intensity=6
        flare.material.color.setHex(paints[e.kind])
        flare.material.rotation=tracer*2.4
        if (e.kind !== 1 || tracer%3===0) spray(tip,5,paints[e.kind],2.5)
      }
      ray.a.copy(tip)
      ray.b.set(e.x,e.y,e.z)
      ray.color=paints[e.kind]
      ray.life=.064
      if (e.value) spray(e,e.kind===2?24:e.headshot?15:6,e.headshot?0xffb524:ray.color,e.kind===2?7:3)
    } else if (e.type==='kill') spray(e,30,0xff5363,6)
    else if (e.type==='spore') spray(e,8,0xffb336,3)
    else if (e.type==='burst') spray(e,24,0xff394e,6)
    else if (e.type==='land' && e.value>5) spray(e,7,0xd5ccb8,1.8)
    else if (e.type==='dash') spray(e,27,0x89f7ff,5)
    else if (e.type==='slash') spray(e,9,0xffce62,4)
    else if (e.type==='build'||e.type==='repair'||e.type==='break'||e.type==='pickup') spray(e,22,0x6fffea,4)
    else if (e.type==='pulse') {
      shock.position.set(e.x,.22+sim.player.y,e.z)
      shockAge=0
      spray(e,58,0x51ffed,14)
    }
  }
  function contact(x,z,y,r) {
    temp.position.set(x,y+.018,z)
    temp.scale.set(r,r*.87,1)
    put(contacts)
  }
  function update(dt,time,preview=-1) {
    for (let i=0;i<ghosts.length;i++) {
      const mesh=ghosts[i]
      mesh.visible=i===preview
      if(!mesh.visible) continue
      const q=sim.previews[i]
      mesh.position.set(q.x,0,q.z)
      mesh.rotation.y=i?q.yaw:(q.depth>q.width ? Math.PI/2:0)
      if(!i) mesh.scale.set(Math.max(q.width,q.depth),q.height,Math.min(q.width,q.depth))
      plan.uniforms.tint.value.setHex(q.valid?0x16ffff:0xff3526)
      plan.uniforms.phase.value=time
    }
    flare.visible=flame.intensity>.78
    if(flare.visible){
      hero.muzzle.getWorldPosition(flare.position)
      flare.material.opacity=Math.min(1,flame.intensity*.22)
      flare.scale.setScalar(.15+.043*flame.intensity)
    }
    dust.material.uniforms.clock.value=time
    sparks.count = rays.count = contacts.count = 0
    temp.rotation.set(0,0,0)
    const p=sim.player
    let h=0
    for(const [x,z,w,d,y] of cover) {
      if (Math.abs(p.x-x)<w*.5 && Math.abs(p.z-z)<d*.5 && p.y>=y-.03) h=y
    }
    for(const w of sim.walls) if(w.active && Math.abs(p.x-w.x)<w.width*.5 &&
      Math.abs(p.z-w.z)<w.depth*.5 && p.y>=w.height-.03) h=w.height
    contact(p.x,p.z,h,1.52)
    for (const e of sim.enemies) if (e.active) contact(e.x,e.z,0,e.kind===2?2.45:1.72)
    for (const d of sim.drops) if (d.active) contact(d.x,d.z,0,.92)
    uploadInstances(contacts)
    for (const m of items) m.count=0
    for (const d of sim.drops) if (d.active) {
      temp.position.set(d.x,.5+Math.sin(time*3+d.x)*.085,d.z)
      temp.rotation.y=time*1.7
      temp.scale.setScalar(1)
      put(items[d.kind])
    }
    for (const w of sim.walls) if (w.active) {
      temp.position.set(w.x,0,w.z)
      if (w.kind) {
        temp.rotation.y=w.yaw
        temp.scale.setScalar(1)
      } else {
        temp.rotation.y=w.depth>w.width ? Math.PI/2 : 0
        temp.scale.set(Math.max(w.depth,w.width),w.height,Math.min(w.depth,w.width))
      }
      put(items[4+w.kind])
    }
    for (const m of items) uploadInstances(m)
    temp.rotation.set(0,0,0)
    spores.count=0
    for(const s of sim.spores) if(s.active) {
      temp.position.set(s.x,s.y,s.z)
      temp.scale.setScalar(.142+.023*Math.sin(time*21+s.x))
      put(spores)
      if(dt>0) spray(s,1,0xff574a,1.1)
    }
    uploadInstances(spores)
    for (const part of parts) if (part.life>0) {
      temp.position.copy(part.pos)
      const length=part.vel.length()
      temp.scale.setScalar(Math.min(.024,.072*part.life))
      temp.scale.y*=1.+length*1.3
      temp.quaternion.setFromUnitVectors(along,dir.copy(part.vel).normalize())
      put(sparks,part.color)
      part.vel.y-=dt*11
      part.pos.addScaledVector(part.vel,dt)
      part.life-=dt
      if (part.pos.y<0) part.life=0
    }
    uploadInstances(sparks)
    for (const r of lines) if (r.life>0) {
      dir.subVectors(r.b,r.a)
      const fraction=Math.min(1,r.life/.055)
      temp.position.copy(r.b).addScaledVector(dir,-fraction*.5)
      temp.scale.set(1,dir.length()*fraction,1)
      temp.quaternion.setFromUnitVectors(along,dir.normalize())
      put(rays,r.color)
      r.life-=dt
    }
    uploadInstances(rays)
    flame.intensity *= Math.exp(-dt*32)
    shock.visible = shockAge < .43
    shock.scale.setScalar(.4+7*(1-Math.pow(1-Math.min(1,shockAge/.43),2)))
    shock.material.opacity=1-shockAge/.43
    shockAge+=dt
  }
  function reset() {
    for (const p of parts) p.life=0
    for (const r of lines) r.life=0
    flame.intensity=0
    shockAge=1
  }
  // Allocate instance colors before compiling. Otherwise the first shot
  // changes the shader variant even if the material was already visited.
  sparks.setColorAt(0,dye)
  rays.setColorAt(0,dye)
  sparks.instanceColor.setUsage(T.DynamicDrawUsage)
  rays.instanceColor.setUsage(T.DynamicDrawUsage)
  return { event, update, reset }
}
