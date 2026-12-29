// Afterglow's cast. Build each costume once, in joint-local coordinates. A
// single indexed skin keeps the cost of a crowd independent of costume detail.
import * as THREE from 'three'

const { PI, cos, sin, abs, hypot, min, max, sqrt } = Math
const { lerp, clamp, damp, smoothstep } = THREE.MathUtils
const V = THREE.Vector3
const tau = 2 * PI
const X = [PI / 2, 0, 0], Z = [0, 0, PI / 2]
const origin = [0, 0, 0]
const textile = [.85, 0, 0], enamel = [.38, .09, 0], steel = [.32, .48, 0]
const glass = [.15, .24, .09], led = [.34, .07, 1.7], hot = [.36, .05, 3.3]
const ink = 0x162135, coal = 0x242d41, petrol = 0x255365, denim = 0x376e82
const cream = 0xffedbd, silver = 0x92adc1, gold = 0xffb72a, citrus = 0xff7422
const red = 0xf33920, wine = 0x922238, cyan = 0x42faff, white = 0xfffae5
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

// Finish is per-vertex so visors, soft cloth, LEDs and painted metal can
// share a draw. Keep the normal lighting and shadow path of MeshStandard.
function paint(emissive) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, emissive })
  m.onBeforeCompile = shader => {
    singleJoint(shader)
    shader.vertexShader = 'attribute vec3 finish; varying vec3 varnish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvarnish = finish;')
    shader.fragmentShader = 'varying vec3 varnish;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = varnish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = varnish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += varnish.z * diffuseColor.rgb;')
      .replace('#include <opaque_fragment>', `
        float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        outgoingLight += vec3(.16, .25, .34) * edge * edge * edge;
        #include <opaque_fragment>`)
  }
  return m
}

const regular = paint(0x000000), impact = paint(0xffb47a), warn = paint(0x761428)

// A ring is [y, width radius, depth radius, offsetX, offsetZ]. Rounded
// rectangles and cloth folds use the same swept surface as the anatomy.
function sculpt(coarse = false) {
  const pos = [], rgb = [], joins = [], finish = [], faces = [], bones = []
  const color = new THREE.Color(), transform = new THREE.Quaternion(), rotator = new THREE.Euler(), p = new V()
  const power = (x, e) => e === 1 ? x : Math.sign(x) * abs(x) ** e

  function joint(name, parent, x = 0, y = 0, z = 0) {
    bones.push({ name, parent, x, y, z })
  }

  function shell(tint, rings, mat = textile, n = 12, at = origin, rot = origin, shape = 1) {
    if (coarse) n = max(4, Math.round(n * .55))
    color.setHex(tint)
    if (rot !== origin) transform.setFromEuler(rotator.set(...rot))
    const start = pos.length / 3
    for (let r = 0; r < rings.length; r++) {
      const [y, w, d = w, x = 0, z = 0] = rings[r]
      // Soft baked occlusion at the bottom edge of layered clothing.
      const shade = .76 + .24 * r / (rings.length - 1)
      for (let i = 0; i < n; i++) {
        const a = i * tau / n
        p.set(x + w * power(sin(a), shape), y, z + d * power(cos(a), shape))
        if (rot !== origin) p.applyQuaternion(transform)
        pos.push(p.x + at[0], p.y + at[1], p.z + at[2])
        rgb.push(color.r * shade, color.g * shade, color.b * shade)
        finish.push(mat[0],mat[1],mat[2])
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
      mat, 12, [x, y, z], rot, .21)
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

  function bake() {
    const geo = new THREE.BufferGeometry()
    for (const [name, values] of [['position', pos], ['color', rgb], ['finish', finish]])
      geo.setAttribute(name, new THREE.Float32BufferAttribute(values, 3))
    if (bones.length) {
      const weights = new Uint8Array(joins.length)
      for (let i = 0; i < weights.length; i += 4) weights[i] = 1
      geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joins, 4))
      geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4))
    }
    geo.setIndex(faces)
    geo.computeVertexNormals()
    return { geo, bones }
  }

  return { joint, shell, oval, drum, box, bake }
}

