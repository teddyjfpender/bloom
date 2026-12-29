// Each entry is an axis-aligned [centreX, centreZ, width, depth, height] in metres.
// The same rectangles drive the art, camera obstruction and combat simulation.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const cover = [
  [-16,-3,9,12,5.5], [17,4,8,10,5.5],
  [-7,5,3,3,1.35], [7,-5,3,3,1.35], [-8,-14,4,3,1.35], [7,13,4,3,1.35],
  [-15,13,4,3,2.7], [16,-14,4,3,2.7], [-4,19,3,2,1.35], [4,-18,3,2,1.35],
]

const PI = Math.PI, TAU = PI * 2
const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const up = vec(0,1,0)
const chalk = 0xffe9c8, petrol = 0x164455, steel = 0x366979, graphite = 0x233748
const orange = 0xff6334, yellow = 0xffbc42, teal = 0x1db9b1, ice = 0x9ffff5

// Bake transforms and per-vertex paint once. Chunk boundaries keep the backdrop,
// individual buildings and vegetation independently culled in the main and shadow passes.
class Batch {
  constructor() {
    this.flex = []
    this.position = []
    this.normal = []
    this.color = []
    this.index = []
    this.frame = new T.Matrix4()
  }
  add(geo, tint, p, scale, q) {
    const mat = new T.Matrix4().compose(p,q,scale).premultiply(this.frame)
    const normals = new T.Matrix3().getNormalMatrix(mat)
    const {position, normal, color} = geo.attributes
    const start = this.position.length / 3
    const temp = vec(), c = new T.Color(tint)
    for (let i=0; i<position.count; i++) {
      temp.fromBufferAttribute(position,i).applyMatrix4(mat)
      this.position.push(temp.x,temp.y,temp.z)
      temp.fromBufferAttribute(normal,i).applyNormalMatrix(normals)
      this.normal.push(temp.x,temp.y,temp.z)
      if (color) c.fromBufferAttribute(color,i)
      // Bake cool occlusion near the foot of rocks and large painted panels.
      const lift = color ? .12 : T.MathUtils.clamp(position.getY(i),-1,1) * .26
      this.color.push(c.r*(.87+lift),c.g*(.91+lift*.8),c.b*(.97+lift*.55))
    }
    if (geo.index) for (const i of geo.index.array) this.index.push(start+i)
    else for (let i=0; i<position.count; i++) this.index.push(start+i)
  }
  finish(parent, material, shadows=true) {
    if (!this.index.length) return
    const geo = new T.BufferGeometry()
    for (const attribute of ['position','normal','color']) {
      geo.setAttribute(attribute,new T.Float32BufferAttribute(this[attribute],3))
    }
    if (this.flex.length) geo.setAttribute('flex',new T.Float32BufferAttribute(this.flex,1))
    geo.setIndex(this.index)
    const mesh = new T.Mesh(geo, material)
    mesh.castShadow = mesh.receiveShadow = shadows
    // Flat detailing contributes no useful silhouette at shadow-map scale.
    // Keep a contiguous prefix of the real mesh for the light pass.
    const silhouette = this.shadowCount
    if (silhouette) {
      mesh.onBeforeShadow = () => geo.setDrawRange(0,silhouette)
      mesh.onAfterShadow = () => geo.setDrawRange(0,Infinity)
    }
    parent.add(mesh)
    return mesh
  }
}

function canvas(size,height=size) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = height
  return c.getContext('2d')
}

