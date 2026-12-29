// Afterglow's cast. Build each costume once, in joint-local coordinates. Each
// costume stays in one indexed draw as the number of layers grows.
import * as THREE from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'

const { PI, cos, sin, abs, hypot, min, max, sqrt, atan2 } = Math
const { lerp, clamp, damp, smoothstep } = THREE.MathUtils
const V = THREE.Vector3
const tau = 2 * PI
const X = [PI / 2, 0, 0], Z = [0, 0, PI / 2]
const origin = [0, 0, 0]
const silk = [.8, 0, .21], textile = [.84, 0, 0], enamel = [.33, .14, 0], steel = [.29, .53, 0]
const rubber = [.62, .04, 0]
const brass = 0xc7792d, slate = 0x3c485a, bone = 0xcbbd9b
const glass = [.15, .24, .09], led = [.34, .07, 1.7], hot = [.36, .05, 3.3]
const ink = 0x162135, coal = 0x242d41, petrol = 0x255365
const cream = 0xffedbd, silver = 0x92adc1, gold = 0xffb72a, citrus = 0xff7422
const red = 0xf34920, wine = 0x812435, cyan = 0x42faff
const sides = [-1, 1]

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

// A single tile carries cotton twill, pitted paint and scuffs. Project in
// joint space so the surface stays attached through poses and LOD changes.
// Hardware mip filtering fades the weave before subpixel threads shimmer.
function fabric() {
  const size = 128
  const pixels = new Uint8Array(size*size*4)
  let seed = 7103
  function noise() {
    seed = Math.imul(seed,1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const p = (y*size+x)*4
    const over = (x+y) % 5 < 2
    pixels[p] = 112 + noise()*119 + (over ? 19 : -75)
    pixels[p+1] = 56 + noise()*148
    pixels[p+2] = noise()>.983 ? 155 : 0
    pixels[p+3] = 255
  }
  for (let i=0;i<86;i++) {
    const start = Math.floor(noise()*size*size), length = 2+noise()**3*19
    const slope = noise()-.36
    for (let j=0;j<length;j++) {
      const offset = (start + j + Math.round(j*slope)*size) % (size*size)
      pixels[offset*4+2] = noise()*200
    }
  }
  const tile = new THREE.DataTexture(pixels,size,size)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.magFilter = THREE.LinearFilter
  tile.minFilter = THREE.LinearMipmapLinearFilter
  tile.generateMipmaps = tile.needsUpdate = true
  return tile
}

const cloth = fabric()

// Per-vertex finishes let the crew share a draw across cloth, painted
// alloy, visor glass, and lamps. Preserve MeshStandard lighting and shadows.
function paint(emissive) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, emissive })
  m.onBeforeCompile = shader => {
    singleJoint(shader)
    shader.uniforms.surface = { value: cloth }
    shader.vertexShader = 'attribute vec3 finish; varying vec3 varnish; varying vec2 thread;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        varnish = finish * vec3(1.,1.,4.);
        thread = (position.xy + position.z * vec2(.48,.77)) * 2.1;
      `)
    shader.fragmentShader = 'uniform sampler2D surface; varying vec2 thread; varying vec3 varnish;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 detail = texture2D(surface,thread).rgb;
        float cloth = smoothstep(.56,.82,varnish.x);
        float chip = smoothstep(.08,.14,varnish.y) * smoothstep(.13,.71,detail.b) * step(.25,varnish.x);
        diffuseColor.rgb *= 1. + mix((detail.g-.5)*.24,(detail.r-.5)*.56+.28,cloth);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.56,.49,.41),chip*.68);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = varnish.x + (detail.g-.5)*.18;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = varnish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += varnish.z * diffuseColor.rgb;')
      .replace('#include <opaque_fragment>', `
        float rim = 1. - max(0.,dot(normal,normalize(vViewPosition)));
        outgoingLight += vec3(.048,.092,.15)*rim*rim*rim;
        #include <opaque_fragment>`)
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
      const a = i*tau/n
      path[i*2] = power(sin(a))
      path[i*2+1] = power(cos(a))
    }
    profiles.set(key,path)
  }
  return path
}

// A ring is [y, width radius, depth radius, offsetX, offsetZ]. Rounded
// rectangles and cloth folds use the same swept surface as the anatomy.
function sculpt(coarse = false) {
  const pos = [], rgb = [], joins = [], finish = [], faces = [], bones = []
  const color = new THREE.Color(), transform = new THREE.Quaternion(), rotator = new THREE.Euler(), p = new V()

  function joint(name, parent, x = 0, y = 0, z = 0) {
    bones.push({ name, parent, x, y, z })
  }

  function shell(tint, rings, mat = textile, n = 12, at = origin, rot = origin, shape = 1) {
    if (coarse) n = max(4, Math.round(n * .55))
    color.setHex(tint)
    if (rot !== origin) transform.setFromEuler(rotator.set(...rot))
    const start = pos.length / 3, path = contour(n,shape)
    for (let r = 0; r < rings.length; r++) {
      const [y, w, d = w, x = 0, z = 0] = rings[r]
      // Soft baked occlusion at the bottom edge of layered clothing.
      const shade = .59 + .41 * r / (rings.length - 1)
      for (let i = 0; i < n; i++) {
        p.set(x+w*path[2*i], y, z+d*path[2*i+1])
        if (rot !== origin) p.applyQuaternion(transform)
        pos.push(p.x + at[0], p.y + at[1], p.z + at[2])
        rgb.push(color.r * shade, color.g * shade, color.b * shade)
        finish.push(Math.round(255*mat[0]),Math.round(255*mat[1]),Math.round(63.75*mat[2]))
        joins.push(max(0, bones.length - 1), 0, 0, 0)
        if (r) {
          const a = start + (r - 1) * n + i, b = a + 1 - (i === n - 1 ? n : 0)
          faces.push(a, b, a + n, b, b + n, a + n)
        }
      }
    }
    const end = start + (rings.length - 1) * n
    for (let i = 1; i < n - 1; i++)
      faces.push(start, start + i + 1, start + i, end, end + i, end + i + 1)
  }

  function box(tint, x, y, z, w, h, d, mat = enamel, rot = origin) {
    const a = w / 2, b = h / 2, c = d / 2, e = min(a, b, c) * .28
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
    shell(tint, [[-a, radius-e], [-a+e, radius], [a-e, radius], [a, radius-e]],
      mat, n, [x, y, z], rot)
  }

  // Convex cut panels in the local XY plane. A second ring catches a
  // highlight on the bevel, independent of the silhouette's corner angles.
  function panel(tint, path, at, thickness, mat = enamel, rot = origin, bevel = .1) {
    const n = path.length, first = pos.length/3
    let cx=0, cy=0, area=0
    for (let i=0;i<n;i++) {
      const [x,y] = path[i], [u,v] = path[(i+1)%n]
      cx += x/n
      cy += y/n
      area += x*v-y*u
    }
    transform.setFromEuler(rotator.set(...rot))
    color.setHex(tint)
    for (let r=0;r<4;r++) {
      const k = r===0 || r===3 ? 1-bevel : 1
      const shade = [.46,.76,1.27,.98][r]
      for (let i=0;i<n;i++) {
        const [x,y] = path[area>0 ? i : n-1-i]
        p.set(lerp(cx,x,k),lerp(cy,y,k),thickness * (r-1.5)/3).applyQuaternion(transform)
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
    const end = first+3*n
    for(let i=1;i<n-1;i++) faces.push(first,first+i+1,first+i,end,end+i,end+i+1)
  }

  function bake() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb,3))
    // One byte per finish channel. Emission is stored over [0,4].
    geo.setAttribute('finish', new THREE.Uint8BufferAttribute(finish,3,true))
    if (bones.length) {
      const weights = new Uint8Array(joins.length)
      for (let i = 0; i < weights.length; i += 4) weights[i] = 1
      geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joins, 4))
      geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4))
    }
    geo.setIndex(faces)
    geo.computeVertexNormals()
    const normals = geo.attributes.normal.array
    const packed = new Int16Array(normals.length)
    for (let i=0;i<normals.length;i++) packed[i] = Math.round(normals[i]*32767)
    geo.setAttribute('normal', new THREE.BufferAttribute(packed,3,true))
    return { geo, bones }
  }

  return { joint, shell, oval, drum, box, panel, bake }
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
  const point=new V()
  for(let i=0;i<position.count;i++){
    const v=point.fromBufferAttribute(position,i)
    groups[skinIndex.getX(i)].push(v.clone())
  }
  const positions=[], joints=[], faces=[]
  const ids=new Map()
  const hull=new ConvexHull()
  for(let j=0;j<groups.length;j++) {
    const pts=groups[j]
    if(pts.length<4) continue
    const extrema=new Set()
    for(const dir of directions) {
      let max=-Infinity, winner
      for(const v of pts) {
        const value=dir.dot(v)
        if(value>max) { max=value; winner=v }
      }
      extrema.add(winner)
    }
    if(extrema.size<4) continue
    hull.setFromPoints([...extrema])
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
  root.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4())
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
    scarf: j['tail'+s+0], tip: j['tail'+s+1]
  }))
  return { root, j, limbs, caster }
}