function rig(model) {
  const root = new THREE.SkinnedMesh(model.geo, regular)
  root.customDepthMaterial = depth
  root.castShadow = root.receiveShadow = true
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
  // Resolve joint names once, outside the crowd animation loop.
  const limbs = sides.map(s => ({
    s, thigh: j['thigh'+s], shin: j['shin'+s], foot: j['foot'+s],
    upper: j['upper'+s], lower: j['lower'+s], hand: j['hand'+s],
    scarf: j['tail'+s+0], tip: j['tail'+s+1]
  }))
  return { root, j, limbs }
}

// Ember, a wildfire rescue pilot. The helmet has a flared neck guard,
// inset visor, side intercoms and a high-visibility ridge along the crown.
function pilot() {
  const { joint, shell, oval, drum, box, bake } = sculpt()
  joint('pelvis', null, 0, .95, 0)
  shell(petrol, [[-.14,.12,.087],[-.096,.185,.135],[-.01,.20,.14],[.08,.165,.115]])
  shell(ink, [[.005,.207,.142],[.015,.212,.15],[.075,.2,.14],[.09,.19,.13]], textile, 16)
  for (const s of sides) {
    box(coal,.161*s,.027,.098,.102,.125,.076,textile,[0,.52*s,-.09*s])
    box(denim,.161*s,.058,.123,.107,.047,.055,textile,[0,.52*s,0])
    drum(gold,.165*s,.061,.155,.012,.012)
  }
  box(silver,0,.047,-.151,.135,.078,.031,steel)
  box(gold,0,.047,-.169,.096,.053,.014)
  box(ink,0,.047,-.177,.058,.023,.008)
  joint('spine','pelvis',0,.067,0)
  // Overlap the belt with a flexible undersuit. Terminate it inside the
  // coat, so no buried vest panel can poke through a twist of the waist.
  shell(ink,[[-.048,.149,.104],[.022,.173,.127],[.084,.17,.106]],textile,20)
  shell(wine,[[.009,.178,.125],[.039,.202,.148],[.092,.206,.153],[.115,.19,.137]],textile,20)
  shell(gold,[[.055,.205,.151],[.076,.208,.154]],enamel,20)
  shell(red, [
    [.082,.207,.155],[.105,.212,.157],[.135,.202,.153],[.167,.194,.147],
    [.194,.201,.152],[.215,.21,.152],[.285,.229,.16],[.36,.244,.17],
    [.43,.237,.15],[.486,.21,.127],[.527,.136,.106]
  ],textile,24)
  shell(cream,[[.217,.113,.032,0,-.133],[.264,.167,.051,0,-.126],
    [.376,.181,.058,0,-.128],[.424,.145,.044,0,-.121],[.445,.087,.025,0,-.118]],enamel,16)
  box(coal,0,.348,-.186,.109,.063,.014)
  for (const s of sides) {
    box(red,.015*s,.347,-.195,.016,.054,.009,enamel,[0,0,.57*s])
    shell(ink,[[.117,.024,.026,.122*s,-.117],[.242,.029,.034,.147*s,-.124],
      [.385,.03,.033,.169*s,-.124],[.471,.024,.029,.174*s,-.069]],
      textile,10,origin,origin,.36)
    box(ink,.165*s,.329,.108,.051,.282,.046,textile,[0,s*.38,-s*.13])
    box(silver,.16*s,.32,-.159,.062,.053,.014,steel,[0,-s*.305,-s*.148])
    box(ink,.16*s,.32,-.167,.042,.022,.014,enamel,[0,-s*.305,-s*.148])
    box(coal,.198*s,.178,.016,.092,.148,.127,textile,[0,0,-s*.095])
    box(citrus,.223*s,.218,.017,.064,.056,.126)
    box(ink,.255*s,.208,.017,.019,.062,.035)
    drum(gold,.267*s,.203,.017,.01,.009,steel,Z)
    // Lug and tank retaining clips on either side of the power pack.
    box(coal,.148*s,.287,.185,.048,.32,.106,steel)
    for (const y of [.172,.396]) {
      box(gold,.153*s,y,.208,.048,.048,.121)
      drum(ink,.154*s,y,.269,.012,.009)
    }
  }
  box(ink,0,.28,.159,.315,.385,.104)
  box(silver,0,.28,.21,.31,.364,.023,steel)
  box(petrol,0,.28,.224,.28,.33,.022,steel)
  for (let i = -2; i <= 2; i++) box(ink,0,.28+.042*i,.235,.206,.018,.014)
  joint('pack','spine',0,.28,.243)
  // Fit the indicator windows on the Bloodshot pack. Moving an inactive
  // lamp just behind the bezel keeps both strips in the main draw.
  for (let i = 0; i < 3; i++) {
    joint('pulse'+i,'pack',(i-1)*.033,.161,.116)
    box(cyan,0,0,0,.019,.012,.004,led)
    joint('vital'+i,'pack',(i-1)*.033,-.161,.116)
    box(gold,0,0,0,.019,.012,.004,led)
  }

  joint('neck','spine',0,.506,0)
  shell(ink,[[-.041,.107,.096],[.041,.142,.132],[.138,.116,.128,0,-.008]],textile,18)
  shell(wine,[[-.052,.16,.141],[-.022,.196,.17],[.006,.204,.174],[.031,.17,.142]],textile,20)
  const fold = [.044,0,.081]
  shell(citrus,[[-.021,.163,.147],[.003,.195,.177],[.022,.188,.163],[.043,.141,.13]],
    textile,24,[0,.025,.006],fold)
  shell(gold,[[.022,.161,.141],[.036,.19,.17],[.055,.185,.156],[.079,.131,.125]],
    textile,24,[0,.025,.006],fold)
  oval(citrus,-.117,.014,.124,.064,.046,.065)
  // Two independent scarf ends walk a short chain as the runner accelerates.
  for (const s of sides) {
    const len = s === -1 ? .215 : .155
    for (let i = 0; i < 2; i++) {
      joint('tail'+s+i, i ? 'tail'+s+0 : 'neck', i ? 0 : -.126, i ? -len : .012, i ? 0 : .134)
      shell(i ? gold : citrus, [[-len-.016,.043,.008,-.018],[-len*.5,.042,.011,.003,.017],[.01,.036,.013]])
      if (i) box(cream,-.012,-len+.026,.003,.087,.023,.026,textile,[0,0,-.28])
    }
  }

  joint('head','neck',0,.199,-.021)
  shell(ink,[[-.152,.117,.126,0,-.007],[-.096,.158,.175,0,-.012],[-.035,.172,.177],
    [.036,.16,.179],[.128,.116,.136]],enamel,24)
  shell(0x084059,[[-.096,.075,.05,0,-.112],[-.068,.142,.077,0,-.103],
    [-.018,.161,.113,0,-.089],[.05,.16,.108,0,-.087],[.085,.137,.079,0,-.075]],glass,24)
  // A respirator curves around the visor and tucks inside the scarf.
  shell(cream,[[-.147,.113,.092,0,-.049],[-.124,.146,.129,0,-.051],
    [-.091,.162,.137,0,-.046],[-.071,.155,.108,0,-.048]],enamel,24)
  shell(petrol,[[-.143,.068,.028,0,-.136],[-.115,.094,.045,0,-.147],
    [-.084,.086,.039,0,-.159],[-.067,.045,.023,0,-.166]],steel,16)
  for (let i = -2; i <= 2; i++)
    box(ink,i*.019,-.105,-.194+.003*i*i,.011,.037,.011,enamel,[.17,-.18*i,.08*i])
  for (const s of sides) {
    box(cyan,s*.065,-.012,-.194,.075,.016,.012,hot,[0,-s*.28,s*.09])
    box(white,s*.041,.022,-.198,.039,.005,.006,glass,[0,-s*.19,0])
    drum(wine,s*.143,-.083,-.108,.043,.036,enamel,Z)
    drum(gold,s*.161,-.083,-.108,.027,.017,steel,Z)
    drum(ink,s*.171,-.083,-.108,.018,.013,steel,Z)
  }
  shell(cream,[[-.089,.128,.061,0,.104],[-.065,.155,.086,0,.092],
    [.013,.173,.127,0,.061],[.05,.169,.138,0,.018],[.089,.142,.121,0,.004]],enamel,24)
  shell(red,[[.039,.18,.19],[.052,.19,.196],[.096,.174,.18],[.154,.135,.147],
    [.192,.078,.086],[.205,.026,.03]],enamel,28)
  shell(wine,[[.023,.178,.201,0,-.02],[.042,.21,.229,0,-.015],
    [.058,.195,.214,0,-.006],[.061,.178,.186]],enamel,28)
  shell(citrus,[[.038,.213,.23,0,-.015],[.048,.212,.23,0,-.015],
    [.055,.199,.218,0,-.011]],enamel,28)
  // Raised rescue stripe wraps over the helmet.
  shell(cream,[[-.188,.038,.014,0,.062],[-.16,.042,.026,0,.121],[-.112,.04,.029,0,.159],
    [-.055,.038,.022,0,.192],[.012,.035,.024,0,.198],[.065,.038,.022,0,.187],
    [.117,.038,.031,0,.157],[.163,.04,.028,0,.109],[.19,.04,.022,0,.063]],
    enamel,12,origin,[-PI/2,0,0],.43)
  // Station 07 callsign is readable at the shoulder camera's aim distance.
  box(ink,0,-.01,.185,.161,.068,.028,enamel)
  for (const s of sides) {
    box(cream,-.043+s*.012,-.01,.201,.007,.036,.009)
    box(cream,-.043,-.01+s*.017,.201,.029,.007,.009)
  }
  box(cream,-.006,.007,.201,.03,.007,.009)
  box(cream,-.003,-.01,.201,.008,.036,.009,enamel,[0,0,-.35])
  for (const s of sides) box(cyan,.043,-.01+.008*s,.201,.039,.008,.008,led)
  const pylon = new V(), tilt = new THREE.Euler()
  for (const s of sides) {
    drum(coal,s*.158,-.013,.008,.082,.054,textile,Z,20)
    drum(cream,s*.183,-.013,.008,.07,.029,enamel,Z,20)
    drum(ink,s*.2,-.013,.008,.052,.014,steel,Z,20)
    drum(cyan,s*.207,-.013,.008,.035,.012,led,Z,16)
    drum(petrol,s*.212,-.013,.008,.025,.014,steel,Z)
    // Three reflective bars on the helmet vents.
    const angle = [-.59,.726*s,.07*s]
    box(wine,s*.118,.101,.132,.087,.045,.018,enamel,angle)
    for (let i = -1; i <= 1; i++) {
      const offset = pylon.set(i*.024,0,.012).applyEuler(tilt.set(...angle))
      box(gold,s*.118+offset.x,.101+offset.y,.132+offset.z,.012,.032,.012,enamel,angle)
    }
    drum(silver,s*.109,-.018,.157,.012,.016,steel,[PI/2,.43*s,0])
  }
  drum(coal,-.181,.089,.041,.011,.18,steel,[.18,0,.07])
  drum(gold,-.187,.174,.054,.013,.031,enamel,origin)
  for (const s of sides) {
    joint('upper'+s,'spine',s*.25,.425,0)
    oval(wine,0,-.098,0,.102,.113,.093)
    shell(red,[[-.294,.071,.069],[-.248,.089,.096],[-.216,.106,.102],
      [-.183,.102,.094],[-.145,.118,.117],[-.079,.11,.116],[-.02,.086,.103]])
    shell(cream,[[-.1,.124,.129],[-.08,.132,.139],[-.019,.132,.14],
      [.048,.111,.116],[.078,.059,.082]],enamel,16)
    shell(citrus,[[-.123,.12,.12],[-.095,.132,.137],[-.084,.131,.135]],enamel,16)
    shell(gold,[[-.244,.097,.104],[-.207,.11,.108]],enamel)
    drum(wine,s*.126,-.021,0,.051,.015,enamel,Z)
    for (const r of sides) box(white,s*.136,-.017,r*.013,.01,.041,.011,enamel,[-r*.67,0,0])
    for (const r of sides) box(white,s*.136,-.032,r*.013,.01,.041,.011,enamel,[-r*.67,0,0])
    joint('lower'+s,'upper'+s,0,-.316,0)
    oval(ink,0,0,0,.076,.09,.078)
    shell(petrol,[[-.265,.061,.06],[-.193,.071,.07],[-.132,.091,.085],[-.048,.088,.09],[.002,.067,.072]])
    shell(denim,[[-.167,.092,.092],[-.09,.103,.101],[-.072,.102,.098],[-.068,.094,.09]],enamel)
    box(ink,s*.088,-.115,0,.023,.101,.106)
    for (const r of sides) box(gold,s*.101,-.115+r*.014,0,.012,.015,.068)
    drum(coal,0,-.232,0,.077,.099,steel,origin)
    drum(gold,0,-.207,0,.079,.027,enamel,origin)
    joint('hand'+s,'lower'+s,0,-.28,0)
    oval(ink,0,-.028,0,.063,.076,.066)
    for (let i = 0; i < 4; i++) box(coal,.016*s,-.061+.021*i,-.042,.087,.023,.056,textile)
    oval(petrol,-s*.045,-.004,-.014,.03,.043,.04)

    joint('thigh'+s,'pelvis',.113*s,0,0)
    shell(petrol,[[-.429,.074,.069],[-.36,.086,.09],[-.324,.096,.107],[-.252,.098,.111],
      [-.157,.106,.113],[-.098,.112,.121],[-.048,.114,.119],[.039,.079,.086]],textile,16)
    for (const y of [-.241,-.169]) drum(ink,0,y,0,.127,.041,textile,origin)
    box(coal,.101*s,-.188,.011,.086,.177,.138,textile)
    box(denim,.132*s,-.154,.004,.044,.075,.145,textile)
    box(citrus,.152*s,-.164,0,.014,.052,.032)
    joint('shin'+s,'thigh'+s,0,-.437,0)
    oval(coal,0,0,0,.097,.114,.095)
    shell(red,[[-.126,.048,.03,0,-.067],[-.086,.092,.065,0,-.064],
      [.037,.094,.068,0,-.068],[.069,.056,.046,0,-.076]],enamel,14)
    box(wine,0,-.033,-.13,.083,.058,.013)
    box(gold,0,-.028,-.14,.047,.013,.009)
    shell(ink,[[-.409,.072,.076],[-.321,.077,.08],[-.212,.089,.098,0,.016],
      [-.123,.101,.104,0,.015],[-.059,.077,.079]])
    shell(wine,[[-.359,.081,.084],[-.219,.098,.109,0,.011],[-.126,.109,.117,0,.013]],enamel)
    drum(red,0,-.16,.013,.113,.077,enamel,origin)
    drum(gold,0,-.162,.013,.115,.034,enamel,origin)
    box(cream,0,-.251,.114,.062,.064,.021,enamel,[.18,0,0])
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
    phase = (phase + dt * min(speed*3.18,17) * (air ? .26 : 1)) % tau
    const swing = sin(phase)*stride, bob = cos(phase*2)*stride
    const breath = sin(t*2.9)
    const load = armed ? 0 : sin(PI*reload)
    // The Blood strike lands on tick 8/24. Lead with the hips, then drive
    // the blade through the centreline exactly one third into the swing.
    const wind = smoothstep(melee,0,.156)
    const cut = smoothstep(melee,.156,.51)
    const recover = 1-smoothstep(melee,.57,1)
    const turn = (2*cut-wind)*recover*side
    const plant = wind*recover
    const rush = sin(PI*dash)
    const duck = max(crouch*.395 + .087*sin(PI*land) + .114*plant + .106*rush,slide*.773)
    pelvis.position.set(.032*swing - .073*turn,.942-duck + .004*breath - .026*bob - .027*stride,
      slide*.049 - .095*plant - .076*rush)
    pelvis.rotation.set(.033*stride,-.18*shoulder + swing*.204 - slide*.42 - .19*dx*stride + .355*turn + .156*plant*side,
      .055*swing-.07*turn)
    inv.copy(pelvis.quaternion).invert()
    for (const { s, thigh, shin, foot } of limbs) {
      const step = swing*s * (.343 + .069*sprint) * (1 - .314*crouch)
      const lift = max(0,cos(phase)*s + .168*sprint)*stride
      const x = (.159 + .035*abs(dx)*stride + .067*plant)*s + step*dx*(1-.49*abs(dx)) + crouch*.048*s
      const y = .117 + slide*.028 + (.18+.095*sprint)*lift + fall*(.174 - s*.072 + clamp(vy*.01,-.048,.048))
      const z = step*dz + .082*s*(1-stride) + s*.119*fall - s*.119*dx*stride + .205*s*side*plant*(1-stride)
      goal.set(x,y,lerp(z,s===-1 ? -.769 : -.381,slide))
      goal.sub(pelvis.position).applyQuaternion(inv)
      orient.setFromEuler(euler.set(-lift*(.45 + .56*sprint) + slide*1.04 + fall*.22,-.167*s,0))
      orient.premultiply(inv)
      reach(thigh,shin,foot,goal,.19*s,0,-1,orient)
    }

    const lean = -.123 - .201*sprint - .204*crouch - .103*slide + .26*pitch - .326*rush - .199*plant*cut
    spine.rotation.set(lean + .031*bob + recoil*.058,
      -.213*shoulder + slide*.31 - swing*.258 + .19*dx*stride + .377*turn,
      -.113*dx*stride - .037*swing + .166*turn - .129*rush*dx)
    j.neck.rotation.set(-lean*.66,.328*shoulder-.132*slide-.43*turn,.046*dx*stride)
    j.head.rotation.set(.56*pitch - .149*load + recoil*.054,.06*swing - .055*load - .147*turn,.068*load)
    for (const { s, scarf, tip } of limbs) {
      scarf.rotation.set(-1.1 - .32*stride + .145*sin(t*6+s)-.29*rush,.09*s-.53*turn,.26*s - .53)
      tip.rotation.set(.42 + .247*sin(t*8+s),.27*sin(t*5),.251*sin(t*6+s))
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
      orient.setFromEuler(euler.set(pitch*.88 + .129*recoil + .365*load - .378*sprint - .021*(1-aim),
        (.188*load + .204*sprint - .035)*shoulder - .023*dx*stride,.45*load*shoulder + .041*swing))
      const hold = .412 + .061*aim - .109*sprint - .078*load + .013*bob - .106*(crouch-slide)
      goal.set((.272 - .061*aim)*shoulder,hold - .124*(1-abs(shoulder)),-.076)
      leg.set(0,-.041,-.16 + .086*recoil + .069*load + .084*max(0,pitch))
      goal.add(leg.applyQuaternion(orient))
    }
    gun.quaternion.copy(inv).multiply(orient)
    gun.position.copy(goal).applyQuaternion(inv)
    for (const { s, upper, lower, hand } of limbs) {
      const support = (1-s*shoulder)*.5
      goal.set(.051*s*support,.022,-.263*support)
      goal.applyQuaternion(gun.quaternion).add(gun.position)
      if (armed) {
        if (s === side) goal.copy(gun.position)
        else goal.set(s*(.175 + .207*plant),.282-.136*turn*side,-.321+.38*cut*plant)
      } else if (reload) {
        const grab = sin(PI*min(1,reload/.64))
        goal.lerp(leg.set(s*.196,.067,-.167),grab*grab*support)
      }
      reach(upper,lower,hand,goal,.79*s,-1,.44,gun.quaternion)
    }
  }
  update({},0)
  return { root, muzzle, pack: j.pack, update }
}