function paint(ctx) {
  const tex = new T.CanvasTexture(ctx.canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// The entire courtyard, including baked contact shadows, is one texture. Painting
// in metres keeps engineering marks and shadows registered with collision.
function courtyard(rand, weather) {
  const ctx = canvas(2048)
  const density = ctx.canvas.width / 50
  ctx.translate(1024,1024)
  ctx.scale(density,density)
  function fill(x,z,w,d,color) {
    ctx.fillStyle = color
    ctx.fillRect(x,z,w,d)
  }
  function ring(x,z,r,width,color,start=0,end=TAU) {
    ctx.beginPath()
    ctx.arc(x,z,r,start,end)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  fill(-25,-25,50,50,'#786f73')
  const tiles = ['#a3948b','#ad9b8b','#ae9d8a','#a9988d','#9a8c86']
  for (let x=-26;x<25;x+=4) for (let z=-26;z<25;z+=4) {
    fill(x+.02,z+.02,3.96,3.96,'#e3d1b8')
    fill(x+.05,z+.05,3.93,3.93,tiles[Math.floor(rand()*tiles.length)])
    for (const a of [.17,3.83]) for (const b of [.17,3.83]) {
      fill(x+a,z+b,.06,.06,'#897e78')
    }
  }
  // Threshold the same periodic field used for grit and weather. This low
  // resolution mask is composited once and doesn't add a grass draw pass.
  const channels = weather?.image.data
  if (channels) {
    const n=512, moss=canvas(n), stamp=moss.createImageData(n,n)
    for (let i=0;i<n*n;i++) {
      const x=i%n, y=Math.floor(i/n)
      const a=Math.abs(x-n/2)*50/n, b=Math.abs(y-n/2)*50/n
      if (a < 4.8) continue
      const p=4*((x&255)+256*(y&255))
      const q=4*(((x*3)&255)+256*((y*3)&255))
      const edge=Math.max(a,b)>19 ? .25 : 0
      const patch=channels[p]/255 + channels[q+1]/690 + edge
      const margin=T.MathUtils.clamp((a-4.8)*.3,0,1)
      const mix=T.MathUtils.clamp((patch-.68)*8,0,1)
      stamp.data[i*4]=102+channels[q+2]*.26+mix*17
      stamp.data[i*4+1]=138+channels[p+1]*.24+mix*28
      stamp.data[i*4+2]=48+channels[p]*.18
      stamp.data[i*4+3]=T.MathUtils.clamp((patch-.59)*8,0,1)*margin*250
    }
    moss.putImageData(stamp,0,0)
    ctx.drawImage(moss.canvas,-25,-25,50,50)
  }
  // Runway inlays, service tracks, landing zone and radial locking plates.
  for (const side of [-1,1]) {
    const x = side*4.3
    fill(x-.32,-25,.64,50,'#39323a')
    fill(x-.285,-25,.57,50,'#ffbd59')
    fill(x-.246,-25,.492,50,'#373137')
    fill(x-.215,-25,.43,50,'#7c8585')
    fill(x-.16,-25,.32,50,'#544e50')
    fill(x-.12,-25,.24,50,'#777b78')
    for (let z=-25;z<25;z+=.32) fill(x-.09,z,.18,.1,'#3b4547')
    fill(x-side*.41,-25,.075,50,'#ffbc52')
    for (let z=-24;z<=24;z+=2) fill(x-side*.61,z,.08,1.32,'#fff0ce')
    for (let z=-23;z<24;z+=3.8) {
      ctx.save()
      ctx.translate(side*3.21,z)
      ctx.rotate(-side*.45)
      for (let i=0;i<3;i++) fill(.04,i*.31,.48,.18,'#feda84')
      ctx.restore()
    }
    for (const z of [-18,17,23]) {
      for (let i=0;i<7;i++) fill(side*(.45+i*.5)-.14,z,.28,1.25,'#f7e9c5')
    }
  }
  ring(0,0,4.75,.63,'#486069')
  ring(0,0,4.48,.1,'#f4c464')
  for (let i=0;i<28;i++) {
    const a = i * TAU/28
    ring(0,0,4.78,.3,i%7?'#ffaf47':'#ff673d',a,a+.194)
    ring(0,0,3.92,.11,'#fff1cf',a,a+.14)
  }
  ring(0,0,2.45,.21,'#eee1c7')
  for (let i=0;i<3;i++) {
    ctx.rotate(TAU/3)
    fill(-.25,.95,.5,1.35,'#eee1c7')
  }
  for (const [x,z,w,d] of cover) {
    fill(x-w/2-.36,z-d/2-.36,w+.72,d+.72,'#ffbc62')
    fill(x-w/2-.28,z-d/2-.28,w+.56,d+.56,'#667378')
    for (let i=1;i<=14;i++) {
      const r = i * .065
      fill(x-w/2-r,z-d/2-r,w+2*r,d+2*r,'#251c370b')
    }
  }
  // Sun bleached speckles, scraped paint and islands of warm/cool stone.
  for (let i=0;i<2800;i++) {
    const size = i<260 ? 1.2 : .23
    ctx.fillStyle = i%2 ? '#392b3d13' : '#fffed71f'
    ctx.beginPath()
    ctx.ellipse(rand()*50-25,rand()*50-25,(.3+rand())*size,(.07+rand()*.7)*size,rand()*PI,0,TAU)
    ctx.fill()
  }
  // Fine broken paint and expansion cracks in the busiest lane.
  for (let i=0;i<155;i++) {
    const x=rand()*10-5,z=rand()*47-23.5, a=i*2.39
    const dx=Math.sin(a)*.16, dz=Math.cos(a)*.16
    ctx.beginPath()
    ctx.moveTo(x,z)
    for (let j=1; j<=7; j++) ctx.lineTo(x+rand()*.16+j*dx,z+rand()*.12+j*dz)
    ctx.lineWidth=.025
    ctx.strokeStyle='#47363a48'
    ctx.stroke()
  }
  return paint(ctx)
}

function glazing(rand) {
  const ctx=canvas(1024,256)
  const gradient=ctx.createLinearGradient(0,0,0,256)
  gradient.addColorStop(0,'#15648b')
  gradient.addColorStop(.16,'#2685a0')
  gradient.addColorStop(.57,'#9ff7df')
  gradient.addColorStop(.62,'#62bbbc')
  gradient.addColorStop(1,'#1b5268')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,1024,256)
  for (let i=0;i<44;i++) {
    ctx.fillStyle='#ffecca30'
    ctx.beginPath()
    ctx.ellipse(rand()*1024,rand()*66+60,rand()*72+16,rand()*12+4,0,0,TAU)
    ctx.fill()
  }
  for (let i=0;i<3;i++) {
    ctx.fillStyle=['#327f8f99','#256e82aa','#103654bd'][i]
    ctx.beginPath()
    ctx.moveTo(0,256)
    for (let x=0;x<1070;x+=36) {
      ctx.lineTo(x,132+31*i+Math.cos(x*.012+i*4)*35+rand()*31)
    }
    ctx.lineTo(1024,256)
    ctx.fill()
  }
  ctx.transform(1,0,-.39,1,0,0)
  for (let x=40;x<1024;x+=220+rand()*170) {
    ctx.fillStyle='#ccfffa33'
    ctx.fillRect(x,0,35,256)
    ctx.fillRect(x+50,0,11,256)
    ctx.fillRect(x+80,0,84,256)
  }
  return new T.MeshBasicMaterial({map:paint(ctx)})
}

function sign(text, accent) {
  const ctx = canvas(512,128)
  ctx.fillStyle = '#102f40'
  ctx.fillRect(0,0,512,128)
  ctx.fillStyle = accent
  ctx.fillRect(0,0,124,128)
  ctx.fillStyle = '#fff8df'
  ctx.fillRect(52,26,20,76)
  ctx.fillRect(24,54,76,20)
  ctx.font = '900 67px sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(text,148,67,340)
  return new T.MeshBasicMaterial({map: paint(ctx)})
}

// Project two tiling Bloodshot fields along an oblique axis. Irregular strata
// continue across neighbouring outcrops, while the same field leaves vertical
// salt streaks on the relay and its rotating reflector.
function exposed(weather, stone=false, side=T.FrontSide) {
  const material = new T.MeshLambertMaterial({ vertexColors:true, side })
  if (!weather) return material
  material.customProgramCacheKey = () => stone ? 'sandstone' : 'seaworn'
  material.onBeforeCompile = shader => {
    shader.uniforms.weather = {value:weather}
    shader.vertexShader = 'varying vec3 local;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal = position;')
    const paint = stone ? `
      vec2 uv = vec2(local.x - .87*local.z, local.y);
      vec4 field = texture2D(weather, uv * vec2(.042,.089));
      vec4 strata = texture2D(weather, uv * vec2(.058,.29) + field.g*.055);
      float band = fract(local.y*.53 + local.z*.086 + field.r*.46);
      float ridge = smoothstep(.54,.58,band) - smoothstep(.78,.84,band);
      float seam = smoothstep(.33,.37,band) - smoothstep(.37,.45,band);
      float headland = smoothstep(.0,.09,diffuseColor.r - diffuseColor.g);
      float moss = smoothstep(.48,.71,field.g*.75 + strata.r*.28 - field.b*.12);
      float lightness = (.45-field.g)*.28 + (.5-strata.r)*.59 + .11*(field.a-.5);
      diffuseColor.rgb *= .96 + lightness + headland * (.18*ridge - .32*seam);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055,.166,.052), moss*.58);
      diffuseColor.rgb *= mix(vec3(.52,.5,.64),vec3(1.),smoothstep(-1.5,6.,local.y));
    ` : `
      vec2 uv = vec2(local.x + local.z*.71, local.y);
      vec4 patina = texture2D(weather, uv * vec2(.24,.061));
      vec4 paint = texture2D(weather, uv * .58);
      float drips = smoothstep(.57,.75,patina.r + .08*paint.g);
      float chip = smoothstep(.79,.9,paint.b + .27*patina.g);
      diffuseColor.rgb *= 1.04 - .18*drips - .16*chip + (.48-paint.r)*.19;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.074,.085,.121),chip*drips*.27);
    `
    shader.fragmentShader = 'varying vec3 local; uniform sampler2D weather;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n'+paint)
  }
  return material
}