// Ember, a wildfire rescue pilot. The helmet has a flared neck guard,
// inset visor, side intercoms and a high-visibility ridge along the crown.
function pilot() {
  const { joint, shell, oval, drum, box, panel, bake } = sculpt()
  joint('pelvis', null, 0, .95, 0)
  shell(petrol,[[-.14,.128,.094],[-.101,.169,.119],[-.067,.183,.128,0,.009],
    [-.028,.184,.126,0,.008],[.021,.179,.124],[.073,.164,.116]],textile,20)
  shell(ink,[[.005,.174,.117],[.013,.192,.134],[.039,.198,.139],[.073,.191,.131],
    [.085,.178,.117]],rubber,20)
  // Utility belt with two pressure cells and a fold-over canvas pouch.
  for(const s of sides) {
    const a = [0,.93*s,.04*s]
    box(coal,.169*s,.022,.083,.096,.119,.076,textile,a)
    box(slate,.187*s,.056,.102,.1,.051,.066,textile,a)
    box(ink,.212*s,.029,.12,.027,.082,.019,rubber,a)
    drum(brass,.222*s,.023,.128,.01,.011,steel,[PI/2,s*.93,0])
    box(coal,.133*s,.045,-.112,.058,.099,.061,rubber,[.16,-s*.71,s*.094])
    box(slate,.16*s,.051,-.147,.036,.063,.023,steel,[.16,-s*.71,s*.094])
    box(gold,.169*s,.058,-.159,.021,.033,.012,enamel,[.16,-s*.71,s*.094])
  }
  box(ink,.031,.026,.134,.21,.092,.048,textile)
  for(let i=0;i<2;i++) {
    const x = .036+.056*i
    drum(slate,x,.017,.162,.028,.137,steel,origin,10)
    drum(citrus,x,.068,.162,.024,.053,enamel,origin,10)
    drum(brass,x,.094,.162,.018,.018,steel,origin,10)
    for(const y of [-.012,.03]) drum(ink,x,y,.162,.03,.019,rubber,origin,10)
  }
  box(slate,-.062,.027,.144,.112,.11,.079,textile)
  box(petrol,-.062,.047,.184,.116,.067,.027,textile,[.245,0,0])
  box(ink,-.062,.026,.199,.04,.069,.014,rubber)
  box(brass,-.062,.031,.208,.027,.024,.012,steel)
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
    box(ink,.172*s,.329,.108,.064,.275,.046,textile,[0,s*.38,-s*.13])
    box(silver,.164*s,.32,-.162,.062,.053,.014,steel,[0,-s*.305,-s*.148])
    box(ink,.164*s,.32,-.17,.042,.022,.014,enamel,[0,-s*.305,-s*.148])
    for(let i=0;i<3;i++) box(slate,.195*s,.243+.039*i,.032,.036,.026,.16,rubber,[0,.22*s,-s*.19])
    // Curved life-support lines from the belt to the top of the pack.
    for(const r of sides) {
      const radius = r>0 ? .016 : .011, dx=.014*r
      const line = [[.057,.124,.058],[.115,.192,.116],[.18,.218,.165],[.288,.207,.215],
        [.366,.191,.224],[.446,.181,.227],[.47,.166,.222],[.478,.139,.213],[.45,.131,.2]]
      shell(r>0 ? coal : citrus,line.map(([y,x,z]) => [y,radius,radius,(x+dx)*s,z+dx]),rubber,9)
    }
    box(slate,s*.139,.454,.213,.062,.051,.078,steel,[0,.3*s,-.05*s])
    drum(brass,s*.144,.467,.221,.026,.019,steel,origin)
    for(const [y,x,z] of [[.122,.202,.136],[.18,.23,.181],[.296,.22,.231],[.419,.2,.241]]) {
      drum(brass,s*x,y,z,.019,.016,steel,origin,10)
    }
    // Lug and tank retaining clips on either side of the power pack.
    box(coal,.148*s,.287,.177,.044,.32,.089,steel)
    for (const y of [.172,.396]) {
      box(brass,.153*s,y,.206,.045,.037,.124,steel)
      drum(ink,.154*s,y,.269,.012,.009)
    }
  }
  box(ink,0,.28,.159,.315,.385,.104)
  box(silver,0,.28,.21,.31,.364,.023,steel)
  box(petrol,0,.28,.224,.28,.33,.022,steel)
  // Pack latch and reinforcing side cheek pieces.
  for(const s of sides) for(let i=0;i<4;i++)
    box(slate,s*.162,.215+i*.034,.223,.022,.018,.069,steel,[.243,0,0])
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
  // Three overlapping, bias-cut folds over the shoulders. A torn hem
  // continues into the two separate silk tails behind the air hoses.
  shell(wine,[[-.069,.143,.136],[-.043,.2,.173],[-.021,.216,.18],[.014,.18,.135]],
    silk,20,origin,[-.017,0,-.153])
  shell(red,[[-.035,.162,.143],[-.01,.204,.175],[.019,.21,.174],[.04,.131,.114]],
    silk,24,[0,.002,.007],[.185,.03,-.213])
  shell(citrus,[[-.019,.178,.151],[.003,.192,.172],[.018,.185,.164],[.031,.172,.146],[.054,.127,.119]],
    silk,24,[0,.013,.001],[.11,0,.157])
  shell(gold,[[.022,.173,.141],[.042,.17,.148],[.049,.155,.135],[.071,.116,.114]],
    silk,24,[0,.018,.003],[-.115,0,.099])
  oval(citrus,-.118,.004,.119,.068,.048,.067)
  for (const s of sides) {
    const len = s === -1 ? .284 : .178
    for (let i=0;i<2;i++) {
      joint('tail'+s+i, i ? 'tail'+s+0 : 'neck', i ? 0 : -.163, i ? -len : .027, i ? 0 : .149)
      const tint = s<0 ? citrus : red
      shell(tint,[[-len-.007,.059,.007],[-len*.87,.061,.009,-.004,.005],
        [-len*.53,.058,.012,.015*s,.021],[-len*.29,.049,.012,.011*s,.017],
        [.004,i ? .061 : .033,.009]],silk,12,origin,origin,.61)
      if (i) {
        shell(tint,[[-len-.084,.002,.004,-.068],[-len-.027,.028,.007,-.037],[-len+.006,.053,.009,-.01]],
          silk,8)
        shell(tint,[[-len-.044,.002,.004,.026],[-len+.004,.027,.008,.03]],silk,8)
        for(const y of [.028,.062])
          box(y>.04 ? gold : cream,-.003,-len+y,.007,.124,y>.04 ? .008 : .022,.021,silk,[0,0,-.16])
      }
    }
  }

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

  // Ceramic crown, projecting brow and a protective lower occipital skirt.
  shell(slate,[[-.104,.08,.055,0,.081],[-.067,.125,.074,0,.083],[-.027,.13,.101,0,.058],
    [.019,.137,.105,0,.041],[.07,.112,.092,0,.02]],rubber,20,origin,origin,.73)
  shell(red,[[-.01,.132,.137,0,.016],[.027,.146,.153,0,.002],[.066,.15,.159,0,-.006],
    [.114,.129,.136,0,.006],[.141,.094,.106,0,.013],[.156,.043,.069,0,.016]],enamel,24,origin,origin,.8)
  shell(wine,[[.004,.145,.166,0,-.011],[.022,.163,.193,0,-.017],
    [.036,.159,.185,0,-.014]],rubber,20,origin,[.04,0,0],.79)
  shell(citrus,[[.025,.164,.196,0,-.019],[.038,.164,.196,0,-.018],
    [.054,.149,.164,0,-.017]],enamel,24,origin,[.04,0,0],.79)
  shell(cream,[[-.172,.024,.016,0,.034],[-.162,.028,.023,0,.078],[-.134,.031,.026,0,.12],[-.086,.033,.025,0,.146],
    [-.039,.029,.019,0,.157],[.043,.031,.019,0,.16],[.111,.034,.024,0,.143],
    [.163,.038,.018,0,.104],[.194,.038,.009,0,.075]],
    enamel,12,origin,[-PI/2,0,0],.37)
  panel(ink,[[-.093,.014],[-.066,.039],[.066,.039],[.093,.014],[.081,-.027],
    [.04,-.042],[-.04,-.042],[-.081,-.027]], [0,-.035,.156],.018,rubber,[.21,0,0])
  // Station number and lamp bars. The 07 is engraved on the black plate.
  for(const s of sides) {
    box(cream,-.043+s*.012,-.035,.168,.007,.036,.009)
    box(cream,-.043,-.035+s*.017,.168,.029,.007,.009)
    box(cyan,.043,-.035+.008*s,.168,.039,.008,.008,led)
  }
  box(cream,-.006,-.018,.168,.031,.007,.009)
  box(cream,-.003,-.035,.168,.008,.036,.009,enamel,[0,0,-.35])
  for(const s of sides) {
    const hinge = [0,PI*.5*s,0]
    drum(ink,s*.132,-.023,.017,.064,.038,rubber,Z,16)
    panel(bone,[[-.051,.024],[-.019,.062],[.038,.053],[.058,.013],[.036,-.056],[-.027,-.059]],
      [s*.153,-.026,.016],.026,enamel,hinge)
    drum(coal,s*.168,-.022,.013,.041,.012,steel,Z,12)
    drum(cyan,s*.175,-.022,.013,.03,.012,led,Z,12)
    drum(ink,s*.18,-.022,.013,.023,.014,steel,Z,8)
    box(brass,s*.184,-.022,.013,.01,.009,.031,steel,[-.36,0,0])
    panel(cream,[[-.042,.038],[-.005,.074],[.035,.053],[.061,-.024],
      [.037,-.06],[-.041,-.052]],[s*.098,-.025,.116],.022,enamel,[.15,s*.709,0])
    const angle = [-.47,.688*s,.17*s]
    panel(wine,[[-.043,-.013],[-.03,.035],[.034,.019],[.043,-.025]],
      [s*.096,.078,.131],.015,rubber,angle)
    for(let i=-1;i<=1;i++)
      box(gold,s*(.103+i*.014),.081-.005*i,.141-.01*i,.01,.026,.009,enamel,angle)
    drum(slate,s*.104,-.034,.135,.013,.012,steel,[PI/2,.67*s,0],6)
  }
  drum(ink,-.157,.078,.056,.008,.205,steel,[.294,0,.071])
  drum(silver,-.159,.142,.076,.006,.106,steel,[.294,0,.071])
  drum(gold,-.163,.19,.091,.008,.021,enamel,origin)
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
    const lean = [-.027,0,-.208*s]
    shell(coal,[[-.124,.111,.098],[-.092,.132,.114],[-.012,.129,.119],
      [.062,.1,.09],[.079,.081,.071]],rubber,16,origin,lean,.76)
    shell(citrus,[[-.105,.129,.116],[-.096,.137,.124],[-.068,.137,.121]],
      enamel,16,origin,lean,.74)
    shell(cream,[[-.086,.136,.12],[-.078,.14,.126],[-.022,.142,.126],
      [.029,.134,.116],[.078,.092,.082],[.088,.073,.059]],
      enamel,20,origin,lean,.68)
    const flank = [0,PI*.5*s,-.208*s]
    const shield = [[-.079,.022],[-.039,.069],[.036,.069],[.083,.022],
      [.059,-.045],[.003,-.074],[-.055,-.045]]
    panel(bone,shield,[s*.127,-.046,0],.038,steel,flank)
    panel(wine,shield.map(([x,y])=>[x*.82,y*.82]),[s*.148,-.05,0],.012,enamel,flank)
    for(const r of sides) {
      box(cream,s*.158,-.042,r*.018,.009,.054,.016,enamel,[-r*.67,0,-.208*s])
      box(citrus,s*.155,-.067,r*.014,.008,.037,.011,enamel,[-r*.67,0,-.208*s])
      drum(ink,s*.116,.007,r*.075,.011,.018,steel,Z,8)
    }
    for (const z of [-.124,.124]) {
      box(slate,.027*s,-.028,z,.088,.041,.012,steel,[0,0,.127*s])
      for(let i=-1;i<=1;i++) box(ink,(.027+.023*i)*s,-.028+.003*i,z*1.05,.012,.026,.008,rubber,[0,0,-.25*s])
    }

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
  return bake()
}