// Briar, Skitter, and Graft. The three infections share a rig but differ
// in posture, silhouette, armor, rhythm, and the color of their spores.
function infected(kind, coarse) {
  const { joint, shell, oval, drum, box, bake } = sculpt(coarse)
  const heavy = kind === 2, quick = kind === 1
  const skin = [0x418a7c,0x7049b1,0x67446e][kind]
  const bark = [0x163c49,0x3c2767,0x392c51][kind]
  const leaf = [0x75ba69,0xc65dee,0xba8040][kind]
  const bloom = [0xea2540,0xfe2372,0xe5451b][kind]
  const ember = [0xff6522,0xff1371,0xff950a][kind]
  const eyes = [0xffd228,0xff96db,0xffed59][kind]
  const pit = 0x1d102e
  const w = heavy ? .318 : quick ? .205 : .218
  joint('pelvis',null,0,.871,0)
  oval(bark,0,.01,0,heavy ? .242 : .177,.145,.146,textile,origin,10)
  joint('spine','pelvis',0,.062,0)
  shell(skin,[[-.058,.143,.113],[.13,w*.78,.125],[.24,w,.17],
    [.374,w*1.17,.203],[.46,w,.164],[.5,.12,.107]],textile,10)
  shell(bark,[[.116,w*.82,.143],[.23,w*1.056,.176],[.376,w*1.23,.217],[.477,w,.18]],enamel,10)
  // The trunk extends under the jaw even during a backward head snap.
  shell(bark,[[.397,.159,.146],[.526,.122,.133,0,-.013],[.631,.105,.119,0,-.061]],textile,9)
  // A live core framed by rib-like leaf sheaths and a row of thorns.
  oval(ember,0,.29,-.198,.082,.129,.048,led,origin,10)
  if (!coarse) {
    oval(eyes,0,.284,-.228,.027,.082,.027,led,origin,8)
    for (let i = 0; i < 3; i++) {
      const z = .164 + i*.02
      shell(leaf,[[0,.069],[.093,.046,.036,0,.079],[.152,.003,.013,0,.14]],
        enamel,7,[0,.183+i*.112,z])
    }
    drum(pit,0,.051,0,.176,.074,textile,origin)
  }
  for (const s of sides) {
    if (!coarse) {
      for (let i = 0; i < 3; i++)
        oval(i === 2 ? leaf : skin,s*w*.569,.205+.077*i,-.148,w*.573,.045,.041,
          enamel,[0,s*.402,s*.47],9)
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
  joint('head','spine',0,quick ? .625 : .668,quick ? -.096 : -.064)
  shell(bark,[[-.195,.078,.085,0,-.036],[-.141,.151,.126,0,-.023],
    [.035,.202,.181],[.135,.181,.15],[.191,.094,.099]],textile,12)
  oval(pit,0,-.01,-.097,.183,.151,.122,textile,origin,12)
  for (const s of sides) {
    const wide = kind===0 && s===1
    oval(eyes,s*.085,.018,-.209,.076,wide ? .052 : .034,.018,hot,[0,-s*.39,s*.381],9)
    if (!coarse && wide)
      oval(pit,.081,.018,-.231,.012,.032,.009,enamel,[0,-.39,.18],7)
    oval(leaf,s*.102,.074,-.157,.12,.042,.055,enamel,[0,-s*.356,s*.374],9)
    shell(bloom,[[0,.084,.091],[.097,.099,.077,.044*s,.011],
      [.178,.066,.061,.095*s,.053],[wide ? .142 : .247,.004,.01,(quick ? .22 : wide ? .237 : .119)*s,.113]],
      enamel,9,[s*.111,.047,-.036])
    shell(bloom,[[0,.064,.073],[.074,.061,.06,.092*s,.038],[.131,.003,.008,.144*s,.119]],
      enamel,8,[s*.139,-.089,.006])
    if (!coarse) {
      oval(ember,s*.173,.135,-.113,.032,.095,.014,led,[.48,-s*.43,-s*.635],8)
      oval(ember,s*.164,-.03,-.141,.033,.026,.017,led,[0,-s*.52,0],7)
      for (let i = 0; i < 3; i++) {
        const x = (.021+i*.035)*s
        const z = -.209 + .011*i
        shell(cream,[[i === 2 ? -.061 : -.039,.002],[0,.022]],enamel,5,[x,-.058+i*.008,z])
      }
    }
  }
  shell(bloom,[[0,.064,.089],[.127,.098,.085,.011,.022],
    [heavy ? .294 : .231,.008,.014,kind ? .036 : -.129,quick ? .341 : .156]],
    enamel,9,[0,.111,.012])
  if (!coarse) {
    oval(ember,0,.142,-.124,.043,.063,.042,led,origin,8)
    oval(eyes,0,.145,-.153,.021,.036,.019,hot,origin,8)
  }
  joint('jaw','head',0,-.116,-.057)
  oval(skin,0,-.033,-.041,.14,.064,.108,textile,origin,10)
  oval(bloom,0,-.022,-.107,.088,.021,.076,led,origin,8)
  if (!coarse || heavy) for (const s of sides) {
    shell(cream,[[0,.026],[heavy ? .133 : .081,.003,.003,s*.013,-.021]],enamel,6,[s*.114,-.034,-.094])
  }

  const arm = heavy ? .135 : .087
  const length = quick ? .387 : .339
  for (const s of sides) {
    joint('upper'+s,'spine',s*w*1.102,.365,0)
    shell(skin,[[-length,.067,.079],[-length*.71,arm,arm],[-.11,arm*1.23,arm*1.32],
      [0,arm*1.31,arm*1.306],[.078,arm*.814,arm*.853]],textile,9)
    oval(bark,0,-.024,0,arm*1.626,arm*1.431,arm*1.62,enamel,origin,10)
    if (heavy || s === -1) {
      shell(bloom,[[0,arm],[.133,arm*.904,arm*.82,.053*s,.017],
        [.239,.005,.014,.184*s,.063]],enamel,7,[s*.051,.008,0])
      if (!coarse) for (let i = 0; i < 3; i++) {
        const a = i*.39+.145, size = arm*.356
        oval(i === 0 ? eyes : ember,s*arm*1.54*sin(a),.009-i*.029,-arm*1.54*cos(a),
          size,size,size,led,origin,7)
      }
    }
    joint('lower'+s,'upper'+s,0,-length,0)
    shell(bark,[[-.375,arm*.96,arm],[-.274,arm*1.351,arm*1.401],
      [-.124,arm*1.608,arm*1.408],[.013,arm*.726,arm*.843]],enamel,9)
    if (!coarse || heavy) {
      shell(leaf,[[0,arm*.76],[.17,arm*.67,arm*.436,.073*s,.067],
        [.268,.004,.008,.113*s,.161]],enamel,7,[s*arm*.644,-.226,.048])
      drum(ember,0,-.242,0,arm*1.551,.031,led,origin,14)
    }
    oval(skin,0,-.38,0,arm*1.214,arm*1.311,arm*1.061,textile,origin,9)
    for (let i = -1; i <= 1; i++) {
      if (coarse && i===0) continue
      shell(heavy ? gold : leaf,[[-.239,.004,.007,.031*i,-.138],[-.141,.042,.041,.024*i,-.043],
        [-.038,.053,.057],[.016,.036,.049]],enamel,6,[i*arm*.75,-.397,-.036])
    }
    joint('thigh'+s,'pelvis',s*(heavy ? .148 : .101),0,0)
    shell(skin,[[-.42,.067,.067],[-.304,.084,.09],[-.184,.103,.116],[-.029,.114,.119],[.043,.086,.098]],textile,8)
    if (!coarse) oval(bark,s*.047,-.132,-.014,.098,.145,.116,enamel,origin,9)
    joint('shin'+s,'thigh'+s,0,-.411,0)
    shell(bark,[[-.404,.063,.077],[-.247,.081,.09,0,.019],[-.147,.102,.106,0,.038],[.053,.079,.087]],textile,9)
    if (!coarse) oval(leaf,0,-.01,-.065,.082,.09,.043,enamel,origin,8)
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
  const { root, j, limbs } = rig(near)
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
    root.castShadow = distance < 19*scale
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
    const limp = kind === 0 ? lead*.29 : 0
    const gait = phase + limp*cos(phase)
    const sway = sin(gait)*stride
    const bob = cos(gait*2)*stride
    const wind = sin(PI*min(1,attack/.68))
    const slash = sin(PI*clamp((attack-.51)/.38,0,1))
    const twitch = sin(t*rhythm)
    const roll = cos(t*rhythm*.61)
    const lean = quick ? -.419 : heavy ? -.235 : -.202
    const twist = lead*(.36*slash - .29*wind)
    const { pelvis, spine, head, jaw } = j
    pelvis.position.set(.039*sway,.867-.028*bob+.008*twitch-.746*death-.033*slash,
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
      const reachOut = heavy ? .25 : quick ? -.26 : leading ? .907 : .081
      const ready = reachOut - s*sway*(quick ? .99 : .42) + .21*twitch
        + (leading ? heavy ? 2.43 : 1.23 : -.56)*wind
      const strike = leading ? quick ? 2.04 : heavy ? 1.51 : 1.71 : .18
      upper.rotation.set(lerp(ready,strike,slash)+.52*death,
        s*(.348*wind-.353*slash-.065),s*(.28+.51*wind+(leading ? -.25 : .48)*slash+.083*roll))
      lower.rotation.set((leading ? .57 : .325)+.172*sway*s+.304*wind-(leading ? .46 : -.315)*slash,
        .24*s,-.179*s)
      const lift = max(0,cos(gait)*s)*stride
      goal.set((heavy ? .234 : .166)*s,.107 + (quick ? .244 : .132)*(1-s*limp)*lift,
        -.261*sway*s + .083*s + s*lead*.116*slash)
      goal.sub(pelvis.position).applyQuaternion(inv)
      orient.setFromEuler(euler.set(-lift*.62,-.177*s,0)).premultiply(inv)
      reach(thigh,shin,foot,goal,.219*s,0,-1,orient)
    }
  }
  update({},0)
  return { root, update }
}
