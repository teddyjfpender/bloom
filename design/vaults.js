// Movable partitions in the minster. The rail follows the inside face of
// each collision wall. Keep it below the shoulder camera, with the tall
// architecture beyond it and the same cutaway as the permanent piers.
import * as T from 'three'
import { surface, parts } from './surface.js'
import { rooms } from './rooms.js'
import { keepLit } from './flares.js'

// The four mouths in the fire court also feed the hall's flame shader.
const [forgeX,forgeZ] = rooms.court.gate
export const kilns = [[3.12,3.15],[-3.12,3.15],[-3.84,4.46],[-4.56,5.77]]
  .map(([dx,h])=>[forgeX+dx,h,forgeZ-.63])

const tau = Math.PI*2, up = new T.Vector3(0,1,0), sides = [-1,1]
const stone = 0x716c68, dark = 0x403d42, lead = 0x504743, brass = 0xba8644
// Sky, fog and metal pick up the colour of the district. The light grid
// below the new masonry is still the one traced in the open minster.
const colours = {
  yard:     [0x829bc9,0x34405c,0xb7a38a,0x85ceff],
  garden:   [0x7dc6b5,0x154f45,0xc4b390,0x4dffbb],
  court:    [0xff9369,0x612818,0xb9703f,0xff641a],
  crossing: [0xb5a4fa,0x3c2c58,0xd1a65f,0xad9bff],
  choir:    [0xf497ba,0x512939,0xd4ab76,0xff75a0],
  altar:    [0xffc08e,0x604135,0xe0b571,0xffbd56]
}

// Bake repeats into one indexed buffer per finish. No per-block scene nodes
// or runtime tessellation. Wear shares the forge's concavity/edge convention.
function masonry() {
  const cube = new T.BoxGeometry(), drum = new T.CylinderGeometry(1,1,1,8)
  const spike = new T.ConeGeometry(1,1,8), gem = new T.OctahedronGeometry()
  const pieces = new Map(), matrix = new T.Matrix4(), normal = new T.Matrix3()
  const p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3()
  const rot = new T.Quaternion(), scale = new T.Vector3(), colour = new T.Color()
  function add(shape, finish, tint, position, size, turn) {
    if (!pieces.has(finish)) pieces.set(finish,{ pos:[], normals:[], colors:[], wear:[], index:[] })
    const { pos,normals,colors,wear,index } = pieces.get(finish), offset = pos.length/3
    matrix.compose(position,turn,size)
    normal.getNormalMatrix(matrix)
    colour.set(tint)
    const { position:vertex,normal:face } = shape.attributes
    for (let i=0;i<vertex.count;i++) {
      p.fromBufferAttribute(vertex,i).applyMatrix4(matrix)
      pos.push(p.x,p.y,p.z)
      p.fromBufferAttribute(face,i).applyNormalMatrix(normal)
      normals.push(p.x,p.y,p.z)
      colors.push(colour.r,colour.g,colour.b)
      wear.push(.94,.59)
    }
    if (shape.index) for (const i of shape.index.array) index.push(offset+i)
    else for (let i=0;i<vertex.count;i++) index.push(offset+i)
  }
  function box(mat,c,x,y,z,w,h,d,yaw=0) {
    add(cube,mat,c,a.set(x,y,z),scale.set(w,h,d),rot.setFromAxisAngle(up,yaw))
  }
  function shaft(mat,c,x,y,z,r,h,point=false) {
    add(point?spike:drum,mat,c,a.set(x,y+h/2,z),scale.set(r,h,r),rot.identity())
  }
  function bead(mat,c,x,y,z,r,h=r) {
    add(gem,mat,c,a.set(x,y,z),scale.set(r,h,r),rot.identity())
  }
  function rod(mat,c,start,end,r,point=false) {
    a.fromArray(start)
    b.fromArray(end).sub(a)
    const len=b.length()
    a.addScaledVector(b,.5)
    add(point?spike:drum,mat,c,a,scale.set(r,len,r),rot.setFromUnitVectors(up,b.normalize()))
  }
  function sweep(mat,c,path,r,n=12) {
    const g = new T.TubeGeometry(path,n,r,6,false)
    add(g,mat,c,a.set(0,0,0),scale.set(1,1,1),rot.identity())
  }
  function arc(mat,c,x,y,z,width,rise,girth) {
    for (const sign of sides) {
      const X=x+sign*width
      sweep(mat,c,new T.CubicBezierCurve3(new T.Vector3(X,y,z),new T.Vector3(X,y+rise*.52,z),
        new T.Vector3(x+sign*width*.59,y+rise*.76,z),new T.Vector3(x,y+rise,z)),girth)
    }
  }
  function ring(mat,c,x,y,z,r,w,tilt=0) {
    add(new T.TorusGeometry(r,w,6,36),mat,c,a.set(x,y,z),scale.set(1,1,1),rot.setFromAxisAngle(up,tilt))
  }
  function turn(mat,c,outline) {
    const profile = outline.map(([r,y])=>new T.Vector2(r,y))
    add(new T.LatheGeometry(profile,24),mat,c,a.set(0,0,0),scale.set(1,1,1),rot.identity())
  }
  function build(parent, materials, name) {
    for (const [finish,{pos,normals,colors,wear,index}] of pieces) {
      const geo = new T.BufferGeometry()
      for (const [attr,list,n] of [['position',pos,3],['normal',normals,3],['color',colors,3],['wear',wear,2]])
        geo.setAttribute(attr,new T.Float32BufferAttribute(list,n))
      geo.setIndex(index)
      const o = new T.Mesh(geo,materials[finish])
      o.name = name
      o.userData = { part:name, joint:'world', material:finish, settings:[], source:'design/vaults.js' }
      o.receiveShadow = o.castShadow = finish !== 'light'
      parent.add(o)
    }
    pieces.clear()
  }
  return { box,shaft,bead,rod,sweep,arc,ring,turn,build }
}