// An opaque painted interior keeps the conservatory a single inexpensive draw.
// Nested silhouettes of specimen trees, grow lights and reflected clouds avoid
// sorting transparent panes or drawing foliage behind multiple layers of glass.
function hothouse(rand) {
  const ctx=canvas(768,384)
  const shade=ctx.createLinearGradient(0,0,0,384)
  shade.addColorStop(0,'#0c6d9b')
  shade.addColorStop(.37,'#24b5c1')
  shade.addColorStop(.56,'#9ce1c2')
  shade.addColorStop(.93,'#164154')
  ctx.fillStyle=shade
  ctx.fillRect(0,0,768,384)
  for (let layer=0;layer<3;layer++) {
    ctx.fillStyle=['#298376aa','#175861bb','#073648bb'][layer]
    for (let i=0;i<18;i++) {
      const x=rand()*768, top=138+rand()*117+layer*32
      ctx.fillRect(x-3,top,6,384-top)
      for (let j=0;j<7;j++) {
        ctx.beginPath()
        ctx.ellipse(x+(rand()-.5)*73,top+rand()*40,23,12+rand()*19,rand()*3,0,TAU)
        ctx.fill()
      }
    }
  }
  for (let i=0;i<9;i++) {
    const x=29+i*88
    ctx.fillStyle='#083a56aa'
    ctx.fillRect(x,49,4,208)
    ctx.fillRect(x-19,252,43,7)
    ctx.fillStyle='#ffc44a'
    ctx.fillRect(x-11,259,28,6)
  }
  ctx.transform(1,0,-.4,1,0,0)
  for (let i=0;i<12;i++) {
    const x=rand()*948
    ctx.fillStyle='#bdfcfe34'
    ctx.fillRect(x,0,9+rand()*43,384)
    ctx.fillRect(x-13,0,6,384)
  }
  for (let i=0;i<67;i++) {
    ctx.fillStyle='#fceae229'
    ctx.beginPath()
    ctx.ellipse(rand()*856,rand()*85+20,rand()*65+12,rand()*12+5,0,0,TAU)
    ctx.fill()
  }
  return paint(ctx)
}