// All three assemblies have their origin at the trigger hand. The barrel
// tip is part of the same specification used by tracers and muzzle flashes.
const tips = [.706, .81, .736]
function weapon(id, level) {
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
  return bake().geo
}

// A compact halligan axe. Extend the hot cutting edge along the swing
// direction and mirror it when the user changes firing shoulders.
function rescueAxe() {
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
  return bake().geo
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
  function update(phase, direction, y) {
    mesh.visible = phase>.17 && phase<.77
    if (!mesh.visible) return
    const first = Math.floor(segments*smoothstep(phase,.37,.77))
    const end = Math.ceil(segments*smoothstep(phase,.17,.51))
    const step = (stops.length-1)*6
    geo.setDrawRange(first*step,(end-first)*step)
    mesh.scale.x = direction
    mesh.position.y = y
    material.opacity = 1-smoothstep(phase,.42,.77)
  }
  return { mesh, update }
}

// Closed-form two-link IK. Solve in the shoulder/hip parent's coordinates,
// then undo the parent's rotation so boots stay planted and hands stay on
// the weapon as the torso twists. Scratch space is shared by all actors.
const down = new V(0,-1,0)
const line = new V(), bend = new V(), leg = new V(), goal = new V()
const inv = new THREE.Quaternion(), q = new THREE.Quaternion(), orient = new THREE.Quaternion()
const euler = new THREE.Euler(), swingPose = new THREE.Euler(0,0,0,'YXZ')