function fit(room, materials) {
  const root = new T.Group(), grille = new T.Group(), metal = 'bronze', lit = 'light', rock = 'stone'
  root.name = room.name
  root.add(grille)
  const {box,shaft,bead,rod,sweep,arc,ring,build} = masonry()
  const { id,bounds:[l,r,n,s],gate:[gx,gz] } = room
  const [sky,fog,trim,light] = colours[id]
  const glints = [], banners = []
  // A negative radius tags a moving spark in the same draw as the glass.
  function drift(x,y,z,range,count) {
    for (let i=0;i<count;i++)
      glints.push(x+range*Math.sin(2.7*i),y,z+.21*Math.cos(i),-.011-.008*(i%5)/5)
  }
  const fire = (x,y,z,size) => {
    bead(lit,light,x,y,z,size,size*2.1)
    if (size>.08 && y>2) glints.push(x,y,z,size)
  }
  const head = id==='choir' || id==='altar'
  const width = id==='yard' ? 2.64 : head ? 3.1 : 2.04, z = gz-.63

  // Hang the same torn black-sun cloth as in the rest of the minster.
  function banner(x,y,w,h,colour,offset=.56) {
    rod(metal,trim,[x-w*.64,y,z+offset],[x+w*.64,y,z+offset],.045)
    for (const side of sides) bead(metal,trim,x+side*w*.64,y,z+offset,.09)
    banners.push([x,y,z+offset,0,w,h,colour])
  }

  // Iron grilles stand on dressed sill courses between stone piers.
  // The collision boxes overlap at the corners. Stop the masonry there.
  function rail(x,z,length,side) {
    const along = (mat,c,y,w,h,d) => box(mat,c,x,y,z,w,h,d,side ? Math.PI/2 : 0)
    along(rock,dark,.23,length,.46,.86)
    along(rock,stone,.48,length,.14,.94)
    along(metal,lead,1.06,length,.12,.17)
    along(metal,trim,1.13,length,.035,.155)
    const bays = Math.max(1,Math.round(length/3))
    for (let i=0;i<=bays*6;i++) {
      const k = (i/(bays*6)-.5)*length, px = x+(side?0:k), pz = z+(side?k:0)
      if (i%6) {
        box(metal,lead,px,.85,pz,.065,.72,.065,.785)
        if (i%3===0) bead(metal,trim,px,1.2,pz,.08,.17)
      } else {
        box(rock,stone,px,.78,pz,.45,.71,.45)
        box(rock,trim,px,1.155,pz,.52,.105,.52)
        shaft(metal,lead,px,1.19,pz,.23,.18,true)
        if (i && i<bays*6) fire(px,1.35,pz,.072)
      }
    }
  }
  function pinnacle(x,z,h,R) {
    shaft(rock,dark,x,0,z,R,h)
    for (const y of [.18,.57,h-.63,h-.18]) {
      shaft(rock,stone,x,y-.11,z,R*1.15,.22)
      shaft(metal,trim,x,y+.105,z,R*1.10,.048)
    }
    for (const sign of sides) shaft(rock,stone,x+sign*R*.54,.55,z+R*.64,R*.24,h-1.05)
    shaft(rock,dark,x,h,z,R*1.19,3.1*R,true)
    shaft(metal,trim,x,h+R*2.67,z,R*.15,R*1.6,true)
    fire(x,h+3.03*R,z,R*.12)
    box(metal,lead,x,h*.58,z+R,.2,h*.41,.15)
    box(lit,light,x,h*.58,z+R+.08,.047,h*.35,.035)
  }
  const axis = (mat,c,y,R,spokes) => {
    ring(mat,c,gx,y,z+.28,R,.062)
    ring(metal,brass,gx,y,z+.26,R*.75,.034)
    for (let i=0;i<spokes;i++) {
      const a = tau*i/spokes, at = k => [gx+Math.sin(a)*R*k,y+Math.cos(a)*R*k,z+.3]
      rod(mat,c,at(.83),at(i%2 ? 1.18 : 1.5),R*.063,true)
    }
    fire(gx,y,z+.32,R*.19)
  }

  if (!head) {
    // The winch raises the ironwork when the next route is offered.
    const bar = id==='yard' ? 7 : 5
    for (let i=-bar;i<=bar;i++) {
      const x = gx+i*width/(bar+.5), top = 4.6-Math.abs(i/bar)*1.32
      box(metal,lead,x,(top+.42)/2,z,.084,top-.42,.115)
      rod(metal,trim,[x,.53,z],[x,.10,z],.106,true)
    }
    for (const y of [.77,1.08,2.86,3.11]) box(metal,lead,gx,y,z,2*width,.127,.2)
    for (const sign of sides) {
      rod(metal,trim,[gx,.87,z+.12],[gx+sign*width,2.96,z+.12],.052)
      rod(metal,trim,[gx,2.96,z+.12],[gx+sign*width,.87,z+.12],.052)
    }
    axis(metal,trim,1.92,.53,12)
    build(grille,materials,'Portcullis')
    box(rock,dark,gx,.14,z,width*2,.28,1.05)
    box(metal,trim,gx,.29,z+.39,width*2,.056,.09)
    for (const sign of sides) pinnacle(gx+sign*(width+.23),z,4.45,.52)
    arc(rock,stone,gx,3,z,width+.22,3.55,.36)
    arc(rock,dark,gx,3,z+.18,width+.18,3.5,.21)
    arc(metal,trim,gx,3,z+.38,width+.16,3.56,.081)
    arc(metal,trim,gx,3,z,width-.18,2.95,.101)
  }

  let astrolabe, bell, clapper
  // Batch the fixed rails with the masonry, after the portcullis has
  // been separated. Only the ironwork inside the arch lifts.
  for (const [x,q,w,d] of room.walls) {
    if (d>w) rail(x<l ? l-.46 : r+.46,q,s-n+1,true)
    else if (q>s) rail(x,s+.46,r-l+1,false)
    else {
      const west=gx-width-l, east=r-gx-width
      rail(l+west/2,n-.46,west,false)
      rail(r-east/2,n-.46,east,false)
    }
  }

  if (id==='yard') {
    // A smaller west front beneath the broken nave. Its rose is intact.
    axis(metal,trim,4.61,.96,16)
    for (let i=0;i<8;i++) {
      const a = tau*i/8
      ring(metal,brass,gx+.52*Math.sin(a),4.61+.52*Math.cos(a),z+.27,.2,.035)
    }
    for (const sign of sides) {
      for (let i=0;i<3;i++) {
        const x=gx+sign*(3.6+i*.71)
        pinnacle(x,z,5.95-i*.94,.31)
        rod(metal,trim,[x,4-i,z],[x-sign*.7,4.75-i,z],.068)
      }
      const end=gx+sign*5.88
      pinnacle(end,z,5.56,.28)
      rod(metal,trim,[gx+sign*3.6,5.38,z],[end,5.38,z],.081)
      banner(gx+sign*4.73,5.38,2.08,5.15,0x21539a)
      const x=gx+sign*2.85
      for (let i=0;i<3;i++) {
        const y=2+i*.34
        shaft(metal,brass,x+(i-1)*.25,y,z+.64,.115,.46)
        fire(x+(i-1)*.25,y+.52,z+.64,.09)
      }
    }
  } else if (id==='garden') {
    // An ossified canopy over the green lane. Seven ribs reach in on each
    // side of the door, with little lights at the ends of the roots.
    for (const sign of sides) for (let i=0;i<7;i++) {
      const x=gx+sign*(2.05+.37*i), h=7.6-i*.71
      const rib = new T.CubicBezierCurve3(new T.Vector3(x,0,z), new T.Vector3(x+sign*.9,h*.53,z+.38),
        new T.Vector3(x+sign*1.6,h*.93,z+.45), new T.Vector3(x-sign*(2.2-i*.21),h,z+.29))
      sweep(rock,trim,rib,.19-i*.013)
      const tip = rib.getPoint(.93)
      rod(rock,trim,tip.toArray(),[tip.x-sign*.65,tip.y+.19,tip.z],.154-i*.012,true)
      const k = .63+.17*Math.sin(i*5)
      const p = rib.getPoint(k), length=.42+.48*(i%3)
      shaft(metal,lead,p.x,p.y-length,p.z,.022,length)
      fire(p.x,p.y-length,p.z,.107)
    }
    for (let i=0;i<5;i++) {
      const x=gx+(i-2)*.31, h=3.96+.23*Math.abs(2-i)
      shaft(metal,lead,x,h,z+.51,.018,1.1)
      fire(x,h,z+.51,.088)
    }
    axis(metal,trim,4.39,.65,8)
    // Grave markers lean out of the sill. Everything protruding above
    // the rail stays beyond the playable edge of the floor.
    for (let i=0;i<6;i++) {
      const X = r+.51, Z = n+1.25+2.25*i, h = 1.8+.29*Math.sin(i*2.2)
      const angle = .13*Math.sin(i*5.2), top = Z+angle*(h-.61)
      rod(rock,trim,[X,.46,Z],[X,h,top],.134)
      rod(rock,trim,[X,h-.59+.46*angle,top-.46],[X,h-.59-.46*angle,top+.46],.106)
      ring(rock,stone,X,h-.59,top,.31,.074,Math.PI/2)
      drift(X-.18,1.16,Z,.24,5)
    }
    drift(gx,1.42,z+.24,3.9,46)
  } else if (id==='court') {
    // Blackened air shafts with hot slits. Clear the kiln mouth to the east.
    for (const [x,h,z] of kilns) {
      shaft(rock,dark,x,0,z,.45,h)
      for (const y of [.35,h-.61,h-.28]) shaft(metal,lead,x,y,z,.51,.195)
      box(lit,light,x,h*.52,z+.445,.08,h*.63,.068)
      for (let k=-1;k<=1;k++) rod(metal,lead,[x+.21*k,h,z],[x+.46*k,h+.9,z],.107,true)
      fire(x,h+.16,z,.168)
      drift(x,h+.24,z,.27,22)
    }
    for (const r of [0,.18,.36]) arc(lit,light,gx,2.91,z+.41,width-r,3.42-r*.98,.033)
    // A smith's hammer hanging over the bars, incandescent at the faces.
    ring(metal,lead,gx,4.46,z+.31,1.06,.088)
    shaft(metal,brass,gx,3.29,z+.54,.116,2.45)
    for (let i=0;i<5;i++) shaft(metal,lead,gx,3.45+i*.135,z+.54,.131,.06)
    box(metal,brass,gx,4.83,z+.53,1.27,.54,.49)
    for (const side of sides) {
      box(metal,lead,gx+side*.56,4.83,z+.53,.24,.61,.52)
      box(lit,light,gx+side*.735,4.83,z+.53,.11,.63,.54)
    }
    bead(lit,light,gx,4.83,z+.79,.137,.19)
  } else if (id==='crossing') {
    // A suspended orrery framing the eclipse above the crossing.
    const wheel = masonry()
    astrolabe = new T.Group()
    astrolabe.position.set(gx,5.8,z)
    root.add(astrolabe)
    for (const a of [-1.18,0,1.18]) wheel.ring(metal,trim,0,0,0,2.03,.078,a)
    wheel.build(astrolabe,materials,'Celestial rings')
    axis(metal,brass,5.8,1.47,24)
    for (const sign of sides) {
      rod(metal,lead,[gx+sign,7.5,z],[gx+sign*6.1,12.8,z-1.6],.061)
      for (let i=0;i<5;i++) {
        const x=gx+sign*(3.4+i*.66), h=2.22+Math.abs(2-i)*.8
        pinnacle(x,z,h,.24)
      }
      // The lamplighter's six watch-lamps hang from the two stays.
      for (let i=0;i<3;i++) {
        const X=gx+sign*(3.11+i*1.18), y=5.24+.75*Math.cos(i*2.86)
        const k = (Math.abs(X-gx)-1)/5.1
        rod(metal,lead,[X,7.5+5.3*k,z-1.6*k],[X,y+.72,z+.28],.035)
        shaft(metal,brass,X,y+.38,z+.28,.36,.42,true)
        shaft(metal,brass,X,y-.44,z+.28,.31,.11)
        rod(metal,trim,[X,y-.42,z+.28],[X,y-.72,z+.28],.262,true)
        for (const side of sides) shaft(metal,lead,X+side*.24,y-.37,z+.28,.041,.79)
        fire(X,y,z+.28,.202)
      }
    }
  } else if (id==='choir') {
    // Two ranks of bronze organ pipes climb from the altar to the aisles.
    for (const sign of sides) {
      for (let i=0;i<17;i++) {
        const x=gx+sign*(2.4+.54*i), h=3.15+i*.28+1.15*Math.cos(i*.76)
        shaft(metal,i%3 ? 0x906843 : lead,x,0,z,.247,h)
        shaft(metal,lead,x,1.46,z,.261,.123)
        shaft(metal,lead,x,h-.44,z,.283,.088)
        shaft(metal,brass,x,h-.16,z,.276,.142)
        box(metal,dark,x,2.05,z+.232,.21,.58,.06)
        box(lit,light,x,2.1,z+.27,.146,.045,.021)
      }
      for (const x of [2,6.82,11.61]) pinnacle(gx+sign*x,z+.51,5.3+x*.26,.42)
      banner(gx+sign*6.42,6.52,1.5,5.36,0x9b234e,1.11)
      for (const x of [4.4,9.2]) arc(rock,stone,gx+sign*x,1.47,z+.55,2.34,3.01,.15)
    }
    arc(rock,stone,gx,4.9,z,2,2.73,.23)
    // A hanging bell with a flared lip, yoke and clapper.
    box(metal,lead,gx,5.96,z,3.64,.23,.44)
    bell = new T.Group()
    clapper = new T.Group()
    bell.position.set(gx,5.96,z)
    clapper.position.set(gx,5.68,z)
    root.add(bell,clapper)
    const cast = masonry()
    cast.turn(metal,brass,[[.89,-1.78],[.94,-1.66],[.82,-1.59],[.7,-1.46],[.54,-1.05],
      [.48,-.5],[.42,-.34],[.35,-.25],[.21,-.19],[.1,-.11],[.1,.04]])
    for (const [r,y] of [[.49,-.55],[.64,-1.31],[.76,-1.53]]) cast.shaft(metal,lead,0,y,0,r,.045)
    cast.build(bell,materials,'Choir bell')
    cast.shaft(metal,lead,0,-1.69,0,.065,1.73)
    cast.bead(lit,light,0,-1.71,0,.171,.25)
    cast.build(clapper,materials,'Bell clapper')
  } else {
    // The final aisle opens out. Keep the altar, moving lamps and sightline
    // to the knight free even as the last light comes up.
    for (const sign of sides) {
      for (let i=0;i<4;i++) {
        const x=gx+sign*(5.1+i*3.2)
        pinnacle(x,z,7.4-i*.4,.55)
        if (i<3) {
          arc(rock,stone,x+sign*1.6,3.9,z,1.58,2.85,.22)
          arc(metal,trim,x+sign*1.6,3.9,z+.2,1.56,2.77,.064)
          if (i) banner(x+sign*1.6,6.03,1.78,6.24,0x8d140f)
        }
      }
      for (let i=0;i<7;i++) {
        const x=gx+sign*(4.72+i*.47), h=2.4+Math.sin(i*.62)*.88
        shaft(metal,brass,x,0,z+.82,.085,h)
        shaft(metal,lead,x,h-.28,z+.82,.18,.32)
        fire(x,h+.22,z+.82,.212)
      }
    }
  }
  build(root,materials,room.name)
  // Soft pools of light round the glass. They are drawn together, even in
  // the gallery where every lantern lights at once.
  const plane = new T.PlaneGeometry(), sprites = new T.InstancedBufferGeometry()
  sprites.index = plane.index
  sprites.setAttribute('position',plane.attributes.position)
  sprites.setAttribute('flame',new T.InstancedBufferAttribute(new Float32Array(glints),4))
  sprites.instanceCount = glints.length/4
  const glow = new T.Mesh(sprites,materials.glow)
  glow.frustumCulled = false
  root.add(glow)
  return { root, grille, astrolabe, bell, clapper, banners, sill:gz, sky:new T.Color(sky), fog:new T.Color(fog), light:new T.Color(light) }
}

