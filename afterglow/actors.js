// Afterglow's cast. Build each costume once, in joint-local coordinates. Each
// costume stays in one indexed draw as the number of layers grows.
import * as THREE from 'three'
import { JointPalette } from './shutter.js'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'

const { PI, cos, sin, abs, min, max } = Math
const { lerp, clamp, smoothstep } = THREE.MathUtils
const V = THREE.Vector3
const tau = 2 * PI
const X = [PI / 2, 0, 0], Z = [0, 0, PI / 2]
const origin = [0, 0, 0]
// Saturated shadow colors below the ceramic and cotton highlights keep
// the suit readable against both the apricot sunset and the blue labs.
const silk = [.82,0,.19], textile = [.79,0,.045], enamel = [.467,.071,.019]
const steel = [.46,.23,0], rubber = [.69,.025,0], wax = [.43,.054,.055]
const brass = 0xe39849, slate = 0x5c809d, bone = 0xedca98
const glass = [.27,.14,.09], led = [.46,.04,1.5], hot = [.42,.05,2.94]
const ink = 0x263958, coal = 0x344c70, petrol = 0x21738a
const cream = 0xffefcd, silver = 0x9fc2cd, gold = 0xffc039, citrus = 0xff781a
const red = 0xf4472b, wine = 0xb62940, cyan = 0x42faff
const sides = [-1, 1]
// Rows 7 and 8 bound the reflective stripe near the forked end.
const hem = [0,.1,.23,.37,.52,.65,.76,.774,.835,.849,.92,1]
const ribbonLength = side => side<0 ? .68 : .458

// The costumes are rigid at each joint. Reuse Three's skeleton upload and
// CPU skinning, but sample one bone matrix per vertex instead of four in
// both the color and shadow passes. See rig() for the identity bind pose.
function singleJoint(shader) {
  const skin = code => '\n#ifdef USE_SKINNING\n' + code + '\n#endif\n'
  shader.vertexShader = shader.vertexShader
    .replace('#include <skinbase_vertex>', skin('mat4 pose = getBoneMatrix(skinIndex.x);'))
    .replace('#include <skinnormal_vertex>', skin('objectNormal = mat3(bindMatrixInverse) * (mat3(pose) * objectNormal);'))
    .replace('#include <skinning_vertex>', skin('transformed = (bindMatrixInverse * (pose * vec4(transformed, 1.0))).xyz;'))
}
const depth = new THREE.MeshDepthMaterial()
depth.onBeforeCompile = singleJoint