function reach(upper, lower, end, target, poleX, poleY, poleZ, rotation) {
  const a = -lower.position.y, b = -end.position.y
  line.subVectors(target, upper.position)
  const d = clamp(line.length(), abs(a-b) + .0001, a + b - .0001)
  const along = (d*d + a*a - b*b) / (2*d)
  line.normalize()
  bend.set(poleX,poleY,poleZ)
  bend.addScaledVector(line, -line.dot(bend)).setLength(sqrt(max(0,a*a-along*along)))
  leg.copy(line).multiplyScalar(along).add(bend)
  upper.quaternion.setFromUnitVectors(down,leg.normalize())
  leg.copy(line).multiplyScalar(d - along).sub(bend)
  q.setFromUnitVectors(down,leg.normalize())
  lower.quaternion.copy(upper.quaternion).invert().multiply(q)
  end.quaternion.copy(q).invert().multiply(rotation)
}

let ranger, axe
const guns = []

/** Drive with the Blood player snapshot plus aim [0,1], pitch in radians,
 * and side (-1 left, 1 right). The caller owns root position and yaw.
 * Attach the Bloodshot backpack to pack and read muzzle in world space. */
export function createHero() {
  const { root, j, limbs } = rig(ranger ??= pilot())
  if (!guns.length) {
    for (let level = 0; level <= 3; level++)
      for (let id = 0; id < tips.length; id++) guns.push(weapon(id,level))
    axe = rescueAxe()
  }
  const trail = bladeTrail()
  root.add(trail.mesh)
  const gun = j.gun, pelvis = j.pelvis, spine = j.spine
  const muzzle = new THREE.Object3D()
  const mesh = new THREE.Mesh(guns[0], regular)
  mesh.castShadow = mesh.receiveShadow = true
  gun.add(mesh,muzzle)
  root.name = 'Ember'
  let t = 0, phase = 0, stride = 0, dx = 0, dz = -1, fall = 0
  let shoulder = 1, slide = 0, land = 0, airborne = false
  let yaw, turnLag = 0, bank = 0, coast = 0, sprinting = 0

  function update(state, dt) {
    const { forward = 0, strafe = 0, pitch = 0, sprint = 0, aim = 0,
      recoil = 0, side = 1, crouch = 0, reload = 0, air = false, vy = 0,
      weapon: id = 0, hit = 0, hp = 100, cooldown = 0, level = 0,
      melee = 0, dash = 0 } = state
    const armed = melee > 0 && melee < 1
    mesh.geometry = armed ? axe : guns[level*tips.length+id]
    mesh.scale.x = armed ? side : 1
    trail.update(melee,side,1.09-.4*crouch)
    for (let i = 0; i < 3; i++) {
      j['pulse'+i].position.z = cooldown <= 8-4*i ? .116 : .11
      j['vital'+i].position.z = hp > i*100/3 ? .116 : .11
    }
    muzzle.position.set(0,.09,-tips[id])
    root.material = hit > .65 ? warn : regular
    t += dt
    shoulder = damp(shoulder,side,15,dt)
    slide = damp(slide,state.slide ?? 0,24,dt)
    // Secondary motion trails the direction of travel and camera turns.
    // Skip teleports on the first frame or when leaving the title pose.
    const delta = root.rotation.y - (yaw ?? root.rotation.y)
    yaw = root.rotation.y
    const angle = atan2(sin(delta),cos(delta))
    const rate = abs(angle)<.45 && dt>0 ? clamp(angle/dt*.17,-1,1) : 0
    turnLag = damp(turnLag,rate,8,dt)
    bank = damp(bank,clamp(strafe*.197,-1,1),7,dt)
    coast = damp(coast,clamp(forward*.14,-1,1),7,dt)
    sprinting = damp(sprinting,sprint*(1-aim),18,dt)
    if (airborne && !air) land = 1
    land = max(0,land-dt*4.9)
    airborne = air
    const speed = hypot(forward,strafe)
    const moving = min(speed / 2, 1) * (1 - slide) * (air ? 0 : 1)
    stride = damp(stride,moving,18,dt)
    fall = damp(fall,air ? 1 : 0,18,dt)
    if (speed > .01) {
      dx = damp(dx,strafe/speed,14,dt)
      dz = damp(dz,-forward/speed,14,dt)
    }
    // Phase is driven by distance travelled. At rest both legs return to
    // their ready stance, no step timer needs to run or be reset.
    phase = (phase + dt * min(speed*3.26,16.8) * (air ? .22 : 1)) % tau
    const swing = sin(phase)*stride, bob = cos(phase*2)*stride
    const breath = sin(t*2.59), sway = sin(t*1.47+.6)
    const braced = 1-aim*.76
    const load = armed ? 0 : sin(PI*reload)
    // The Blood strike lands on tick 8/24. Lead with the hips, then drive
    // the blade through the centreline exactly one third into the swing.
    const wind = smoothstep(melee,0,.156)
    const cut = smoothstep(melee,.156,.51)
    const recover = 1-smoothstep(melee,.57,1)
    const turn = (2*cut-wind)*recover*side
    const plant = wind*recover
    const rush = sin(PI*dash)
    const push = sin(PI*min(1,dash*1.85))
    const loadFoot = sin(PI*land)
    const duck = max(.37*crouch+.093*loadFoot+.077*plant+.096*rush+.051*push,slide*.696)
    const pelvisY = .909-duck + .006*breath - .033*bob + .018*stride
    const sideLean = (turnLag*.12 - bank*.16)*braced
    pelvis.position.set(.024*swing - .09*turn - .022*shoulder + .062*slide*side + .077*dx*rush,
      pelvisY,slide*.046 - .095*plant + .089*dz*rush + .014*coast)
    pelvis.rotation.set(-.021*stride+.098*slide,
      -.243*shoulder + swing*.191 - slide*.39*side - .19*dx*stride + .355*turn + .156*plant*side,
      .069*swing-.07*turn+.183*slide*side + .098*dx*rush)
    inv.copy(pelvis.quaternion).invert()
    for (const { s, thigh, shin, foot } of limbs) {
      const footPhase = cos(phase)*s
      const step = swing*s * (.338 + .076*sprinting) * (1 - .295*crouch)
      const lift = max(0,footPhase + .183*sprinting)*stride
      const trailing = s===side
      const spread = .179 + .022*abs(dx)*stride + .064*plant + .041*crouch
      let x = spread*s + step*dx*(1-.49*abs(dx))
      let y = .118 + (.165+.083*sprinting)*lift + fall*(.198 - s*.096 + clamp(vy*.01,-.048,.048))
      let z = step*dz + .129*s*shoulder*(1-stride) + s*.176*fall - s*.117*dx*stride + .166*s*side*plant*(1-stride)
      // Stretch the trailing leg behind a burst. For a slide, plant the
      // lead heel and tuck the trailing foot across the bent knee.
      const strideOut = trailing ? -.462 : .297
      x = lerp(x,spread*s+dx*strideOut,rush)
      y = lerp(y,trailing ? .256 : .159,rush)
      z = lerp(z,dz*strideOut,rush)
      x = lerp(x,(trailing ? .353 : .11)*s,slide)
      y = lerp(y,trailing ? .129 : .156,slide)
      z = lerp(z,trailing ? -.268 : -.74,slide)
      goal.set(x,y,z).sub(pelvis.position).applyQuaternion(inv)
      const toe = -.62*lift - .31*sprinting*lift + .16*s*swing + .18*fall
      orient.setFromEuler(euler.set(lerp(toe,trailing ? .362 : .951,slide),
        -.226*s+.239*turnLag,-s*slide*(trailing ? .71 : .12)))
      orient.premultiply(inv)
      reach(thigh,shin,foot,goal,.19*s+slide*s*(trailing ? 1.16 : .169),slide*.8,-1,orient)
    }

    const lean = -.198 - .191*sprinting - .146*crouch + .483*slide + .26*pitch
      + .307*rush*dz - .159*plant*cut - .066*loadFoot - .059*coast + .035*fall
    spine.rotation.set(lean+.023*bob+recoil*.076+.012*breath,
      -.264*shoulder + slide*.614*side - swing*(.26+.151*sprinting) + .19*dx*stride
        + .377*turn - .135*turnLag + .024*sway,
      sideLean - .052*swing + .166*turn - .286*rush*dx - .15*slide*side + .031*shoulder)
    j.neck.rotation.set(-lean*.69,.428*shoulder-.17*slide*side-.43*turn,
      .083*bank-.043*turnLag-.073*slide*side)
    j.head.rotation.set(.61*pitch - .139*load + recoil*.042-.014*breath,
      .048*swing - .055*load - .147*turn + .21*turnLag + .031*braced*sway,
      .068*load+.019*braced*breath)
    for (const { s, scarf, tip } of limbs) {
      const flutter = t*7.1+s*.66+.75*swing
      scarf.rotation.set(-.942-.422*stride+.129*sin(flutter)-.372*rush-.273*slide,
        -.187-.142*bank-.18*turnLag-.38*turn,.112*s - .801-.113*bank-.138*turnLag)
      tip.rotation.set(.478 - .311*stride + .316*sin(flutter-1.64),
        .183*sin(t*4.7+s)-.339*turnLag-.115,.238*sin(flutter-1.13)+.336*s-.201*bank)
    }

    // Stabilize weapon independently of gait. During a reload the support
    // hand travels to the belt, then snaps back to seat the magazine.
    inv.copy(pelvis.quaternion).multiply(spine.quaternion).invert()
    if (armed) {
      // One-handed cut. The trailing arm guards the chest on the backswing.
      orient.setFromEuler(swingPose.set(.63*plant - 1.23*cut*recover,
        1.26*turn,(.59-.84*turn*side)*side))
      goal.set((.244-.163*plant)*side-.24*turn,.321-.096*turn*side,-.34+.176*turn*turn)
    } else {
      const jogging = sprinting*(1-slide)
      orient.setFromEuler(euler.set(pitch*.88 + .129*recoil + .365*load - .49*jogging
        - .099*(1-aim) - .092*fall + .018*bob + .011*braced*breath,
        (.188*load + .312*jogging + .073*braced - .032)*shoulder - .026*bank - .095*turnLag,
        (.45*load + .177*jogging - .135*slide)*shoulder + .075*swing+.058*bank-.179*dx*rush))
      const hold = .397 + .078*aim - .084*jogging - .078*load + .009*bob - .079*(crouch-slide)
      goal.set((.257 - .048*aim)*shoulder + .013*swing,
        hold-.124*(1-abs(shoulder))-.073*push-.054*fall+.006*breath,-.088+.101*slide)
      leg.set(0,-.041,-.16 + .086*recoil + .069*load + .084*max(0,pitch))
      goal.add(leg.applyQuaternion(orient))
    }
    gun.quaternion.copy(inv).multiply(orient)
    gun.position.copy(goal).applyQuaternion(inv)
    for (const { s, upper, lower, hand } of limbs) {
      const support = (1-s*shoulder)*.5
      goal.set(.054*s*support,.012,-.243*support)
      goal.applyQuaternion(gun.quaternion).add(gun.position)
      if (armed) {
        if (s === side) goal.copy(gun.position)
        else goal.set(s*(.175 + .207*plant),.282-.136*turn*side,-.321+.38*cut*plant)
      } else if (reload) {
        const grab = sin(PI*min(1,reload/.64))
        goal.lerp(leg.set(s*.196,.067,-.167),grab*grab*support)
      }
      reach(upper,lower,hand,goal,(.69+.18*sprinting-.225*support)*s,-1,.47,gun.quaternion)
    }
  }
  update({},0)
  return { root, muzzle, pack: j.pack, update }
}

