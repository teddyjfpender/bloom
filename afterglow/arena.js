// Each entry is an axis-aligned [centreX, centreZ, width, depth, height] in metres.
// The same rectangles drive the art, camera obstruction and combat simulation.
import * as T from 'three'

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
    for (const attribute of ['position','normal','color']) {
      geo.setAttribute(attribute,new T.Float32BufferAttribute(this[attribute],3))
    }
    if (this.flex.length) geo.setAttribute('flex',new T.Float32BufferAttribute(this.flex,1))
    if (this.uv.length) geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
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
      const edge=T.MathUtils.clamp((Math.max(a,b)-16)*.033,0,.21)
      const patch=channels[p]/255 + channels[q+1]/690 + edge + .08
      const margin=T.MathUtils.clamp((a-4.8)*.3,0,1)
      const mix=T.MathUtils.clamp((patch-.68)*8,0,1)
      stamp.data[i*4]=89+channels[q+2]*.19+mix*16
      stamp.data[i*4+1]=119+channels[p+1]*.22+mix*21
      stamp.data[i*4+2]=56+channels[p]*.19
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

// Field signage and mechanical insets share one draw. Inset the samples to
// keep mips from bleeding out of each 512×256 cell.
function graphics() {
  const ctx=canvas(1024)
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
  for (let i=0;i<8;i++) {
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
    } else {
      rect(0,11,512,234,'#fce7be')
      rect(37,63,198,111,'#18283b')
      type('07',50,158,111,gold)
      type('PORT',250,158,95,'#16334a',222)
      stripe(200,'#143955')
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
  return paint(ctx)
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
  for (let id=0;id<16;id++) {
    ctx.save()
    ctx.translate(256*(id%4),256*Math.floor(id/4))
    ctx.beginPath()
    ctx.rect(4,4,248,248)
    ctx.clip()
    if (id<4) {
      for (let j=0;j<57;j++) {
        const x=12+r()*232,y=243+r()*14,k=j/57
        const dx=(x-128)*.45+73*r()-36
        const h=(.45+.55*r())*(158-41*k-Math.abs(x-128)*.11)
        leaf(x,y,dx,-h,7+r()*17,k<.5?'#76b644':'#338955',k<.66?'#c5e765':'#81bf45')
      }
      if (id%2) for (let j=0;j<5;j++) {
        const x=48+r()*160,y=45+r()*119
        leaf(123,252,x-123,y-252,6,'#57954a')
        bud(x,y,10+8*r(),id===1?'#ffd648':'#fffedb')
      }
    } else if (id===7 || id===12) {
      for (let j=0;j<33;j++) for (const s of [-1,1]) {
        const y=13+j*6.56, spread=(.34+.66*Math.sin(y*.012))*107
        const length=spread*(r()<.13?.58:.9+r()*.1)
        leaf(128,y,s*length,42-y*.14,15+r()*7,
          id===7?'#80bc66':'#53b58e',j%5?'#afdc87':'#d4ec8f')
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
      for (let j=0;j<131;j++) {
        const a=r()*TAU,b=Math.sqrt(r())
        const x=127+Math.cos(a)*93*b,y=139+Math.sin(a)*84*b
        const upper=y<114 || r()<.17
        leaf(x,y,Math.cos(a)*(22+r()*16),Math.sin(a)*31-12,25+r()*13,
          upper?'#418b46':'#146457',upper?'#acda59':'#4eaa69')
        if (id===11 && j%6===0) bud(x,y,12,'#ff7b46')
      }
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
  const plants = { map:nursery(),side:T.DoubleSide,alphaTest:.37 }
  const foliage = new T.MeshLambertMaterial({...plants,vertexColors:true})
  // Wind displaces tips only. Using the same vertex deformation when casting
  // shadows keeps highlights and silhouettes in step with the swaying leaves.
  const breeze = {value:0}
  const leafDepth = new T.MeshDepthMaterial({...plants,depthPacking:T.RGBADepthPacking})
  foliage.onBeforeCompile = leafDepth.onBeforeCompile = shader => {
    shader.uniforms.breeze = breeze
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.36,.33,.17);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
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
    if (!rounded.has(key)) rounded.set(key,enamelBox(w,h,d,bevel))
    batch.add(rounded.get(key),c,vec(x,y,z),vec(1,1,1),rot)
  }
  function rock(x,y,z,w,h,d,c) {
    batch.add(boulder,c,vec(x,y,z),vec(w,h,d),rotation(rand()*.35,rand()*TAU,rand()*.25))
  }
  function rod(a,b,r,c,n=7,taper=1,group=batch) {
    const key = n + '/' + taper
    if (!tubes.has(key)) tubes.set(key,new T.CylinderGeometry(taper,1,1,n,1,n<=5))
    const v = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(up,v.clone().normalize())
    group.add(tubes.get(key),c,a.clone().lerp(b,.5),vec(r,v.length(),r),q)
  }
  function finish(material=matte, shadows=true, parent=scene) {
    const mesh = batch.finish(parent,material,shadows)
    batch = new Batch()
    return mesh
  }
  const floorMap = courtyard(rand,assets.weather)
  const floor = new T.Mesh(new T.PlaneGeometry(50,50),
    new T.MeshStandardMaterial({map:floorMap,roughness:.84}))
  const turf = floorMap.image.getContext('2d')
  const imprint = canvas(64)
  const umbra = imprint.createRadialGradient(32,32,0,32,32,32)
  umbra.addColorStop(0,'#162b18a4')
  umbra.addColorStop(.41,'#2b4b1483')
  umbra.addColorStop(1,'#365b1000')
  imprint.fillStyle=umbra
  imprint.fillRect(0,0,64,64)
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
  finish()

  function rooted(x,y,z,w,h,a,id,lean=0) {
    const dx=Math.cos(a), dz=Math.sin(a)
    const i=leaves.position.length/3
    const hanging=id===6
    for (let j=0;j<4;j++) {
      const s=j%2===0?-1:1, t=j>>1, l=(hanging?1-t:t)
      leaves.position.push(x+s*dx*w*.5-lean*dz*l,y+h*t,z+s*dz*w*.5+lean*dx*l)
      leaves.normal.push(s*dx*.43,.9,s*dz*.43)
      leaves.flex.push(l*h*.104)
      const k=id<4?.69+t*.57:hanging?.54-l*.1:.28+.42*t
      leaves.color.push(k,k*.94,k*1.18)
      leaves.uv.push(((id%4)+.02+.96*(j%2))/4,1-((id>>2)+.02+.96*(1-t))/4)
    }
    leaves.index.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  // One continuous bowed ribbon for each rachis. Leaflets split and sway
  // along its length without having to build a separate joint per leaflet.
  function palm(x,y,z,h) {
    const a=rand()*TAU
    let p=vec(x,y,z)
    for (let i=1;i<=8;i++) {
      const t=i/8, lean=(t-.34*t*t)*h*.39
      const next=vec(x+Math.sin(a)*lean,y+h*t,z+Math.cos(a)*lean)
      rod(p,next,h*(.038-.018*t),i%2?0x9c543b:0xc1814f,6,.82)
      p=next
    }
    rock(p.x,p.y,p.z,.46,.54,.46,0x4c7544)
    for (let i=0;i<12;i++) {
      const angle=i*2.4+a, r=h*(.31+rand()*.13), dx=Math.cos(angle), dz=Math.sin(angle)
      const start=leaves.position.length/3,id=i%3===0?12:7
      const rise=(i/12-.57)*h*.57
      for (let j=0;j<=5;j++) {
        const t=j/5, w=r*(.18+.028*Math.sin(i))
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
        if (j<5) leaves.index.push(v,v+1,v+2,v+1,v+3,v+2)
      }
    }
  }
  function shrub(x,y,z,r,id=4) {
    for (let j=0;j<3;j++) rooted(x,y,z,r*2.1,r*1.37,j*1.049+x,id,r*.32)
  }
  function grass(x,z,scale) {
    const h=(.112+.24*rand())*scale
    const id=rand()>.82?1:rand()>.88?3:0
    const angle=x*2.4+z
    turf.drawImage(imprint.canvas,x-h*1.04,z-h*.92,h*2.08,h*1.84)
    rooted(x,-.016,z,h*2.15,h,angle,id,h*.17)
    rooted(x,-.016,z,h*1.56,h*.84,angle+PI*.5,2,h*.09)
  }
  function flower(x,y,z,size) {
    if (assets.flower) {
      batch.add(assets.flower.geometry,0xffffff,vec(x,y,z),vec(size,size,size),rotation(0,rand()*TAU,0))
    }
  }
  function vent(x,y,z,size) {
    if (assets.vent) batch.add(assets.vent.geometry,0xffffff,vec(x,y,z),vec(size,size,size),identity)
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
      if (id<0) target.uv.push(u,v)
      else target.uv.push(((id%2)+.009+.982*u)/2,1-((id>>1)+.01+.98*(1-v))/4)
    }
    target.index.push(index,index+1,index+2,index+2,index+1,index+3)
  }
  // Modular, sealed field laboratories. Work in wall-local space so window
  // mullions, sign panels and inset loading bay detail wrap all four sides.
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
          box(side*(width*.5-.53),2.31,.28,.092,.68,.04,ice)
          rod(vec(side*(width*.5-.05),1,.16),vec(side*(width*.5-.05),4.68,.16),.12,steel,6)
          for (const y of [1.22,3.77,4.51]) box(side*(width*.5-.05),y,.15,.28,.14,.32,yellow)
        }
        if (face%2) {
          const count=6, span=(width-1.9)/count
          panel(-1,0,3.22,.14,width-1.75,2.32)
          for (let j=0;j<count;j++) {
            const a=(j-2.5)*span
            box(a-span*.5,3.25,.19,.12,2.42,.16,petrol)
            box(a,4.14,.17,span,.073,.1,petrol)
            box(a,2.51,.17,span,.065,.1,petrol)
            box(a,1.43,.16,span-.08,.81,.2,chalk)
            if (j%3===0) panel(6,a,1.43,.272,span-.29,.52)
            else if (j===1) panel(7,a,1.43,.272,span-.32,.49)
            else for (const side of [-1,1]) box(a+side*.49,1.48,.268,.065,.31,.02,steel)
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
        const p=vec(x+w*.35,5.5,z+side*d*.34)
        rod(p,p.clone().add(vec(0,2.8,0)),.065,petrol)
        rod(p.clone().add(vec(0,2.75,0)),p.clone().add(vec(0,3.06,0)),.105,orange,8,1,lights)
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
      batch.shadowCount = batch.index.length
      for (let side=0;side<4;side++) {
        const width=side%2?d:w, depth=side%2?w:d
        const angle=side*PI/2
        batch.frame.makeRotationY(angle).setPosition(
          x+Math.sin(angle)*depth/2,0,z+Math.cos(angle)*depth/2)
        box(0,h*.5,-.04,width-.94,h-.78,.05,cargo?steel:petrol)
        if (cargo) {
          for (let j=-2;j<=2;j++) box(j*(width-.95)*.2,h*.5,.02,.12,h-.78,.12,petrol)
          box(0,h*.5,.07,width-.85,.18,.09,yellow)
          panel(4+i%2,0,h*.5,.121,Math.min(width-1,.7+h*.42),h*.25)
        } else {
          panel(2+i%2,0,.68,.024,1.07,.49)
          for (const dir of [-1,1]) {
            box(dir*(width*.5-.79),.69,.02,.31,.058,.04,ice)
            box(dir*(width*.5-.28),.64,.05,.18,.26,.1,graphite)
            box(dir*(width*.5-.28),.64,.11,.13,.072,.06,yellow)
          }
        }
      }
      batch.frame.identity()
      if (!cargo) {
        box(x,h,z,w-.56,.06,d-.58,0x554533)
        for (let j=0;j<9;j++) shrub(x+(rand()-.5)*(w-.68),h,z+(rand()-.5)*(d-.54),.21+rand()*.31)
        for (let j=-1;j<2;j++) flower(x+j*.81,h,z+rand()-.5,j===0?.97:.67)
      }
    }
    for (let k=0;k<32;k++) {
      const horizontal=k%2
      const a=(k%4<2?-1:1)*(.22+rand()*.38), b=rand()-.5
      grass(x+(horizontal?b*w:Math.sign(a)*w*.5+a),z+(horizontal?Math.sign(a)*d*.5+a:b*d),.71+rand()*.46)
    }
    finish(solid)
    if (i===1 || i===5 || i===9) finishLeaves(true)
  }

  markings.finish(scene,graphics(),false)
  glazingBatch.finish(scene,windows,false)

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
      [2,.88,.6,0x84749a], [4,1,1.2,0x5a8677], [14,.81,5,0x47755c],
    ] : [
      [-3,0,.14,0x62424a], [-1,.26,.5,0x934a50], [.18,.31,.16,0xd19783],
      [.16,.61,-.13,0xc37261], [1.17,.67,.51,0xd69469],
      [.92,.8,-.64,0x804244], [-.12,.93,.18,0xa96754],
      [.11,.955,.73,0x3a693c], [1,1,5,0x73ab4e], [12,.87,5,0x297856],
    ]
    const n=far?49:61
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
  for (let sector=0;sector<4;sector++) {
    shelf(sector,true)
    shelf(sector,false)
    for (let j=0;j<45;j++) {
      const angle=(sector+(j+.6)/45-.5)*PI/2
      const {dx,dz,radius,height}=coast(angle,true)
      const size=5.8+1.34*Math.sin(j*2.17)
      rooted(dx*(radius+3),height-2,dz*(radius+3),size,size*.63,-angle,8+j%3,.42)
    }
    for (let j=0;j<35;j++) {
      const angle=(sector+(j+rand()*.8)/35-.5)*PI/2
      const {dx,dz,radius,height}=coast(angle,false)
      if (height<-.6) continue
      const x=dx*(radius+.4), z=dz*(radius+.4)
      const size=3.3+rand()*3.6
      const width=size*.5
      batch.add(boulder,0x397146,vec(x+dx*.75,height-1.35,z+dz*.75),vec(width,.31*size,width),rotation(.06,angle,.14))
      rooted(x,height-1.54,z,size,size*.72,-angle,8+j%4,.46)
      rooted(x+dz,height-1.41,z-dx,size*.76,size*.76,-angle+1.1,8+j%3,.57)
      if (j%3) {
        const h=size*(.34+rand()*.56)
        rooted(x-dx*.86,height-h,z-dz*.86,size*.56,h+.32,-angle,6,.46)
      }
      if (j%6===1) palm(x,height-.6,z,4.35+rand()*4.6)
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
      shrub(px,.14,pz,1.04,j%3?4:14)
    }
  }
  finish(stone)
  finishLeaves(true)
  // Short grass clumps around the island edges keep the playing surface readable.
  for (let sector=0;sector<4;sector++) {
    for (let i=0;i<182;i++) {
      const t=rand()*49-24.5
      const depth=24.93-rand()*(Math.abs(t)<8?2.9:4.4)
      const x = sector%2?t:depth*(sector===0?1:-1)
      const z = sector%2?depth*(sector===1?1:-1):t
      grass(x,z,1+rand()*.44)
      if (i<153) {
        const gx=(sector%2?1:-1)*(5.4+rand()*10.3)
        const gz=(sector<2?1:-1)*rand()*18.5
        grass(gx,gz,.93)
        if (i%5===0) grass(gx+.12,gz-.08,1.21)
      }
    }
    // Stagger low ribbons of short grass along the encroaching turf. Their
    // silhouettes overlap, while the dirt and expansion seams still show.
    for (let j=0;j<31;j++) for (let k=0;k<15;k++) {
      const x=(sector%2?1:-1)*(6.27+k*.89+Math.sin(j*.79)*.69+rand()*.73)
      const z=(sector<2?1:-1)*(.31+j*.65+rand()*.58)
      const density=.55+.29*Math.sin(x*.89+z*.64)+.24*Math.cos(z*1.28+x*.31)
      if (density<.4 || cover.some(([cx,cz,w,d])=>Math.abs(cx-x)<w*.5 && Math.abs(cz-z)<d*.5)) continue
      const h=.17+.17*density*rand(), angle=rand()*1.7-.85
      turf.drawImage(imprint.canvas,x-.85,z-.26,1.7,.52)
      rooted(x,-.018,z,.82,h,angle,0,.034)
      rooted(x,-.016,z,.62,h*.93,angle+1.45,2,.027)
    }
    if (sector%2) finishLeaves()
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
    floor,
    update(time) {
      breeze.value = time
      turn(time)
      turret.rotation.y = -.68+.39*Math.sin(time*.25)
      sea.offset.x = time*.007
      sea.offset.y = time*.003
    }
  }
}