// Broad satin highlights over painted equipment. Keep the roughness
// stable at shoulder distance and let the scene's daylight supply the rim.
// Per-vertex finishes let the crew share a draw across cloth, painted
// alloy, visor glass, and lamps. Preserve MeshStandard lighting and shadows.
function paint(emissive) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, emissive })
  m.onBeforeCompile = shader => {
    singleJoint(shader)
    shader.vertexShader = 'attribute vec3 finish; varying vec3 varnish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        varnish = finish * vec3(1.,1.,4.);
      `)
    shader.fragmentShader = 'varying vec3 varnish;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = varnish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = varnish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += varnish.z * diffuseColor.rgb;')
  }
  return m
}

const regular = paint(0x000000), impact = paint(0xd25926), warn = paint(0x761428)

// Most buckle, cuff and barrel profiles repeat. Share the contours
// across outfits and weapon tiers to avoid repeating trigonometry on boot.
const profiles = new Map()
function contour(n,shape) {
  const key = n + shape*.5 // shape ranges from zero to one
  let path = profiles.get(key)
  if(!path) {
    const power = x => abs(x)<1e-7 ? 0 : Math.sign(x)*abs(x)**shape
    path = new Float32Array(n*2)
    for (let i=0;i<n;i++) {
      const a = (i+(n===4 && shape<.5 ? .5 : 0))*tau/n
      path[i*2] = power(sin(a))
      path[i*2+1] = power(cos(a))
    }
    profiles.set(key,path)
  }
  return path
}

// A ring is [y, width radius, depth radius, offsetX, offsetZ, color]. Rounded
// rectangles and cloth folds use the same swept surface as the anatomy.
function sculpt(coarse = false, distant = false) {
  const pos = [], rgb = [], joins = [], finish = [], faces = [], bones = []
  const parts = [], clothRows = []
  const color = new THREE.Color(), transform = new THREE.Quaternion(), rotator = new THREE.Euler(), p = new V()

  function joint(name, parent, x = 0, y = 0, z = 0) {
    bones.push({ name, parent, x, y, z })
  }

  function shell(tint, rings, mat = textile, n = 12, at = origin, rot = origin, shape = 1) {
    if (distant) n = max(3,Math.round(n*.434))
    else if (coarse) n = shape<.81 ? max(4,4*Math.round(n*.146)) : max(4, Math.round(n * .53))
    color.setHex(tint)
    if (rot !== origin) transform.setFromEuler(rotator.set(...rot))
    const start = pos.length / 3, path = contour(n,shape)
    parts.push(start,max(0,bones.length-1))
    // End each thorn or talon in one vertex. A tiny cylindrical cap
    // costs as much as the entire facet below it and softens the point.
    const last=rings.length-1
    const pointed = ([,w,d=w],[,next])=>shape===1 && w<.009 && d<.023 && next>1.5*w
    const bottom=pointed(rings[0],rings[1]), top=pointed(rings[last],rings[last-1])
    let prev=start
    for (let r = 0; r <= last; r++) {
      const [y, w, d = w, x = 0, z = 0, paint] = rings[r]
      if (paint!==undefined) color.setHex(paint)
      const point = r===0 && bottom || r===last && top
      const row=pos.length/3
      for (let i = 0; i < (point ? 1 : n); i++) {
        const u=point ? 0 : path[2*i], v=point ? 0 : path[2*i+1]
        p.set(x+w*u, y, z+d*v)
        if (rot !== origin) p.applyQuaternion(transform)
        pos.push(p.x + at[0], p.y + at[1], p.z + at[2])
        // Pale central veins taper into darker edges on the waxy petals.
        let shade = .68+.37*r/last
        if(mat===wax) shade *= point ? 1.29 : .66+.68*v*v
        rgb.push(color.r * shade, color.g * shade, color.b * (.81*shade+.17))
        finish.push(Math.round(255*mat[0]),Math.round(255*mat[1]),Math.round(63.75*mat[2]))
        joins.push(max(0, bones.length - 1), 0, 0, 0)
      }
      if(r) for(let i=0;i<n;i++) {
        const k=(i+1)%n
        if(point) faces.push(prev+i,prev+k,row)
        else if(bottom && r===1) faces.push(prev,row+k,row+i)
        else faces.push(prev+i,prev+k,row+i,prev+k,row+k,row+i)
      }
      prev=row
    }
    for (let i = 1; i < n - 1; i++) {
      if(!bottom) faces.push(start,start+i+1,start+i)
      if(!top) faces.push(prev,prev+i,prev+i+1)
    }
  }

  function box(tint, x, y, z, w, h, d, mat = enamel, rot = origin) {
    const a = w / 2, b = h / 2, c = d / 2, e = min(a, b, c) * .34
    // Flat stitch lines and fast-mode clips need only two profile rings.
    if(coarse || e<.0048)
      return shell(tint,[[-b,a,c],[b,a,c]],mat,4,[x,y,z],rot,.08)
    shell(tint, [[-b, a-e, c-e], [-b+e, a, c], [b-e, a, c], [b, a-e, c-e]],
      mat, 8, [x, y, z], rot, .21)
  }

  function oval(tint, x, y, z, w, h, d, mat = textile, rot = origin, n = 12) {
    const count = coarse ? 3 : 6
    const rings = []
    for (let i = 0; i <= count; i++) {
      const a = (i / count - .5) * 2.91
      rings.push([h * sin(a), w * cos(a), d * cos(a)])
    }
    shell(tint, rings, mat, n, [x, y, z], rot)
  }

  function drum(tint, x, y, z, radius, length, mat = steel, rot = X, n = 12) {
    const a = length * .5, e = min(a * .23, radius * .12)
    if (coarse || min(a,radius)<.013)
      return shell(tint,[[-a,radius],[a,radius]],mat,coarse ? n : min(n,10),[x,y,z],rot)
    shell(tint, [[-a, radius-e], [-a+e, radius], [a-e, radius], [a, radius-e]],
      mat, n, [x, y, z], rot)
  }

  // Convex cut panels in the local XY plane. A second ring catches a
  // highlight on the bevel, independent of the silhouette's corner angles.
  function panel(tint, path, at, thickness, mat = enamel, rot = origin, bevel = .1) {
    const n = path.length, first = pos.length/3
    parts.push(first,max(0,bones.length-1))
    let cx=0, cy=0, area=0
    for (let i=0;i<n;i++) {
      const [x,y] = path[i], [u,v] = path[(i+1)%n]
      cx += x/n
      cy += y/n
      area += x*v-y*u
    }
    transform.setFromEuler(rotator.set(...rot))
    color.setHex(tint)
    const last = coarse || thickness<.014 ? 1 : 3
    for (let r=0;r<=last;r++) {
      const k = last===3 && (r===0 || r===3) ? 1-bevel : 1
      const shade = last===3 ? [.61,.8,1.12,.98][r] : r ? 1 : .69
      for (let i=0;i<n;i++) {
        const [x,y] = path[area>0 ? i : n-1-i]
        p.set(lerp(cx,x,k),lerp(cy,y,k),thickness * (r/last-.5)).applyQuaternion(transform)
        pos.push(p.x+at[0],p.y+at[1],p.z+at[2])
        rgb.push(color.r*shade,color.g*shade,color.b*shade)
        finish.push(Math.round(255*mat[0]),Math.round(255*mat[1]),Math.round(63.75*mat[2]))
        joins.push(max(0,bones.length-1),0,0,0)
        if (r) {
          const a = first + (r-1)*n+i, b = a+1-(i===n-1 ? n : 0)
          faces.push(a,b,a+n,b,b+n,a+n)
        }
      }
    }
    const end = first+last*n
    for(let i=1;i<n-1;i++) faces.push(first,first+i+1,first+i,end,end+i,end+i+1)
  }

  // Each cloth cross-section is one joint. Connecting neighboring rows
  // in the same surface keeps the hem watertight while the wave travels,
  // without adding a second joint lookup for any vertex on the outfit.
  function streamer(s) {
    const tint = s<0 ? citrus : red
    const len = ribbonLength(s)
    const start = pos.length/3, base = bones.length, rows=[]
    for(let i=0;i<hem.length;i++) {
      const t = hem[i]
      const width = (.049+.061*smoothstep(t,0,.32)-.02*smoothstep(t,.65,1))*(s<0 ? 1 : .72)
      joint('hem'+s+'_'+i,'neck')
      rows.unshift([-len*t,width,.013,0,0,i===7 || i===8 ? cream : tint])
    }
    shell(tint,rows,silk,10)
    const n=(pos.length/3-start)/rows.length
    for (let k=start; k<pos.length/3; k++) {
      const i = hem.length-1-Math.floor((k-start)/n)
      const angle = (k-start)%n*tau/n, a=sin(angle)
      const t = hem[i], j=k*3
      joins[4*k] = base+i
      clothRows.push(j+1,len*t)
      pos[j+1] += .027*a*t*t + (i===hem.length-1 ? .039*(1-abs(a)) : 0)
      pos[j+2] += a*a*.023
      rgb[j+1] *= .92+.42*a
      rgb[j+2] *= .82+.53*a
    }
  }

  function bake(motion) {
    const geo = new THREE.BufferGeometry()
    const normals = motion.finish(pos,faces,parts,rgb)
    // Keep the scarf stretched for its normals. Center each row on the
    // driving joint only when all surface attributes are ready to upload.
    for(let i=0;i<clothRows.length;i+=2) pos[clothRows[i]]+=clothRows[i+1]
    // Joint-local coordinates stay within one metre. Half precision keeps
    // sub-millimetre spacing and HDR color where the host supports it.
    const Attribute = typeof Float16Array === 'function' ? THREE.Float16BufferAttribute : THREE.Float32BufferAttribute
    geo.setAttribute('position',new Attribute(pos,3))
    geo.setAttribute('color',new Attribute(rgb,3))
    // One byte per finish channel. Emission is stored over [0,4].
    geo.setAttribute('finish', new THREE.Uint8BufferAttribute(finish,3,true))
    if (bones.length) {
      const weights = new Uint8Array(joins.length)
      for (let i = 0; i < weights.length; i += 4) weights[i] = 1
      geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joins, 4))
      geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4))
    }
    geo.setIndex(faces)
    geo.setAttribute('normal',new THREE.BufferAttribute(normals,3,true))
    return { geo, bones }
  }

  return { joint, shell, oval, drum, box, panel, streamer, bake }
}

// The color mesh includes tiny seams and hardware well below one shadow
// texel. Fit one convex volume per rigid joint, then concatenate the hulls
// into one shadow-only skin. The original bone palette drives both meshes.
// Sample extrema in 42 directions. Only the support vertices reach
// Quickhull, bounding startup work even on a heavily tessellated helmet.
const directions=(()=>{
  const dirs = new Map()
  const shape = new THREE.IcosahedronGeometry(1,1)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const v=new V().fromBufferAttribute(p,i)
    dirs.set(v.toArray().join(','),v)
  }
  shape.dispose()
  return [...dirs.values()]
})()
function casterGeometry(model) {
  const {position,skinIndex}=model.geo.attributes
  const groups=model.bones.map(()=>[])
  // Widen packed halves once before testing each point in 42 directions.
  const coords=position.isFloat16BufferAttribute ? new Float32Array(position.array) : position.array
  for(let i=0;i<position.count;i++) groups[skinIndex.getX(i)].push(i)
  // A coarser set of support directions preserves the major limb shapes
  // on distant infected and keeps their shadow casters small.
  const samples = model.bones.some(b => b.name==='jaw')
    ? directions.filter(v=>abs(v.x*v.y*v.z)<1e-5) : directions
  const positions=[], joints=[], faces=[]
  const ids=new Map()
  const hull=new ConvexHull()
  for(let j=0;j<groups.length;j++) {
    const pts=groups[j]
    // The subpixel indicators sit on a larger shadow-casting pack.
    if(pts.length<4 || /^(hem|pulse|vital|cell|aerial)/.test(model.bones[j].name)) continue
    const extrema=new Set()
    for(const dir of samples) {
      let max=-Infinity, winner
      for(const i of pts) {
        const value=dir.x*coords[i*3]+dir.y*coords[i*3+1]+dir.z*coords[i*3+2]
        if(value>max) { max=value; winner=i }
      }
      extrema.add(winner)
    }
    if(extrema.size<4) continue
    hull.setFromPoints(Array.from(extrema,i=>new V().fromBufferAttribute(position,i)))
    for(const face of hull.faces){
      let edge=face.edge
      do {
        const v=edge.head().point
        let index=ids.get(v)
        if(index===undefined){
          index=positions.length/3
          ids.set(v,index)
          positions.push(v.x,v.y,v.z)
          joints.push(j,0,0,0)
        }
        faces.push(index)
        edge=edge.next
      } while(edge!==face.edge)
    }
  }
  // The streaming scarf has no rigid volume. A two-vertex strip per
  // control row shares the same shadow draw and joint palette as the suit.
  for(const side of sides) {
    const base=model.bones.findIndex(b=>b.name==='hem'+side+'_0')
    if(base<0) continue
    const width=side<0 ? .087 : .063
    for(let i=0;i<hem.length;i++){
      const n=positions.length/3
      positions.push(-width,0,0,width,0,0)
      joints.push(base+i,0,0,0,base+i,0,0,0)
      if(i) faces.push(n-2,n-1,n,n,n-1,n+1)
    }
  }
  const geo=new THREE.BufferGeometry()
  const weights=new Uint8Array(joints.length)
  for(let i=0;i<joints.length;i+=4) weights[i]=1
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('skinIndex',new THREE.Uint8BufferAttribute(joints,4))
  geo.setAttribute('skinWeight',new THREE.Uint8BufferAttribute(weights,4))
  geo.setIndex(faces)
  return geo
}

function rig(model) {
  const root = new THREE.SkinnedMesh(model.geo, regular)
  root.receiveShadow = true
  root.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 1.65)
  const j = {}
  const bones = model.bones.map(({ name, parent, x, y, z }) => {
    const joint = j[name] = new THREE.Bone()
    joint.name = name
    joint.position.set(x, y, z)
    const anchor = parent ? j[parent] : root
    anchor.add(joint)
    return joint
  })
  // Positions are already in each joint's space, so bind with identity
  // inverses. A conventional bind would subtract the rest offsets twice.
  const inverses = bones.map(() => new THREE.Matrix4())
  root.bind(new JointPalette(bones, inverses), new THREE.Matrix4())
  const caster = new THREE.SkinnedMesh(model.caster ??= casterGeometry(model), regular)
  caster.name = 'silhouette'
  caster.layers.set(1)
  caster.castShadow = true
  caster.customDepthMaterial = depth
  caster.boundingSphere = root.boundingSphere
  caster.bind(root.skeleton,root.bindMatrix)
  root.add(caster)
  // Resolve joint names once, outside the crowd animation loop.
  const limbs = sides.map(s => ({
    s, thigh: j['thigh'+s], shin: j['shin'+s], foot: j['foot'+s],
    upper: j['upper'+s], lower: j['lower'+s], hand: j['hand'+s],
    cell: j['cell'+s], claw: j['claw'+s], flap: j['flap'+s],
    ribbon: j.neck && hem.map((_,i) => j['hem'+s+'_'+i])
  }))
  return { root, j, limbs, caster }
}

// Ember, a wildfire rescue pilot. The helmet has a flared neck guard,
// inset visor, side intercoms and a high-visibility ridge along the crown.
function pilot(motion,fast = false) {
  const { joint, shell, oval, drum, box, panel, streamer, bake } = sculpt(fast)
  joint('pelvis', null, 0, .95, 0)
  shell(petrol,[[-.14,.128,.094],[-.101,.169,.119],[-.067,.183,.128,0,.009],
    [-.028,.184,.126,0,.008],[.021,.179,.124],[.073,.164,.116]],textile,20)
  shell(ink,[[.005,.174,.117],[.013,.192,.134],[.039,.198,.139],[.073,.191,.131],
    [.085,.178,.117]],rubber,20)
  // Padded webbing and a single asymmetric emergency kit keep the belt
  // legible when the camera pulls back during sprint and slide.
  for(const s of sides) {
    const a = [0,.91*s,.127*s]
    box(coal,.167*s,.023,.079,.104,.109,.073,textile,a)
    box(petrol,.187*s,.047,.096,.105,.052,.06,textile,a)
    box(silver,.212*s,.031,.119,.027,.043,.021,steel,a)
    box(coal,.135*s,.047,-.113,.071,.086,.061,rubber,[.16,-s*.71,s*.094])
    box(citrus,.154*s,.054,-.142,.042,.04,.019,enamel,[.16,-s*.71,s*.094])
  }
  box(ink,.012,.022,.131,.241,.092,.055,textile)
  for(let i=0;i<2;i++) {
    const x = .053+.058*i
    shell(petrol,[[-.049,.024],[-.027,.027],[.035,.028],[.051,.027],
      [.055,.025,.025,0,0,citrus],[.078,.023],[.087,.014,.014,0,0,cream]],enamel,10,[x,0,.157])
  }
  box(ink,.082,.021,.179,.129,.043,.025,rubber)
  for(const s of sides) {
    box(brass,.082+s*.042,.021,.194,.016,.047,.01,steel)
    if(!fast) {
      box(silver,-.052+s*.052,.021,.186,.007,.072,.011,textile)
      box(ink,.218*s,.032,.127,.015,.021,.018,rubber,[0,.91*s,0])
    }
  }
  box(slate,-.052,.021,.147,.139,.121,.076,textile)
  panel(petrol,[[-.073,.039],[.073,.039],[.059,-.019],[0,-.057],[-.059,-.019]],
    [-.051,.046,.185],.029,textile,[.24,0,0])
  box(ink,-.051,.002,.199,.041,.069,.009,rubber)
  panel(cream,[[-.029,0],[0,.018],[.029,0],[0,-.018]],[-.051,.025,.205],.01,enamel)
  const lock = [[-.062,.022],[-.044,.043],[.044,.043],[.062,.022],[.052,-.039],[-.052,-.039]]
  panel(silver,lock,[0,.045,-.148],.033,steel,[0,PI,0])
  box(ink,0,.047,-.167,.096,.053,.014)
  box(brass,0,.047,-.175,.071,.025,.008)
  joint('spine','pelvis',0,.067,0)
  // Overlap the belt with a flexible undersuit. Terminate it inside the
  // coat, so no buried vest panel can poke through a twist of the waist.
  shell(ink,[[-.048,.149,.104],[.022,.173,.127],[.084,.17,.106]],textile,20)
  shell(wine,[[.013,.162,.119],[.038,.183,.142],[.067,.175,.131],[.08,.18,.127]],textile,20)
  shell(red,[
    [.048,.165,.125],[.079,.191,.141],[.096,.192,.144],[.117,.181,.138],
    [.137,.179,.133],[.15,.183,.138],[.179,.17,.129],[.2,.182,.137],[.244,.195,.141],
    [.286,.207,.144],[.354,.239,.157],[.43,.247,.154],[.467,.211,.128],[.518,.141,.11]
  ],textile,24)
  // Angled kidney pads and ceramic cuirass beneath the harness.
  shell(ink,[[.176,.174,.126],[.214,.201,.147],[.259,.21,.144],[.33,.236,.154],
    [.411,.249,.155],[.461,.23,.128],[.487,.193,.116]],rubber,20,origin,origin,.83)
  for(let i=0;i<3;i++) {
    const y = .121+.056*i
    panel(i===2 ? slate : coal,[[-.109,.028],[.109,.028],[.095,-.018],[0,-.039],[-.095,-.018]],
      [0,y,-.136-i*.004],.028,rubber,[.09,PI,0])
  }
  shell(cream,[[.228,.076,.039,0,-.14],[.284,.168,.047,0,-.128],
    [.366,.197,.063,0,-.124],[.427,.161,.043,0,-.122],[.441,.104,.022,0,-.116]],
    enamel,16,origin,origin,.64)
  box(coal,0,.348,-.186,.109,.063,.014)
  for (const s of sides) {
    box(red,.015*s,.347,-.195,.016,.054,.009,enamel,[0,0,.57*s])
    shell(coal,[[.179,.024,.028,.124*s,-.096],[.292,.036,.031,.159*s,-.133],
      [.372,.033,.033,.176*s,-.132],[.463,.027,.029,.16*s,-.077],[.496,.03,.03,.144*s,.012]],
      textile,10,origin,origin,.36)
    // The harness crosses both shoulder seams and runs continuously
    // from the chest clasp to the top bar behind the life support unit.
    shell(coal,[[.057,.036,.034,.169*s,.134],[.113,.039,.044,.16*s,.148],
      [.229,.038,.046,.159*s,.137],[.342,.034,.043,.171*s,.142],
      [.426,.044,.039,.173*s,.132],[.478,.041,.043,.169*s,.095],
      [.509,.03,.052,.146*s,.027]],textile,10,origin,origin,.59)
    box(coal,s*.165,.424,.187,.072,.069,.161,rubber,[-.17,0,-.14*s])
    box(silver,s*.161,.458,.185,.065,.025,.107,steel,[-.21,0,-.14*s])
    // Adjustable flank webbing with a two-piece side release buckle.
    box(ink,s*.184,.176,.028,.049,.078,.284,textile,[.153,.083*s,-.061*s])
    box(slate,s*.205,.176,.031,.043,.068,.152,enamel,[.153,.083*s,-.061*s])
    box(brass,s*.228,.171,.053,.023,.059,.049,steel,[.153,.083*s,-.061*s])
    if(!fast) for(const r of sides)
      box(coal,s*.239,.173+r*.012,.054,.009,.012,.027,rubber,[.153,.083*s,0])
    box(silver,.164*s,.32,-.162,.062,.053,.014,steel,[0,-s*.305,-s*.148])
    box(ink,.164*s,.32,-.17,.042,.022,.014,enamel,[0,-s*.305,-s*.148])
    // A curved saddle follows the spine. Long panels carry the same
    // tapered white rescue stripe as the crown and the shoulder guards.
    shell(petrol,[[.086,.016,.038,.143*s,.096],[.137,.033,.072,.169*s,.106],
      [.215,.044,.081,.183*s,.116],[.347,.052,.089,.192*s,.109],
      [.418,.043,.074,.174*s,.122],[.464,.025,.042,.156*s,.133]],rubber,12)
    shell(coal,[[.098,.021,.034],[.158,.039,.066],[.358,.043,.089],[.432,.037,.061],
      [.477,.016,.034]],rubber,12,[s*.153,0,.182],origin,.64)
    shell(red,[[.119,.019,.038,.158*s,.187],[.173,.031,.063,.181*s,.196],
      [.244,.036,.07,.189*s,.2],[.355,.035,.069,.186*s,.195],
      [.419,.028,.056,.172*s,.192],[.454,.014,.028,.137*s,.196]],enamel,12,origin,origin,.71)
    shell(cream,[[.156,.01,.018,.186*s,.229],[.189,.024,.036,.191*s,.239],
      [.243,.022,.029,.195*s,.247],[.357,.017,.027,.19*s,.242],
      [.405,.022,.034,.177*s,.227],[.427,.009,.016,.164*s,.225]],enamel,12)
    panel(ink,[[-.026,-.052],[.021,-.029],[.025,.041],[-.012,.053],[-.03,.031]],
      [.195*s,.305,.265],.021,rubber,[-.062,s*.255,0])
    box(cyan,.198*s,.302,.278,.014,.054,.009,led,[-.062,s*.255,-s*.083])
    for(const y of [.172,.399]) {
      box(citrus,s*.15,y,.234,.073,.034,.083,enamel,[0,s*.135,s*.211])
      if(!fast) drum(coal,s*.162,y,.274,.011,.01,rubber,X,8)
    }
    if(!fast) {
      for(let i=-1;i<=1;i++)
        box(ink,.214*s,.253+i*.017,.215,.017,.008,.068,rubber,[.16,s*.22,.093*s])
      box(gold,.198*s,.366,.265,.034,.016,.008,enamel,[0,.24*s,.19*s])
    }
  }
  box(ink,0,.28,.157,.306,.385,.133,rubber)
  box(petrol,0,.28,.226,.286,.348,.024,enamel)
  joint('pack','spine',0,.28,.243)
  // Fit the indicator windows on the Bloodshot pack. Moving an inactive
  // lamp just behind the bezel keeps both strips in the main draw.
  for (let i = 0; i < 3; i++) {
    joint('pulse'+i,'pack',(i-1)*.033,.161,.116)
    box(cyan,0,0,0,.019,.012,.004,led)
    joint('vital'+i,'pack',(i-1)*.033,-.161,.116)
    box(gold,0,0,0,.019,.012,.004,led)
  }

  joint('neck','spine',0,.507,-.012)
  shell(ink,[[-.061,.11,.114],[.041,.127,.112],[.144,.097,.101,0,-.011]],rubber,18)
  // Scarf flares over the harness and twists under the jaw.
  shell(wine,[[-.077,.172,.138],[-.046,.222,.182],[-.017,.224,.193,0,.012,red],[.031,.167,.139]],
    silk,24,origin,[.027,0,-.147])
  shell(red,[[-.038,.18,.146],[-.022,.213,.187],[.008,.217,.183,0,.009,citrus],
    [.038,.184,.151],[.056,.144,.135]],silk,24,[0,.004,0],[.14,-.03,.124])
  shell(citrus,[[.007,.151,.141],[.034,.186,.161],[.057,.176,.148,0,.008,gold],
    [.084,.128,.123]],silk,24,[0,.013,.005],[-.137,0,-.064])
  shell(red,[[-.081,.034,.051],[-.058,.074,.061],[-.004,.064,.075,0,0,citrus],[.035,.027,.057]],
    silk,14,[-.143,.038,.139],[.11,0,.9])
  for (const s of sides) streamer(s)

  // A pressure hood and mirrored wraparound face shield beneath a
  // two-piece rescue shell. Vents and seals sit on the bevel of the jaw.
  joint('head','neck',0,.184,-.033)
  shell(ink,[[-.142,.079,.092,0,-.031],[-.111,.111,.12,0,-.017],[-.052,.133,.136],
    [.044,.134,.146],[.107,.097,.105]],rubber,20,origin,origin,.79)
  shell(0x083040,[[-.086,.067,.046,0,-.101],[-.053,.122,.078,0,-.079],
    [-.012,.14,.099,0,-.079],[.041,.132,.099,0,-.076],[.059,.12,.086,0,-.064]],
    glass,24,origin,origin,.76)
  shell(ink,[[-.143,.071,.074,0,-.076],[-.107,.101,.094,0,-.083],
    [-.062,.105,.069,0,-.099],[-.033,.031,.036,0,-.129]],rubber,16,origin,origin,.66)
  panel(slate,[[-.065,.012],[-.024,.044],[.024,.044],[.065,.012],[.039,-.043],[-.039,-.043]],
    [0,-.097,-.175],.031,steel,[.25,PI,0])
  for(let i=-2;i<=2;i++) box(ink,i*.017,-.098,-.191+.001*i*i,.01,.049,.009,rubber,[.25,0,-.11*i])
  for(const s of sides) {
    panel(cyan,[[-.049,-.006],[.03,-.009],[.053,.008],[-.035,.006]],
      [s*.066,-.018,-.174],.007,hot,[0,PI-s*.295,-s*.121])
    panel(cream,[[-.036,-.023],[.053,-.037],[.068,.003],[.018,.038],[-.055,.028]],
      [s*.106,-.084,-.102],.029,enamel,[.22,PI-s*.96,s*.4])
    drum(ink,s*.108,-.097,-.116,.039,.041,rubber,[0,0,PI/2],14)
    drum(citrus,s*.13,-.097,-.116,.031,.012,steel,Z)
    drum(slate,s*.138,-.097,-.116,.025,.009,steel,Z)
    for(let i=-1;i<=1;i++) box(ink,s*.143,-.097+.009*i,-.116,.005,.005,.035,rubber,[-.36,0,0])
  }

  // Swept ceramic crown with a deep neck guard. The upper shell
  // shifts aft, leaving room for the brow and the aerodynamic crest.
  shell(ink,[[-.119,.073,.067,0,.072],[-.085,.121,.083,0,.081],[-.032,.132,.11,0,.061],
    [.014,.145,.119,0,.041],[.07,.11,.094,0,.021]],rubber,24,origin,origin,.74)
  shell(cream,[[-.097,.067,.046,0,.099],[-.075,.118,.072,0,.094],
    [-.041,.139,.102,0,.077],[.012,.148,.107,0,.073],[.046,.136,.104,0,.048]],
    enamel,24,origin,origin,.77)
  shell(wine,[[-.002,.146,.146,0,.023],[.025,.165,.193,0,-.009],
    [.047,.157,.187,0,-.012]],rubber,24,origin,[.071,0,0],.76)
  shell(red,[[.006,.144,.154,0,.024],[.024,.156,.176,0,.006],
    [.057,.159,.172,0,.003],[.092,.148,.148,0,.014],[.131,.122,.115,0,.032],
    [.149,.084,.082,0,.033],[.159,.047,.048,0,.025]],enamel,32,origin,origin,.77)
  shell(citrus,[[.022,.167,.196,0,-.013],[.037,.169,.198,0,-.012],
    [.046,.156,.172,0,-.014]],enamel,24,origin,[.082,0,0],.72)
  // The ivory stripe rises off the shell at the back of the crown.
  shell(cream,[[-.193,.021,.009,0,.047],[-.174,.05,.021,0,.081],
    [-.129,.059,.029,0,.128],[-.075,.054,.028,0,.149],[-.009,.045,.02,0,.156],
    [.065,.037,.024,0,.148],[.129,.035,.022,0,.118],[.18,.044,.013,0,.07],
    [.195,.039,.009,0,.057]],enamel,14,origin,[-PI/2,0,0],.65)
  panel(petrol,[[-.104,.009],[-.078,.042],[.078,.042],[.104,.009],[.083,-.028],
    [.048,-.046],[-.048,-.046],[-.083,-.028]],[0,-.035,.175],.021,rubber,[.098,0,0])
  // The 07 remains broad enough to read in the shoulder view.
  for(const s of sides) {
    box(cream,-.049+s*.014,-.035,.192,.009,.039,.01)
    box(cream,-.049,-.035+s*.018,.193,.035,.009,.009)
    box(cyan,.051,-.035+.011*s,.191,.042,.01,.008,led)
  }
  box(cream,-.006,-.017,.194,.031,.011,.008)
  box(cream,-.005,-.035,.192,.01,.041,.01,enamel,[0,0,-.35])
  for(const s of sides) {
    const hinge = [0,PI*.5*s,0]
    drum(ink,s*.132,-.023,.017,.067,.047,rubber,Z,16)
    panel(cream,[[-.059,.029],[-.018,.067],[.044,.052],[.06,.009],[.044,-.063],[-.027,-.063]],
      [s*.154,-.026,.018],.032,enamel,hinge)
    drum(petrol,s*.171,-.022,.016,.047,.015,enamel,Z,16)
    drum(cyan,s*.182,-.022,.016,.029,.011,led,Z,16)
    drum(ink,s*.189,-.022,.016,.018,.01,rubber,Z,12)
    if(!fast) {
      const slope=[-.46,s*.494,-s*.277]
      panel(wine,[[-.031,-.012],[-.023,.021],[.031,.012],[.027,-.013]],
        [.064*s,.071,.153],.008,rubber,slope)
      for(const r of sides)
        box(gold,s*(.065+r*.011),.073-.003*r,.158-.006*r,.011,.016,.007,enamel,slope)
      drum(slate,.113*s,-.041,.145,.012,.017,steel,[PI/2,s*.662,0],8)
    }
    // Low, curved fins sweep back over the temples.
    shell(wine,[[.022,.011,.04,s*.142,.062],[.053,.032,.057,s*.126,.071],
      [.081,.037,.047,s*.11,.09],[.107,.034,.027,s*.082,.116]],
      rubber,12)
    shell(citrus,[[.034,.019,.049,s*.142,.063],[.07,.032,.047,s*.134,.083],
      [.106,.028,.036,s*.112,.102],[.129,.006,.021,s*.079,.137]],enamel,12)
    shell(cream,[[.052,.008,.029,s*.153,.058],[.086,.019,.034,s*.132,.109],
      [.108,.019,.018,s*.098,.136],[.121,.008,.009,s*.079,.139]],enamel,9)
  }
  joint('aerial','head',-.146,-.023,.025)
  drum(coal,0,.101,0,.01,.202,rubber,origin)
  drum(cyan,0,.205,0,.009,.028,led,origin)
  for (const s of sides) {
    joint('upper'+s,'spine',s*.256,.414,0)
    // Compression liner, bunched work shirt and an offset floating
    // pauldron. The hard cap follows the deltoid through the arm IK.
    shell(wine,[[-.322,.061,.067],[-.244,.083,.084],[-.189,.091,.084],
      [-.077,.101,.11],[.027,.089,.095],[.063,.052,.061]],textile,16)
    shell(red,[[-.274,.071,.069],[-.249,.084,.087],[-.235,.078,.078],[-.217,.095,.093],
      [-.195,.087,.081],[-.179,.096,.093],[-.155,.1,.097],[-.128,.104,.101],
      [-.086,.1,.106],[-.022,.082,.098]],textile,16,origin,[-.021,0,-.04*s])
    shell(ink,[[-.194,.089,.089],[-.181,.099,.098],[-.143,.108,.105],
      [-.134,.104,.103]],rubber,16,origin,[.028,0,.093*s])
    shell(gold,[[-.172,.104,.102],[-.155,.107,.105]],enamel,16,origin,[.028,0,.093*s])
    const lean = [-.017,0,-.163*s]
    shell(coal,[[-.131,.11,.096],[-.094,.126,.117],[-.013,.123,.116],
      [.053,.092,.086]],rubber,16,origin,lean,.81)
    shell(citrus,[[-.101,.119,.107],[-.088,.133,.116],[-.056,.137,.116]],
      enamel,16,origin,lean,.78)
    shell(s===1 ? cream : red,
      [[-.078,.131,.115],[-.064,.141,.126],[-.014,.145,.132],[.019,.141,.123],
      [.049,.122,.104],[.072,.098,.084],[.09,.053,.052],[.096,.025,.027]],
      enamel,24,origin,lean,.81)
    // A gliding rescue bird is visible over either shoulder. Its wing
    // bars are broad panels, so they stay readable when aiming on mobile.
    const patch = [-.29,.78*s,-.17*s]
    const guard = [[-.083,.019],[-.041,.069],[.032,.064],[.082,.025],
      [.06,-.044],[.008,-.081],[-.056,-.047]]
    panel(s===1 ? cream : wine,guard,[s*.104,.005,.095],.029,enamel,patch,.19)
    const color = s===1 ? red : cream
    panel(color,[[-.067,.036],[-.009,.024],[.012,-.019],[.004,-.047],[-.049,.002]],
      [s*.117,.009,.109],.009,enamel,patch)
    panel(color,[[.067,.036],[.009,.024],[-.012,-.019],[-.004,-.047],[.049,.002]],
      [s*.117,.009,.11],.009,enamel,patch)
    panel(gold,[[-.019,.01],[0,.032],[.019,.01],[0,-.011]],
      [s*.122,.025,.106],.009,enamel,patch)
    const side = [0,PI*.5*s,-.163*s]
    panel(s===1 ? petrol : cream,[[-.042,.031],[.058,.013],[.014,-.031],[-.036,-.026]],
      [s*.137,-.045,-.005],.018,enamel,side)
    for(const r of sides)
      box(s===1 ? silver : red,s*.147,-.043,r*.014,.013,.034,.012,enamel,[-.42,0,-.163*s])

    joint('lower'+s,'upper'+s,0,-.316,0)
    oval(ink,0,0,0,.071,.091,.067)
    shell(coal,[[-.263,.057,.055],[-.203,.063,.066],[-.147,.076,.079],
      [-.083,.087,.086],[-.042,.081,.08],[.003,.06,.063]],rubber,14)
    shell(petrol,[[-.198,.064,.069],[-.185,.072,.078],[-.114,.089,.091],
      [-.064,.094,.093],[-.042,.089,.085]],enamel,14,origin,[.021,0,.039*s],.8)
    panel(ink,[[-.063,.041],[-.038,.075],[.042,.072],[.057,.039],[.043,-.051],
      [.014,-.072],[-.032,-.062]],[s*.081,-.123,0],.017,rubber,[0,PI*.5*s,-s*.12])
    for(let i=-1;i<2;i++) box(i===1 ? cyan : silver,s*(.092+i*.003),-.11+.021*i,0,
      .012,.01,.067,i===1 ? led : steel,[-.23,0,0])
    drum(ink,0,-.23,0,.067,.074,rubber,origin,14)
    drum(brass,0,-.214,0,.072,.022,steel,origin)
    drum(slate,0,-.249,0,.069,.018,rubber,origin)
    joint('hand'+s,'lower'+s,0,-.28,0)
    oval(ink,0,-.024,0,.059,.067,.057,rubber)
    for (let i=0;i<4;i++) {
      box(coal,.008*s,-.06+.021*i,-.042,.083,.019,.046,rubber,[0,-.12*s,-.06*s])
      box(petrol,.047*s,-.06+.021*i,-.028,.018,.018,.038,enamel)
    }
    oval(slate,-s*.045,.007,-.014,.025,.043,.04,rubber,[.4,0,.25*s])

    // Spare cell travels with the support hand from the belt into the
    // receiver. Its joint retracts the geometry between reloads.
    joint('cell'+s,'hand'+s,0,-.023,-.041)
    box(ink,0,0,-.032,.078,.18,.079,steel)
    box(gold,0,-.081,-.035,.087,.036,.088,enamel)
    for(const y of [.019,.052]) box(cyan,.039*s,y,-.039,.008,.012,.045,led)

    joint('thigh'+s,'pelvis',.099*s,0,0)
    shell(petrol,[[-.433,.071,.066],[-.369,.078,.083],[-.347,.088,.093],[-.318,.084,.091],
      [-.288,.091,.099],[-.264,.089,.105],[-.202,.098,.111],[-.137,.108,.117],
      [-.082,.108,.121],[-.057,.116,.12],[-.034,.106,.116],[.046,.074,.079]],
      textile,16)
    // The loaded thigh carries a hard-shell trauma case. The opposite
    // leg has one cinch strap above the knee to break up the silhouette.
    const tilt = [.083,0,.138*s]
    if(s===1) {
      for(const y of [-.247,-.133])
        shell(ink,[[-.019,.111,.119],[.019,.112,.122]],rubber,16,[0,y,0],tilt)
      box(ink,.103,-.184,.004,.081,.191,.146,rubber,[-.063,0,0])
      box(petrol,.134,-.181,.002,.052,.162,.149,textile,[-.063,0,0])
      box(slate,.159,-.144,0,.039,.071,.151,textile,[-.063,0,0])
      box(ink,.175,-.169,0,.022,.088,.043,rubber)
      box(brass,.186,-.168,0,.014,.031,.031,steel)
      for(let i=0;i<3;i++) box(citrus,.121,-.206+.026*i,.077,.031,.012,.014)
    } else {
      shell(ink,[[-.033,.1,.111],[.033,.105,.116]],rubber,16,[0,-.249,0],tilt)
      box(coal,-.099,-.238,.018,.043,.079,.089,rubber,tilt)
      box(citrus,-.119,-.236,.018,.014,.041,.056,enamel,tilt)
    }
    // The coat panels pivot from the belt. Each lip is folded over
    // the dark lining, with a single inset of high-vis material.
    joint('flap'+s,'pelvis',.099*s,0,0)
    const drape=[.088,.203*s,.179*s]
    shell(wine,[[-.202,.024,.016,.055*s,.136],[-.174,.078,.021,.034*s,.14],
      [-.088,.101,.031,.009*s,.118],[-.013,.102,.038,-.012*s,.094],
      [.017,.097,.026,-.017*s,.083]],textile,10,origin,drape)
    shell(citrus,[[-.171,.034,.018,.052*s,.147],[-.156,.071,.021,.034*s,.146],
      [-.149,.079,.022,.028*s,.146,red],[-.096,.096,.028,.011*s,.128],
      [-.032,.108,.029,-.013*s,.106],[.018,.086,.015,-.022*s,.078]],textile,10,origin,drape)
    joint('shin'+s,'thigh'+s,0,-.437,0)
    oval(coal,0,0,0,.097,.114,.095)
    shell(red,[[-.126,.048,.03,0,-.067],[-.086,.092,.065,0,-.064],
      [.037,.094,.068,0,-.068],[.069,.056,.046,0,-.076]],enamel,14)
    box(wine,0,-.033,-.13,.083,.058,.013)
    box(gold,0,-.028,-.14,.047,.013,.009)
    shell(ink,[[-.409,.072,.076],[-.321,.077,.08],[-.212,.089,.098,0,.016],
      [-.123,.101,.104,0,.015],[-.059,.077,.079]])
    shell(wine,[[-.359,.081,.084],[-.219,.098,.109,0,.011],[-.126,.109,.117,0,.013]],enamel)
    drum(coal,0,-.16,.013,.113,.077,rubber,origin)
    drum(citrus,0,-.162,.013,.115,.024,enamel,origin)
    panel(ink,[[-.053,-.051],[-.064,.059],[.064,.059],[.053,-.051],
      [0,-.072]],[0,-.262,.107],.025,rubber,[.18,0,0])
    for(const t of sides) box(bone,t*.022,-.247,.124,.051,.014,.013,enamel,[.18,0,-t*.54])
    joint('foot'+s,'shin'+s,0,-.422,0)
    box(ink,0,-.09,-.053,.191,.058,.347,textile)
    shell(coal,[[-.07,.096,.171,0,-.049],[-.035,.096,.169,0,-.046],
      [.016,.087,.132,0,-.019],[.094,.081,.094,0,.004]],textile,16,origin,origin,.64)
    box(red,0,-.042,-.166,.169,.079,.128)
    box(red,0,-.031,.087,.186,.09,.075)
    box(gold,0,-.037,.125,.115,.032,.01)
  }
  joint('gun','spine')
  return bake(motion)
}

// All three assemblies have their origin at the trigger hand. The barrel
// tip is part of the same specification used by tracers and muzzle flashes.
const tips = [.706, .81, .736]
function weapon(id, level, motion) {
  const { box, drum, bake } = sculpt()
  const trim = [cream, 0x2bb9bf, 0x8357dd, gold][level]
  const light = [cyan, 0x69ffbe, 0xef85ff, 0xffdd6a][level]
  const tint = level ? trim : [citrus, red, cyan][id]
  const end = tips[id]
  box(ink,0,.075,-.121,.096,.126,.48,steel)
  box(coal,0,-.02,.01,.057,.171,.077,textile,[.23,0,0])
  box(coal,0,.068,.112,.078,.058,.097,steel)
  box(petrol,0,.028,.17,.079,.11,.061,enamel,[.14,0,0])
  box(ink,0,.027,.206,.081,.119,.024,textile,[.14,0,0])
  box(level ? ink : cream,0,.107,-.056,.108,.093,.301,enamel)
  for (const s of sides) {
    box(tint,.053*s,.117,-.073,.012,.037,.193)
    for (let i = 0; i < 3; i++) box(ink,.062*s,.118,-.095-.025*i,.008,.043,.012,steel,[.3,0,0])
    drum(silver,.055*s,.101,.047,.013,.012,steel,Z)
  }
  box(ink,0,.157,-.074,.073,.027,.201,steel)
  const lens = .043 + level*.005
  drum(coal,0,.189,-.081,lens,.148,steel)
  drum(light,0,.189,-.006,lens-.012,.009,led)
  drum(ink,0,.189,.001,lens-.022,.009,glass)
  drum(trim,0,.189,-.152,lens+.006,.024)
  drum(petrol,0,.189,-.164,lens-.006,.013,glass)
  drum(cyan,0,.189,-.171,lens-.018,.005,glass)
  // Each upgrade adds readable shapes above the weapon's shoulder line.
  // All the attachments are baked into the gun's existing indexed draw.
  if (level >= 1) {
    drum(trim,0,.189,-.022,lens+.008,.027,enamel,X,16)
    for (const s of sides) {
      box(trim,s*.041,.18,-.084,.032,.078,.142,enamel)
      box(light,s*.058,.183,-.077,.008,.019,.093,led)
      for (let i = 0; i < level; i++)
        box(light,s*(.013+.014*i),.128,.098,.009,.022,.008,hot)
    }
  }
  if (level >= 2) {
    for (const s of sides) {
      const x = s*[.061,.106,.131][id]
      drum(ink,x,.119,-.404,.041,.279,steel)
      drum(trim,x,.119,-.37,.046,.167,enamel)
      drum(light,x,.119,-.276,.037,.025,hot)
      drum(light,x,.119,-.522,.036,.065,led)
      box(trim,s*.061,.223,-.105,.019,.121,.095,enamel,[-.58,0,-.26*s])
      box(light,s*.069,.261,-.129,.021,.022,.097,hot,[-.58,0,-.26*s])
    }
  }
  if (level === 3) {
    drum(gold,0,.189,.009,.043,.012,enamel,X,6)
    drum(ink,0,.189,.015,.035,.013,steel,X,6)
    drum(light,0,.189,.024,.024,.009,hot,X,4)
    for (const s of sides) {
      for (let i = 0; i < 3; i++)
        box(i===1 ? light : gold,s*(.063+i*.013),.196-i*.018,-.25-i*.061,
          .029,.128-i*.02,.042,i===1 ? led : enamel,[-.706,0,-.45*s])
    }
  }
  if (id === 0) {
    box(coal,0,-.053,-.134,.076,.214,.102,steel,[-.20,0,0])
    box(gold,0,-.126,-.148,.082,.027,.109,enamel,[-.20,0,0])
    drum(ink,0,.09,-.42,.051,.515,steel)
    box(petrol,0,.079,-.343,.113,.129,.273)
    box(tint,0,.129,-.347,.117,.047,.276)
    for (let i = 0; i < 5; i++) box(ink,0,.061,-.304-.032*i,.121,.091,.015)
    drum(silver,0,.09,-.495,.067,.048,steel)
    drum(level ? light : gold,0,.09,-.586,.054,.053,level ? led : enamel)
    drum(coal,0,.09,-.66,.062,.092,steel)
  } else if (id === 1) {
    drum(ink,0,.029,-.136,.109,.168,steel,Z,20)
    for (const s of sides) {
      drum(red,s*.089,.029,-.136,.085,.028,enamel,Z)
      drum(cream,s*.104,.029,-.136,.051,.012,steel,Z)
      drum(coal,s*.055,.09,-.511,.055,.594,steel)
      drum(tint,s*.055,.09,-.684,.059,.144)
      drum(silver,s*.055,.09,-.776,.063,.059)
      drum(ink,s*.055,.09,-.806,.046,.009)
    }
    box(red,0,.014,-.362,.165,.093,.232)
    for (let i = 0; i < 6; i++) box(ink,0,.013,-.284-.032*i,.169,.096,.011)
    box(gold,0,.147,-.714,.046,.047,.051)
  } else {
    drum(petrol,0,.086,-.349,.13,.395)
    drum(light,0,.09,-.53,.091,.389,led)
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      box(i % 2 ? cream : silver,.114*sin(a),.09+.114*cos(a),-.512,.072,.054,.312,
        enamel,[0,0,-a])
    }
    for (const z of [-.264,-.351,-.669]) drum(ink,0,.09,z,.149,.048,steel)
    drum(light,0,.09,-.309,.134,.03,led)
    drum(cream,0,.09,-.698,.145,.064)
    drum(coal,0,.09,-.731,.121,.01)
    drum(light,0,.09,-.737,.081,.012,hot)
  }
  if (id === 0) {
    drum(silver,0,.09,-end,.059,.014,steel)
    drum(ink,0,.09,-end-.007,.043,.014,steel)
    drum(0x100c20,0,.09,-end-.013,.027,.011)
  }
  return bake(motion).geo
}

// A compact halligan axe. Extend the hot cutting edge along the swing
// direction and mirror it when the user changes firing shoulders.
function rescueAxe(motion) {
  const { box, shell, drum, bake } = sculpt()
  drum(ink,0,0,-.346,.034,1.06,steel)
  drum(red,0,0,-.51,.04,.46)
  for (const z of [-.77,-.705,-.281,-.151,.124]) drum(gold,0,0,z,.048,.043)
  drum(cyan,0,0,-.645,.043,.057,led)
  drum(coal,0,0,.166,.053,.079)
  const edge = [-PI/2,0,0]
  shell(red,[[-.263,.008,.008,-.205],[-.164,.108,.044,-.079],
    [-.062,.214,.052,-.035],[.019,.224,.054,-.016],[.115,.14,.04,-.101],
    [.225,.01,.009,-.219]],enamel,12,[0,0,-.823],edge,.53)
  shell(cyan,[[-.282,.002,.004,-.206],[-.148,.042,.022,-.229],
    [0,.056,.028,-.254],[.135,.041,.022,-.244],[.246,.003,.004,-.219]],
    hot,12,[0,0,-.823],edge,.41)
  box(coal,0,0,-.823,.151,.149,.184)
  for (const s of sides) {
    drum(gold,0,s*.077,-.823,.06,.017,enamel,origin,8)
    drum(cyan,0,s*.089,-.823,.03,.014,led,origin)
  }
  return bake(motion).geo
}

// Reveal a tapered sweep over the same 120° arc and 2.5 m range as the
// Blood slash. One translucent draw runs only during the active cut.
function bladeTrail() {
  const segments = 36, p = [], c = [], indices = []
  const stops = [[1.15,0],[1.83,.14],[2.29,.41],[2.38,1],[2.5,0]]
  for (let i = 0; i <= segments; i++) {
    const a = PI/3 * (1 - 2*i/segments)
    const taper = sin(PI*i/segments)
    for (const [r, brightness] of stops) {
      const intensity = taper * brightness
      const x = r*sin(a)
      p.push(x,.39*x,-r*cos(a))
      c.push(.48*intensity,intensity,intensity)
    }
    if (i) for (let j = 0; j < stops.length-1; j++) {
      const b = i*stops.length+j, a = b-stops.length
      indices.push(a,b,a+1,b,b+1,a+1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3))
  geo.setIndex(indices)
  const material = new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, toneMapped:false, fog:false,
    blending:THREE.AdditiveBlending, side:THREE.DoubleSide, depthWrite:false, forceSinglePass:true
  })
  const mesh = new THREE.Mesh(geo,material)
  mesh.name = 'Axe sweep'
  function update(phase, direction, y, plunge) {
    mesh.visible = phase>.17 && phase<.77
    if (!mesh.visible) return
    const first = Math.floor(segments*smoothstep(phase,.37,.77))
    const end = Math.ceil(segments*smoothstep(phase,.17,.51))
    const step = (stops.length-1)*6
    geo.setDrawRange(first*step,(end-first)*step)
    // The same tapered sweep turns upright for a falling strike.
    mesh.rotation.z = plunge ? PI*.5 : 0
    if(plunge) {
      mesh.scale.set(.495,.173*direction,.449)
      mesh.position.set(.213*direction,1.079,-.149)
    } else {
      mesh.scale.set(direction,1,1)
      mesh.position.set(0,y,0)
    }
    material.opacity = 1-smoothstep(phase,.42,.77)
  }
  return { mesh, update }
}

// Orient Bloodshot's planar two-bone solution in the parent-space hinge
// frame. Resolve a parallel pole deterministically so a straight-on grab
// never leaves an elbow with a zero-length bend axis.
const down = new V(0,-1,0), ledge = new V()
const line = new V(), bend = new V(), leg = new V(), goal = new V()
const basis = new THREE.Matrix4(), right = new V(), normal = new V()
const inv = new THREE.Quaternion(), q = new THREE.Quaternion(), orient = new THREE.Quaternion()
const parentPose = new THREE.Quaternion()
const euler = new THREE.Euler(), swingPose = new THREE.Euler(0,0,0,'YXZ')

function reach(drive,upper,lower,end,target,poleX,poleY,poleZ,rotation) {
  line.subVectors(target,upper.position)
  const length=line.length()
  const h=drive.solve(length,-lower.position.y,-end.position.y,.011)
  if(length>1e-7) line.multiplyScalar(1/length)
  else line.copy(down)
  bend.set(poleX,poleY,poleZ).addScaledVector(line,-line.dot(bend))
  if(bend.lengthSq()<1e-9) {
    if(abs(line.z)<.95) bend.set(0,0,-1)
    else bend.set(1,0,0)
    bend.addScaledVector(line,-line.dot(bend))
  }
  bend.setLength(h[5])
  leg.copy(line).multiplyScalar(h[4]).add(bend)
  upper.quaternion.setFromUnitVectors(down,leg.normalize())
  leg.copy(line).multiplyScalar(h[6]-h[4]).sub(bend)
  q.setFromUnitVectors(down,leg.normalize())
  // Compose in scratch space. Writing a Bone quaternion also synchronizes
  // its Euler angles, so commit only the final parent-relative rotations.
  lower.quaternion.multiplyQuaternions(parentPose.copy(upper.quaternion).invert(),q)
  end.quaternion.multiplyQuaternions(q.invert(),rotation)
}

let ranger, lightRanger, axe
const guns = []

/** Drive with the Blood player snapshot plus aim [0,1], pitch in radians,
 * and side (-1 left, 1 right). The caller owns root position and yaw.
 * Attach the Bloodshot backpack to pack and read muzzle in world space. */
export function createHero(motion) {
  const drive=motion.allocate(0)
  const { root, j, limbs } = rig(ranger ??= pilot(motion))
  // Auto quality can change during an attack. Cache both resolutions
  // before play so the change is just a pointer swap on that frame.
  lightRanger ??= pilot(motion,true).geo
  if (!guns.length) {
    for (let level = 0; level <= 3; level++)
      for (let id = 0; id < tips.length; id++) guns.push(weapon(id,level,motion))
    axe = rescueAxe(motion)
  }
  const trail = bladeTrail()
  root.add(trail.mesh)
  const gun = j.gun, pelvis = j.pelvis, spine = j.spine
  const muzzle = new THREE.Object3D()
  const mesh = new THREE.Mesh(guns[0], regular)
  mesh.castShadow = mesh.receiveShadow = true
  gun.add(mesh,muzzle)
  root.name = 'Ember'
  function update(state, dt) {
    const { pitch = 0, aim = 0, side = 1, crouch = 0, reload = 0, vy = 0,
      hit = 0, hp = 100, cooldown = 0, level = 0,
      melee = 0, mantle = 0, vault = false } = state
    const { time:t, stride, swing, bob, sway, breath, turnLag, bank, coast,
      shoulder, slide, sprinting, fall, land, dx, dz, acceleration, turn, load,
      grab, cut, recover, plant, rush, push, latch, transfer, across,
      draw, weapon:id, recoil, brace, kick, dive, slam, wallX, wallZ,
      handoff, seat, flinch, strike, port } = drive.step(state,root,dt)
    const plunging = dive > 0 || state.slam > .5
    root.geometry = state.fast ? lightRanger : ranger.geo
    const armed = plunging || melee > 0 && melee < 1
    mesh.geometry = armed ? axe : guns[level*tips.length+id]
    mesh.scale.x = armed ? side : 1
    const arc = slam ? .51+.8*(1-state.slam) : .17+.34*strike
    trail.update(plunging ? arc : melee,side,1.09-.4*crouch,plunging)
    for (let i = 0; i < 3; i++) {
      j['pulse'+i].position.z = cooldown <= 8-4*i ? .116 : .11
      j['vital'+i].position.z = hp > i*100/3 ? .116 : .11
    }
    muzzle.position.set(0,.09,-tips[id])
    root.material = hit > .65 ? warn : regular
    const braced = 1-aim*.76
    const liftToEdge = state.mantleHeight ?? 1.64-1.74*smoothstep(mantle,0,.53)
    const tuck = .752*latch*(1-smoothstep(liftToEdge,.01,1.28))
    const loadFoot = land
    const duck = max(.37*crouch+.126*loadFoot+.077*plant+.096*rush+.051*push+.086*brace+.186*dive+.259*slam,slide*.696)
    const pelvisY = .909-duck-tuck + .006*breath - .031*bob - .014*stride
    const sideLean = (turnLag*.12 - bank*.16)*braced
    const recoilWall=brace*.043+kick*.112
    pelvis.position.set(.024*swing - .09*turn - .022*shoulder + .062*slide*side + .077*dx*rush-.114*side*transfer+wallX*recoilWall-.114*side*dive,
      pelvisY,slide*.046 - .095*plant + .089*dz*rush + .014*coast+.071*latch+wallZ*recoilWall-.047*slam)
    pelvis.rotation.set(-.021*stride+.098*slide,
      -.243*shoulder + swing*.191 - slide*.39*side - .19*dx*stride + .355*turn + .156*plant*side+side*transfer*(vault ? .761 : .272)+side*(.431*dive-.352*slam),
      .069*swing-.07*turn+.183*slide*side + .098*dx*rush-.183*transfer*side-.186*wallX*kick)
    inv.copy(pelvis.quaternion).invert()
    for (const { s, thigh, shin, foot, flap } of limbs) {
      const boot=drive.boots[s===-1 ? 0 : 1]
      const trailing = s===side
      const spread = .179 + .022*abs(dx)*stride + .064*plant + .041*crouch
      let x = boot.x+s*.064*plant
      let y = boot.y + fall*(.198 - s*.096 + clamp(vy*.01,-.048,.048))
      let z = boot.z + s*.176*fall + s*.166*side*plant*(1-stride)
      // Stretch the trailing leg behind a burst. For a slide, plant the
      // lead heel and tuck the trailing foot across the bent knee.
      const strideOut = trailing ? -.462 : .297
      x = lerp(x,spread*s+dx*strideOut,rush)
      y = lerp(y,trailing ? .256 : .159,rush)
      z = lerp(z,dz*strideOut,rush)
      x = lerp(x,(trailing ? .353 : .11)*s,slide)
      y = lerp(y,trailing ? .129 : .156,slide)
      z = lerp(z,trailing ? -.268 : -.74,slide)
      // The wall-facing boot pushes off the surface. Its partner folds
      // above the hip until the ranger falls into the landing stance.
      const pushes = abs(wallX)>.36 ? s*wallX<0 : trailing
      const kickReach = pushes ? .38 : -.239
      x = lerp(x,.133*s*wallZ-wallX*kickReach,kick)
      z = lerp(z,-.133*s*wallX-wallZ*kickReach,kick)
      y = lerp(y,pushes ? .483 : .719,kick)
      const plunge = max(dive,slam)
      x = lerp(x,.242*s,plunge)
      z = lerp(z,trailing ? .243 : -.316,plunge)
      y = lerp(y,.119+dive*(trailing ? .34 : .058),plunge)
      if(mantle>0) {
        const knee = smoothstep(mantle,trailing ? .488 : .26,trailing ? .766 : .586)
        const plant = smoothstep(mantle,trailing ? .657 : .492,trailing ? .933 : .737)
        const weight = max(latch,transfer)
        x = lerp(x,s*(.192+.142*transfer)-.243*vault*transfer*side,weight)
        y = lerp(y,lerp(pelvisY-.586,.132,plant)+.271*(knee-plant),weight)
        z = lerp(z,.348-.591*knee+.15*trailing-.157*across,weight)
      }
      goal.set(x,y,z).sub(pelvis.position).applyQuaternion(inv)
      const toe = boot.roll - .352*latch+.14*fall-kick*(pushes ? .81 : .37)-.46*dive*trailing
      orient.setFromEuler(euler.set(lerp(toe,trailing ? .362 : .951,slide),
        boot.yaw,-s*slide*(trailing ? .71 : .12)))
      if(kick && pushes) {
        // Push with the sole, regardless of which way the camera faces.
        q.setFromEuler(swingPose.set(1.408,Math.atan2(wallX,wallZ),0))
        orient.slerp(q,kick)
      }
      orient.premultiply(inv)
      reach(drive,thigh,shin,foot,goal,.19*s+slide*s*(trailing ? 1.16 : .169)+s*.61*transfer,
        slide*.8+transfer*.57,-1,orient)
      // A trailing leg carries the coat out. A lifted knee leaves the
      // panel behind, with the same gust that drives the scarf above it.
      const following = .28 + .64*smoothstep(z,-.142,.267)
      const gust = drive.cloth[s<0 ? 19 : 40]
      q.setFromEuler(euler.set(-.136-.19*stride-.296*gust-.189*fall,
        -.117*turnLag+.063*bank,s*(.063+.043*stride)))
      flap.quaternion.slerpQuaternions(q,thigh.quaternion,following)
    }

    const lean = -.198 - .191*sprinting - .146*crouch + .483*slide + .26*pitch
      - .276*latch - .492*transfer + .307*rush*dz - .159*plant*cut - .066*loadFoot - .059*coast + .035*fall
      - .144*acceleration + wallZ*(.242*brace+.32*kick) - .153*dive-.563*slam+.105*flinch
    spine.rotation.set(lean+.023*bob+recoil*.076+.012*breath,
      -.264*shoulder + slide*.614*side - swing*(.26+.151*sprinting) + .19*dx*stride
        + .377*turn - .135*turnLag + .024*sway + .32*wallX*brace + .289*side*(dive-slam),
      sideLean + (vault ? -.318 : -.169)*transfer*side - .052*swing + .166*turn - .286*rush*dx - .15*slide*side + .031*shoulder
        - wallX*(.247*brace+.352*kick) - .189*flinch*side + .165*draw*side)
    j.neck.rotation.set(-lean*.69,.428*shoulder-.17*slide*side-.43*turn,
      .083*bank-.043*turnLag-.073*slide*side)
    j.head.rotation.set(-.171*latch + .61*pitch - .139*load + recoil*.042-.014*breath-.097*flinch-.23*dive+.18*slam,
      .048*swing - .055*load - .147*turn + .21*turnLag + .031*braced*sway,
      .068*load+.019*braced*breath)
    j.aerial.rotation.set(.338 + .16*acceleration - .29*land - .136*recoil + .107*fall,
      0,.071 + .17*turnLag + .11*flinch - .036*swing)
    // Interpolate the constrained six-link chains at the garment's uneven
    // stripe spacing. Align each row with its local tangent for a clean
    // highlight as the scarf rolls from edge-on to broadside.
    const cloth=drive.cloth
    for(const {s,ribbon} of limbs) {
      const start=s<0 ? 0 : 21
      for(let i=0;i<hem.length;i++) {
        const u=hem[i]*6, j=min(5,Math.floor(u)), index=start+3*j
        const knot=ribbon[i]
        leg.fromArray(cloth,index)
        line.fromArray(cloth,index+3).sub(leg)
        knot.position.copy(leg).addScaledVector(line,u-j)
        line.normalize().negate()
        if(abs(line.y)<.96) right.set(0,-1,0)
        else right.set(1,0,0)
        normal.crossVectors(right,line).normalize()
        right.crossVectors(line,normal)
        basis.makeBasis(right,line,normal)
        q.setFromRotationMatrix(basis)
        parentPose.setFromAxisAngle(down,-.43*sin(t*5.7-4.4*hem[i]+s)-.26*turnLag)
        knot.quaternion.multiplyQuaternions(q,parentPose)
      }
    }

    // Stabilize weapon independently of gait. During a reload the support
    // hand travels to the belt, then snaps back to seat the magazine.
    inv.copy(pelvis.quaternion).multiply(spine.quaternion).invert()
    if (plunging) {
      // The overhead axe leads the dive and finishes low at contact.
      const windup = dive*(1-strike)
      orient.setFromEuler(swingPose.set(.94*windup-.93*strike,side*(.31*strike-.42*windup),side*.24))
      goal.set(side*(.179+.16*windup),.243+.392*windup-.195*strike,-.321)
    } else if (armed) {
      // One-handed cut. The trailing arm guards the chest on the backswing.
      orient.setFromEuler(swingPose.set(.63*plant - 1.23*cut*recover,
        1.26*turn,(.59-.84*turn*side)*side))
      goal.set((.244-.163*plant)*side-.24*turn,.321-.096*turn*side,-.34+.176*turn*turn)
    } else {
      const jogging = sprinting*(1-slide)
      const guard = max(port,brace*.81)*(1-max(draw,latch))
      orient.setFromEuler(euler.set(lerp(pitch*.88 + .129*recoil + .365*load - .49*jogging
        - .099*(1-aim) - .092*fall + .018*bob + .011*braced*breath - 1.037*draw + .421*kick + .078*seat,1.46,guard),
        (.188*load + .312*jogging + .073*braced - .032)*shoulder - .026*bank - .095*turnLag + .179*draw*shoulder,
        (.45*load + .177*jogging - .135*slide)*shoulder + .075*swing+.058*bank-.179*dx*rush + (.337*draw+.192*kick)*side))
      const hold = .397 + .078*aim - .084*jogging - .078*load + .009*bob - .079*(crouch-slide)
      goal.set((.257 - .048*aim + .152*guard)*shoulder + .013*swing,
        hold-.124*(1-abs(shoulder))-.073*push-.054*fall+.006*breath-.163*draw-.05*guard-.029*seat,
        -.088+.101*slide+.153*guard)
      leg.set(0,-.041,-.16 + .086*recoil + .069*load + .084*max(0,pitch))
      goal.add(leg.applyQuaternion(orient))
    }
    gun.quaternion.multiplyQuaternions(inv,orient)
    gun.position.copy(goal).applyQuaternion(inv)
    if (mantle>0) {
      // Short vaults leave the weapon in the trigger hand. On a full
      // climb, sling it vertically beside the air tank to free both hands.
      orient.setFromEuler(euler.set(vault ? -.59 : -1.37,side*(vault ? -.51 : .03),-.19*side))
      gun.quaternion.slerp(orient,latch)
      gun.position.lerp(leg.set(side*.291,vault ? .23 : .426,vault ? -.196 : .252),latch)
      const x = state.gripX-root.position.x, z = state.gripZ-root.position.z
      if (Number.isFinite(x+z+state.gripY))
        ledge.set(x,state.gripY-root.position.y,z).applyQuaternion(q.copy(root.quaternion).invert())
      else ledge.set(0,liftToEdge,-.36+.97*across)
    }
    for (const { s, upper, lower, hand, cell } of limbs) {
      // Keep the trigger covered during a shoulder switch. Carry the
      // free palm below the receiver while its partner takes the grip.
      const support = max(0,-s*shoulder)
      const release = (1-smoothstep(s*shoulder,-.47,.47))*(1-support)
      cell.scale.setScalar(max(.0001,handoff*support))
      goal.set(s*(.054*support+.115*release),.012-.049*release,-.243*support)
      if(reload) {
        goal.y -= (.108*handoff+.052*seat)*support
        goal.z += (.113*handoff+.053*seat)*support
      }
      goal.applyQuaternion(gun.quaternion).add(gun.position)
      if (armed) {
        if (s === side) goal.copy(gun.position)
        else if(plunging) goal.set(s*(.291+.14*slam),.334+.213*dive-.289*slam,-.39)
        else goal.set(s*(.175 + .207*plant),.282-.136*turn*side,-.321+.38*cut*plant)
      } else if (reload) {
        goal.lerp(leg.set(s*.196,.067,-.167),grab*support)
      }
      orient.copy(gun.quaternion)
      if (s!==side && !armed && !reload && (brace || port)) {
        // Release the fore-end and brace the free palm against the same
        // collision plane used for the wall kick. The capsule radius is
        // .33 m, with another .07 m from the wrist to the padded knuckles.
        const palm = brace && (wallZ>.36 || s*wallX<-.53)
        const nx = palm ? wallX : 0, nz = palm ? wallZ : 1
        const x = .257*s, z = -.252
        const depth = x*nx+z*nz+.26
        leg.set(x-depth*nx,pelvisY+.438+.074*port,z-depth*nz).sub(pelvis.position)
        leg.sub(bend.copy(spine.position).applyQuaternion(pelvis.quaternion)).applyQuaternion(inv)
        q.setFromEuler(swingPose.set(-.224,Math.atan2(nx,nz),s*.26)).premultiply(inv)
        const weight = max(palm ? brace : 0,port)
        goal.lerp(leg,weight)
        orient.slerp(q,weight)
      }
      if (latch>0 && (!vault || s!==side)) {
        leg.set(.222*s,.057,-.046).add(ledge).sub(pelvis.position)
        leg.sub(bend.copy(spine.position).applyQuaternion(pelvis.quaternion))
        goal.lerp(leg.applyQuaternion(inv),latch)
        q.setFromEuler(euler.set(-.28,-.241*s,.87*s)).premultiply(inv)
        orient.slerp(q,latch)
      }
      reach(drive,upper,lower,hand,goal,(.69+.18*sprinting-.225*support+.23*latch)*s,
        -1,.47+latch*.83,orient)
    }
  }
  update({},0)
  function reset() { drive.reset(); root.skeleton.cut() }
  return { root, muzzle, pack: j.pack, guns, update, reset }
}

// Briar, Skitter, and Graft. The three infections share a rig but differ
// in posture, silhouette, armor, rhythm, and the color of their spores.
function infected(kind, coarse, motion) {
  const { joint, shell, oval, panel, bake } = sculpt(coarse,coarse)
  const heavy = kind===2, quick = kind===1, worker = kind===0
  const skin = [0x55aa84,0x9672cb,0x985968][kind]
  const bark = [0x285965,0x63368a,0x593856][kind]
  const leaf = [0xb0dd5e,0xe571de,0xf48229][kind]
  const bloom = [0xf7404f,0xcf266f,0xd84431][kind]
  const ember = [0xff7629,0xff297b,0xff980a][kind]
  const eyes = [0xffec74,0xffb2eb,0xffeb58][kind]
  const pit = 0x281937
  const w = heavy ? .345 : quick ? .171 : .209
  joint('pelvis',null,0,.871,0)
  shell(bark,[[-.121,.092,.072],[-.043,heavy ? .22 : .162,.139],
    [.061,heavy ? .208 : .15,.126],[.108,.117,.11]],textile,9)
  if(worker) {
    // Torn work coat. The uneven hem and tuft at one shoulder make
    // the slowest strain visibly list even while it stands still.
    for (const s of sides)
      shell(petrol,[[-.167-.084*s,.006,.026,.085*s,.109],[-.084,.07,.074,.059*s,.089],
        [.064,.084,.114,0,.047],[.126,.052,.074,0,0,skin]],textile,7,[s*.108,0,0])
  }
  joint('spine','pelvis',0,.062,0)
  shell(skin,[[-.052,.125,.105],[.087,w*.56,.129],[.155,w*.701,.136,0,0,bark],
    [.275,w*1.06,.18],[.388,w*1.23,.208],[.478,w,.201,0,.032],[.534,w*.661,.169,0,.029,skin],
    [.602,.094,.112,0,-.059],[.66,.066,.076,0,-.092]],textile,12)
  // Heart visible through a split in the ribcage. Two broad leaves
  // guide the eye towards the weak point even on the distant mesh.
  shell(ember,[[.122,.005,.013,0,-.137],[.244,.059,.041,0,-.171],
    [.311,.096,.064,0,-.189],[.382,.072,.046,0,-.189],[.426,.009,.019,0,-.186]],led,9)
  if(!coarse) shell(eyes,[[.207,.001,.005,0,-.214],[.315,.026,.021,0,-.244],
    [.378,.006,.018,0,-.224]],hot,6)
  for(const s of sides) {
    const x=w*s
    shell(skin,[[.093,.003,.004,x*.179,-.139],[.162,.037,.041,x*.349,-.151],
      [.232,.069,.04,x*.692,-.15],[.311,.096,.061,x*.841,-.123],
      [.424,.026,.044,x*1.111,-.107,leaf],[.492,.006,.019,x*1.221,-.055]],rubber,7)
    shell(leaf,[[.249,.006,.006,x*.347,-.202],[.31,.046,.031,x*.591,-.193],
      [.354,.079,.039,x*.759,-.162],[.453,.066,.061,x*.946,-.108],
      [.541,.005,.009,x*1.109,-.011]],wax,7)
    if(!coarse) {
      // Overlapping ribs cup the glowing core. The lower pair emerges
      // from the waist, leaving a dark gap between successive ridges.
      for(let i=0;i<3;i++) {
        const y=.087+.054*i
        shell(leaf,[[y,.004,.007,x*(.09+i*.044),-.146],
          [y+.046,.031,.026,x*(.35+i*.068),-.157,i===1 ? skin : bark],
          [y+.094,.039,.027,x*(.69+i*.067),-.112],
          [y+.143,.004,.009,x*(.79+i*.088),-.036,leaf]],wax,6)
      }
    }
    if (quick) {
      // Paired sickle fins extend off the back in the direction of travel.
      shell(bloom,[[0,.061,.081],[.137,.082,.152,.071*s,.121],
        [.223,.061,.131,.166*s,.296,leaf],[.313,.004,.022,.36*s,.479]],wax,7,[s*.123,.343,.082])
      if(!coarse) shell(bark,[[0,.043,.083],[.139,.064,.095,.082*s,.186],
        [.143,.009,.016,.274*s,.466,skin]],rubber,6,[s*.102,.227,.034])
    } else if(heavy) {
      // Woody ridges run from the spine into the raised shoulders.
      shell(bloom,[[.297,.065,.116,.27*s],[.414,.199,.201,.308*s],
        [.532,.175,.158,.33*s,.059],[.631,.098,.113,.406*s,.119,leaf],
        [.751,.005,.013,.528*s,.139]],wax,9)
      shell(bark,[[.298,.066,.117,.186*s,.109],[.529,.14,.153,.251*s,.138],
        [.641,.11,.122,.287*s,.137],[.826,.007,.014,.221*s,.053,bloom]],rubber,8)
    } else if(s===-1) {
      // A cluster of blown-out petals erupts through a single shoulder.
      for(let i=-1;i<=1;i++) {
        shell(bloom,[[0,.067,.079],[.113,.081,.104,-.069,.106*i],
          [.187,.067,.079,-.141,.145*i,citrus],
          [.31-.087*i,.005,.014,-.249-.073*i,.279*i]],wax,7,[s*.256,.409,.035])
      }
    } else {
      shell(bark,[[0,.046,.066],[.092,.069,.114,.053,.081],
        [.188,.003,.009,.166,.171,leaf]],rubber,7,[.216,.359,.041])
    }
  }
  // A worker's flower is lopsided, a runner's brow tapers to a swept
  // crest and a brute grows a horned mask and two enormous lower tusks.
  joint('head','spine',0,quick ? .686 : .668,quick ? -.113 : -.097)
  shell(bark,[[-.17,.064,.083,0,-.063],[-.108,.126,.129,0,-.033],
    [.007,.17,.171],[.113,.152,.156],[.179,.071,.107,0,.031]],rubber,12)
  shell(pit,[[-.174,.055,.037,0,-.148],[-.074,.125,.071,0,-.132],
    [.016,.149,.077,0,-.131],[.102,.116,.074,0,-.111]],textile,10,origin,origin,.76)
  for(const s of sides) {
    const split = worker && s===1
    const eye = [[-.061,.004],[-.032,.031],[.036,.028],[.075,.013],[.032,-.027],[-.02,-.024]]
    panel(eyes,eye.map(([x,y])=>[-s*x,split ? 1.44*y : y]),
      [s*.074,.013,-.201],.011,hot,[0,PI-s*.31,-s*(heavy ? .42 : .32)])
    if (!coarse && split) oval(pit,.075,.014,-.216,.009,.023,.006,rubber,[0,-.39,.18],6)
    shell(leaf,[[-.043,.003,.014,.019*s,-.201],[.044,.023,.019,.036*s,-.2],
      [.088,.064,.046,.091*s,-.154],[.139,.042,.047,.157*s,-.085],
      [.194,.006,.017,.194*s,-.029]],wax,7)
    // Cheek spikes frame the gaping jaw and keep the face distinct
    // from the mass of taller foliage behind it.
    shell(skin,[[-.155,.003,.008,.091*s,-.164],[-.081,.034,.029,.127*s,-.147],
      [-.028,.062,.05,.141*s,-.109],[.017,.053,.063,.154*s,-.036],
      [.071,.004,.01,.281*s,.091]],rubber,7)
    if(heavy) {
      shell(leaf,[[0,.073,.082],[.089,.078,.075,.091*s,-.019],
        [.169,.049,.046,.144*s,-.071],[.28,.007,.014,.108*s,-.172,gold]],
        enamel,8,[s*.126,.048,.013])
    } else {
      const tip = quick ? .321 : split ? .175 : .109
      shell(bloom,[[0,.074,.081],[.079,.091,.082,.044*s,.016],
        [.157,.071,.073,.102*s,.069,split ? citrus : leaf],
        [split ? .139 : quick ? .182 : .221,.006,.012,tip*s,quick ? .276 : .148]],
        wax,8,[s*.102,.056,-.032])
      if(quick || split)
        shell(bloom,[[0,.054,.043],[.077,.065,.081,.119*s,.061],
          [.09,.006,.018,.252*s,.174,leaf]],wax,6,[s*.133,-.061,-.006])
    }
    if(!coarse) for(let i=0;i<3;i++) {
      const x=(.015+i*.031)*s
      shell(bone,[[-.036-i*.015,.001,.003,-.009*s,.009],[0,.018,.014]],
        enamel,5,[x,-.049+i*.009,-.208+.006*i])
    }
  }
  shell(heavy ? bark : bloom,[[0,.068,.091],[.133,.091,.103,.012,.021],
    [heavy ? .191 : .279,.006,.012,worker ? .094 : 0,quick ? .361 : .162,heavy ? skin : citrus]],
    rubber,8,[0,.066,.013])
  if(!coarse) shell(ember,[[.044,.004,.006,0,-.189],[.13,.035,.023,0,-.136],
    [.209,.003,.011,0,-.061]],led,6)
  // Two hinged petals frame an exposed pollen sac. Ranged attackers
  // unfurl these against the sky before they lob a projectile.
  for(const s of sides) {
    joint('petal'+s,'head',s*.097,.088,-.019)
    shell(bloom,[[0,.038,.041],[.084,.061,.059,.047*s,-.026],
      [.137,.049,.042,.092*s,-.019,leaf],[.204,.003,.004,.179*s,.022]],wax,6)
    if(!coarse) shell(eyes,[[.015,.008,.013,.018*s,-.043],[.084,.021,.019,.053*s,-.075],
      [.156,.002,.003,.125*s,-.034]],led,5)
  }
  joint('sac','head',0,.119,-.078)
  oval(eyes,0,0,0,.076,.09,.076,hot,origin,7)
  joint('jaw','head',0,-.103,-.056)
  shell(skin,[[-.103,.034,.043,0,-.084],[-.066,.104,.074,0,-.083],
    [-.013,.122,.084,0,-.056],[.026,.077,.061,0,-.024]],rubber,9)
  shell(ember,[[-.061,.031,.019,0,-.146],[-.029,.086,.022,0,-.139],
    [.012,.038,.028,0,-.103]],led,7)
  if(!coarse || heavy) for(const s of sides)
    shell(cream,[[0,heavy ? .043 : .027],[.053,.026,.019,s*.024,-.016],
      [heavy ? .158 : .079,.003,.004,s*.009,-.049]],enamel,6,[s*.089,-.049,-.11])

  const arm = heavy ? .144 : quick ? .069 : .084
  const length = quick ? .365 : .329
  for(const s of sides) {
    const outer = worker && s===-1
    const radius = arm*(outer ? 1.23 : 1)
    joint('upper'+s,'spine',s*w*1.073,.361,0)
    shell(skin,[[-length,radius*.67,radius*.749],[-length*.73,radius*.98,radius],
      [-.166,radius*1.09,radius*1.161],[-.106,radius*1.241,radius*1.251,0,0,bark],
      [-.049,radius*1.571,radius*1.467],[.044,radius*1.326,radius*1.269],
      [.11,radius*.468,radius*.574,0,0,skin]],rubber,9)
    if(heavy || outer) {
      shell(bloom,[[0,radius*.697],[.113,radius*.777,radius*.709,.083*s],
        [.196,.007,.012,.177*s,.071,leaf]],wax,7,[s*radius*.96,-.011,.032])
      if(!coarse) for(const r of sides)
        shell(ember,[[-.046,.003,.009],[.008,.032,.019,.019*s],
          [.088,.004,.011,.048*s,.044]],led,5,[s*(.068+.042*r),-.067,-radius*1.364+.017*r])
    }
    joint('lower'+s,'upper'+s,0,-length,0)
    shell(bark,[[-.362,radius*.801,radius*.79],[-.253,radius*1.296,radius*1.271],
      [-.159,radius*1.393,radius*1.328,.024*s],[-.061,radius*1.16,radius*1.168],
      [.023,radius*.693,radius*.67,0,0,skin]],rubber,9)
    if(!coarse || quick || heavy)
      shell(leaf,[[-.337,.004,.007,.009*s,-.046],[-.226,radius*.49,radius*.41,.012*s,-radius],
        [-.115,radius*.661,radius*.619,.03*s,-radius],
        [.022,radius*.354,radius*.461,.064*s,-.019],[.121,.004,.016,.096*s,.112]],
        wax,7,[radius*.706*s,0,0])
    if(!coarse)
      shell(ember,[[-.319,.004,.006,0,-radius],[-.213,.022,.018,0,-radius*1.374],
        [-.084,.005,.007,.023*s,-radius*1.14]],led,6)
    joint('hand'+s,'lower'+s,0,-.327,0)
    shell(skin,[[-.133,radius*.733,radius*.708,0,-.013],[-.093,radius*1.143,radius*.992],
      [-.02,radius*.968,radius*.911],[.029,radius*.603,radius*.546]],textile,8)
    if(!coarse) shell(leaf,[[-.212,.004,.007,-.032*s,-.174],
      [-.154,radius*.31,radius*.32,-radius*.86*s,-.123],
      [-.09,radius*.51,radius*.41,-radius*.87*s,-.055],
      [-.048,.006,.01,-radius*.45*s,-.031]],wax,6)
    joint('claw'+s,'hand'+s,0,-.071,0)
    for(let i=-1;i<=1;i++) {
      if(coarse && !i) continue
      const reach=quick ? .347 : heavy ? .246 : .212
      shell(heavy ? gold : leaf,[[-reach+.023*abs(i),.004,.009,.051*i,-.127],
        [-reach*.721,radius*.31,radius*.28,.043*i,-.067],
        [-.062,radius*.451,radius*.472,.022*i,-.019],[.004,.023,.031]],
        wax,6,[i*radius*.667,0,0])
    }
    joint('thigh'+s,'pelvis',s*(heavy ? .148 : .101),0,0)
    shell(bark,[[-.42,.067,.067],[-.304,.084,.09,0,0,skin],[-.184,.103,.116],
      [-.029,.114,.119],[.043,.086,.098,0,0,bark]],textile,8)
    if (!coarse) shell(bark,[[-.308,.014,.019,.069*s,-.068],[-.219,.078,.092,.058*s,-.036],
      [-.133,.083,.117,.061*s,-.026],[-.031,.059,.098,.039*s]],rubber,7)
    joint('shin'+s,'thigh'+s,0,-.411,0)
    shell(bark,[[-.404,.063,.077],[-.305,.07,.074,0,.008],[-.247,.081,.09,0,.019,skin],
      [-.147,.102,.106,0,.038,bark],[.053,.079,.087]],textile,9)
    if(!coarse) shell(leaf,[[-.35,.005,.007,.038*s,-.048],
      [-.245,.031,.044,.071*s,-.026,bark],[-.167,.041,.052,.087*s,.045],
      [-.082,.004,.012,.142*s,.148,leaf]],wax,6)
    if (!coarse) shell(leaf,[[-.177,.006,.009,.041*s,-.071],[-.065,.047,.048,0,-.082],
      [.019,.067,.043,0,-.076],[.084,.007,.016,.039*s,-.121]],wax,7)
    joint('foot'+s,'shin'+s,0,-.398,0)
    shell(bark,[[-.107,.114,.181,0,-.065],[-.052,.099,.166,0,-.064],[.053,.081,.106]],textile,9)
    if (!coarse) for (const r of sides)
      shell(leaf,[[-.102,.006,.01,0,-.15],[-.075,.046,.081,0,-.058],
        [-.008,.023,.042,0,.016,bark]],wax,6,[r*.056,0,-.147])
  }
  return bake(motion)
}

const strains = []
let serial = 0

/** kind follows the Blood enemy table. Feed update the same enemy snapshot
 * plus camera distance in metres. All animation deltas are in seconds. */
export function createEnemy(kind, motion) {
  const { near, far } = strains[kind] ??= {
    near: infected(kind,false,motion), far: infected(kind,true,motion)
  }
  const { root, j, limbs, caster } = rig(near)
  const heavy = kind === 2, quick = kind === 1
  const scale = [1,.81,1.42][kind]
  root.scale.setScalar(scale)
  root.name = ['Briar','Skitter','Graft'][kind]
  // Offset both gait and distant updates so a wave does not step in unison.
  const seed = (++serial * .618034) % 1
  const lead = seed < .5 ? -1 : 1
  const rhythm = (heavy ? 2.59 : quick ? 6.45 : 3.31) * (1+seed*.45)
  const limp = kind===0 ? .32*lead : 0
  const drive = motion.allocate(kind+1,seed)
  const interval = 1/24
  let debt = 0, due = 0, distant = false
  function reset(){
    drive.reset()
    root.skeleton.cut()
    debt=0
    due=0
    distant=false
  }

  function update(state, dt) {
    const { hit = 0, attack = 0, death = 0, distance = 0 } = state
    // Keep the current detail through small camera oscillations.
    distant = distance > (distant ? 10.5 : 11.5)*scale
    root.geometry = distant ? far.geo : near.geo
    caster.castShadow = distance < 19*scale
    root.material = hit > .58 ? impact : attack > .28 && attack < .71 ? warn : regular
    debt += dt
    const throttle = distant && !hit && !attack && !death && !state.stagger
    if (throttle && debt < due) return
    const {time:t, stride, sway, swing:weight, bob, wind, slash, bite, lash,
      buckle, collapse, toss, stagger, flinch} = drive.step(state,root,debt)
    // Never skip the initial frame or add a seed offset to elapsed time.
    // Preserve fractional time so 60 Hz presentation averages 24 Hz poses.
    due = !throttle ? 0 : due ? max(.001,due+interval-debt) : seed*interval
    debt = 0
    const twitch = sin(t*rhythm)
    const roll = cos(t*rhythm*.61)
    const breath = .014*twitch+.006*roll
    const lean = (quick ? -.302-.079*stride : heavy ? -.214 : -.183)
      + .093*wind - .081*slash + .105*flinch + .152*stagger + .168*wind*toss
    const twist = lead*(.42*slash - .317*wind + .192*stagger)
    const { pelvis, spine, head, jaw } = j
    const drop = .347*buckle+.369*collapse+.082*stagger
    pelvis.position.set((heavy ? .066 : .046)*weight-.067*lead*slash,
      (quick ? .825 : .857)-(quick ? .049 : .027)*bob+breath-.009*stride-drop-.028*slash+.012*wind,
      .233*collapse - .111*slash + .053*wind + .053*stagger)
    pelvis.rotation.set(.086*hit+1.11*collapse,-.174*sway+.31*twist,
      .058*weight+.57*collapse*lead+.146*stagger*lead)
    spine.rotation.set(lean + .041*bob + .024*twitch - .22*buckle + .31*collapse,
      (quick ? .49 : .367)*sway+.81*twist+.067*roll,
      -.105*weight+.042*twitch-.186*hit+.216*limp+.18*twist)
    head.rotation.set(-lean + .084*twitch + .196*hit-.255*lash+.244*collapse+.413*toss,
      -.23*sway-.69*twist+.124*roll,.123*roll+.67*limp-.17*wind*lead)
    jaw.rotation.x = -.195-.128*twitch-.79*bite-.198*slash-.26*hit-.169*toss
    const unfurl = .18*twitch+.12*bob+.36*flinch+.595*toss-.42*collapse
    j['petal-1'].rotation.z = unfurl
    j.petal1.rotation.z = -unfurl
    j.sac.scale.setScalar(.23+1.52*toss*(1-lash)*(1-smoothstep(attack,.655,.71)))
    inv.copy(pelvis.quaternion).invert()
    for (const { s, upper, lower, hand, claw, thigh, shin, foot } of limbs) {
      const leading = s === lead
      const sweep = -s*sway
      // The runner sweeps both sickles out before a two-handed lunge.
      // A brute raises a weighted fist. A worker drags its off hand low.
      const ready = quick ? -.43+1.14*sweep : heavy ? .18+.48*sweep
        : leading ? .894+.32*sweep : -.211+.561*sweep
      const cock = quick ? -.46 : leading ? heavy ? 2.41 : 1.44 : -.615
      const strike = quick ? 2.03 : leading ? heavy ? 1.47 : 1.886 : .119
      const flare = quick ? .531 : heavy ? .397 : leading ? .24 : .327
      const slap = leading || quick
      upper.rotation.set(lerp(ready+.12*twitch+cock*wind,strike,slash)+.43*hit+.61*buckle+.24*stagger
        +toss*(leading ? .672+.93*wind : -.382),
        s*(.42*wind-.455*lash-.069),
        s*(flare+.63*wind+(slap ? -flare+.056 : .469)*slash+.098*roll+.38*hit+.411*stagger))
      lower.rotation.set((quick ? .714 : leading ? .615 : .386)+.205*weight*s
        +.367*wind-(slap ? .487 : -.31)*slash,.21*s,-.19*s)
      hand.rotation.set((heavy ? .019 : -.342)+.19*roll-.33*wind+.286*lash,
        s*(.137+.291*weight-.52*lash),s*(.15*twitch+.34*wind-.33*lash))

      // Uncurl during anticipation, then hook the talons as the jaw closes.
      claw.rotation.x = (heavy ? .37 : .14)+.155*twitch-.56*wind+.61*lash+.44*collapse
      const boot=drive.boots[s<0 ? 0 : 1]
      goal.set(boot.x,boot.y+collapse*.061+stagger*(leading ? .131 : .062),
        boot.z+.172*s*lead*slash-.426*buckle+.193*s*lead*stagger)
      goal.sub(pelvis.position).applyQuaternion(inv)
      orient.setFromEuler(euler.set(boot.roll+.42*collapse,boot.yaw,0)).premultiply(inv)
      reach(drive,thigh,shin,foot,goal,.196*s+.182*lead*slash,0,-1,orient)
    }
  }
  update({},0)
  reset()
  return { root, update, reset }
}