// Briar, Skitter, and Graft. The three infections share a rig but differ
// in posture, silhouette, armor, rhythm, and the color of their spores.
function infected(kind, coarse) {
  const { joint, shell, oval, panel, bake } = sculpt(coarse)
  const heavy = kind === 2, quick = kind === 1
  const skin = [0x4c9581,0x7755a5,0x784e68][kind]
  const bark = [0x163c49,0x3c2767,0x392c51][kind]
  const leaf = [0x8bbb62,0xc15fee,0xd07536][kind]
  const bloom = [0xea2540,0xfe2372,0xe5451b][kind]
  const ember = [0xff6522,0xff1371,0xff950a][kind]
  const eyes = [0xffd228,0xff96db,0xffed59][kind]
  const pit = 0x1d102e
  const w = heavy ? .318 : quick ? .205 : .218
  joint('pelvis',null,0,.871,0)
  shell(bark,[[-.13,.089,.07],[-.061,heavy ? .211 : .16,.131],
    [.052,heavy ? .196 : .15,.132],[.127,.119,.108]],textile,10)
  joint('spine','pelvis',0,.062,0)
  shell(skin,[[-.064,.14,.103],[.075,w*.606,.119],[.148,w*.661,.128],[.24,w,.17],
    [.374,w*1.17,.203],[.46,w,.164],[.5,.12,.107]],textile,10)
  shell(bark,[[.103,w*.693,.128],[.238,w*.925,.168],[.31,w*1.15,.196],
    [.392,w*1.2,.217],[.474,w,.184],[.534,w*.62,.143,0,.027]],rubber,12)
  // Hunched shoulders extend under the jaw even during a head snap.
  shell(skin,[[.392,.158,.138],[.501,.153,.148,0,-.046],[.571,.118,.139,0,-.076],
    [.64,.08,.114,0,-.108]],textile,10)
  shell(ember,[[.121,.006,.022,0,-.149],[.216,.042,.043,0,-.169],
    [.31,.095,.058,0,-.187],[.38,.068,.049,0,-.19],[.428,.007,.021,0,-.175]],led,10)
  if (!coarse) {
    shell(eyes,[[.206,.003,.008,0,-.214],[.327,.039,.017,0,-.237],
      [.392,.013,.013,0,-.224]],hot,7)
    for(let i=0;i<3;i++) {
      const z=.164+i*.02
      shell(leaf,[[0,.069],[.093,.046,.036,0,.079],[.152,.003,.013,0,.14]],
        enamel,7,[0,.183+i*.112,z])
    }
  }
  for (const s of sides) {
    // Claw-shaped ribs curl away from the exposed heart. The outer
    // thorns remain readable when the far mesh drops the fine roots.
    for(let i=coarse ? 2 : 0;i<3;i++) {
      const x = w*s, y = .101+.075*i
      shell(i===2 ? leaf : skin,
        [[0,.002,.007,x*.201,-.154],[.061,.035,.024,x*.343,-.178],
        [.101,.069,.036,x*.682,-.142],[.164,.071,.041,x*.905,-.089],
        [.219,.009,.018,x*1.186,-.045]],rubber,7,[0,y,0],[.037*i,0,0])
      if (!coarse && i>0)
        shell(ember,[[.041,.003,.005,x*.253,-.183],[.095,.012,.006,x*.59,-.178],
          [.131,.004,.005,x*.84,-.149]],led,5,[0,y,0])
    }
    if(!coarse) {
      shell(bark,[[-.148,.009,.012,.081*s,-.056],[-.022,.059,.063,.032*s],
        [.076,.049,.032],[.174,.011,.037,.063*s,-.039]],rubber,7,[w*.546*s,.05,-.049])
      shell(skin,[[-.211,.003,.004,.077*s,-.033],[-.069,.031,.046,.034*s],
        [.034,.041,.048],[.127,.013,.029,.013*s,-.044]],textile,6,[w*.513*s,.02,-.084])
    }
    if (quick) {
      // Fins stream aft on the skitter even in the low detail silhouette.
      shell(bloom,[[0,.067,.072],[.095,.071,.107,.048*s,.136],[.187,.012,.015,.157*s,.463]],
        enamel,7,[s*.145,.331,.07])
    } else if (heavy) {
      oval(bloom,s*.28,.369,.013,.167,.159,.219)
      shell(leaf,[[0,.121],[.094,.103,.092,.041*s],[.29,.003,.01,.161*s,.083]],
        enamel,8,[s*.312,.399,.056])
      shell(bark,[[0,.09,.108],[.077,.073,.127,.153*s,0],[.297,.003,.004,.206*s,.07]],
        enamel,7,[s*.231,.352,.164])
    } else if (!coarse) {
      // Torn leaf mantle on the infected station workers.
      shell(leaf,[[-.186,.033,.037,.045*s,.087],[-.083,.095,.098,.03*s,.073],
        [.041,.089,.101]],textile,8,[s*.108,.056,.024])
    }
  }
  // Hooded seed pod with a crown of curling petals and an inset, luminous
  // split jaw. Keep all large petals in the distant silhouette.
  joint('head','spine',0,quick ? .686 : .668,quick ? -.119 : -.114)
  shell(bark,[[-.177,.061,.079,0,-.056],[-.137,.117,.117,0,-.041],
    [.018,.167,.149],[.123,.149,.14],[.171,.084,.095]],rubber,12)
  shell(pit,[[-.162,.054,.029,0,-.152],[-.077,.109,.066,0,-.135],
    [.01,.149,.076,0,-.132],[.095,.137,.06,0,-.116],[.119,.089,.029,0,-.107]],
    textile,10,origin,origin,.76)
  for(const s of sides) {
    const torn = kind===0 && s===1
    // Tapered angular sockets, mirrored with the direction of growth.
    const eye = [[-.053,.005],[-.031,.026],[.042,.025],[.074,.003],[.028,-.019],[-.019,-.02]]
    panel(eyes,eye.map(([x,y])=>[-s*x,torn ? 1.43*y : y]),
      [s*.074,.016,-.199],.014,hot,[0,PI-s*.31,-s*.372])
    if(!coarse && torn) oval(pit,.072,.021,-.212,.009,.024,.008,enamel,[0,-.39,.18],7)
    // Tension lines along the brow flare into backward-curled petals.
    shell(leaf,[[-.043,.003,.014,.019*s,-.201],[.034,.021,.019,.036*s,-.2],
      [.071,.055,.037,.086*s,-.172],[.119,.036,.039,.144*s,-.109],
      [.174,.002,.007,.183*s,-.042]],rubber,7)
    shell(bloom,[[0,.073,.076],[.069,.086,.071,.033*s,.015],
      [.143,.057,.06,.076*s,.086],[torn ? .152 : heavy ? .193 : .239,
        .007,.008,(quick ? .229 : torn ? .204 : .109)*s,.181]],
        enamel,9,[s*.099,.056,-.047])
    shell(bark,[[-.132,.004,.008,.113*s,-.139],[-.051,.063,.057,.127*s,-.11],
      [.019,.057,.039,.153*s,-.082],[.075,.006,.012,.237*s,.032]],rubber,8)
    shell(bloom,[[0,.061,.057],[.052,.052,.07,.081*s,.064],
      [.111,.003,.008,.157*s,quick ? .259 : .144]],enamel,7,[s*.131,-.083,-.018])
    if (!coarse) {
      shell(ember,[[0,.003,.006],[.077,.023,.019,.024*s,.081],[.133,.004,.009,.087*s,.157]],
        led,6,[s*.126,.104,-.139])
      shell(skin,[[-.177,.004,.006,-.046*s,-.083],[-.101,.033,.023,.012*s,-.049],
        [-.043,.041,.033],[.031,.003,.005,.084*s,.054]],rubber,7,[s*.127,0,-.119])
      for(let i=0;i<3;i++) {
        const x=(.015+i*.031)*s
        const z=-.204+.004*i
        shell(bone,[[-.042-i*.012,.002,.003,-.007*s,.014],[-.021,.013,.012],
          [0,.018,.017]],enamel,5,[x,-.054+i*.009,z])
      }
    }
  }
  shell(heavy ? bark : bloom,[[0,.068,.086],[.117,.091,.09,.012,.023],
    [heavy ? .177 : .246,.005,.015,kind ? .028 : -.079,quick ? .351 : .187]],
    enamel,9,[0,.09,.008])
  if(!coarse) {
    shell(ember,[[.025,.002,.005,0,-.195],[.107,.03,.016,0,-.147],
      [.19,.008,.005,-.021,-.079]],led,7)
  }
  if(heavy) for(const s of sides) {
    shell(leaf,[[0,.077,.081],[.097,.052,.063,.091*s,-.019],
      [.2,.031,.037,.121*s,-.077],[.273,.003,.005,.089*s,-.162]],enamel,8,[s*.132,.047,.014])
  }
  joint('jaw','head',0,-.117,-.061)
  shell(skin,[[-.097,.036,.026,0,-.094],[-.042,.11,.081,0,-.068],
    [.012,.119,.089,0,-.025]],rubber,10)
  oval(bloom,0,-.018,-.093,.067,.013,.057,led,origin,7)
  if (!coarse || heavy) for(const s of sides) {
    shell(cream,[[0,.023],[.047,.019,.016,s*.009,-.016],
      [heavy ? .146 : .083,.003,.003,s*.004,-.03]],enamel,6,[s*.087,-.042,-.118])
  }

  const arm = heavy ? .135 : .087
  const length = quick ? .387 : .339
  for (const s of sides) {
    joint('upper'+s,'spine',s*w*1.102,.365,0)
    shell(skin,[[-length,.067,.079],[-length*.71,arm,arm],[-.11,arm*1.23,arm*1.32],
      [0,arm*1.31,arm*1.306],[.078,arm*.814,arm*.853]],textile,9)
    shell(bark,[[-arm*1.49,arm*.764,arm*.86,arm*.396*s],
      [-arm*.63,arm*1.441,arm*1.496,arm*.203*s],[-arm*.176,arm*1.621,arm*1.616],
      [arm*.48,arm*1.332,arm*1.295],[arm*1.11,arm*.472,arm*.651,-arm*.205*s]],rubber,10)
    if(!coarse) for(let i=0;i<2;i++) {
      const x = (i===0 ? .623 : 1.14)*s*arm
      shell(i ? leaf : skin,[[-.136,.003,.007,.049*s,-.056],[-.048,.043,.035,.027*s],
        [.058,.029,.041],[.111,.003,.006,.03*s,.097]],rubber,6,[x,-.094,i ? -.084 : -.109])
    }
    if (heavy || s === -1) {
      shell(bloom,[[0,arm],[.133,arm*.904,arm*.82,.053*s,.017],
        [.239,.005,.014,.184*s,.063]],enamel,7,[s*.051,.008,0])
      if (!coarse) for(let i=0;i<3;i++) {
        const a = i*.437+.09
        const size = arm*(i===1 ? .332 : .207)
        shell(i===1 ? eyes : ember,[[-size,.004],[0,size,size*.61],
          [size*1.93,.003,.006,size*s,.019]],led,6,
          [s*arm*1.51*sin(a),-.018-i*.023,-arm*1.55*cos(a)])
      }
    }
    joint('lower'+s,'upper'+s,0,-length,0)
    shell(bark,[[-.398,arm*.831,arm*.803],[-.309,arm*1.102,arm],
      [-.232,arm*1.344,arm*1.408,arm*.184*s],[-.125,arm*1.529,arm*1.304,arm*.147*s],
      [-.067,arm*1.194,arm*1.181],[.013,arm*.746,arm*.843]],rubber,9)
    if (!coarse || heavy) {
      shell(leaf,[[0,arm*.76],[.17,arm*.67,arm*.436,.073*s,.067],
        [.268,.004,.008,.113*s,.161]],enamel,7,[s*arm*.644,-.226,.048])
      for(const r of sides) {
        const radius = arm*r
        shell(r<0 ? skin : leaf,[[-.339,.004,.006,-radius*.147,-arm],
          [-.245,arm*.477,arm*.372,radius*.444,-arm*1.18],
          [-.149,arm*.532,arm*.523,radius*.828,-arm*.94],
          [-.029,arm*.227,arm*.243,radius*.863,-arm*.83],
          [.018,.004,.005,radius,-arm*.956]],rubber,7)
      }
      shell(ember,[[-.326,.003,.006,0,-arm],[-.242,.023,.015,0,-arm*1.45],
        [-.126,.013,.012,.018*s,-arm*1.339],[-.082,.002,.002,0,-arm*1.09]],led,6)
    }
    oval(skin,0,-.38,0,arm*1.214,arm*1.311,arm*1.061,textile,origin,9)
    for (let i = -1; i <= 1; i++) {
      if (coarse && i===0) continue
      shell(heavy ? gold : leaf,[[-.239,.004,.007,.031*i,-.138],[-.141,.042,.041,.024*i,-.043],
        [-.038,.053,.057],[.016,.036,.049]],enamel,6,[i*arm*.75,-.397,-.036])
    }
    joint('thigh'+s,'pelvis',s*(heavy ? .148 : .101),0,0)
    shell(skin,[[-.42,.067,.067],[-.304,.084,.09],[-.184,.103,.116],[-.029,.114,.119],[.043,.086,.098]],textile,8)
    if (!coarse) shell(bark,[[-.308,.014,.019,.069*s,-.068],[-.219,.078,.092,.058*s,-.036],
      [-.133,.083,.117,.061*s,-.026],[-.031,.059,.098,.039*s]],rubber,7)
    joint('shin'+s,'thigh'+s,0,-.411,0)
    shell(bark,[[-.404,.063,.077],[-.247,.081,.09,0,.019],[-.147,.102,.106,0,.038],[.053,.079,.087]],textile,9)
    if (!coarse) shell(leaf,[[-.177,.006,.009,.041*s,-.071],[-.065,.047,.048,0,-.082],
      [.019,.067,.043,0,-.076],[.084,.007,.016,.039*s,-.121]],rubber,7)
    joint('foot'+s,'shin'+s,0,-.398,0)
    shell(bark,[[-.107,.114,.181,0,-.065],[-.052,.099,.166,0,-.064],[.053,.081,.106]],textile,9)
    if (!coarse) for (const r of sides)
      shell(leaf,[[-.103,.047,.087,0,-.031],[-.03,.036,.042]],enamel,6,[r*.056,0,-.157])
  }
  return bake()
}

