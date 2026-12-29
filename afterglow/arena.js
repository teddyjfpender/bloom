// Each entry is an axis-aligned [centreX, centreZ, width, depth, height] in metres.
// The same rectangles drive the art, camera obstruction and combat simulation.
import * as T from 'three'
import { visibility } from './daylight.js'
import { rigidMotion } from './shutter.js'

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
    this.joints = []
    this.uv = []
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
    // Preserve world-space seams at full precision. Normals fit in a
    // normalized signed byte per component, padded for aligned GPU fetch.
    const normals=new Int8Array(this.normal.length/3*4)
    for(let i=0,j=0;i<this.normal.length;i+=3,j+=4) {
      normals[j]=Math.round(this.normal[i]*127)
      normals[j+1]=Math.round(this.normal[i+1]*127)
      normals[j+2]=Math.round(this.normal[i+2]*127)
    }
    const Color=typeof Float16Array==='function'?T.Float16BufferAttribute:T.Float32BufferAttribute
    geo.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
    geo.setAttribute('normal',new T.BufferAttribute(normals,4,true))
    geo.setAttribute('color',new Color(this.color,3))
    if (this.flex.length) geo.setAttribute('flex',new T.Float32BufferAttribute(this.flex,1))
    if (this.uv.length) geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setIndex(this.index)
    const mesh = new T.Mesh(geo, material)
    mesh.castShadow = mesh.receiveShadow = shadows
    // All transforms in a batch are already baked into its vertices.
    mesh.matrixAutoUpdate=false
    parent.add(mesh)
    return mesh
  }
}

// Sort each belt of non-shadowing scenery once by bearing. A second copy of just
// the indices lets a draw wrap through north. Cull the longest hidden arc,
// retaining every triangle whose bounds touch the frustum, even at the seam.
function cullRing(mesh,padding=1.6) {
  if (!mesh) return
  const geometry=mesh.geometry, {index,attributes:{position}}=geometry
  const count=32
  const sectors=Array.from({length:count},()=>({bounds:new T.Box3(),indices:[]}))
  const p=vec()
  for (let i=0;i<index.count;i+=3) {
    p.fromBufferAttribute(position,index.getX(i))
    const sector=sectors[Math.floor(count*(.5+Math.atan2(p.x,p.z)/TAU))%count]
    for (let j=i;j<i+3;j++) {
      const k=index.getX(j)
      sector.indices.push(k)
      sector.bounds.expandByPoint(p.fromBufferAttribute(position,k))
    }
  }
  const length=index.count
  const IndexArray=index.array.constructor
  const ordered=new IndexArray(length*2)
  const bounds=[], offset=[0]
  let start=0
  for (const sector of sectors) {
    ordered.set(sector.indices,start)
    start+=sector.indices.length
    offset.push(start)
    bounds.push(sector.bounds.expandByScalar(padding)) // wind sway at the canopy
  }
  ordered.copyWithin(length,0,length)
  geometry.setIndex(new T.BufferAttribute(ordered,1))
  const clip=new T.Matrix4(), frustum=new T.Frustum()
  geometry.setDrawRange(0,length)
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    let first=-1, last=-1, skip=0, begin=0
    for (let i=0;i<count;i++) {
      if (!frustum.intersectsBox(bounds[i])) continue
      if (first===-1) first=i
      const gap=offset[i]-offset[last+1]
      if (gap>skip) { begin=offset[i]; skip=gap }
      last=i
    }
    if (first<0) return geometry.setDrawRange(0,0)
    const seam=length-offset[last+1]+offset[first]
    if (seam>skip) { begin=offset[first]; skip=seam }
    geometry.setDrawRange(begin,length-skip)
  }
}

// A polar arc works for the skyline but sweeps in most of the deck when
// the camera is on its edge. Group the nearby geometry into small islands,
// reusing the same GPU index buffer and draw call. Opaque, axis-aligned
// plates can also be rejected as a group from behind their common plane.
export function cullDeck(mesh, size, padding=0) {
  const {geometry}=mesh
  const {index,attributes:{position,joint}}=geometry
  const groups=new Map(), blocks=new Map()
  const a=vec(), b=vec(), c=vec(), normal=vec(), edge=vec()
  const twoSided=mesh.material.side===T.DoubleSide
  for (let i=0;i<index.count;i+=3) {
    a.fromBufferAttribute(position,index.getX(i))
    b.fromBufferAttribute(position,index.getX(i+1))
    c.fromBufferAttribute(position,index.getX(i+2))
    let axis=-1, sign=0
    const moving=joint && joint.getY(index.getX(i))!==0
    if (!twoSided && !moving) {
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize()
      for(let k=0;k<3;k++) {
        const d=normal.getComponent(k)
        if (Math.abs(d)>1-1e-9) { axis=k; sign=Math.sign(d); break }
      }
    }
    const x=Math.floor(a.x/size), z=Math.floor(a.z/size)
    const plane=sign ? sign*a.getComponent(axis) : 0
    const key=x+','+z+','+axis+','+sign+','+Math.floor(plane)
    if(!groups.has(key)) {
      const tile=x+','+z
      if(!blocks.has(tile)) blocks.set(tile,{bounds:new T.Box3(),visible:true})
      groups.set(key,{bounds:new T.Box3(),block:blocks.get(tile),axis,sign,plane,indices:[],seen:true,padding:0})
    }
    const cell=groups.get(key)
    if (!joint || moving) cell.padding=padding
    cell.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c)
    cell.plane=Math.min(cell.plane,plane)
    cell.indices.push(index.getX(i),index.getX(i+1),index.getX(i+2))
  }
  const cells=Array.from(groups.values()), tiles=Array.from(blocks.values())
  let offset=0
  for(const cell of cells) {
    cell.bounds.expandByScalar(cell.padding)
    cell.block.bounds.union(cell.bounds)
    cell.indices=new index.array.constructor(cell.indices)
    index.array.set(cell.indices,offset)
    offset+=cell.indices.length
  }
  const clip=new T.Matrix4(), frustum=new T.Frustum(), eye=vec()
  index.setUsage(T.DynamicDrawUsage)
  geometry.setDrawRange(0,index.count)
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    // The static sun bake needs *all* faces, including the reverse sides.
    const full=!camera.isPerspectiveCamera
    eye.setFromMatrixPosition(camera.matrixWorld)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    // Cull whole tiles before the individual planes. Repack only the
    // suffix starting at the first visibility change, often a few faces.
    if(!full) for(const tile of tiles) tile.visible=frustum.intersectsBox(tile.bounds)
    let count=0,start=-1
    for(const cell of cells) {
      const visible=full || (cell.block.visible &&
        (!cell.sign || cell.sign*eye.getComponent(cell.axis)>cell.plane-.02) &&
        frustum.intersectsBox(cell.bounds))
      if(visible!==cell.seen) {
        if(start<0) start=count
        cell.seen=visible
      }
      if(!visible) continue
      if(start>=0) index.array.set(cell.indices,count)
      count+=cell.indices.length
    }
    if(start<0) return
    geometry.setDrawRange(0,count)
    index.clearUpdateRanges()
    if(count>start) {
      index.addUpdateRange(start,count-start)
      index.needsUpdate=true
    }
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

// Map one field onto both the soil and the geometry. Windblown seed collects
// at the retaining wall and in the lee of each planter. Keep the runway open.
function meadow(weather) {
  const cells=256, pixels=weather?.image?.data
  const mask=canvas(cells), soil=mask.createImageData(cells,cells)
  const field=new Float32Array(cells*cells)
  const clamp=x=>Math.min(1,Math.max(0,x))
  for (let i=0;i<field.length;i++) {
    const u=i%cells,v=i>>8,x=(u+.5)*50/cells-25,z=(v+.5)*50/cells-25
    const a=Math.abs(x), b=Math.abs(z)
    if (a<4.85 && b<20) continue
    let distance=25-Math.max(a,b)
    for (const [cx,cz,w,d] of cover) {
      distance=Math.min(distance,Math.max(Math.abs(cx-x)-w*.5,Math.abs(cz-z)-d*.5))
    }
    if (distance<-.02) continue
    // Two octaves of the Bloodshot field, plus sub-cell aggregate for gravel.
    const p=4*((u*2&255)+256*(v*2&255)), q=4*((u*7&255)+256*(v*7&255))
    const patch=pixels ? pixels[p]/255-.5 : Math.sin(x*1.2+z*.7)*.17
    const detail=pixels ? pixels[q+1]/255-.5 : Math.sin(z*2.5+x)*.13
    const grain=pixels ? pixels[q+3]/255-.5 : 0
    const band=Math.sin(z*.88+x*.45+3*patch)*.09+.085*Math.sin(x*1.27-z*.4)
    const edge=clamp((Math.max(a,b)-19)*.26)
    const shelter=clamp(1-distance*.59)
    const margin=clamp((Math.max(a,b-16)-4.85)*.69)
    const density=clamp(.10+1.77*patch+.51*detail+edge*.44+band+.86*shelter)*margin
    field[i]=density
    const fleck=grain*17+detail*56
    soil.data[i*4]=98+fleck+35*patch-density*19
    soil.data[i*4+1]=137+fleck+78*patch-density*13
    soil.data[i*4+2]=72+fleck+16*patch
    soil.data[i*4+3]=clamp((density+grain*.18)*3.4)*254*margin
  }
  mask.putImageData(soil,0,0)
  return {
    soil:mask.canvas,
    sample(x,z) {
      return field[Math.floor((x+25)*cells/50)+cells*Math.floor((z+25)*cells/50)]
    },
  }
}

// The broad weathering is fixed. Composite Bloodshot's field here so the
// pavement shader can spend its runtime texture reads on wet reflections.
function patina(ctx,weather) {
  const values=weather?.image?.data
  if (!values) return
  const n=1024, layer=canvas(n), pixels=layer.createImageData(n,n)
  for (let i=0;i<n*n;i++) {
    const x=i%n, y=i>>10
    const f=4*(((x*7>>2)&255)+256*((y*7>>2)&255))
    const m=4*(((x>>1)&255)+256*((y>>1)&255))
    const light=156-.14*values[m]-.067*values[f+1]+.094*(values[f+3]-128)
    const value=light-Math.max(0,Math.min(18,values[f+2]-182))
    pixels.data[4*i]=pixels.data[4*i+1]=pixels.data[4*i+2]=value
    pixels.data[4*i+3]=255
  }
  layer.putImageData(pixels,0,0)
  ctx.save()
  ctx.globalCompositeOperation='soft-light'
  ctx.drawImage(layer.canvas,-25,-25,50,50)
  ctx.restore()
}