export function createVaults(parent) {
  const cache = new Map(), rear = { value:0 }
  let current, lift = 0
  const materials = {
    stone:parts(surface('stone',{ color:0xffffff,vertexColors:true,roughness:.87,wear:.7,laid:.9 })),
    bronze:parts(surface('trim',{ color:0xffffff,vertexColors:true,roughness:.5,metalness:.79,wear:.75 })),
    light:parts(surface('trim',{ color:0x171310,vertexColors:true,roughness:.4,emissive:0xffba65 })),
    glow:new T.ShaderMaterial({
      uniforms:{ hue:{value:new T.Color()}, time:{value:0}, pace:{value:1} }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      vertexShader:`attribute vec4 flame; varying vec2 p; varying float intensity; uniform float time,pace;
        void main(){
          vec3 point=flame.xyz;
          intensity=smoothstep(0.,.71,cameraPosition.z-point.z);
          float size=abs(flame.w);
          if (flame.w<0.) {
            float seed=point.x*241.7+point.z*413.1;
            float life=fract(time*pace*(1.+.46*sin(seed))+seed);
            point.y+=life*(1.7+.72*cos(seed));
            point.x+=life*.48*sin(seed+.41*time)+.12*sin(seed+life*8.);
            intensity*=8.*sin(life*3.14159);
          }
          vec4 eye=viewMatrix*vec4(point,1.);
          intensity*=smoothstep(3.,6.,-eye.z);
          p=position.xy*2.;
          eye.xy+=p*size*7.;
          eye.z+=size*1.8;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`uniform vec3 hue; varying vec2 p; varying float intensity;
        void main(){
          float r=length(p);
          if(r>1.) discard;
          gl_FragColor=vec4(hue,(1.-r)*(1.-r)*intensity);
        }`
    })
  }
  // The shoulder camera swings over these walls. Thin the full width of
  // the near rail, leaving a low sill to show where the floor ends.
  for (const m of [materials.stone,materials.bronze,materials.light]) {
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey()
    m.onBeforeCompile = (shader,renderer) => {
      compile(shader,renderer)
      shader.uniforms.rearRail = rear
      shader.fragmentShader = 'uniform float rearRail;\n'+shader.fragmentShader.replace('k*=smoothstep(.70,1.15,vGround.y);',
        `k=max(k,(1.-smoothstep(3.6,6.4,off))*smoothstep(.07,.63,hero.z-front));
         k=max(k,smoothstep(.25,.85,cameraPosition.z-rearRail)*smoothstep(-.27,-.05,vGround.z-rearRail));
         k*=smoothstep(.10,.32,vGround.y);`)
    }
    m.customProgramCacheKey = () => 'rail '+key
  }
  return {
    update(id,phase,dt,t,ringing = 0) {
      if (current?.id !== (id || undefined)) {
        if (current) current.root.visible = false
        current = cache.get(id)
        if (id && !current) {
          current = { id,...fit(rooms[id],materials) }
          parent.add(current.root)
          cache.set(id,current)
        }
        if (current) { current.root.visible = true; rear.value = rooms[id].bounds[3] }
        lift = 0
      }
      if (!current) return
      lift = T.MathUtils.clamp(lift + dt*(phase==='rest' ? 1.22 : -3),0,1)
      const opened = lift*lift*(3-2*lift)
      current.grille.position.y = 3.34*opened
      current.grille.scale.y = 1-.68*opened
      if (current.astrolabe) current.astrolabe.rotation.y = .19*t
      if (current.bell) {
        const swing = t*2.41, pull = .72*ringing/2.8, angle = (2.8-ringing)*5.8
        current.bell.rotation.z = (.13+.5*opened)*Math.sin(swing) + pull*Math.sin(angle)
        current.clapper.rotation.z = (.21+.5*opened)*Math.sin(swing-.81) + pull*Math.sin(angle-.81)
      }
      materials.glow.uniforms.time.value = t
      materials.glow.uniforms.pace.value = id==='court' ? .75 : .17
      materials.glow.uniforms.hue.value.copy(current.light).multiplyScalar(.44+.34*opened)
      const [x,z] = rooms[id].gate
      const d = id==='altar' ? 5.8 : 2.28
      for (const side of sides) keepLit(x+side*d,2.55,z+.43,current.light,18+9*opened,8)
      materials.light.emissive.copy(current.light)
      materials.light.emissiveIntensity = 2.25+.21*Math.sin(2.4*t)+1.9*lift
      return current
    },
    dispose() { Object.values(materials).forEach(m=>m.dispose()) }
  }
}