export function createArena(scene, assets={}) {
  let seed=1701
  const rand = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
  const windows=glazing(rand)
  const stone=exposed(assets.weather,true)
  const relay=exposed(assets.weather)
  const solid = new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.07})
  solid.onBeforeCompile = relay.onBeforeCompile
  const matte = new T.MeshLambertMaterial({vertexColors:true})
  const luminous = new T.MeshBasicMaterial({vertexColors:true})
  const foliage = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Wind displaces tips only. Using the same vertex deformation when casting
  // shadows keeps highlights and silhouettes in step with the swaying leaves.
  const breeze = {value:0}
  const leafDepth = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  foliage.onBeforeCompile = leafDepth.onBeforeCompile = shader => {
    shader.uniforms.breeze = breeze
    shader.vertexShader = 'uniform float breeze; attribute float flex;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float phase = dot(position.xz, vec2(.63,.29)) - breeze * 1.82;
        float gust = sin(phase) + .36 * sin(phase * 1.83 + position.y * .57);
        transformed += flex * gust * vec3(.82, .18, .36);
      `)
  }
  const unit = new T.BoxGeometry()
  const boulder = new T.IcosahedronGeometry(1,0)
  // Keep broad, faceted planes on the cliffs, but soften the terminator
  // enough to read the rounded mass from across the bay.
  const {position,normal} = boulder.attributes
  const v=vec(), n=vec()
  for (let i=0;i<position.count;i++) {
    v.fromBufferAttribute(position,i)
    n.fromBufferAttribute(normal,i).lerp(v,.42).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  const tubes = new Map()
  const rounded = new Map()
  const identity = new T.Quaternion()
  let batch = new Batch()
  const lights = new Batch()
  let leaves = new Batch()
  function finishLeaves(shadows=false) {
    const mesh = leaves.finish(scene,foliage,shadows)
    if (mesh && shadows) mesh.customDepthMaterial = leafDepth
    leaves = new Batch()
  }
  const rotation = (x,y,z) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
  function box(x,y,z,w,h,d,c,bevel=0,rot=identity) {
    if (!bevel) return batch.add(unit,c,vec(x,y,z),vec(w,h,d),rot)
    const key = [w,h,d,bevel].join('/')
    if (!rounded.has(key)) rounded.set(key,new RoundedBoxGeometry(w,h,d,1,bevel))
    batch.add(rounded.get(key),c,vec(x,y,z),vec(1,1,1),rot)
  }
  function rock(x,y,z,w,h,d,c) {
    batch.add(boulder,c,vec(x,y,z),vec(w,h,d),rotation(rand()*.35,rand()*TAU,rand()*.25))
  }
  function rod(a,b,r,c,n=7,taper=1,group=batch) {
    const key = n + '/' + taper
    if (!tubes.has(key)) tubes.set(key,new T.CylinderGeometry(taper,1,1,n))
    const v = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(up,v.clone().normalize())
    group.add(tubes.get(key),c,a.clone().lerp(b,.5),vec(r,v.length(),r),q)
  }
  function finish(material=matte, shadows=true, parent=scene) {
    const mesh = batch.finish(parent,material,shadows)
    batch = new Batch()
    return mesh
  }
  const floor = new T.Mesh(new T.PlaneGeometry(50,50),
    new T.MeshStandardMaterial({map:courtyard(rand,assets.weather),roughness:.84}))
  // Layer Bloodshot's periodic cellular wear and grain over the broad painted
  // marks. Mipmaps take out subpixel grit at grazing angles and at distance.
  if (assets.weather) floor.material.onBeforeCompile = shader => {
    shader.uniforms.weather = {value:assets.weather}
    shader.fragmentShader = 'uniform sampler2D weather;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec4 fleck = texture2D(weather, vMapUv * 7.);
        vec4 patina = texture2D(weather, vMapUv * 2.);
        float wear = (.54 - patina.r) + (.5 - fleck.g) * .54;
        diffuseColor.rgb *= 1. + wear * .32 + (fleck.a - .5) * .17;
        diffuseColor.rgb *= 1. - smoothstep(.71, .81, fleck.b) * .13;
      `)
  }
  floor.rotation.x = -PI/2
  floor.receiveShadow = true
  scene.add(floor)
  box(0,-.54,0,50,1,50,steel,.09)
  // A low hazard-marked lip leaves the camera free to orbit outside the walls.
  for (let side=0; side<4; side++) {
    batch.frame.makeRotationY(side*PI/2)
    box(0,.085,-24.8,50,.23,.46,petrol)
    for (let x=-24; x<=24; x+=3) {
      box(x,.21,-24.8,2.89,.12,.47, x%6?yellow:chalk)
      box(x,.46,-24.8,.28,.68,.32,steel)
      box(x,.8,-24.8,.24,.12,.28,ice)
    }
  }
  finish()

  // Two-tone folded leaves: the central spine sits slightly above the
  // margins. Split silhouettes avoid alpha-tested foliage and its overdraw.
  function frond(origin, angle, length, width, rise, bend, base, tip, segments=5) {
    const axis = vec(Math.cos(angle),0,Math.sin(angle))
    const side = vec(-axis.z,0,axis.x)
    const first = leaves.position.length/3
    const dark = new T.Color(base), light = new T.Color(tip)
    for (let i=0; i<=segments; i++) {
      const t = i/segments
      const spine = origin.clone().addScaledVector(axis,length*t)
      spine.y += rise*t + bend*4*t*(1-t)
      const w = (i===segments?0:Math.sin((t+.05)*PI)) * width * (i%2?.81:1)
      const color = dark.clone().lerp(light,t)
      for (let j=-1;j<=1;j++) {
        const p = spine.clone().addScaledVector(side,j*w)
        if (j) { p.y -= w*.42; p.addScaledVector(axis, w*.23) }
        leaves.flex.push(length * t * t * .065)
        leaves.position.push(p.x,p.y,p.z)
        const normal = vec(0,length,0).addScaledVector(axis,-rise-bend*4*(1-2*t))
          .addScaledVector(side,j*length*.51).normalize()
        leaves.normal.push(normal.x,normal.y,normal.z)
        const k = j===0 ? 1.18 : j<0 ? .81 : 1
        leaves.color.push(color.r*k,color.g*k,color.b*k)
      }
      if (i<segments) for (let j=0; j<2; j++) {
        const a = first+i*3+j
        leaves.index.push(a,a+1,a+3,a+1,a+4,a+3)
      }
    }
  }
  function palm(x,y,z,h) {
    const a = rand()*TAU
    let p = vec(x,y,z)
    for (let i=1;i<=7;i++) {
      const t=i/7, lean=(t-.35*t*t)*h*.38
      const next=vec(x+Math.sin(a)*lean,y+h*t,z+Math.cos(a)*lean)
      rod(p,next,h*(.041-.019*t),i%2?0xab704c:0xbe8055,7,.78)
      p=next
    }
    rock(p.x,p.y,p.z,.51,.62,.5,0x4c7544)
    for (let i=0;i<12;i++) {
      const r=h*(.3+rand()*.15)
      frond(p,i*2.4,r,r*.155,(i/12-.56)*h*.51,r*.34,
        i%2?0x047574:0x10665c, i%3?0x9bdf5c:0x54ce7e,6)
    }
  }
  function shrub(x,y,z,r) {
    for (let i=0;i<7;i++) {
      const size = r*(.65+rand()*.55)
      frond(vec(x,y,z),i*2.4+x,size,size*.26,r*(.36+rand()),r*.2,
        0x116651,i%3?0x83ca4b:0x40b985,3)
    }
  }
  // Fan out curved blades from a shaded core. Bend the long leaves twice,
  // retaining a one-triangle profile for the short undergrowth.
  function grass(x,z,scale) {
    for (let j=0;j<5;j++) {
      const a=j*2.4+x, dx=Math.cos(a), dz=Math.sin(a)
      const w=.035*scale, h=(.09+.21*rand())*scale
      const bx=x+rand()*.14-.07,bz=z+rand()*.17-.085
      const i=leaves.position.length/3
      leaves.position.push(bx-dz*w,-.008,bz+dx*w,bx+dz*w,-.008,bz-dx*w)
      leaves.flex.push(0,0)
      leaves.color.push(.023,.115,.022,.058,.187,.031)
      leaves.normal.push(0,1,0,0,1,0)
      if (j===1 || j===4) {
        const px=bx+h*dx*.22, pz=bz+h*dz*.22
        leaves.position.push(px-dz*w,h*.64,pz+dx*w,px+dz*w,h*.64,pz-dx*w)
        leaves.normal.push(0,1,0,0,1,0)
        leaves.flex.push(h*.06,h*.06)
        leaves.color.push(.18,.44,.059,.26,.53,.046)
        leaves.index.push(i,i+2,i+1,i+1,i+2,i+3,i+2,i+4,i+3)
      } else leaves.index.push(i,i+2,i+1)
      leaves.position.push(bx+h*dx*.88,h,bz+h*dz*.88)
      leaves.flex.push(h*.28)
      leaves.color.push(j%2?.43:.68,.88,.083)
      leaves.normal.push(0,1,0)
    }
  }
  function flower(x,y,z,size) {
    if (assets.flower) {
      batch.add(assets.flower.geometry,0xffffff,vec(x,y,z),vec(size,size,size),rotation(0,rand()*TAU,0))
    }
  }
  function vent(x,y,z,size) {
    if (assets.vent) batch.add(assets.vent.geometry,0xffffff,vec(x,y,z),vec(size,size,size),identity)
  }
  // Modular, sealed field laboratories. Work in wall-local space so window
  // mullions, sign panels and inset loading bay detail wrap all four sides.
  for (const [i,[x,z,w,d,h]] of cover.entries()) {
    if (i<2) {
      const paint = i===0 ? orange : teal
      const panel = sign(i===0?'LAB 01':'LAB 02',i===0?'#f5623c':'#159795')
      box(x,h*.5,z,w-.7,h,d-.7,chalk,.36)
      box(x,.46,z,w,.92,d,petrol,.16)
      box(x,h-.34,z,w+.12,.58,d+.12,paint,.18)
      box(x,h-.05,z,w-.32,.17,d-.32,graphite)
      batch.shadowCount = batch.index.length
      for (let face=0;face<4;face++) {
        const angle=face*PI/2
        const width=(face%2?d:w)-.6, depth=(face%2?w:d)-.6
        batch.frame.makeRotationY(angle).setPosition(
          x+Math.sin(angle)*depth/2,0,z+Math.cos(angle)*depth/2)
        box(0,2.85,0,width-.72,3.94,.1,steel)
        for (const side of [-1,1]) {
          box(side*(width*.5-.53),2.73,.07,.57,4.55,.3,paint,.095)
          box(side*(width*.5-.53),1.1,.24,.58,.21,.06,yellow)
          box(side*(width*.5-.53),2.16,.24,.22,1.1,.06,graphite)
        }
        if (face%2) {
          const count=6, span=(width-1.9)/count
          const glass=new T.Mesh(new T.PlaneGeometry(width-1.75,2.32),windows)
          glass.position.set(0,3.22,.14).applyMatrix4(batch.frame)
          glass.rotation.y=angle
          scene.add(glass)
          for (let j=0;j<count;j++) {
            const a=(j-2.5)*span
            box(a-span*.5,3.25,.19,.12,2.42,.16,petrol)
            box(a,4.14,.17,span,.073,.1,petrol)
            box(a,2.51,.17,span,.065,.1,petrol)
            for (const side of [-1,1]) box(a+side*.53,1.48,.268,.065,.31,.02,steel)
            box(a,1.43,.16,span-.08,.81,.2,chalk)
          }
          box((width-1.9)*.5,3.25,.19,.12,2.42,.16,petrol)
          box(0,2.05,.21,width-1.6,.16,.18,petrol)
          box(0,4.45,.215,width-1.71,.1,.39,graphite)
          box(0,4.55,.36,width-1.69,.15,.13,paint)
          for (let j=0;j<=count;j++) {
            box((j-3)*span,4.22,.28,.11,.49,.08,steel,0,rotation(.44,0,0))
          }
          box(0,4.57,.16,width-1.51,.24,.36,paint)
        } else {
          box(0,1.81,.08,4.32,3.6,.26,graphite,.12)
          box(0,1.25,.3,.42,.54,.08,petrol)
          box(0,1.25,.35,.21,.12,.06,orange)
          for (const s of [-1,1]) {
            for (let k=0;k<4;k++) {
              box(s*(.62+.33*k),1.07,.29,.15,.29,.046,yellow,0,rotation(0,0,-.49*s))
            }
            box(s*.94,2.55,.405,1.37,.047,.02,ice)
          }
          for (const side of [-1,1]) {
            box(side*.97,1.61,.23,1.88,3.22,.1,steel)
            box(side*.97,2.35,.31,1.58,.7,.1,petrol,.05)
            box(side*.97,2.37,.37,1.42,.48,.06,0x70c9ca)
            box(side*.97,.48,.31,1.86,.21,.09,yellow)
            box(side*.24,1.35,.32,.16,.47,.1,graphite)
            vent(side*2.67,2.79,.08,1)
            for (let j=0;j<4;j++) box(side*2.67,1.16+j*.17,.15,.74,.08,.12,graphite)
          }
          const logo=new T.Mesh(new T.PlaneGeometry(3.84,.96),panel)
          logo.position.set(0,4.11,.27).applyMatrix4(batch.frame)
          logo.rotation.y=angle
          scene.add(logo)
          box(0,3.48,.27,4.38,.16,.31,ice)
        }
      }
      batch.frame.identity()
      for (let j=0;j<3;j++) {
        box(x-2,5.94,z-2+j*1.8,2.64,.87,1.64,steel,.12)
        box(x-2,6.37,z-2+j*1.8,2.61,.12,1.65,chalk)
      }
      for (const side of [-1,1]) {
        const p=vec(x+w*.35,5.5,z+side*d*.34)
        rod(p,p.clone().add(vec(0,2.8,0)),.065,petrol)
        rod(p.clone().add(vec(0,2.75,0)),p.clone().add(vec(0,3.06,0)),.105,orange,8,1,lights)
      }
      for (let j=0;j<6;j++) shrub(x+1.7,5.47,z+rand()*5-2.5,.9)
      // Escaped specimens spill from the rain gutters over the glass.
      const side=i===0?1:-1
      for (let j=0;j<7;j++) {
        const sx=x+side*(w*.5+.16), sz=z+d*(i===0?-.31:.31)+.22*(j-3)
        const len=2+Math.round((.5+.5*Math.sin(j*4))*4)
        for (let k=0;k<len;k++) {
          const stem=vec(sx,5.48-k*.25,sz+.06*Math.sin(k*2))
          frond(stem,PI*i+Math.sin(k+j)*1.33,.36,.21,-.51,.18,0x094f43,k%2?0x7db239:0x28a571,2)
        }
      }
    } else {
      const cargo = i>=6, accent=i%2?teal:orange
      box(x,h/2,z,w-.1,h,d-.1,cargo?petrol:chalk,.14)
      box(x,.16,z,w+.028,.3,d+.028,graphite,.067)
      box(x,h-.21,z,w-.05,.32,d-.05,accent,.065)
      for (const a of [-1,1]) for (const b of [-1,1]) {
        box(x+a*(w/2-.21),h/2,z+b*(d/2-.21),.42,h,.42,steel,.07)
        box(x+a*(w/2-.21),h-.25,z+b*(d/2-.21),.43,.12,.43,yellow)
      }
      batch.shadowCount = batch.index.length
      for (let side=0;side<4;side++) {
        const width=side%2?d:w, depth=side%2?w:d
        const angle=side*PI/2
        batch.frame.makeRotationY(angle).setPosition(
          x+Math.sin(angle)*depth/2,0,z+Math.cos(angle)*depth/2)
        box(0,h*.5,-.04,width-.94,h-.78,.05,cargo?steel:petrol)
        if (cargo) {
          for (let j=-2;j<=2;j++) box(j*(width-.95)*.2,h*.5,.02,.12,h-.78,.12,petrol)
          box(0,h*.5,.08,width-.85,.22,.1,yellow)
        } else {
          box(0,.68,0,.34,.34,.035,accent,0,rotation(0,0,PI/4))
          box(0,.68,.02,.17,.17,.035,chalk,0,rotation(0,0,PI/4))
          for (const side of [-1,1]) box(side*.6,.69,.02,.39,.07,.04,ice)
        }
      }
      batch.frame.identity()
      if (!cargo) {
        box(x,h,z,w-.56,.06,d-.58,0x554533)
        for (let j=0;j<9;j++) shrub(x+(rand()-.5)*(w-.68),h,z+(rand()-.5)*(d-.54),.21+rand()*.31)
        for (let j=-1;j<2;j++) flower(x+j*.81,h,z+rand()-.5,j===0?.97:.67)
      }
    }
    leaves.shadowCount = leaves.index.length
    for (let k=0;k<32;k++) {
      const horizontal=k%2
      const a=(k%4<2?-1:1)*(.22+rand()*.38), b=rand()-.5
      grass(x+(horizontal?b*w:Math.sign(a)*w*.5+a),z+(horizontal?Math.sign(a)*d*.5+a:b*d),.71+rand()*.46)
    }
    finish(solid)
    finishLeaves(i<6)
  }

  seed = 9691
  // A staggered chain of sandstone islands. Layering rock masses both sides of
  // the water line avoids a hard horizon through the gaps in the foreground.
  for (let sector=0;sector<4;sector++) {
    for (let j=0;j<8;j++) {
      const a=sector*PI/2+j*PI/16, r=70+rand()*19
      const x=Math.cos(a)*r, z=Math.sin(a)*r
      const size=6+rand()*9
      const ridgeline = 6+rand()*16
      const h=sector===3 && j===0 ? 6 : ridgeline
      rock(x,-3,z,size*1.35,h,size, j%2?0x87647b:0xad7278)
      rock(x,h*.32,z,size*.83,h*.58,size*.88,0xc8816b)
      rock(x,h*.635,z,size*.54,h*.23,size*.49,0x718750)
      for (let k=0;k<3;k++) {
        const t=(k-1)*size*.26
        batch.add(boulder,k===1?0x70904e:0x447e5b,vec(x+t*Math.sin(a),h*(k===1?.84:.74),z-t*Math.cos(a)),
          vec(size*.24,h*.13,size*.23),rotation(.2,a+k,.13))
      }
      for (const side of [-1,1]) {
        const u=x+side*size*Math.sin(a)*.81, v=z-side*size*Math.cos(a)*.81
        batch.add(boulder,side===1?0xd18a69:0xab6972,vec(u,1,v),
          vec(size*.55,h*(side===1?.46:.68),size*.48),rotation(.06,a,.19*side))
      }
    }
    finish(stone,false)
    for (let j=0;j<9;j++) {
      const a = sector*PI/2
      const localX = j*6.7-27, localZ = -35-rand()*4
      const x = localX*Math.cos(a)+localZ*Math.sin(a)
      const z = localZ*Math.cos(a)-localX*Math.sin(a)
      const h = Math.abs(localX)>18 ? 4+rand()*7 : rand()*4-2.75
      const size = 3.7+rand()*2.1
      if (sector===0 && Math.abs(localX)<5) continue
      rock(x,-4,z,size*1.4,h+4,size*1.4,0xc1745c)
      rock(x,h-1.4,z,size,2.07,size,0xe79b69)
      rock(x,h,z,size*.98,1.54,size*.96,0x659c42)
      for (let k=0;k<4;k++) {
        const a=k*TAU/4
        const bx=x+Math.cos(a)*size*.76,bz=z+Math.sin(a)*size*.76
        const foot=Math.max(2.5,(h+3)*.45)
        rock(bx,h-foot-rand()*.35,bz,1.8,foot+rand(),1.7,k%2?0xda8153:0xc26753)
        rock(bx,h-.25,bz,1.5,.68+rand(),1.41,k%2?0x429855:0x78ac47)
      }
      // Deep-green crowns over brighter seams of mineral and grass. Cluster
      // around the lip facing inward, leaving the central horizon open.
      if (h>1.3) for (let k=-1;k<=1;k++) {
        const u=k*size*.53, v=size*(.86-.15*Math.abs(k))
        const px=x+Math.cos(a)*u+Math.sin(a)*v, pz=z-Math.sin(a)*u+Math.cos(a)*v
        const crown=h+rand()*.44
        rock(px,crown,pz,1.54,.97,1.59,0x2b7250)
        rock(px+.39,crown+.67,pz+.12,1.18,.68,1.18,0x73ae3e)
        const length=3+Math.floor(rand()*6)
        for (let j=0;j<length;j++) {
          const spread=v+1.32+.19*Math.sin(j*.87)
          const tx=x+Math.cos(a)*u+Math.sin(a)*spread
          const tz=z-Math.sin(a)*u+Math.cos(a)*spread
          const width=.33-.019*j, height=crown-.38*j
          frond(vec(tx,height,tz),a+PI*.5+k+j*.56,.53,width,-.79,.12,0x285b46,0x77bd3e,2)
        }
      }
      if (j%2===1 && h>-.5) palm(x,h,z,5.5+rand()*3)
    }
    finish(stone,false)
    finishLeaves()
  }
  // Plants close to the play space still cast dynamic shadows.
  // Leave a three-metre apron beyond the player boundary for the chase camera.
  for (const [x,z,h] of [[-29.4,-13,9],[-29,11,6],[29.5,10,11],[29.6,-11,8],
    [-21,-29,11],[-5,-29.3,7.3],[18,-29.3,9],[20,29.2,8],[-15,29.5,10]]) {
    rock(x,-3,z,3.62,3.42,3.05,0xcf7351)
    palm(x,-.44,z,h)
    for (let j=0;j<6;j++) {
      const a=rand()*TAU
      const px=x+Math.cos(a)*1.25,pz=z+Math.sin(a)*1.25
      rock(px,-.26,pz,.94,.76,.9,0x597f45)
      shrub(px,.14,pz,.95)
    }
  }
  finish(stone)
  finishLeaves(true)
  // Short grass clumps around the island edges keep the playing surface readable.
  for (let sector=0;sector<4;sector++) {
    for (let i=0;i<146;i++) {
      const t=rand()*49-24.5
      const depth=24.93-rand()*(Math.abs(t)<8?2.9:4.4)
      const x = sector%2?t:depth*(sector===0?1:-1)
      const z = sector%2?depth*(sector===1?1:-1):t
      grass(x,z,1+rand()*.44)
      if (i<108) {
        const gx=(sector%2?1:-1)*(5.4+rand()*10.3)
        const gz=(sector<2?1:-1)*rand()*18.5
        grass(gx,gz,.93)
        if (i%5===0) grass(gx+.12,gz-.08,1.21)
      }
    }
    finishLeaves()
  }

  // A faceted solar conservatory. Opaque coloured facets mimic reflected sky
  // without rendering the obscured interior or sorting transparent surfaces.
  const dome = new T.IcosahedronGeometry(10,2).translate(-14,1,-38)
  const plate = dome.attributes.position
  const glass = [0x99e3eb,0xa9daca,0x76b9d9,0xe1fff3,0xc1ecf2]
  const panes = new Batch(), uv=[]
  for (let i=0;i<plate.count;i+=3) {
    const a=vec().fromBufferAttribute(plate,i), b=vec().fromBufferAttribute(plate,i+1),
      c=vec().fromBufferAttribute(plate,i+2)
    if (Math.max(a.y,b.y,c.y)<1.1) continue
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const tint=new T.Color(glass[Math.floor(rand()*glass.length)])
    for (const p of [a,b,c]) {
      panes.index.push(panes.position.length/3)
      panes.position.push(p.x,p.y,p.z)
      panes.normal.push(n.x,n.y,n.z)
      const glint=tint.clone().multiplyScalar(.99+.6*n.y)
      panes.color.push(glint.r,glint.g,glint.b)
      uv.push((p.x+24)/20+n.x*.026,(p.y-1)/10+n.y*.031)
    }
    for (const [p,q] of [[a,b],[b,c],[c,a]]) if (p.x<q.x || (p.x===q.x && p.y<q.y)) {
      rod(p,q,.104,chalk,4)
    }
  }
  const glazingMat=new T.MeshBasicMaterial({map:hothouse(rand),vertexColors:true})
  panes.finish(scene,glazingMat,false).geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  for (const [y,r,c] of [[-6,9,steel],[.61,10.09,orange],[1.31,10.17,petrol],[1.76,10,chalk]]) {
    rod(vec(-14,y,-38),vec(-14,y+(y<0?7:.71),-38),r,c,32)
  }
  // Ventilation cap, a navigation beacon, and louvers around the foundation.
  for (const [y,h,r,c] of [[10.31,.33,3.35,graphite],[10.64,.59,2.78,steel],[11.23,.23,3.13,chalk],
    [11.46,.32,1.21,orange],[11.78,1.22,.09,graphite],[13,.27,.21,yellow]]) {
    rod(vec(-14,y,-38),vec(-14,y+h,-38),r,c,16)
  }
  for (let i=0;i<16;i++) {
    const a=i*TAU/16
    batch.frame.makeRotationY(a).setPosition(-14,0,-38)
    box(0,1.53,10.06,2.94,.24,.31,steel)
    box(0,2.12,9.83,2.86,.56,.38,petrol)
    box(0,2.12,10.03,2.18,.12,.08,ice)
    box(0,10.94,2.72,.11,.6,.13,petrol)
  }
  batch.frame.identity()
  // A tracking dish with a ribbed reflector and a braced feed horn.
  const mast=vec(12,0,-32)
  for (const [low, high, radius, c] of [
    [-8,0,3.6,graphite], [0,2.5,3.51,orange], [2.5,5,3.03,chalk],
    [5,7.5,2.89,orange], [7.5,9.6,2.87,chalk], [9.6,10.4,3.28,steel],
    [10.4,13.5,1.3,graphite], [13.5,16.12,.33,steel],
  ]) {
    rod(mast.clone().setY(low),mast.clone().setY(high),radius,c,16,.94)
  }
  // Maintenance ladder, water lines and warning bands on the seaward face.
  for (const [y,r,c] of [[.6,3.55,petrol],[2.49,3.39,steel],[5,3.065,petrol],[7.47,3.03,steel],[9.49,3.14,petrol]]) {
    rod(mast.clone().setY(y),mast.clone().setY(y+.16),r,c,16)
  }
  for (let j=0;j<12;j++) {
    const a=j*TAU/12
    batch.frame.makeRotationY(a).setPosition(12,0,-32)
    box(0,8.33,2.81,1.17,.78,.136,graphite)
    box(0,8.4,2.89,.93,.41,.086,j%3?0x408699:0x9deedc)
    box(0,8.94,2.88,1.29,.14,.37,steel)
    box(0,2.04,3.25,.66,.38,.31,petrol)
    box(0,1.93,3.44,.43,.06,.09,ice)
    if (j%3===1) {
      rod(vec(0,.38,3.49),vec(0,10,3.17),.113,steel,6)
      for (const h of [1,3,5,7,9]) box(0,h,3.51-.033*h,.42,.17,.37,yellow)
    }
  }
  batch.frame.makeRotationY(-.38).setPosition(12,0,-32)
  for (const s of [-1,1]) box(s*.46,5.2,3.5,.083,10.13,.088,steel)
  for (let j=0;j<22;j++) box(0,.63+j*.44,3.53,.99,.062,.084,yellow)
  // Stencilled relay number on the southern concrete panels.
  batch.frame.makeRotationY(.147).setPosition(12,0,-32)
  for (const s of [-1,1]) {
    box(-.61+s*.38,6.21,2.931,.21,1.61,.035,chalk)
    box(-.61,6.21+s*.70,2.93,.86,.21,.034,chalk)
  }
  box(.62,6.91,2.93,.99,.21,.034,chalk)
  box(.74,6.21,2.93,.22,1.58,.034,chalk,0,rotation(0,0,-.38))
  batch.frame.identity()
  for (let i=0;i<24;i++) {
    const angle=i*TAU/24
    const p=vec(12+Math.cos(angle)*3.38,10,-32+Math.sin(angle)*3.38)
    rod(p,p.clone().setY(11.36),.048,yellow,4)
    const q=vec(12+Math.cos(angle+TAU/24)*3.38,11.36,-32+Math.sin(angle+TAU/24)*3.38)
    rod(p.clone().setY(11.36),q,.06,yellow,4)
  }
  finish(relay,false)
  const turret=new T.Group()
  turret.position.set(12,16.04,-32)
  scene.add(turret)
  batch.frame.makeRotationX(1.1)
  const arc=[]
  for (let i=0;i<=7;i++) arc.push(new T.Vector2(i,i*i*.048))
  const bowl = new T.LatheGeometry(arc,32)
  batch.add(bowl,chalk,vec(),vec(1,1,1),identity)
  for (const r of [3.3,5.9]) {
    const hoop = new T.TorusGeometry(r,.051,4,32)
    batch.add(hoop,steel,vec(0,r*r*.048+.07,0),vec(1,1,1),rotation(PI/2,0,0))
  }
  for (let j=0;j<16;j++) {
    const a=j*PI/8
    const rim=vec(7*Math.cos(a),2.36,7*Math.sin(a))
    rod(rim,vec(7*Math.cos(a+PI/8),2.36,7*Math.sin(a+PI/8)),.17,orange)
    if (j%4===0) rod(rim,vec(0,6.62,0),.095,petrol)
    rod(vec(3.5*Math.cos(a),.58,3.5*Math.sin(a)),rim,.076,steel,5)
    const panel = new T.Quaternion().setFromEuler(new T.Euler(.57,PI/2-a,0,'YXZ'))
    batch.add(unit,j%4===0?orange:steel,vec(6.42*Math.cos(a),2.05,6.42*Math.sin(a)),vec(1.45,.093,.44),panel)
  }
  rod(vec(),vec(0,.24,0),.86,steel,12)
  rod(vec(0,.24,0),vec(0,6.5,0),.23,graphite,9)
  rod(vec(0,5.9,0),vec(0,6.68,0),.68,orange,9,.7)
  rod(vec(0,6.68,0),vec(0,6.92,0),.49,ice,9)
  finish(exposed(assets.weather,false,T.DoubleSide),false,turret)

  // Utility cables and signal pennants silhouette the horizon at the two docks.
  for (const side of [-1,1]) {
    const a=vec(-21,7,side*29), b=vec(22,8.5,side*29)
    for (const p of [a,b]) {
      rod(p.clone().setY(-6),p,.16,graphite)
      rod(p,p.clone().add(vec(0,.33,0)),.24,yellow,7,1,lights)
    }
    let p = a
    for (let i=1;i<=29;i++) {
      const t=i/29, next=a.clone().lerp(b,t)
      next.y -= 11*t*(1-t)
      rod(p,next,.042,graphite,3)
      if (i%2) {
        const mid = p.clone().lerp(next,.5)
        const point=mid.clone().add(vec(.34,-.81,.41))
        const c=[orange,chalk,yellow,teal][i%7%4]
        rod(mid,point,.43,c,3,.05)
      }
      p=next
    }
  }
  // The offshore wind farm powers the labs. Every rotor shares one draw.
  const sites = [[32,12,-51], [41,15,-54], [-49,16,-17], [-52,12,-7],
    [8,12,56], [-4,17,57], [54,15,9]]
  const vane = []
  for (let j=0;j<3;j++) {
    const a=j*TAU/3
    for (const [x,y] of [[-.11,0],[.17,0],[.39,1.63],[-.11,0],[.39,1.63],[-.07,5.6]]) {
      vane.push(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),0)
    }
  }
  const sails = new T.BufferGeometry()
  sails.setAttribute('position',new T.Float32BufferAttribute(vane,3))
  const farm = new T.InstancedMesh(sails,new T.MeshBasicMaterial({color:chalk,side:T.DoubleSide}),sites.length)
  const rotor = new T.Object3D()
  for (const [x,y,z] of sites) {
    rod(vec(x,-4,z),vec(x,y,z),.39,chalk,7,.58)
    const inward=vec(-x,0,-z).normalize()
    rod(vec(x,y,z).addScaledVector(inward,-1),vec(x,y,z).addScaledVector(inward,.78),.44,steel,7,.75)
  }
  function turn(time) {
    sites.forEach(([x,y,z],i) => {
      const bearing = Math.atan2(-x,-z)
      rotor.position.set(x+.72*Math.sin(bearing),y,z+.72*Math.cos(bearing))
      rotor.rotation.set(0,bearing,time*(.41+.037*i)+i,'YXZ')
      rotor.updateMatrix()
      farm.setMatrixAt(i,rotor.matrix)
    })
    farm.instanceMatrix.needsUpdate = true
  }
  turn(0)
  scene.add(farm)
  finish(matte,false)
  lights.finish(scene,luminous,false)

  const waves=canvas(512)
  waves.fillStyle='#21a8bd'
  waves.fillRect(0,0,512,512)
  for (let i=0;i<620;i++) {
    waves.fillStyle=i%3?'#79eee951':'#c7fff9a6'
    waves.fillRect(rand()*512,rand()*512,rand()*19+3,rand()*2+.45)
  }
  const sea = paint(waves)
  sea.wrapS=sea.wrapT=T.RepeatWrapping
  sea.repeat.set(9,9)
  const ocean = new T.Mesh(new T.PlaneGeometry(340,340),new T.MeshBasicMaterial({map:sea}))
  ocean.position.y=-2.1
  ocean.rotation.x=-PI/2
  scene.add(ocean)

  return {
    update(time) {
      breeze.value = time
      turn(time)
      turret.rotation.y = -.68+.39*Math.sin(time*.25)
      sea.offset.x = time*.007
      sea.offset.y = time*.003
    }
  }
}