// The entire courtyard, including baked contact shadows, is one texture. Painting
// in metres keeps engineering marks and shadows registered with collision.
function courtyard(rand, growth) {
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
  ctx.drawImage(growth.soil,-25,-25,50,50)
  // Runway inlays, service tracks, landing zone and radial locking plates.
  for (const side of [-1,1]) {
    const x = side*4.3
    // Catch basins, hinged grates and slotted cable covers on the service side.
    for (const z of [-15.8,-8,8,15.8]) {
      const centre=x+side*.98
      fill(centre-.46,z-.85,.92,1.7,'#6d6562')
      fill(centre-.42,z-.81,.84,1.62,'#dbbc8f')
      fill(centre-.39,z-.78,.78,1.56,'#475060')
      for (let i=0;i<11;i++) {
        fill(centre-.32,z-.69+.128*i,.64,.091,'#252739')
        fill(centre-.32,z-.69+.128*i,.64,.024,'#c8c6b5')
      }
      for (const end of [-1,1]) fill(centre-.21,z+.76*end-.034,.42,.068,'#ffb23a')
      fill(centre-.026,z-.76,.052,1.52,'#958774')
    }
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
  // The centre lift. Keep the metal structure and the painted station
  // seal in the same sheet as the paving, including the tactical map.
  const steel=ctx.createRadialGradient(0,0,.26,0,0,4.64)
  steel.addColorStop(0,'#61787c')
  steel.addColorStop(.84,'#385a67')
  steel.addColorStop(1,'#233949')
  ctx.fillStyle=steel
  ctx.beginPath()
  ctx.arc(0,0,4.65,0,TAU)
  ctx.fill()
  for(let i=0;i<16;i++) {
    ctx.save()
    ctx.rotate(TAU*i/16)
    fill(-.044,2.58,.088,1.91,'#213948')
    fill(.032,2.58,.044,1.71,'#667979')
    if(i%2===0) {
      fill(-.41,3.11,.82,.64,'#273b46')
      fill(-.37,3.14,.74,.53,'#728282')
      fill(-.28,3.22,.56,.31,'#394852')
      fill(-.24,3.26,.48,.15,i?'#e4a249':'#ff6d40')
      for (const s of [-1,1]) ring(.49*s,3.36,.076,.05,'#a3a493')
    }
    ctx.restore()
  }
  ring(0,0,4.75,.63,'#486069')
  ring(0,0,4.48,.1,'#f4c464')
  for (let i=0;i<28;i++) {
    const a = i * TAU/28
    ring(0,0,4.78,.3,i%7?'#ffaf47':'#ff673d',a,a+.194)
    ring(0,0,3.92,.11,'#fff1cf',a,a+.14)
  }
  ring(0,0,2.55,.13,'#273d49')
  ring(0,0,2.39,.083,'#eee1c7')
  fill(-.123,.61,.246,1.08,'#efe5ce')
  for (const s of [-1,1]) {
    ctx.save()
    ctx.translate(.63*s,-.29)
    ctx.rotate(.49*s)
    ctx.beginPath()
    ctx.ellipse(0,0,.46,1.33,0,0,TAU)
    ctx.fillStyle='#efe5ce'
    ctx.fill()
    ctx.restore()
    // Broken rubber tracks from loaded trolleys.
    for(const dir of [-1,1]) for(let k=0;k<61;k++) {
      const z=(6.25+k*.238)*dir
      const x=(1.33+.23*Math.sin(z*.49)+.08*Math.sin(z*1.29))*s
      fill(x,z,.31,.18,k%6 ? '#392f3911' : '#382d3b08')
      fill(x+.06,z,.086,.19,'#2929320a')
    }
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

// In the labs, painted silhouettes sit behind the reflected strip of sea.
// The sun and horizon are view dependent. Keep the panes opaque, like the
// dome, so the station never needs a second draw of the landscape.
function glazing(rand) {
  const ctx=canvas(1024,256)
  const gradient=ctx.createLinearGradient(0,0,0,256)
  gradient.addColorStop(0,'#0f3246')
  gradient.addColorStop(.33,'#117580')
  gradient.addColorStop(.71,'#68b5a8')
  gradient.addColorStop(1,'#15304b')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,1024,256)
  for (let i=0;i<16;i++) {
    const x=rand()*1024,y=61+rand()*76
    const light=ctx.createRadialGradient(x,y,6,x,y,66)
    light.addColorStop(0,'#acfff969')
    light.addColorStop(1,'#008ed300')
    ctx.fillStyle=light
    ctx.fillRect(x-66,y-66,132,132)
  }
  function equipment(x,y,w,h,c) {
    ctx.fillStyle=c
    ctx.fillRect(x,y,w,h)
  }
  // Hydroponic racks and backlit specimens behind the glass.
  for (let row=0;row<2;row++) {
    const colour=row?'#0e3142':'#226673'
    for (let i=0;i<36;i++) {
      const x=rand()*1024,h=52+rand()*112-row*28
      equipment(x,214-h,4,h,colour)
      for (let j=0;j<11;j++) {
        const dir=j%2?1:-1
        ctx.beginPath()
        ctx.ellipse(x+dir*(6+rand()*12),218-h+j*h*.084,9+rand()*23,4+rand()*6,dir*(.91-.066*j),0,TAU)
        ctx.fillStyle=colour
        ctx.fill()
      }
    }
    for (let i=0;i<8;i++) {
      const x=8+128*i,y=156+24*row
      equipment(x,0,4,216,colour)
      equipment(x-52,y+11,119,5,colour)
      equipment(x-52,y+61,122,12,colour)
      if (!row) continue
      equipment(x+16,y+32,94,21,'#17455b')
      equipment(x+21,y+34,74,3,'#60c7c5')
      equipment(x+84,y+43,13,3,'#ffe59b')
      equipment(x+102,y+43,3,3,'#f89a81')
    }
  }
  for (let i=0;i<6;i++) {
    const x=86+169*i
    equipment(x-41,8,3,35,'#0d3649')
    equipment(x+41,8,3,35,'#0d3649')
    equipment(x-59,38,120,7,'#0b2e41')
    equipment(x-55,45,108,4,'#fff9cd')
    equipment(x-44,50,88,8,'#e8ffa542')
  }
  const sky=ctx.createLinearGradient(0,0,0,256)
  sky.addColorStop(0,'#00427230')
  sky.addColorStop(.6,'#72f0fe69')
  sky.addColorStop(.78,'#5bb5d93c')
  sky.addColorStop(1,'#0c304895')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,1024,256)
  ctx.transform(1,0,-.37,1,0,0)
  for (let x=34;x<1100;x+=108+rand()*104) {
    equipment(x,0,18,256,'#ddffff26')
    equipment(x+28,0,6,256,'#ddffff1e')
    equipment(x+41,0,47+rand()*77,256,'#c3ffff1a')
  }
  return ctx.canvas
}

// The grip and kick positions come directly from the simulation. Apply
// the highlight to the substrate, labels and glass so a printed decal
// can never hide the contact. Coordinates are shared across deck batches.
function traversal(material,contact) {
  const original=material.onBeforeCompile, key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'/traversal'
  material.onBeforeCompile=shader=>{
    original(shader)
    shader.uniforms.contact=contact
    shader.vertexShader='varying vec3 casing;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncasing=position;')
    shader.fragmentShader='varying vec3 casing; uniform vec4 contact;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        if (contact.w!=0.) {
          vec3 d=casing-contact.xyz;
          if(contact.w>0.) {
            float span=length(d.xz);
            float strip=1.-smoothstep(.012,.039,abs(d.y+.14));
            float glow=1.-smoothstep(.0,.33,abs(d.y+.14));
            float reach=smoothstep(.086,.13,span)*(1.-smoothstep(.46,.55,span));
            outgoingLight+=vec3(.051,1.,.91)*(1.37*strip+.091*glow)*reach*contact.w;
          } else {
            float ring=1.-smoothstep(.006,.034,abs(dot(d,d)-.095));
            outgoingLight+=vec3(1.,.47,.075)*ring*(-contact.w);
          }
        }
        #include <opaque_fragment>
      `)
  }
  return material
}

function glassMaterial(lab,dome,lighting,breeze,storm) {
  const ctx=canvas(1024,768)
  ctx.drawImage(lab,0,0)
  ctx.drawImage(dome,0,256,1024,512)
  const m=new T.MeshBasicMaterial({map:paint(ctx),vertexColors:true})
  if (!lighting) return m
  m.onBeforeCompile=shader=>{
    const {mirrors,atmosphere,toSun,economy}=lighting
    Object.assign(shader.uniforms,{mirrors,atmosphere,toSun,economy,breeze,storm})
    const varying='varying vec3 glassRay, glassNormal;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      glassNormal = normal;
      glassRay = cameraPosition - position;
    `)
    shader.fragmentShader=varying+`
      uniform highp sampler2DArray mirrors;
      uniform sampler2D atmosphere;
      uniform vec3 toSun;
      uniform float breeze,storm;
      uniform bool economy;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 eye=normalize(glassRay), n=normalize(glassNormal);
      float facing=max(.001,dot(eye,n));
      vec3 ray=reflect(-eye,n);
      vec3 point=cameraPosition-glassRay;
      vec2 uv=vMapUv;
      bool lab=uv.y>.67;
      if(lab) {
        // Intersect the sight line with the grow racks behind the glass.
        // The mullions and status lights stay fixed to the outer shell.
        vec2 offset=vec2(dot(eye,vec3(n.z,0.,-n.x)),eye.y);
        float border=min(uv.x,1.-uv.x);
        uv-=vec2(.046,.057)*offset/max(.48,facing)*smoothstep(0.,.16,border);
        uv=clamp(uv,vec2(.008,.677),vec2(.992));
      }
      vec2 at=vec2(.5-atan(ray.x,ray.z)*.15915494,acos(clamp(ray.y,-1.,1.))*.31830989);
      vec4 sky=textureLod(atmosphere,at,2.4);
      vec3 environment=mix(vec3(.031,.083,.075),sky.rgb*sky.rgb*4.8,smoothstep(-.15,.43,ray.y));
      if (lab && !economy) {
        // Both labs sit beyond the sides of the reflection grid. Sample
        // only the two adjacent Bloodshot captures along this elevation.
        float row=clamp(point.z*.1+2.,0.,3.999);
        float layer=3.*floor(row)+step(0.,point.x)*2.;
        vec4 station=mix(textureLod(mirrors,vec3(at,layer),.58),
                         textureLod(mirrors,vec3(at,layer+3.),.58),fract(row));
        environment=environment*(1.-station.a)+station.rgb*2.4;
      }
      float rim=1.-facing;
      vec3 racks=texture2D(map,uv).rgb;
      vec3 outside=environment*vec3(.78,.96,1.);
      outside+=vec3(.082,.25,.33)*(.45+rim*rim);
      outside+=vec3(1.,.63,.29)*pow(max(0.,dot(ray,toSun)),54.);
      outside*=mix(vec3(1.),vec3(.22,.39,.72),storm);
      diffuseColor.rgb=racks*(.84-.26*rim*rim)+outside*(.32+.47*rim*rim);
      if(lab) {
        vec2 rail=vMapUv*vec2(6.,3.);
        vec2 led=vec2(fract(rail.x)-.5,rail.y-2.082)*vec2(5.,101.);
        float pulse=smoothstep(.86,.99,cos(breeze*2.7-rail.x*1.12));
        diffuseColor.rgb+=vec3(.07,.91,.87)*(.43+.74*pulse)*(1.-smoothstep(.58,1.,length(led)));
      }
    `)
  }
  return m
}

// Field signage and mechanical insets share one draw. Inset the samples to
// keep mips from bleeding out of each 512×256 cell.
function graphics() {
  const ctx=canvas(1024,1536)
  const ivory='#fff2d1',gold='#ffc252'
  function rect(x,y,w,h,c) {
    ctx.fillStyle=c
    ctx.fillRect(x,y,w,h)
  }
  function type(text,x,y,sz,c,max=490) {
    ctx.fillStyle=c
    ctx.font='900 '+sz+'px sans-serif'
    ctx.fillText(text,x,y,max)
  }
  function stripe(y,c) {
    ctx.save()
    ctx.translate(0,y)
    ctx.transform(1,0,-.56,1,0,0)
    for (let i=0;i<13;i++) rect(10+i*44,0,21,21,c)
    ctx.restore()
  }
  for (let i=0;i<12;i++) {
    ctx.save()
    ctx.translate((i%2)*512,(i>>1)*256)
    ctx.beginPath()
    ctx.rect(0,0,512,256)
    ctx.clip()
    const accent=i%2?'#22c7ad':'#ff6132'
    const gradient=ctx.createLinearGradient(0,0,0,256)
    gradient.addColorStop(0,'#111d34')
    gradient.addColorStop(.22,'#376376')
    gradient.addColorStop(.81,'#13415a')
    gradient.addColorStop(1,'#0d253c')
    ctx.fillStyle=gradient
    ctx.fillRect(0,0,512,256)
    if (i<2) {
      rect(13,10,140,236,accent)
      rect(65,57,36,142,ivory)
      rect(28,102,110,51,ivory)
      type(i?'LAB 02':'LAB 01',168,174,130,ivory,309)
      type(i?'FIELD RESEARCH':'BIOLOGICAL UNIT',173,220,27,'#aef6fd',291)
      rect(171,19,293,10,accent)
    } else if (i<4) {
      rect(16,33,480,4,'#75a1ac')
      rect(22,214,470,13,accent)
      type('BLOOM',146,158,90,ivory,323)
      type('BOTANICAL DIVISION',151,196,25,'#98e7d9',316)
      for (const s of [-1,1]) {
        ctx.save()
        ctx.translate(84,146)
        ctx.rotate(s*.44)
        ctx.beginPath()
        ctx.ellipse(0,-45,19,46,0,0,TAU)
        ctx.fillStyle=accent
        ctx.fill()
        ctx.restore()
      }
      rect(79,143,10,43,ivory)
    } else if (i<6) {
      stripe(20,gold)
      stripe(215,gold)
      type(i===4?'CARGO':'SUPPLY',38,171,125,ivory,363)
      type(i===4?'06':'24',419,171,57,gold,68)
    } else if (i===6) {
      for (let k=0;k<7;k++) {
        rect(37,24+k*31,438,24,'#071929')
        rect(42,27+k*31,429,6,'#9fb9bc')
        rect(42,33+k*31,429,7,'#41717f')
      }
    } else if (i===7) {
      rect(0,11,512,234,'#fce7be')
      rect(37,63,198,111,'#18283b')
      type('07',50,158,111,gold)
      type('PORT',250,158,95,'#16334a',222)
      stripe(200,'#143955')
    } else if(i===8 || i===9) {
      // Frosted observation slots look through to illuminated nursery
      // tanks, with a second set of braces on the far side.
      for(let j=0;j<5;j++) {
        const x=j*104+7
        rect(x,8,86,218,'#092e40')
        rect(x+6,35,69,148,j%2?'#247582':'#418b8c')
        rect(x+9,51,7,128,'#6cdac063')
        for(let k=0;k<5;k++) {
          ctx.beginPath()
          ctx.ellipse(x+39+9*Math.sin(j+k*i),166-k*18,18,12,k*.91,0,TAU)
          ctx.fillStyle='#11394195'
          ctx.fill()
        }
        rect(x+4,31,74,7,'#aafce7')
        rect(x+34,197,16,5,gold)
      }
      rect(0,211,512,9,'#021621')
      rect(0,49,512,6,'#183448')
      rect(i===8?412:68,0,21,256,'#143342')
      rect(0,0,512,256,'#4cbabc52')
      ctx.save()
      ctx.transform(1,0,-.35,1,47,0)
      for(const x of [86,213,282,494]) rect(x,0,x===213?57:12,256,'#b0fff133')
      ctx.restore()
    } else if (i===10) {
      // Door interlock, amber when the pressure seal is engaged.
      rect(37,22,438,66,'#112338')
      rect(54,31,404,14,'#ff7738')
      type('SEALED',72,79,34,ivory,346)
      for(let k=0;k<9;k++) {
        const x=51+k%3*87,y=102+Math.floor(k/3)*42
        rect(x,y,74,35,'#092940')
        rect(x+6,y+3,62,26,'#537578')
      }
      rect(341,102,123,119,'#112333')
      rect(357,118,91,79,'#fa773d')
      rect(389,135,27,35,ivory)
    } else {
      rect(0,0,512,256,'#e9e1be')
      rect(0,9,512,52,'#f69a31')
      rect(12,23,239,24,'#321f2a')
      for(let k=0;k<34;k++) rect(20+k*13,80,3+(k*k%7),91,'#192f41')
      type('BT    4182    /    07',24,234,46,'#122a3a',455)
    }
    for (const x of [18,494]) for (const y of [19,237]) {
      rect(x-6,y-6,12,13,'#7795a2')
      rect(x-4,y-5,9,9,'#0b2439')
      rect(x-4,y-1,8,2,'#879d9b')
    }
    ctx.restore()
  }
  return new T.MeshBasicMaterial({map:paint(ctx)})
}

