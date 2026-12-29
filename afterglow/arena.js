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
function courtyard(rand) {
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
  // Overgrowth encroaches on the landing pad. Avoid a regular grass border.
  for (let i=0;i<1350;i++) {
    const x = rand()*50-25, z = rand()*50-25
    if (Math.max(Math.abs(x),Math.abs(z)) < 20 && (Math.abs(x)<6 || Math.abs(z)<4)) continue
    ctx.fillStyle = ['#73a231','#91bc3f','#95bb3d','#7cb048'][i%4]
    ctx.beginPath()
    ctx.ellipse(x,z,rand()*1.4+.35,rand()*1.6+.15,rand()*PI,0,TAU)
    ctx.fill()
  }
  for (let i=0;i<1900;i++) {
    const x=rand()*50-25,z=rand()*50-25
    if (Math.abs(x)<5.5 || Math.abs(z)<4) continue
    const r=rand()*.22+.015
    ctx.fillStyle=i%2?'#d4df5794':'#407e2882'
    ctx.beginPath()
    ctx.ellipse(x,z,r,r*.42,rand()*PI,0,TAU)
    ctx.fill()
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

export function createArena(scene, assets={}) {
  let seed=1701
  const rand = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
  const windows=glazing(rand)
  const solid = new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.07})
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
  const boulder = new T.DodecahedronGeometry(1)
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
    new T.MeshStandardMaterial({map:courtyard(rand),roughness:.84}))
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
  // A single two-sided blade per triangle. The brighter tips make
  // clusters legible against shadowed concrete at grazing angles.
  function grass(x,z,scale) {
    for (let j=0;j<5;j++) {
      const a=j*2.4+x, dx=Math.cos(a), dz=Math.sin(a)
      const w=.055*scale, h=(.13+.25*rand())*scale
      const bx=x+rand()*.25-.125,bz=z+rand()*.27-.135
      const i=leaves.position.length/3
      leaves.position.push(bx-dz*w,0,bz+dx*w,bx+dz*w,0,bz-dx*w,bx+h*dx*.61,h,bz+h*dz*.61)
      leaves.flex.push(0,0,h*.24)
      leaves.color.push(.057,.139,.016,.091,.287,.024,j%2?.47:.83,.88,.073)
      leaves.normal.push(0,1,0,0,1,0,0,1,0)
      leaves.index.push(i,i+1,i+2)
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

  // A staggered chain of sandstone islands. Layering rock masses both sides of
  // the water line avoids a hard horizon through the gaps in the foreground.
  for (let sector=0;sector<4;sector++) {
    for (let j=0;j<8;j++) {
      const a=sector*PI/2+j*PI/16, r=70+rand()*19
      const x=Math.cos(a)*r, z=Math.sin(a)*r
      const size=6+rand()*9, h=6+rand()*16
      rock(x,-3,z,size,h,size, j%2?0x87647b:0xad7278)
      rock(x,h*.32,z,size*.72,h*.6,size*.81,0xc8816b)
      rock(x,h*.56-1,z,size*.53,h*.31,size*.54,0x678059)
    }
    finish(matte,false)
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
      if (j%2===1 && h>-.5) palm(x,h,z,5.5+rand()*3)
    }
    finish(matte,false)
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
  finish()
  finishLeaves(true)
  // Short grass clumps around the island edges keep the playing surface readable.
  for (let sector=0;sector<4;sector++) {
    for (let i=0;i<175;i++) {
      const t=rand()*49-24.5
      const depth=24.93-rand()*(Math.abs(t)<8?2.9:4.4)
      const x = sector%2?t:depth*(sector===0?1:-1)
      const z = sector%2?depth*(sector===1?1:-1):t
      grass(x,z,1+rand()*.44)
      if (i<60) grass((rand()-.5)*6*(sector%2?1:-1)+(sector%2?8:-8),sector<2?rand()*13+4:-rand()*13-4,.85)
    }
    finishLeaves()
  }

  // A faceted solar conservatory. Opaque coloured facets mimic reflected sky
  // without rendering the obscured interior or sorting transparent surfaces.
  const dome = new T.IcosahedronGeometry(10,2).translate(-14,1,-38)
  const plate = dome.attributes.position
  const glass = [0x105467,0x087f7f,0x128da4,0x40999b,0x12677d]
  for (let i=0;i<plate.count;i+=3) {
    const a=vec().fromBufferAttribute(plate,i), b=vec().fromBufferAttribute(plate,i+1),
      c=vec().fromBufferAttribute(plate,i+2)
    if (Math.max(a.y,b.y,c.y)<1.1) continue
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const tint=new T.Color(n.y>.65 ? 0x3eabdc : glass[Math.floor(rand()*glass.length)])
    for (const p of [a,b,c]) {
      batch.index.push(batch.position.length/3)
      batch.position.push(p.x,p.y,p.z)
      batch.normal.push(n.x,n.y,n.z)
      const glint=tint.clone().lerp(new T.Color(0xcafffb),Math.max(0,1-Math.abs(p.y-6)*.34)*.49)
      batch.color.push(glint.r,glint.g,glint.b)
    }
    for (const [p,q] of [[a,b],[b,c],[c,a]]) if (p.x<q.x || (p.x===q.x && p.y<q.y)) {
      rod(p,q,.112,chalk,5)
    }
  }
  for (const [y,r,c] of [[-6,9,steel],[.61,10.09,orange],[1.31,10.17,petrol],[1.76,10,chalk]]) {
    rod(vec(-14,y,-38),vec(-14,y+(y<0?7:.71),-38),r,c,32)
  }
  finish(luminous,false)

  // A tracking dish with a ribbed reflector and a braced feed horn.
  const mast=vec(12,0,-32)
  for (const [low, high, radius, c] of [
    [-8,0,3.6,graphite], [0,2.5,3.51,orange], [2.5,5,3.03,chalk],
    [5,7.5,2.89,orange], [7.5,9.6,2.87,chalk], [9.6,10.4,3.28,steel],
    [10.4,13.5,1.3,graphite], [13.5,16.12,.33,steel],
  ]) {
    rod(mast.clone().setY(low),mast.clone().setY(high),radius,c,16,.94)
  }
  for (let i=0;i<24;i++) {
    const angle=i*TAU/24
    const p=vec(12+Math.cos(angle)*3.38,10,-32+Math.sin(angle)*3.38)
    rod(p,p.clone().setY(11.36),.048,yellow,5)
    const q=vec(12+Math.cos(angle+TAU/24)*3.38,11.36,-32+Math.sin(angle+TAU/24)*3.38)
    rod(p.clone().setY(11.36),q,.06,yellow,5)
  }
  finish(matte,false)
  const turret=new T.Group()
  turret.position.set(12,16.04,-32)
  scene.add(turret)
  batch.frame.makeRotationX(1.1)
  const arc=[]
  for (let i=0;i<=7;i++) arc.push(new T.Vector2(i,i*i*.048))
  const bowl = new T.LatheGeometry(arc,32)
  batch.add(bowl,chalk,vec(),vec(1,1,1),identity)
  for (let j=0;j<16;j++) {
    const a=j*PI/8
    const rim=vec(7*Math.cos(a),2.36,7*Math.sin(a))
    rod(rim,vec(7*Math.cos(a+PI/8),2.36,7*Math.sin(a+PI/8)),.17,orange)
    if (j%4===0) rod(rim,vec(0,6.62,0),.095,petrol)
    rod(vec(3.5*Math.cos(a),.52,3.5*Math.sin(a)),rim,.106,steel)
  }
  rod(vec(),vec(0,.24,0),.86,steel,12)
  rod(vec(0,.24,0),vec(0,6.5,0),.23,graphite,9)
  rod(vec(0,5.9,0),vec(0,6.68,0),.68,orange,9,.7)
  rod(vec(0,6.68,0),vec(0,6.92,0),.49,ice,9)
  finish(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false,turret)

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
      rod(p,next,.042,graphite,5)
      if (i%2) {
        const mid = p.clone().lerp(next,.5)
        const point=mid.clone().add(vec(.34,-.81,.41))
        const c=[orange,chalk,yellow,teal][i%7%4]
        rod(mid,point,.43,c,3,.05)
      }
      p=next
    }
  }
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
      turret.rotation.y = -.68+.39*Math.sin(time*.25)
      sea.offset.x = time*.007
      sea.offset.y = time*.003
    }
  }
}