const strains = []
let serial = 0

/** kind follows the Blood enemy table. Feed update the same enemy snapshot
 * plus camera distance in metres. All animation deltas are in seconds. */
export function createEnemy(kind = 0) {
  const { near, far } = strains[kind] ??= {
    near: infected(kind,false), far: infected(kind,true)
  }
  const { root, j, limbs, caster } = rig(near)
  const heavy = kind === 2, quick = kind === 1
  const scale = [1,.81,1.42][kind]
  root.scale.setScalar(scale)
  root.name = ['Briar','Skitter','Graft'][kind]
  // Offset both gait and distant updates so a wave does not step in unison.
  let t = (++serial * .618034) % 1
  const lead = t < .5 ? -1 : 1
  const rhythm = (heavy ? 2.59 : quick ? 6.45 : 3.31) * (1+t*.45)
  let phase = tau*t, debt = t / 20, stride = 0

  function update(state, dt) {
    const { speed = 0, hit = 0, attack = 0, death = 0, distance = 0 } = state
    const farAway = distance > 12*scale
    root.geometry = farAway ? far.geo : near.geo
    caster.castShadow = distance < 19*scale
    root.material = hit > .58 ? impact : attack > .28 && attack < .71 ? warn : regular
    t += dt
    phase = (phase + dt*min(speed*3.68/scale,17)) % tau
    debt += dt
    if (farAway && !hit && !attack && !death && debt < 1/24) return
    stride = damp(stride,min(1,speed*1.1),15,debt)
    debt = 0

    // Briars drag one foot, runners coil low and spring, and the heavy
    // plants both feet before an overhand blow. The active claw crosses
    // the player's line at roughly 70% of the Blood attack cycle.
    const limp = kind === 0 ? lead*.37 : 0
    const gait = phase + limp*cos(phase)
    const sway = sin(gait)*stride
    const bob = cos(gait*2)*stride
    const wind = sin(PI*min(1,attack/.68))
    const slash = sin(PI*clamp((attack-.51)/.38,0,1))
    const twitch = sin(t*rhythm)
    const roll = cos(t*rhythm*.61)
    const pounce = quick ? .114*stride : 0
    const lean = (quick ? -.419 : heavy ? -.235 : -.202) - pounce
    const twist = lead*(.36*slash - .29*wind)
    const { pelvis, spine, head, jaw } = j
    pelvis.position.set((heavy ? .064 : .041)*sway,.871-(heavy ? .047 : .031)*bob+.008*twitch-.746*death-.033*slash,
      death*.196 - (quick ? .164 : .089)*slash + .036*wind)
    pelvis.rotation.set(death*1.46,.183*sway+.42*twist,.082*sway+.28*death)
    spine.rotation.set(lean - .05*bob + .114*wind - .089*slash + .127*hit,
      -.326*sway + .79*twist + .094*roll, .068*twitch - .168*hit + .193*limp + .25*twist)
    head.rotation.set(-lean + .071*twitch + .129*hit,.192*sway-.68*twist+.091*roll,
      .135*roll + .477*limp - .185*wind*lead)
    jaw.rotation.x = -.19 - .115*twitch - .68*wind - .299*slash
    inv.copy(pelvis.quaternion).invert()
    for (const { s, upper, lower, thigh, shin, foot } of limbs) {
      const leading = s === lead
      const reachOut = heavy ? (leading ? .43 : -.054) : quick ? -.26 : leading ? .973 : .211
      const ready = reachOut - s*sway*(quick ? .99 : .42) + .21*twitch
        + (leading ? heavy ? 2.43 : 1.23 : -.56)*wind
      const strike = leading ? quick ? 2.04 : heavy ? 1.51 : 1.71 : .18
      upper.rotation.set(lerp(ready,strike,slash)+.52*death,
        s*(.348*wind-.353*slash-.065),s*(.28+.51*wind+(leading ? -.25 : .48)*slash+.083*roll))
      lower.rotation.set((leading ? .57 : .325)+.172*sway*s+.304*wind-(leading ? .46 : -.315)*slash,
        .24*s,-.179*s)
      const lift = max(0,cos(gait)*s)*stride
      goal.set((heavy ? .276 : .164)*s,.107 + (quick ? .244 : .132)*(1-s*limp)*lift,
        -.293*sway*s + .121*s + s*lead*.116*slash)
      goal.sub(pelvis.position).applyQuaternion(inv)
      orient.setFromEuler(euler.set(-lift*.62,-.177*s,0)).premultiply(inv)
      reach(thigh,shin,foot,goal,.219*s,0,-1,orient)
    }
  }
  update({},0)
  return { root, update }
}