// Six faces, twelve bevels, eight corner triangles. At 44 triangles each,
// smoothly shaded shells can be repeated without subdivisions on the flats.
function enamelBox(w,h,d,r) {
  const p=[],n=[],index=[]
  const half=[w*.5,h*.5,d*.5]
  r=Math.min(r,...half)*.99
  for (let i=0;i<8;i++) for (let axis=0;axis<3;axis++) {
    for (let dim=0;dim<3;dim++) {
      const sign=(i & (1<<dim))?1:-1
      p.push(sign*(half[dim]-(axis===dim?0:r)))
      n.push(dim===axis?sign:0)
    }
  }
  function triangle(a,b,c) {
    const u=vec().fromArray(p,3*a)
    const v=vec().fromArray(p,3*b).sub(u)
    const t=vec().fromArray(p,3*c).sub(u)
    if (v.cross(t).dot(u)>0) index.push(a,b,c)
    else index.push(a,c,b)
  }
  function quad(a,b,c,d) {
    triangle(a,b,c)
    triangle(c,d,a)
  }
  for (let corner=0;corner<8;corner++) {
    const i=corner*3
    triangle(i,i+1,i+2)
    for (let axis=0;axis<3;axis++) {
      if (corner & (1<<axis)) continue
      const j=(corner+(1<<axis))*3
      const b=(axis+1)%3,c=(axis+2)%3
      quad(i+b,i+c,j+c,j+b)
    }
  }
  for (let axis=0;axis<3;axis++) for (const end of [0,1]) {
    const o=axis+end*3*(1<<axis)
    const u=3*(1<<((axis+1)%3)), v=3*(1<<((axis+2)%3))
    quad(o,o+u,o+u+v,o+v)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  g.setIndex(index)
  return g
}

// A small tile of ledges, fissures and mineral deposits, painted across both
// seams. Wrapped with continuous world coordinates in the cliff shader.
function sandstone() {
  const ctx=canvas(512)
  let seed=721
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#cf8671'
  ctx.fillRect(0,0,512,512)
  const shades=['#6e374952','#77374368','#ffdb9868','#f8a87b91','#aa555c68','#ffcf80a3']
  for (let i=0;i<365;i++) {
    const x=r()*512, y=r()*512
    const w=(i<90?98:35)*r()+8, h=(i<90?44:13)*r()+2
    const dark=i%6<2, fracture=i%17===0
    const dx=x+w>512?-512:512,dy=y+h>512?-512:512
    for (const u of [x,x+dx]) for (const v of [y,y+dy]) {
      if (u>512 || v>512 || u+w<0 || v+h<0) continue
      ctx.fillStyle=shades[i%6]
      ctx.beginPath()
      ctx.moveTo(u,v)
      ctx.lineTo(u+w*.77,v+h*.14)
      ctx.lineTo(u+w,v+h*.72)
      ctx.lineTo(u+w*.69,v+h)
      ctx.lineTo(u+w*.13,v+h*.81)
      ctx.fill()
      if (dark || fracture) {
        ctx.strokeStyle=fracture?'#65394caa':'#873d4c7f'
        ctx.lineWidth=fracture?3:1.5
        ctx.beginPath()
        ctx.moveTo(u,v)
        ctx.lineTo(u+w*.77,v+h*.14)
        if (fracture) ctx.lineTo(u+w*.64,v+h)
        ctx.stroke()
      }
    }
  }
  const texture=paint(ctx)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.anisotropy=2
  return texture
}

// Project two tiling Bloodshot fields along an oblique axis. Irregular strata
// continue across neighbouring outcrops, while the same field leaves vertical
// salt streaks on the relay and its rotating reflector.
function exposed(weather, stone=false, side=T.FrontSide) {
  const material = new T.MeshLambertMaterial({ vertexColors:true, side })
  if (!weather) return material
  const ledges = stone && sandstone()
  material.customProgramCacheKey = () => stone ? 'sandstone' : 'seaworn'
  material.onBeforeCompile = shader => {
    shader.uniforms.weather = {value:weather}
    if (stone) shader.uniforms.ledges = {value:ledges}
    shader.vertexShader = 'varying vec3 rockNormal; varying vec3 local;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal = position; rockNormal = normal;')
    const paint = stone ? `
      // Blend projections along opposing rock faces. Bloodshot's field
      // channels warp the strata and pick out sheltered patches of lichen.
      vec3 n = abs(normalize(rockNormal));
      vec4 field = texture2D(weather,vec2(local.x-local.z,local.y)*.061);
      vec2 uv = local.xy * vec2(.062,.107) + field.rg*.077;
      vec2 yz = local.zy * vec2(.062,.107) + field.rg*.077;
      vec3 bands = mix(texture2D(ledges,uv).rgb,texture2D(ledges,yz).rgb,n.x*n.x);
      vec3 base = diffuseColor.rgb;
      float moss=smoothstep(.62,.79,field.g*.74+field.r*.31+n.y*.195-field.b*.089);
      vec3 lichen=mix(vec3(.035,.074,.067),vec3(.123,.28,.064),field.g);
      float wall = smoothstep(-.065,.0,base.r-base.g);
      vec3 mineral = max(vec3(.31), bands*vec3(1.74,3.36,3.67) - vec3(.08,.04,.01))*base;
      diffuseColor.rgb=mix(mix(base,mineral,wall),lichen,moss*.87);
      diffuseColor.rgb*=mix(vec3(.41,.48,.69),vec3(.98,.95,.94),smoothstep(-1.8,5.,local.y));
    ` : `
      vec2 uv = vec2(local.x + local.z*.71, local.y);
      vec4 patina = texture2D(weather, uv * vec2(.24,.061));
      vec4 paint = texture2D(weather, uv * .58);
      float drips = smoothstep(.57,.75,patina.r + .08*paint.g);
      float chip = smoothstep(.79,.9,paint.b + .27*patina.g);
      diffuseColor.rgb *= 1.04 - .18*drips - .16*chip + (.48-paint.r)*.19;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.074,.085,.121),chip*drips*.27);
    `
    shader.fragmentShader = (stone?'uniform sampler2D ledges;':'')+'varying vec3 rockNormal; varying vec3 local; uniform sampler2D weather;\n' +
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
  return ctx.canvas
}

// Painted once into an atlas with gutters. The fronds have a curved surface,
// the other plants use intersecting cutouts. Their normal field follows the
// canopy instead of each cutout's plane, so they keep volume as you orbit.
function nursery() {
  const ctx=canvas(1024)
  let seed=413
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function leaf(x,y,dx,dy,w,c,shine) {
    const len=Math.hypot(dx,dy)
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(Math.atan2(dy,dx))
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.bezierCurveTo(.21*len,w,.58*len,w*.78,len,0)
    ctx.quadraticCurveTo(.54*len,-w*.76,0,0)
    ctx.fillStyle=c
    ctx.fill()
    if (shine) {
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.quadraticCurveTo(.46*len,-w*.09,len,0)
      ctx.quadraticCurveTo(.54*len,-w*.75,0,0)
      ctx.fillStyle=shine
      ctx.fill()
    }
    ctx.restore()
  }
  function bud(x,y,w,c) {
    for (let j=0;j<5;j++) {
      const a=j*1.257
      leaf(x,y,Math.sin(a)*w,Math.cos(a)*w,w*.68,c)
    }
    ctx.fillStyle='#fff1a4'
    ctx.beginPath()
    ctx.arc(x,y,w*.36,0,TAU)
    ctx.fill()
  }
  // Paint crowns from overlapping clusters. Work down the tree so each bough
  // has its own band of sunlit tips over a deep, cool pocket of shade.
  function crown(id) {
    const palette=[
      ['#17544e','#216b4b','#31864f','#609e42','#8fc347','#c6db63'],
      ['#113d51','#155c5a','#18745a','#258e63','#5db567','#abd975'],
      ['#602744','#91344c','#c83649','#ff6647','#ff985d','#ffcc85'],
      ['#8d3956','#bf3868','#e95273','#ff7581','#ff9894','#ffd4a5'],
    ][id-8]
    function dab(x,y,w,h,rad,c) {
      ctx.fillStyle=palette[c]
      ctx.beginPath()
      ctx.ellipse(x,y,w,h,rad,0,TAU)
      ctx.fill()
    }
    for (let i=0;i<24;i++) {
      const a=2.4*i,d=71*Math.sqrt(r())
      dab(128+Math.cos(a)*d,137+Math.sin(a)*d,38,32,a,0)
    }
    const clusters=[]
    for (let i=0;i<27;i++) {
      const a=2.4*i,d=(i<11?63+r()*14:66*r())
      clusters.push([124+Math.cos(a)*d*1.09,133+Math.sin(a)*d,24+19*r()])
    }
    clusters.sort((a,b)=>a[1]-b[1])
    for (const [x,y,size] of clusters) {
      const light=y<108?3:y<153?2:1
      dab(x,y,size,size*.69,.08,light-1)
      for (let j=0;j<43;j++) {
        const a=2.4*j,d=Math.sqrt(r())
        const u=Math.cos(a)*d,v=Math.sin(a)*d
        const value=Math.max(0,Math.min(5,light+Math.floor(.8-.98*v+.64*r()-u*.83)))
        dab(x+u*size,y+v*size*.81,5+r()*8,3+r()*4,u*.63+.21,v>0 && j%4 && value?value-1:value)
      }
    }
  }
  for (let id=0;id<16;id++) {
    ctx.save()
    ctx.translate(256*(id%4),256*Math.floor(id/4))
    ctx.beginPath()
    ctx.rect(4,4,248,248)
    ctx.clip()
    if (id<4) {
      // Low blue-green undergrowth, taller grasses and the occasional helix
      // of buds use the same tapered silhouette so each card melts into turf.
      const drift=id===2?-1:1
      for (let j=0;j<102;j++) {
        const x=16+224*r(), y=254
        const edge=Math.sin((x-15)*PI/226)
        const wave=.63+.15*Math.cos(x*.056+id)+.22*edge
        const h=(56+120*r())*wave*Math.sqrt(edge)*(1-j*.004)
        const lean=(9+21*Math.sin(x*.033)+19*r())*drift
        const w=(3.4+r()*5)*edge
        const g=ctx.createLinearGradient(0,255,0,255-h)
        g.addColorStop(0,'#2c684e')
        g.addColorStop(.49,j<58?'#579548':'#468350')
        g.addColorStop(1,j<48?'#c5dd70':j%3?'#92b74f':'#64ac71')
        ctx.beginPath()
        ctx.moveTo(x-w*.6,y)
        ctx.quadraticCurveTo(x+lean*.14,y-h*.72,x+lean,y-h)
        ctx.quadraticCurveTo(x+lean*.09+w,y-h*.63,x+w*.6,y)
        ctx.fillStyle=g
        ctx.fill()
      }
      if (id%2) for (let j=0;j<7;j++) {
        const x=67+r()*116,y=42+r()*99
        const base=x-19+r()*49
        leaf(base,252,x-base,y-252,4,'#94b049')
        leaf(x,147,j%2?29:-23,-27,13,'#5e9e48','#a6bf51')
        bud(x,y,11+10*r(),id===1?'#ffad41':j%2?'#fff4da':'#ff7954')
      }
    } else if (id===7 || id===12) {
      for (let j=0;j<33;j++) for (const s of [-1,1]) {
        const y=13+j*6.56, spread=(.34+.66*Math.sin(y*.012))*107
        const length=spread*(r()<.22?.43:.79+r()*.21)
        leaf(128,y,s*length,51-y*.15,10+r()*7,
          id===7?'#408349':'#188364',j%5?'#8dc760':'#c6de6e')
      }
      leaf(128,4,0,247,11,'#a3c56d','#ffe69e')
    } else if (id===6) {
      for (let j=0;j<7;j++) {
        const x=26+j*32,n=3+Math.floor(r()*8)
        leaf(x,4,0,n*21,4,'#345f31')
        for (let k=n-1;k>=0;k--) {
          leaf(x,5+k*21,k%2?24:-22,33,24,'#1e7246',k%3?'#78ac42':'#60c36b')
        }
      }
    } else if (id>=8 && id<12) {
      crown(id)
    } else {
      for (let j=0;j<19;j++) {
        const a=(j-9)*.145
        leaf(128,246,Math.sin(a)*(84+r()*43),-Math.cos(a)*(103+r()*127),29+r()*22,
          j%2?'#176456':'#209871',j%3?'#7bc74d':'#bce869')
      }
      if (id===14 || id===15) for (let j=0;j<6;j++) {
        bud(53+r()*150,45+r()*96,17+r()*7,id===14?'#ff7063':'#ffbf38')
      }
    }
    ctx.restore()
  }
  const atlas=paint(ctx)
  atlas.anisotropy=2
  return atlas
}

// The survey craft follows the wind farm outside the playable volume. Its
// path rises above the west and south turbines, then descends over the bay.
// The velocity sets the yaw so the cabin stays tangent through each turn.
export function surveyFlight(t,craft) {
  const a=t*.067-.128
  const high=.5-.5*Math.cos(a)
  const x=54*Math.sin(a), z=-55*Math.cos(a)
  const y=23.3+5.8*high+1.09*Math.sin(.37*t)+.32*Math.cos(.71*t)
  craft.position.set(x,y,z)
  craft.rotation.set(-.09*Math.cos(.37*t),Math.atan2(-z*54*54,x*55*55),.093*Math.sin(.43*t)-.076,'YXZ')
}

function surveyCraft(scene,airship,breeze) {
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.09})
  paint.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=breeze
    shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        // Articulate the flukes around the keel, leaving the cabin rigid.
        float flex=smoothstep(3.9,6.9,-position.z);
        transformed.y+=flex*.58*sin(elapsed*2.86+position.z*.49);
        transformed.x+=flex*.19*cos(elapsed*1.43);
      `)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <fog_fragment>',`
        #ifdef USE_FOG
          float haze=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth*.55);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,haze);
        #endif
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(.18,.13,.095);
      `)
  }
  airship.material=paint
  airship.castShadow=airship.receiveShadow=false
  airship.geometry.computeBoundingSphere()
  airship.geometry.boundingSphere.radius+=.65
  surveyFlight(0,airship)
  scene.add(airship)
}

// Lamps, tapered wind indicators and the pennants along both docks share
// a single draw. Signed distance along the cloth anchors each seam to its
// cable or pole, while the high-frequency folds travel out toward the tips.
function signals(batch,pennants,socks,breeze,storm) {
  batch.flex=Array(batch.position.length/3).fill(-2)
  const color=new T.Color()
  function cloth(x,y,z,flex,tint,brightness) {
    batch.position.push(x,y,z)
    batch.normal.push(0,1,0)
    batch.flex.push(flex)
    color.setHex(tint).multiplyScalar(brightness)
    batch.color.push(color.r,color.g,color.b)
  }
  for(const [{x,y,z},c] of pennants) {
    const first=batch.flex.length
    for(let k=0;k<=3;k++) {
      const t=k/3, width=.52*(1.-t*.91)
      for (const side of [-1,1]) cloth(x+side*width+.27*t,y-.88*t,z+.39*t,-t,c,.81-.18*side)
      const i=first+2*k
      if(k<3) batch.index.push(i,i+1,i+2,i+2,i+1,i+3)
    }
  }
  for(const {x,y,z} of socks) {
    for(let k=0;k<7;k++) {
      const start=batch.flex.length
      for(let j=0;j<8;j++) {
        const a=j*TAU/8, d=Math.cos(a), s=Math.sin(a)
        for(const edge of [0,1]) {
          const t=(k+edge)/7, r=.414-.23*t
          cloth(x+3.46*t-r*d*.32,y-.68*t*t+r*s,z+1.11*t+r*d,t,k%2?chalk:orange,.73+s*.31)
        }
        const i=start+j*2,n=start+(j+1)%8*2
        batch.index.push(i,i+1,n,n,i+1,n+1)
      }
    }
  }
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{breeze,storm})
    shader.vertexShader='attribute float flex; uniform float breeze,storm;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        if(flex< -1.) vColor.rgb*=.63+1.38*smoothstep(.81,.99,sin(breeze*3.9+position.x*.062));
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if(flex>=-1.) {
          float phase=position.x*1.93+position.z*.68-breeze*(4.6+storm*1.7);
          float flap=sin(phase)+.41*sin(phase*1.7);
          float sway=sin(breeze*1.61-position.x*.18);
          float t=abs(flex);
          transformed.x+=t*(.061*flap+(flex<0. ? .21*storm : 0.));
          transformed.z+=t*(.29*sway+.12*flap);
          transformed.y+=t*(.13*flap+.11*sway+.31*storm*t);
        }
      `)
  }
  return material
}

const shoals=[[-29.4,-13,9],[-29,11,6],[29.5,10,11],[29.6,-11,8],
  [-21,-29,11],[-5,-29.3,7.3],[18,-29.3,9],[20,29.2,8],[-15,29.5,10]]

// Distance to the palm islets, in six-metre bands. Bake the falloff once
// instead of testing every crest against all nine patches of rock.
function shoreline() {
  const n=128, pixels=new Uint8Array(n*n).fill(255)
  for(const [x,z] of shoals) {
    const u=(x+40)*n/80, v=(z+40)*n/80
    const left=Math.floor(u)-10, top=Math.floor(v)-10
    for(let j=top;j<=top+20;j++) for(let i=left;i<=left+20;i++) {
      const distance=Math.hypot(i+.5-u,j+.5-v)*80/n
      pixels[j*n+i]=Math.min(pixels[j*n+i],Math.round(distance*255/6))
    }
  }
  const map=new T.DataTexture(pixels,n,n,T.RedFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Put the mesh budget where it matters, in the broken water around the
// station. Heights, displaced normals and compressed crests are sampled
// from Bloodshot's 3-second FFT loop. A second, smaller pass through the
// same volume at a different speed avoids synchronous repeats.
function lagoon(scene,assets,breeze,storm,lighting) {
  const {stationMatrix,stationDepth,evening}=lighting
  const positions=[], indices=[]
  const shelf=[24.94,25.42,26.32,27.7,29.4,32.5,36.1,41,56,84]
  const step=16
  for(let side=0;side<4;side++) {
    const a=side*PI*.5, x=Math.cos(a), z=Math.sin(a)
    for(let j=0;j<=step;j++) {
      const u=2*j/step-1
      for(let k=0;k<shelf.length;k++) {
        const r=shelf[k]
        const i=positions.length/3,n=i+shelf.length
        positions.push((x-z*u)*r,-.55,(z+x*u)*r)
        if(j<step && k+1<shelf.length)indices.push(i,n,i+1,i+1,n,n+1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    uniforms:{
      tide:{value:assets.tide},sun:{value:assets.sun},sky:{value:assets.sky},
      clock:breeze,storm,stationDepth,stationMatrix,evening,coast:{value:shoreline()}
    },
    vertexShader:`
      uniform highp sampler3D tide;
      uniform float clock,storm;
      varying vec3 world;
      void main() {
        vec4 w=texture(tide,vec3(position.xz/28.,clock/3.));
        float h=(w.b-.5)*(.90+.38*storm);
        world=position+vec3(0.,h,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader:visibility+`
      uniform highp sampler3D tide;
      uniform sampler2D sky,coast;
      uniform vec3 sun;
      uniform float clock,storm,evening;
      varying vec3 world;
      void main(){
        vec4 w=texture(tide,vec3(world.xz/28.,clock/3.));
        vec4 crossSea=texture(tide,vec3(world.zx/9.3,clock*.461));
        vec2 slopes=(w.rg-.5)+.52*(crossSea.gr-.5);
        vec3 n=normalize(vec3(slopes.x,.84-.21*storm,slopes.y));
        vec3 eye=normalize(cameraPosition-world);
        vec3 ray=reflect(-eye,n);
        vec2 uv=vec2(.5-atan(ray.x,ray.z)*.15915494,acos(clamp(ray.y,0.,1.))*.31830989);
        vec4 cloud=textureLod(sky,uv,2.8);
        vec3 reflection=mix(vec3(.14,.44,.79),vec3(.95,.87,.77),cloud.a);
        float skyWeight=smoothstep(-.16,.24,ray.y);
        reflection=mix(vec3(.023,.17,.22),reflection,skyWeight);
        float lit=visibleSun(world);
        float glint=smoothstep(.971,.998,dot(ray,sun))*lit;
        float fresnel=pow(clamp(1.-dot(n,eye),0.,1.),4.);
        float edge=max(abs(world.x),abs(world.z));
        float shelf=texture2D(coast,world.xz/80.+.5).r*6.;
        float bank=min(edge-25.,shelf-1.83);
        vec3 water=mix(vec3(.034,.61,.54),vec3(.003,.19,.34),smoothstep(25.,37.,edge));
        water*=.73+.27*smoothstep(-.13,1.75,bank);
        vec3 rgb=mix(water*(.84+.31*w.b),reflection,.13+.58*fresnel);
        rgb+=glint*vec3(1.,.89,.66);
        float wave=bank-.85*(w.b-.43)-.71*(crossSea.b-.42);
        float wash=.83*(1.-smoothstep(.06,.63,abs(wave-.09)));
        wash+=.39*(1.-smoothstep(.0,.145,abs(wave-.84)));
        wash*=.46+.69*crossSea.g;
        float foam=smoothstep(.22,.84,.77*w.a+.24*crossSea.a+wash);
        rgb=mix(rgb,vec3(.74,1.,.93),.82*foam);
        rgb*=mix(vec3(.51,.61,.78),vec3(1.),lit);
        rgb*=mix(vec3(1.),vec3(.78,.51,.72),evening);
        rgb*=mix(vec3(1.),vec3(.19,.27,.61),storm);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  })
  const water=new T.Mesh(geometry,material)
  water.renderOrder=90
  water.name='lagoon'
  cullRing(water,.86)
  scene.add(water)
}

// Garden's packed arrays are shared with the texture uploader and the
// four plant joints. The Blood instance allocates its own fixed-size
// scratch space once. No per-frame views, copies or mesh rebuilds.
export function createGarden(module) {
  const {exports:e}=new WebAssembly.Instance(module)
  e.__wasm_call_ctors?.()
  const size=64, cells=size*size, capacity=33
  const steps=capacity*4, plants=4*3
  const field=steps+3*plants+4+3*cells
  const words=field+cells*2+1 // contacts, active indices and count
  const base=e.blood_alloc(4*words,16)
  if(!base) throw Error('Unable to allocate station garden')
  const data=new Float32Array(e.memory.buffer,base,field)
  const roots=data.subarray(steps,steps+plants)
  const angles=data.subarray(steps+plants,steps+2*plants)
  const rgba=new Uint8Array(e.memory.buffer,base+field*4,cells*4)
  const map=new T.DataTexture(rgba,size,size)
  map.minFilter=map.magFilter=T.LinearFilter
  new Uint32Array(e.memory.buffer,base,words).fill(0).fill(0xff008080,field,field+cells)
  map.needsUpdate=true
  function step(dt,time,storm,pose,enemies) {
    if (dt<=0) return
    let n=0
    if(pose) {
      data[0]=pose.x
      data[1]=pose.y
      data[2]=pose.z
      data[3]=.76+.34*(pose.sprint||0)+.37*(pose.slide||0)+.23*(pose.dash||0)
      n++
    }
    for(const enemy of enemies) {
      if (!enemy.active || n===capacity) continue
      const k=n++*4
      data[k]=enemy.x
      data[k+1]=0
      data[k+2]=enemy.z
      data[k+3]=enemy.kind===2 ? 1.18 : .82
    }
    if(e.growth(base,n,dt,time,storm,pose?.slam||0)) map.needsUpdate=true
  }
  return {roots,angles,map,step}
}

// Keep the vegetation and tide alive across a world change. Each alternate
// deck uses the original collision footprints and the same traversal shader.
function periodDeck(theme, kit, growth, weather, contact) {
  const group=new T.Group()
  const identity=new T.Quaternion()
  const material=traversal(exposed(weather),contact)
  const fixtures=new Batch()
  for(const [x,z,w,d,h] of cover) {
    const building=h>3
    const source=building?kit.fort:kit.chest
    const side=building?10:3
    fixtures.add(source.geometry,0xffffff,vec(x,0,z),vec(w/side,h/(building?5.5:1.35),d/side),identity)
  }
  cullDeck(fixtures.finish(group,material),5)
  const rim=new Batch()
  const tint=theme.era===1?0xa69585:theme.era===2?0x777860:0x46385a
  const trim=theme.era===1?0x57483c:theme.era===2?0xb7a783:0xc98d57
  const cube=new T.BoxGeometry()
  rim.add(cube,tint,vec(0,-.55,0),vec(50,1,50),identity)
  for(let i=0;i<4;i++) {
    rim.frame.makeRotationY(i*PI/2)
    rim.add(cube,tint,vec(0,.10,-24.82),vec(50,.23,.36),identity)
    for(let j=-24;j<=24;j+=3) {
      rim.add(cube,trim,vec(j,.37,-24.82),vec(.27,.66,.38),identity)
      rim.add(cube,tint,vec(j,.72,-24.82),vec(.35,.12,.45),identity)
    }
  }
  cullDeck(rim.finish(group,material),7)

  const skyline=new Batch()
  const medieval=theme.era===1, field=theme.era===2
  const islands=new Batch()
  for(const [x,z,h] of shoals) {
    if(field) {
      islands.add(kit.shore.geometry,0xffffff,vec(x*1.17,0,z*1.17),vec(1,1,1),identity)
    } else {
      const phase=new T.Quaternion().setFromAxisAngle(up,2.17*h)
      islands.add(kit.shore.geometry,0xffffff,vec(x,-.14,z),vec(1,h/9,1),phase)
    }
  }
  cullDeck(islands.finish(group,material),7)
  for(const [x,z,s,stretch] of [[-14,-38,1,.97],[15,-35,.77,.81],[-35,7,.87,.78],
    [-24,33,.84,.83],[12,38,1,1.13],[39,15,.78,.9],[41,-18,.71,.65]]) {
    const f=field?1.23:1
    const rotation=new T.Quaternion().setFromAxisAngle(up,Math.atan2(-x,-z))
    skyline.add(kit.tower.geometry,0xffffff,vec(x,0,z),vec(s*f,stretch,s*f),rotation)
  }
  const harborX=1.35
  skyline.add(kit.quay.geometry,0xffffff,vec(harborX,0,-46),vec(1,1,1),identity)
  cullRing(skyline.finish(group,material,false),.15)
  const gear=kit.mechanism
  gear.castShadow=gear.receiveShadow=false
  gear.material=gear.material.clone()
  rigidMotion(gear)
  group.add(gear)
  let propeller
  if(field) {
    const blades=new Batch()
    for(let i=0;i<3;i++) {
      blades.frame.makeRotationZ(i*TAU/3)
      blades.add(cube,graphite,vec(0,.75,0),vec(.177,1.46,.076),identity)
      blades.add(cube,yellow,vec(0,1.55,0),vec(.16,.14,.077),identity)
    }
    propeller=blades.finish(gear,kit.tower.material.clone(),false)
    propeller.matrixAutoUpdate=true
    propeller.position.z=-4
    rigidMotion(propeller)
  }
  function animate(t) {
    if(medieval) {
      gear.position.set(harborX,10.4,-41.16)
      gear.rotation.z=.74-.51*t
    } else if(field) {
      // Offset the orbit over the bay so the patrol crosses the runway
      // at an angle. Follow its tangent and bank toward the turning centre.
      const a=t*.35+.77
      gear.position.set(54*Math.sin(a)-41,16.4+1.28*Math.sin(2*a),-54*Math.cos(a))
      gear.rotation.set(.0474*Math.cos(2*a),-a-PI*.5,-.593,'YXZ')
      propeller.rotation.z=t*29
    } else {
      gear.position.set(harborX,11.87+.45*Math.sin(.94*t),-46)
      gear.rotation.set(.096*Math.sin(t),t*.59,.087,'YXZ')
    }
  }
  animate(0)
  // The same ground painting supplies the tactical map. Use one sheet
  // per active deck, with grain and stains from the shared Blood field.
  const ctx=canvas(1536)
  ctx.translate(768,768)
  ctx.scale(1536/50,1536/50)
  const rock=medieval?['#a59184','#ac9486','#918275','#9d8e88']:
    field?['#8e8c72','#988f74','#928b76','#9b927d']:['#4a4660','#504d66','#594f65','#474559']
  const accent=medieval?'#e4bc66':field?'#f4ebbf':'#6deeda'
  const ink=medieval?'#574640':field?'#635c45':'#272440'
  const step=medieval?.82:field?3.5:2
  ctx.fillStyle=ink
  ctx.fillRect(-25,-25,50,50)
  let seed=211
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i*step<51;i++) {
    for(let j=-1;j*step<50;j++){
      const x=-25+(j+(medieval?i%2*.5:0))*step,z=i*step-25
      ctx.fillStyle=rock[Math.floor(4*random())]
      ctx.fillRect(x+.013,z+.013,step-.026,step-.026)
      ctx.fillStyle='#ffffff30'
      ctx.fillRect(x+.021,z+.025,step-.043,.019)
    }
  }
  ctx.drawImage(growth.soil,-25,-25,50,50)
  for(const s of [-1,1]){
    ctx.fillStyle=ink
    ctx.fillRect(s*4.2-.14,-25,.28,50)
    ctx.fillStyle=accent
    ctx.fillRect(s*4.2-.039,-25,.078,50)
    for(let j=-24;j<=24;j+=2) {
      ctx.fillRect(s*3.91-.034,j,.068,field?1.46:.26)
      if(!field) ctx.fillRect(s*4.2-.135,j,.27,.09)
    }
  }
  for(const [x,z,w,d] of cover) {
    ctx.fillStyle='#21132f47'
    ctx.fillRect(x-w/2-.22,z-d/2-.22,w+.44,d+.44)
  }
  ctx.fillStyle=field?'#4d544d':medieval?'#74263b':'#322542'
  ctx.beginPath()
  ctx.arc(0,0,3.69,0,TAU)
  ctx.fill()
  ctx.strokeStyle=accent
  for(const r of [3.12,3.52,3.61]){
    ctx.beginPath()
    ctx.arc(0,0,r,0,TAU)
    ctx.lineWidth=r===3.52?.09:.042
    ctx.stroke()
  }
  ctx.save()
  ctx.fillStyle=accent
  for(let i=0;i<36;i++){
    ctx.rotate(TAU/36)
    ctx.fillRect(-.046,3.15,.092,i%3?.11:.29)
  }
  ctx.scale(.23,.23)
  ctx.translate(-12,-12)
  ctx.fill(new Path2D(theme.emblem))
  ctx.restore()
  for(let i=0;i<5300;i++) {
    ctx.fillStyle=i%3?'#462f350e':'#ffdfa616'
    ctx.fillRect(random()*50-25,random()*50-25,.03+random()*.43,.024+random()*.09)
  }
  patina(ctx,weather)
  return {group,animate,map:paint(ctx)}
}

export function createArena(scene,assets,lighting,module,enemies=[]) {
  const station=new T.Group()
  station.name='afterglow'
  scene.add(station)
  let seed=1701
  const rand = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
  const windows=glazing(rand)
  const stone=exposed(assets.weather,true)
  const relay=exposed(assets.weather)
  const patinate=relay.onBeforeCompile
  const solid = new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.07})
  const breeze = {value:0}, storm={value:0}
  const contact={value:new T.Vector4()}
  const garden=createGarden(module)
  solid.onBeforeCompile=shader=>{
    patinate(shader)
    shader.uniforms.breeze=breeze
    shader.uniforms.roots={value:garden.roots}
    shader.uniforms.angles={value:garden.angles}
    shader.vertexShader=`
      attribute vec2 joint;
      uniform float breeze;
      uniform vec3 roots[4], angles[4];
    `+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        mat3 turn;
        vec3 pivot;
        float squash=1.;
        if(joint.y>0.) {
          float angle=breeze*(2.25+.24*cos(joint.x))*sign(joint.x);
          vec2 v=vec2(cos(angle),sin(angle));
          turn=mat3(v,0.,-v.y,v.x,0.,0.,0.,1.);
          pivot=vec3(joint,0.);
          objectNormal=turn*objectNormal;
        } else if (joint.y<0.) {
          // Rotate the bloom away from the contact point, leaving the
          // foot of each stem planted and compressing under a boot.
          int k=int(-joint.y)-1;
          pivot=roots[k];
          vec3 lean=angles[k];
          float mag=length(lean.xz);
          float arc=min(1.2,mag)*smoothstep(.0,.46,position.y-pivot.y);
          vec3 dir=vec3(lean.x,0.,lean.z)/max(.0001,mag);
          vec3 y=vec3(0.,1.,0.);
          turn=mat3(1.)+(cos(arc)-1.)*(outerProduct(dir,dir)+outerProduct(y,y))
            +sin(arc)*(outerProduct(dir,y)-outerProduct(y,dir));
          squash=1.-clamp(.62*lean.y,0.,.67);
          objectNormal=turn*(objectNormal/vec3(1.,squash,1.));
        }
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if(joint.y!=0.) transformed=pivot+turn*((transformed-pivot)*vec3(1.,squash,1.));
      `)
  }
  traversal(solid,contact)
  const matte = new T.MeshLambertMaterial({vertexColors:true})
  const pennants=[], socks=[]
  const plants = { map:nursery(),side:T.DoubleSide,alphaTest:.37 }
  const foliage = new T.MeshLambertMaterial({...plants,vertexColors:true})
  // Wind displaces tips only. The static light map captures the resting pose.
  const foot={value:new T.Vector4(0,-100,0,0)}
  const shock={value:new T.Vector4(0,-100,0,0)}
  let impact=0
  foliage.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{breeze,foot,shock,storm,trail:{value:garden.map}})
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.36,.33,.17);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
    shader.vertexShader = 'uniform sampler2D trail; uniform float breeze,storm; uniform vec4 foot,shock; attribute float flex;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float phase = dot(position.xz, vec2(.63,.29)) - breeze * 1.82;
        float gust = sin(phase) + .36 * sin(phase * 1.83 + position.y * .57);
        transformed += flex * (gust+.36*storm*sin(phase*2.5-breeze*1.7)) * vec3(.82,.18,.36);
        // Keep the roots pinned. Fold low stems in the runner's wake,
        // then propagate an expanding depression from the impact point.
        if (position.y<4. && flex>0.) {
          vec3 leg=position-foot.xyz;
          vec3 wave=position-shock.xyz;
          float radius=length(wave.xz);
          float wake=(1.-smoothstep(.18,1.26,dot(leg,leg)))*foot.w;
          float ring=(1.-smoothstep(.0,1.11,abs(radius-(1.-shock.w)*6.6)+.55*abs(wave.y)))*shock.w;
          vec2 force=leg.xz*(wake*4.7);
          float fold=2.2*wake;
          if(position.y<1.) {
            vec3 pressure=textureLod(trail,position.xz*.02+.5,0.).rgb;
            force=(pressure.rg-.502)*6.3;
            fold=pressure.b*3.3;
            vColor.rgb*=1.-.28*pressure.b;
          }
          transformed.xz+=flex*(force+wave.xz*(ring*3.5/(.4+radius)));
          transformed.y-=flex*min(3.7,fold+3.4*ring);
        }
      `)
  }
  const unit = new T.BoxGeometry()
  // Thin flush details have no exposed back or side faces. Keep the depth
  // on rails, posts and anything which changes a silhouette.
  const facePlate=new T.PlaneGeometry()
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
  function finishLeaves(shadows=false,parent=scene) {
    const mesh = leaves.finish(parent,foliage,shadows)
    leaves = new Batch()
    return mesh
  }
  const rotation = (x,y,z) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
  function plate(x,y,z,w,h,c,rot=identity) {
    batch.add(facePlate,c,vec(x,y,z),vec(w,h,1),rot)
  }
  function box(x,y,z,w,h,d,c,bevel=0,rot=identity) {
    if (!bevel) return batch.add(unit,c,vec(x,y,z),vec(w,h,d),rot)
    const key = [w,h,d,bevel].join('/')
    if (!rounded.has(key)) rounded.set(key,enamelBox(w,h,d,bevel))
    batch.add(rounded.get(key),c,vec(x,y,z),vec(1,1,1),rot)
  }
  function rock(x,y,z,w,h,d,c) {
    batch.add(boulder,c,vec(x,y,z),vec(w,h,d),rotation(rand()*.35,rand()*TAU,rand()*.25))
  }
  function rod(a,b,r,c,n=7,taper=1,group=batch,open=n<=7) {
    const key = n + '/' + taper + '/' + open
    if (!tubes.has(key)) tubes.set(key,new T.CylinderGeometry(taper,1,1,n,1,open))
    const v = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(up,v.clone().normalize())
    group.add(tubes.get(key),c,a.clone().lerp(b,.5),vec(r,v.length(),r),q)
  }
  function finish(material=matte, shadows=true, parent=scene) {
    const mesh = batch.finish(parent,material,shadows)
    batch = new Batch()
    return mesh
  }
  seed=9204
  const growth=meadow(assets.weather)
  const floorMap = courtyard(rand,growth)
  const floor = new T.Mesh(new T.PlaneGeometry(50,50),
    new T.MeshStandardMaterial({map:floorMap,roughness:.84}))
  // The same contact field depresses wet turf and distorts puddle
  // reflections briefly after a footfall. Tiled floor UVs run north.
  floor.material.onBeforeCompile=shader=>{
    shader.uniforms.trail={value:garden.map}
    shader.fragmentShader='uniform sampler2D trail;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 footprint=texture2D(trail,vec2(vMapUv.x,1.-vMapUv.y)).rgb;
        float dew=1.-smoothstep(.25,.56,roughnessFactor);
        float turf=smoothstep(.015,.11,diffuseColor.g-diffuseColor.r);
        vec2 flow=(footprint.rg-.502)*(.22*dew+.061*turf);
        normal=normalize(normal+mat3(viewMatrix)*vec3(flow.x,0.,flow.y));
        diffuseColor.rgb*=1.-footprint.b*(turf*.21+dew*.057);
      `)
  }
  const turf = floorMap.image.getContext('2d')
  // The low leaves are painted into the same courtyard texture. They continue
  // past the ribbons, which keeps the grass rooted even at a grazing angle.
  const imprint = canvas(96)
  const umbra = imprint.createRadialGradient(48,48,1,48,48,48)
  umbra.addColorStop(0,'#376d3dee')
  umbra.addColorStop(.49,'#558346ac')
  umbra.addColorStop(1,'#6d7d3a00')
  imprint.fillStyle=umbra
  imprint.fillRect(0,0,96,96)
  for (let i=0;i<216;i++) {
    const theta=i*2.4,r=Math.sqrt(i)*3
    const x=48+Math.cos(theta)*r,y=48+Math.sin(theta)*r
    imprint.fillStyle=['#336436ac','#738d39bf','#8db74e93','#236e4a7d'][i%4]
    imprint.beginPath()
    imprint.ellipse(x,y,2+rand()*4,1+rand(),theta*.8,0,TAU)
    imprint.fill()
  }
  floor.name = 'courtyard'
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
  cullDeck(finish(matte,true,station),7)

  function rooted(x,y,z,w,h,a,id,lean=0) {
    const dx=Math.cos(a), dz=Math.sin(a)
    const i=leaves.position.length/3
    const hanging=id===6, canopy=id>=8 && id<12
    const segments=canopy && w>3 && Math.hypot(x,z)<63 ? 2 : 1
    for (let j=0;j<=segments;j++) {
      const s=2*j/segments-1
      for (let t=0;t<=1;t++) {
        const l=hanging?1-t:t
        const bend=lean*l+(segments===2 && !s?w*.18:0)
        leaves.position.push(x+s*dx*w*.5-bend*dz,y+h*t,z+s*dz*w*.5+bend*dx)
        leaves.normal.push(s*dx*.43,.9,s*dz*.43)
        leaves.flex.push(l*h*.104)
        const k = hanging ? .54-l*.1 : canopy ? .33+.49*t : .28+.42*t
        leaves.color.push(k,k*.94,k*1.18)
        leaves.uv.push(((id%4)+.5+.48*s)/4,1-((id>>2)+.02+.96*(1-t))/4)
      }
      if (j<segments) {
        const v=i+j*2
        leaves.index.push(v,v+2,v+1,v+1,v+2,v+3)
      }
    }
  }
  // One continuous bowed ribbon for each rachis. Leaflets split and sway
  // along its length without having to build a separate joint per leaflet.
  function palm(x,y,z,h) {
    const a=rand()*TAU
    const steps=Math.hypot(x,z)>35?3:5
    let p=vec(x,y,z)
    for (let i=1;i<=7;i++) {
      const t=i/7, lean=(t-.34*t*t)*h*.39
      const next=vec(x+Math.sin(a)*lean,y+h*t,z+Math.cos(a)*lean)
      rod(p,next,h*(.057-.03*t),i%2?0x87433a:0xaf774e,5,.82)
      p=next
    }
    rock(p.x,p.y,p.z,.46,.54,.46,0x4c7544)
    for (let i=0;i<12;i++) {
      const angle=i*2.4+a, r=h*(.35+rand()*.14), dx=Math.cos(angle), dz=Math.sin(angle)
      const start=leaves.position.length/3,id=i%3===0?12:7
      const rise=(i/12-.54)*h*.62
      for (let j=0;j<=steps;j++) {
        const t=j/steps, w=r*(.27+.037*Math.sin(i))
        for (const s of [-1,1]) {
          leaves.position.push(p.x+r*t*dx-dz*w*s,p.y+rise*t+1.31*r*t*(1-t),p.z+r*t*dz+dx*w*s)
          const normal=vec(-(rise/r+1.31*(1-2*t))*dx-s*dz*.4,1,-(rise/r+1.31*(1-2*t))*dz+s*dx*.4).normalize()
          leaves.normal.push(normal.x,normal.y,normal.z)
          const k=.18+t*.42
          leaves.color.push(k,k,k)
          leaves.uv.push(((id%4)+(s>0?.98:.02))/4,1-((id>>2)+.02+t*.96)/4)
          leaves.flex.push(t*t*h*.037)
        }
        const v=start+2*j
        if (j<steps) leaves.index.push(v,v+1,v+2,v+1,v+3,v+2)
      }
    }
  }
  function shrub(x,y,z,r,id=4) {
    for (let j=0;j<3;j++) rooted(x,y,z,r*2.1,r*1.37,j*1.049+x,id,r*.32)
  }
  // Scatter ribbons along a jittered grid, keeping the height and coverage
  // continuous across cell boundaries. A bend in the centre prevents a whole
  // swath disappearing when the camera lines up with a single blade.
  function drift(x,z,density) {
    const angle=rand()*PI, dx=Math.cos(angle), dz=Math.sin(angle)
    const height=(.22+density*.41)*(.83+.43*rand())
    const width=(.76+rand()*.49)*(.79+density*.47)
    const flowers=Math.sin(x*1.24-z*.99)+Math.sin(z*.86+x*.47)
    const type=flowers>.78 && rand()<.52 ? (x*z>0?1:3) : (rand()>.5?0:2)
    const tint=.74+.16*rand()+.11*flowers
    const arc=width*(.13+.19*rand())
    const start=leaves.position.length/3
    turf.drawImage(imprint.canvas,x-width*.77,z-width*.74,width*1.54,width*1.48)
    for (let j=0;j<3;j++) {
      const u=(j-1)*.5, b=(j===1?.51:-.49)*arc
      for (let v=0;v<=1;v++) {
        leaves.position.push(x+dx*u*width+dz*b+v*.067,v*height-.016,z+dz*u*width-dx*b)
        leaves.normal.push(dx*u*.24,.98,dz*u*.24)
        leaves.flex.push(v*height*.19)
        const k=(.72+v*.59)*tint
        leaves.color.push(k*.84,k,k*1.29)
        leaves.uv.push((type+.5+u*.96)*.25,.755+v*.24)
      }
      if (j<2) {
        const i=start+j*2
        leaves.index.push(i,i+2,i+1,i+1,i+2,i+3)
      }
    }
  }
  let specimen=0
  function seedBed(x,h,z,w,d) {
    box(x,h,z,w-.56,.06,d-.58,0x554533)
    // Keep a separate scatter sequence so garden dressing never
    // moves the surveyed plants or changes the rest of the island.
    const saved=seed
    for(let k=0;k<64;k++) {
      const px=x+(rand()-.5)*(w-.82), pz=z+(rand()-.5)*(d-.84)
      const a=rand()*TAU, r=.029+rand()*.079
      const tint=[0x96664a,0x654c40,0x362e31,0x77843b,0xa9824a][k%5]
      plate(px,h+.033+.009*rand(),pz,r*1.6,r*.66,tint,rotation(-PI/2,0,a))
    }
    for(const side of [-1,1]) {
      const rail=x+side*(w*.5-.33)
      box(rail,h+.036,z,.063,.049,d-.62,graphite)
      for(let i=0;i<4;i++) {
        const at=z+(d-.98)*(i/3-.5)
        box(rail,h+.058,at,.092,.055,.088,yellow)
        shrub(rail-side*(.31+rand()*.21),h+.027,at,.12+rand()*.12,i%2 ? 4 : 5)
      }
    }
    seed=saved
  }
  function flower(x,y,z,size) {
    if (assets.flower) {
      const first=batch.position.length/3
      garden.roots.set([x,y,z],3*specimen)
      specimen++
      batch.add(assets.flower.geometry,0xffffff,vec(x,y,z),vec(size,size,size),rotation(0,rand()*TAU,0))
      for(let j=first;j<batch.position.length/3;j++) batch.joints.push([j,0,-specimen])
    }
  }
  function vent(x,y,z) {
    if (!assets.vent) return
    const geo=assets.vent.geometry
    const {position}=geo.attributes
    const origin=vec(x,y,z), first=batch.position.length/3
    batch.add(geo,0xffffff,origin,vec(1,1,1),identity)
    // fan() in props.blood has a stationary outer annulus, a backing
    // disc at 66 mm and nine pitched vanes inside its 41 cm aperture.
    const centre=origin.applyMatrix4(batch.frame)
    for(let i=0;i<position.count;i++) {
      const r=Math.hypot(position.getX(i),position.getY(i))
      if (r<.41 && (r<.15 || position.getZ(i)>.07)) batch.joints.push([first+i,centre.x,centre.y])
    }
  }
  const markings=new Batch(), glazingBatch=new Batch()
  function panel(id,x,y,z,w,h) {
    const target=id<0?glazingBatch:markings
    const index=target.position.length/3
    const normal=vec(0,0,1).transformDirection(batch.frame)
    for (let k=0;k<4;k++) {
      const u=k%2,v=k>>1
      const p=vec(x+(u-.5)*w,y+(v-.5)*h,z).applyMatrix4(batch.frame)
      target.position.push(p.x,p.y,p.z)
      target.normal.push(normal.x,normal.y,normal.z)
      target.color.push(1,1,1)
      if (id<0) target.uv.push(u,(2.03+.94*v)/3)
      else target.uv.push(((id%2)+.009+.982*u)/2,1-((id>>1)+.01+.98*(1-v))/6)
    }
    target.index.push(index,index+1,index+2,index+2,index+1,index+3)
  }
  // Modular, sealed field laboratories. Work in wall-local space so window
  // mullions, sign panels and inset loading bay detail wrap all four sides.
  // The tile pass handles visibility within each construction batch.
  // Keep the two labs independent and submit the crates together.
  for (const [i,[x,z,w,d,h]] of cover.entries()) {
    if (i<2) {
      const paint = i===0 ? orange : teal
      box(x,h*.5,z,w-.7,h,d-.7,chalk,.36)
      box(x,.46,z,w,.92,d,petrol,.16)
      box(x,h-.34,z,w+.12,.58,d+.12,paint,.18)
      box(x,h-.05,z,w-.32,.17,d-.32,graphite)
      box(x,h+.06,z,w-.2,.19,d-.2,chalk,.07)
      box(x,h-.59,z,w+.15,.07,d+.15,petrol)
      box(x,h-.2,z,w+.14,.07,d+.14,yellow)
      for (let face=0;face<4;face++) {
        const angle=face*PI/2
        const width=(face%2?d:w)-.6, depth=(face%2?w:d)-.6
        batch.frame.makeRotationY(angle).setPosition(
          x+Math.sin(angle)*depth/2,0,z+Math.cos(angle)*depth/2)
        box(0,2.85,0,width-.72,3.94,.1,steel)
        for (const side of [-1,1]) {
          box(side*(width*.5-.53),2.73,.07,.57,4.55,.3,paint,.095)
          box(side*(width*.5-.53),1.1,.24,.58,.21,.06,yellow)
          plate(side*(width*.5-.53),2.16,.25,.22,1.1,graphite)
          plate(side*(width*.5-.53),2.31,.28,.092,.68,ice)
          rod(vec(side*(width*.5-.05),1,.16),vec(side*(width*.5-.05),4.68,.16),.12,steel,6)
          for (const y of [1.22,3.77,4.51]) box(side*(width*.5-.05),y,.15,.28,.14,.32,yellow)
        }
        if (face%2) {
          const count=6, span=(width-1.9)/count
          panel(-1,0,3.22,.14,width-1.75,2.32)
          for (let j=0;j<count;j++) {
            const a=(j-2.5)*span
            box(a-span*.5,3.25,.19,.12,2.42,.16,petrol)
            plate(a,4.14,.17,span,.073,petrol)
            plate(a,2.51,.17,span,.065,petrol)
            box(a,1.43,.16,span-.08,.81,.2,chalk)
            if (j%3===0) panel(6,a,1.43,.272,span-.29,.52)
            else if (j===1) panel(7,a,1.43,.272,span-.32,.49)
            else for (const side of [-1,1]) plate(a+side*.49,1.48,.271,.065,.31,steel)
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
          box(0,1.3,.31,.43,.57,.13,graphite,.054)
          panel(10,0,1.3,.384,.33,.45)
          for (const s of [-1,1]) {
            for (let k=0;k<4;k++) {
              plate(s*(.62+.33*k),1.07,.29,.15,.29,yellow,rotation(0,0,-.49*s))
            }
            plate(s*.94,2.55,.408,1.37,.047,ice)
          }
          for (const side of [-1,1]) {
            box(side*.97,1.61,.23,1.88,3.22,.1,steel)
            box(side*.97,2.35,.31,1.58,.7,.1,petrol,.05)
            panel(side>0?9:8,side*.97,2.37,.38,1.42,.48)
            plate(side*.97,.48,.307,1.86,.21,yellow)
            box(side*.24,1.35,.32,.16,.47,.1,graphite)
            box(side*1.68,1.5,.29,.12,.59,.05,petrol)
            plate(side*1.68,1.55,.319,.07,.3,ice)
            plate(side*.97,.76,.293,1.79,.064,petrol)
            plate(side*1.2,2.99,.289,1.13,.092,petrol)
            panel(11,side*1.13,1.64,.302,.42,.19)
            vent(side*2.67,2.79,.08)
            panel(6,side*2.67,1.57,.15,.93,.68)
          }
          panel(i,0,4.11,.277,3.81,1.04)
          box(0,3.48,.27,4.38,.16,.31,ice)
        }
      }
      batch.frame.identity()
      for (let j=0;j<3;j++) {
        box(x-2,5.94,z-2+j*1.8,2.64,.87,1.64,steel,.12)
        box(x-2,6.37,z-2+j*1.8,2.61,.12,1.65,chalk)
      }
      for (const side of [-1,1]) {
        const p=vec(x+(i===0 ? .35 : -.35)*w,5.5,z+side*d*.34)
        rod(p,p.clone().add(vec(0,2.8,0)),.065,petrol)
        rod(p.clone().add(vec(0,2.75,0)),p.clone().add(vec(0,3.06,0)),.105,orange,8,1,lights)
        if(side===i*2-1) {
          const eye=p.clone().add(vec(0,2.14,0))
          const mouth=eye.clone().add(vec(.52,0,.16))
          for(const sign of [-1,1]) rod(eye,mouth.clone().add(vec(0,.41*sign,0)),.026,petrol,4)
          socks.push(mouth)
        }
      }
      for (let j=0;j<6;j++) shrub(x+1.7,5.47,z+rand()*5-2.5,.9)
      // Escaped specimens spill from the rain gutters over the glass.
      for (const side of [-1,1]) for (let j=0;j<4;j++) {
        const sx=x+side*(w*.5+.16), sz=z+d*(i===0?-.31:.31)+.57*(j-1)
        const len=1.42+.61*Math.sin(j*2)
        rooted(sx,5.57-len,sz,1.27,len,PI/2,6,-side*.23)
        rooted(sx,5.11,sz,1.86,1.23,PI/2,j%2?11:9,side*.28)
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
      for (let side=0;side<4;side++) {
        const width=side%2?d:w, depth=side%2?w:d
        const angle=side*PI/2
        batch.frame.makeRotationY(angle).setPosition(
          x+Math.sin(angle)*depth/2,0,z+Math.cos(angle)*depth/2)
        plate(0,h*.5,-.016,width-.94,h-.78,cargo?steel:petrol)
        if (cargo) {
          for (let j=-2;j<=2;j++) box(j*(width-.95)*.2,h*.5,.02,.12,h-.78,.12,petrol)
          box(0,h*.5,.07,width-.85,.18,.09,yellow)
          panel(4+i%2,0,h*.5,.121,Math.min(width-1,.7+h*.42),h*.25)
          if(h>2) {
            panel(11,-width*.5+.95,.72,.097,.54,.25)
            for(const s of [-1,1]) {
              box(s*(width*.5-.74),2.07,.091,.49,.21,.094,graphite)
              plate(s*(width*.5-.74),2.1,.141,.34,.061,yellow)
            }
          }
        } else {
          panel(2+i%2,0,.68,.024,1.07,.49)
          for (const dir of [-1,1]) {
            plate(dir*(width*.5-.79),.69,.017,.31,.058,ice)
            box(dir*(width*.5-.28),.64,.05,.18,.26,.1,graphite)
            plate(dir*(width*.5-.28),.64,.111,.13,.072,yellow)
            plate(dir*(width*.5-.26),.94,.017,.142,.045,ice)
          }
        }
      }
      batch.frame.identity()
      if (!cargo) {
        seedBed(x,h,z,w,d)
        for (let j=0;j<9;j++) shrub(x+(rand()-.5)*(w-.68),h,z+(rand()-.5)*(d-.54),.21+rand()*.31)
        flower(x,h,z+rand()-.5,.94)
        for (const side of [-1,1]) shrub(x+side*.77,h,z+rand()-.5,.54,side===1?14:15)
      } else {
        // Flush split lids and recessed grab rails preserve the top
        // surface used by vaults, standing and collision queries.
        batch.frame.makeRotationX(-PI/2).setPosition(x,h,z)
        plate(0,0,.005,w-.48,d-.46,graphite)
        for(const side of [-1,1]) {
          const a=side*(w-.51)*.25
          plate(a,0,.011,w*.5-.32,d-.61,steel)
          for (const ridge of [-1,1]) plate(a+ridge*.17,0,.014,.047,d-.99,petrol)
          plate(side*(w*.5-.49),0,.019,.21,d-.71,accent)
          plate(side*(w*.5-.49),0,.026,.12,.65,graphite)
          plate(side*(w*.5-.49),0,.028,.058,.51,yellow)
        }
        panel(11,-.49,-.31,.022,.46,.22)
        batch.frame.identity()
      }
    }
    if (i<2 || i===cover.length-1) {
      const {joints}=batch
      const mesh=finish(solid,true,station)
      const attr=new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count*2),2)
      for(const [k,px,py] of joints) attr.setXY(k,px,py)
      mesh.geometry.setAttribute('joint',attr)
      cullDeck(mesh,6,1.1)
    }
    if (i===5) finishLeaves(true,station)
  }


  // The islands are two continuous shelves with folded sandstone strata and
  // rounded, eroded lips. The profile turns under its grass cap, breaking up
  // the skyline and exposing a cooler band beneath each projecting ledge.
  seed = 9691
  function coast(angle, far) {
    const dx=Math.sin(angle), dz=-Math.cos(angle)
    const ridge=Math.min(Math.abs(dx),Math.abs(dz))
    const slip=Math.sin(13*angle)+.31*Math.cos(39*angle)+.4*Math.sin(17*angle)
    const cove=1-Math.exp(-ridge*ridge*12)
    const ledge=Math.tanh(2.8*Math.sin(10*angle+.6+Math.sin(19*angle)*.37))
    const pockets=Math.sin(angle*23+.44)+.3*Math.sin(angle*42)
    const height=far ?
      1+(.28+.72*cove)*(12+4*Math.cos(6*angle+.65)+4.2*slip+3.1*ledge+1.16*pockets) :
      -2+cove*(10.9+slip+2.87*ledge+1.63*pockets+3.8*Math.sin(6*angle+.86))
    const radius=far?76+5*slip:38/Math.max(Math.abs(dx),Math.abs(dz))+1.72*slip
    return {dx,dz,radius,height}
  }
  function shelf(sector,far) {
    // [offset from the rim, height fraction, radial normal slope, albedo]
    const profile=far ? [
      [-9,0,.17,0x484774], [0,.53,.35,0x5b5985], [1,.77,.07,0x626890],
      [2,.88,.6,0x84749a], [4,1,1.2,0x5a8677],
    ] : [
      [-3,0,.14,0x62424a], [-1,.26,.5,0x934a50], [.18,.31,.16,0xd19783],
      [.16,.61,-.13,0xc37261], [1.17,.67,.51,0xd69469],
      [.92,.8,-.64,0x804244], [-.12,.93,.18,0xa96754],
      [.11,.955,.73,0x3a693c], [1,1,5,0x73ab4e], [12,.87,5,0x297856],
    ]
    const n=far?35:57
    const i0=batch.position.length/3
    for (let i=0;i<=n;i++) {
      const angle=(sector+i/n-.5)*PI/2
      const {dx,dz,height,radius}=coast(angle,far)
      const flute=.34*Math.cos(24*angle)+.42*Math.sin(angle*39)
      const edge=.75*Math.sin(24*angle)-.87*Math.cos(angle*39)
      const tint=.91+.091*Math.sin(angle*24)
      for (let j=0;j<profile.length;j++) {
        const [dr,f,ny,color]=profile[j]
        const r=radius+dr+flute*(2.4-f)+.23*Math.sin(27*angle+f*5)
        const y=-4+(height+4)*f
        const k=i0+i*profile.length+j
        const normal=vec(-dx+dz*edge,ny,-dz-dx*edge).normalize()
        const c=new T.Color(color).multiplyScalar(tint)
        batch.position.push(r*dx,y,r*dz)
        batch.normal.push(normal.x,normal.y,normal.z)
        batch.color.push(c.r,c.g,c.b)
        if (i<n && j+1<profile.length) {
          const v=k+profile.length
          batch.index.push(k,v,k+1,v,v+1,k+1)
        }
      }
    }
  }
  // Anchor each large trunk to the terrace below. A sloping skirt covers
  // notches between ridge samples. Breaking the strata on each spur gives
  // the rocks a different silhouette even where their heights line up.
  function outcrop(angle,radius,rim,width) {
    const dx=Math.sin(angle),dz=-Math.cos(angle)
    const centre=vec(dx*radius,rim,dz*radius)
    const start=batch.position.length/3
    const ledges=[[0,1.76,0x655474],[.59,1.08,0xa3645d],[.65,1.17,0xd89b77],
      [.92,.91,0xac5d55],[.965,.97,0x398263],[1,.78,0x81b95e]]
    for (let j=0;j<=7;j++) {
      const a=angle+TAU*j/7,u=Math.cos(a),v=Math.sin(a)
      const wave=.68*Math.cos(a*2+angle)+.23*Math.sin(a*3)
      for (let i=0;i<ledges.length;i++) {
        const [t,r,c]=ledges[i]
        const extent=width*(r+.12*wave)
        const drop=(rim+4)*(1-t)
        const normal=vec(u,i===3?-.11:i===5?.71:.27,v).normalize()
        const tint=new T.Color(c).multiplyScalar(.69+wave*.32+t*.12)
        batch.position.push(centre.x+extent*u-drop*.16*dz,rim-drop+wave*.81,centre.z+extent*v+drop*.16*dx)
        batch.normal.push(normal.x,normal.y,normal.z)
        batch.color.push(tint.r,tint.g,tint.b)
        const k=start+j*ledges.length+i
        const next=k+ledges.length
        if (j<7 && i+1<ledges.length) batch.index.push(k,k+1,next,next,k+1,next+1)
        if (i===5 && j>1 && j<7) batch.index.push(start+5,k,k-ledges.length)
      }
    }
    for (const s of [-1,0,1]) {
      const offset=width*s*.61, r=radius-width*(s?.79:1.14)
      const px=dx*r+dz*offset, pz=dz*r-dx*offset
      rooted(px,rim-1.51,pz,width*1.48,2.86,-angle-s*.49,9-Math.abs(s),-.16)
      const trail=s ? 3.4-s*.6 : 5.3
      rooted(px,rim-trail,pz,width*.93,trail+.24,-angle-s*.49,6,.32)
    }
  }
  // The bay's flowering flame trees form larger, irregular silhouettes
  // between the palms. The crown is built around the actual branch tips.
  function flameTree(angle,height,id) {
    const {dx,dz,radius,height:rim}=coast(angle,false)
    const x=dx*radius,z=dz*radius
    outcrop(angle,radius,rim,Math.max(height*.37,2.81))
    const p=vec(x,rim-1,z)
    const q=p.clone().add(vec(dz*height*.083,height*.33,-dx*height*.083))
    const fork=q.clone().add(vec(-dx*height*.15,height*.31,-dz*height*.15))
    rod(p,q,height*.085,0x6b3940,5,.68)
    rod(q,fork,height*.06,0x81403d,5,.62)
    const twist=rand()*TAU
    for (let j=0;j<7;j++) {
      const a=twist+j*2.4,spread=height*(.46-j*.056)
      const tip=vec(Math.cos(a)*spread,height*(.32+.05*j),Math.sin(a)*spread)
      const elbow=q.clone().addScaledVector(tip,.72)
      elbow.y-=height*.061
      tip.add(q)
      if (j<4) {
        rod(q,elbow,height*.036,0x85443f,4,.67)
        rod(elbow,tip,height*.025,0x9c5542,4,.42)
      } else rod(fork,tip,height*.03,0x8e4a47,4,.46)
      const w=height*(.55+.31*rand())
      const kind=id>9 && j%4===0 ? 10 : id
      rooted(tip.x,tip.y-w*.23,tip.z,w,w*.62,-angle+j*.21-.73,kind,.36)
      rooted(tip.x,tip.y-w*.19,tip.z,w,w*.64,-angle+j*.21+.79,kind,-.34)
      if (j<4) rooted(tip.x,tip.y-w*.48,tip.z,w*.43,w*.49,-angle,6,.19)
    }
  }
  // Angle from the runway, height above the lip, canopy variety.
  const orchard=[
    [[-39,9.4,11],[-33,4.8,8],[11,5.2,9],[31,7.1,8],[43,11.2,10]],
    [[-24,8.4,9],[22,11.9,11],[31,6,10]],
    [[-26,7.1,8],[-16,11.8,10],[13,9,9],[38,8,11]],
    [[-24,9,10],[-16,5,8],[9,6.8,8],[32,8.9,9]],
  ]
  for (let sector=0;sector<4;sector++) {
    shelf(sector,true)
    shelf(sector,false)
    for (let j=0;j<45;j++) {
      const angle=(sector+(j+.6)/45-.5)*PI/2
      const {dx,dz,radius,height}=coast(angle,true)
      const size=5.8+1.34*Math.sin(j*2.17)
      rooted(dx*(radius+3),height-2,dz*(radius+3),size,size*.63,-angle,8+j%2,.42)
    }
    for (let j=0;j<35;j++) {
      const angle=(sector+(j+rand()*.8)/35-.5)*PI/2
      const {dx,dz,radius,height}=coast(angle,false)
      if (height<-.6) continue
      const x=dx*(radius+.4), z=dz*(radius+.4)
      const size=3.3+rand()*3.6
      rooted(x,height-2.21,z,size*1.54,size*.85,-angle,8+j%2,.47)
      rooted(x+dz,height-1.61,z-dx,size*.98,size*.76,-angle+.85,9-j%2,.57)
      if (j%3) {
        const h=size*(.34+rand()*.56)
        rooted(x-dx*.86,height-h,z-dz*.86,size*.56,h+.32,-angle,6,.46)
      }
      if (j%6===1) {
        outcrop(angle,radius+.4,height,2.73)
        palm(x,height-1,z,4.94+rand()*4.6)
      }
    }
    for (const [a,h,id] of orchard[sector]) flameTree(sector*PI/2+a*PI/180,h,id)
  }
  cullRing(finish(stone,false))
  cullRing(finishLeaves())
  // The palms near the playing area also cast shadows onto the deck.
  // Leave a three-metre apron beyond the player boundary for the chase camera.
  const palms=new T.Group()
  scene.add(palms)
  for (const [x,z,h] of shoals) {
    rock(x,-3,z,3.62,3.42,3.05,0xcf7351)
    palm(x,-.44,z,h)
    for (let j=0;j<6;j++) {
      const a=rand()*TAU
      const px=x+Math.cos(a)*1.25,pz=z+Math.sin(a)*1.25
      if (j%2) rock(px,-.26,pz,.94,.76,.9,0x597f45)
      shrub(px,.14,pz,1.04,j%3?4:14)
    }
  }
  cullDeck(finish(stone,true,palms),9)
  cullDeck(finishLeaves(true,palms),9,1.2)
  seed=9771
  for (const side of [-1,1]) {
    for (let i=0;i<44;i++) for (let j=0;j<88;j++) {
      const x=side*(i+.14+.72*rand())*.56, z=(j+.08+.84*rand()-44)*.56
      const density=growth.sample(x,z)
      if (density>.28 && rand()<.047+1.24*density) drift(x,z,density)
    }
  }
  cullDeck(finishLeaves(),4,.98)
  patina(turf,assets.weather)

  // A faceted solar conservatory. Opaque coloured facets mimic reflected sky
  // without rendering the obscured interior or sorting transparent surfaces.
  const dome = new T.IcosahedronGeometry(10,2).translate(-14,1,-38)
  const facets = dome.attributes.position
  const glass = [0x99e3eb,0xa9daca,0x76b9d9,0xe1fff3,0xc1ecf2]
  const panes = glazingBatch
  for (let i=0;i<facets.count;i+=3) {
    const a=vec().fromBufferAttribute(facets,i), b=vec().fromBufferAttribute(facets,i+1),
      c=vec().fromBufferAttribute(facets,i+2)
    if (Math.max(a.y,b.y,c.y)<1.1) continue
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const tint=new T.Color(glass[Math.floor(rand()*glass.length)])
    for (const p of [a,b,c]) {
      panes.index.push(panes.position.length/3)
      panes.position.push(p.x,p.y,p.z)
      panes.normal.push(n.x,n.y,n.z)
      const glint=tint.clone().multiplyScalar(.99+.6*n.y)
      panes.color.push(glint.r,glint.g,glint.b)
      panes.uv.push(.5+(p.x+14)*.046+n.x*.021,Math.max(.002,(p.y-1)/15.6+n.y*.019))
    }
    for (const [p,q] of [[a,b],[b,c],[c,a]]) if (p.x<q.x || (p.x===q.x && p.y<q.y)) {
      rod(p,q,.104,chalk,4)
    }
  }
  panes.finish(station,traversal(glassMaterial(windows,hothouse(rand),lighting,breeze,storm),contact),false)
  for (const [y,r,c] of [[-6,9,steel],[.61,10.09,orange],[1.31,10.17,petrol],[1.76,10,chalk]]) {
    rod(vec(-14,y,-38),vec(-14,y+(y<0?7:.71),-38),r,c,24,1,batch,true)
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
    plate(0,2.12,10.04,2.18,.12,ice)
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
    rod(mast.clone().setY(low),mast.clone().setY(high),radius,c,16,.94,batch,true)
  }
  // Access deck, locking hatch and cooling fins below the tracking room.
  const base=mast.clone().setY(.69)
  rod(base.clone().setY(-2),base,4.56,graphite,12,.95)
  rod(base,base.clone().setY(.84),4.48,yellow,12)
  for (let j=0;j<6;j++) {
    const a=j*PI/3
    batch.frame.makeRotationY(a).setPosition(12,0,-32)
    box(0,1.57,3.52,1.81,1.45,.18,graphite)
    panel(6,0,1.59,3.63,1.52,1)
    box(0,2.36,3.53,1.96,.18,.33,steel)
    plate(0,2.32,3.72,1.41,.08,ice)
    box(0,3.54,3.06,1.55,1.18,.22,steel)
    panel(j%2?6:3,0,3.58,3.194,1.28,.68)
    box(0,4.29,3.08,1.87,.16,.47,graphite)
    batch.frame.makeRotationY(a+.52).setPosition(12,0,-32)
    box(0,1.61,3.66,.47,1.74,.63,steel,0,rotation(-.38,0,0))
    box(0,1.06,3.94,.54,.37,.8,yellow)
    for (const side of [-1,1]) {
      rod(vec(side*.16,.86,3.95),vec(side*.16,4.82,3.03),.107,petrol,5)
    }
  }
  markings.finish(station,traversal(graphics(),contact),false)
  // Maintenance ladder, water lines and warning bands on the seaward face.
  for (const [y,r,c] of [[.6,3.55,petrol],[2.49,3.39,steel],[5,3.065,petrol],[7.47,3.03,steel],[9.49,3.14,petrol]]) {
    rod(mast.clone().setY(y),mast.clone().setY(y+.16),r,c,16,1,batch,true)
  }
  for (let j=0;j<12;j++) {
    const a=j*TAU/12
    batch.frame.makeRotationY(a).setPosition(12,0,-32)
    box(0,8.33,2.81,1.17,.78,.136,graphite)
    plate(0,8.4,2.91,.93,.41,j%3?0x408699:0x9deedc)
    box(0,8.94,2.88,1.29,.14,.37,steel)
    box(0,2.04,3.25,.66,.38,.31,petrol)
    plate(0,1.93,3.45,.43,.06,ice)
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
  cullDeck(finish(relay,false,station),10)
  const turret=new T.Group()
  turret.position.set(12,16.04,-32)
  station.add(turret)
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
        const c=[orange,chalk,yellow,teal][i%7%4]
        pennants.push([mid,c])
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
  station.add(farm)
  finish(matte,false,station)
  lights.finish(station,signals(lights,pennants,socks,breeze,storm),false)

  if (assets.tide) lagoon(scene,assets,breeze,storm,lighting)
  if (assets.aerostat) surveyCraft(station,assets.aerostat,breeze)

  const decks=[{group:station,map:floorMap}]
  let current=decks[0]
  function dress(theme,kit) {
    const next=decks[theme.era] ??= periodDeck(theme,kit,growth,assets.weather,contact)
    if(next===current) return
    scene.remove(current.group)
    if(theme.era===0 || theme.era===2) scene.add(palms)
    else scene.remove(palms)
    // Keep the CPU painting for repeat visits, releasing the inactive mip chain.
    current.map.dispose()
    current=next
    scene.add(next.group)
    floor.material.map=next.map
    next.map.needsUpdate=true
  }
  return {
    floor,dress,
    update(time,pose,weather=0) {
      garden.step(time-breeze.value,time,weather,pose,enemies)
      breeze.value = time
      storm.value = weather
      if (pose) {
        const {x,y,z,slam=0,sprint=0,slide=0}=pose
        foot.value.set(x,y,z,.58+.28*sprint+.32*slide)
        if(pose.canMantle || pose.mantle>0) {
          const t=pose.mantle || 0
          contact.value.set(pose.gripX,pose.gripY,pose.gripZ,
            t>0 ? 1.28*(1-t*t) : .56+.14*Math.sin(7*time))
        } else if (pose.canKick) {
          contact.value.set(x-pose.wallX*.37,y+.46,z-pose.wallZ*.37,-.73)
        } else contact.value.w=0
        if (slam>impact) shock.value.set(x,y,z,slam)
        shock.value.w=impact=slam
      }
      if(current.group!==station) return current.animate(time)
      turn(time)
      turret.rotation.y = -.68+.39*Math.sin(time*.25)
      if (assets.aerostat) surveyFlight(time,assets.aerostat)
    }
  }
}
