// Cast instruments for the open country. The metal, glass, cloth and footings
// of each instrument share one indexed mesh. Keep coordinates local in metres.
import * as T from 'three'
import { fast, grain, parts } from './surface.js'
import { bask } from './glow.js'

const TAU = Math.PI * 2, Y = new T.Vector3(0, 1, 0)
const half = Math.PI / 2, signs = [-1, 1]
// Vertex finish selects the physical surface. Colour is the clean surface
// before the soot, salt and ice. A separate vertex field drives the moving bits.
const ashlar = [0, 0x807a74], basalt = [0, 0x484647]
const iron = [1, 0x48454a], black = [1, 0x292931], brass = [2, 0xc19353], copper = [2, 0x9e6239]
const oak = [6, 0x744738], horn = [7, 0xd7bf97]
const cloth = [3, 0xffffff], glass = [4, 0xffffff], wick = [5, 0xffffff]

function foundry() {
  const position = [], normal = [], color = [], details = [], index = []
  const matrix = new T.Matrix4(), face = new T.Matrix3(), p = new T.Vector3(), pigment = new T.Color()
  const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), scale = new T.Vector3()
  const origin = new T.Vector3(), unit = new T.Vector3(1, 1, 1), zero = new T.Quaternion()
  const boxShape = new T.BoxGeometry(), jewelShape = new T.OctahedronGeometry()
  const pipeShape = new T.CylinderGeometry(1, 1, 1, 7, 1, true), tipShape = new T.ConeGeometry(1, 1, 6)
  let joint = 0
  function pour(g, [finish, tint], at = origin, size = unit, rot = zero) {
    const first = position.length / 3
    const { position: pos, normal: dir, uv } = g.attributes
    matrix.compose(at, rot, size); face.getNormalMatrix(matrix); pigment.setHex(tint)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(matrix)
      position.push(p.x, p.y, p.z)
      p.fromBufferAttribute(dir, i).applyNormalMatrix(face)
      normal.push(p.x, p.y, p.z)
      color.push(pigment.r, pigment.g, pigment.b)
      details.push(finish, joint, uv.getX(i), uv.getY(i))
    }
    if (g.index) for (const i of g.index.array) index.push(first + i)
    else for (let i = 0; i < pos.count; i++) index.push(first + i)
  }
  const turn = (yaw, pitch, roll) => q.setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'))
  function box(mat, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    pour(boxShape, mat, a.set(x, y, z), scale.set(w, h, d), turn(yaw, pitch, roll))
  }
  function gem(mat, x, y, z, r, height = r, depth = r) {
    pour(jewelShape, mat, a.set(x, y, z), scale.set(r, height, depth))
  }
  function rod(mat, start, end, r, tip = false) {
    a.fromArray(start); b.fromArray(end).sub(a)
    const length = b.length()
    pour(tip ? tipShape : pipeShape, mat, a.addScaledVector(b, .5), scale.set(r, length, r), q.setFromUnitVectors(Y, b.normalize()))
  }
  function sweep(mat, points, radius, divisions = 9) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    pour(new T.TubeGeometry(path, divisions, radius, 6, false), mat)
  }
  function ring(mat, x, y, z, r, wire, yaw = 0, pitch = 0, count = 32) {
    pour(new T.TorusGeometry(r, wire, 6, count), mat, a.set(x, y, z), unit, turn(yaw, pitch, 0))
  }
  // A lathed profile also makes octagonal, polygonal and bevelled shafts.
  function profile(mat, x, y, z, points, sides = 16, yaw = 0) {
    const g = new T.LatheGeometry(points.map(([r, h]) => new T.Vector2(r, h)), sides)
    pour(g, mat, a.set(x, y, z), unit, q.setFromAxisAngle(Y, yaw))
  }
  function shaft(mat, x, y, z, r, h, sides = 12, top = r) {
    pour(new T.CylinderGeometry(top, r, h, sides), mat, a.set(x, y + .5 * h, z))
  }
  function jointed(id, emit) {
    const prev = joint
    joint = id; emit(); joint = prev
  }
  function finish() {
    const g = new T.BufferGeometry()
    for (const [attr, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['details', details, 4]])
      g.setAttribute(attr, new T.Float32BufferAttribute(list, size))
    g.setIndex(index); g.computeBoundingBox(); g.computeBoundingSphere()
    return g
  }
  return { box, gem, rod, sweep, ring, profile, shaft, jointed, pour, finish }
}

// Stone below the waist takes the crush of a charging suit. The projecting
// arms, banners and lanterns begin above the tallest player's head.
function pedestal({ shaft, profile, box, gem }) {
  const tilt = Math.PI / 8
  profile(basalt, 0, 0, 0, [[1.10, -.22], [1.10, .18], [1.04, .25], [1.04, .32], [.98, .37], [.85, .37]], 12)
  profile(ashlar, 0, .36, 0, [[.99, 0], [.99, .29], [.94, .36], [.84, .41], [.84, .55], [.72, .67]], 8, tilt)
  profile(iron, 0, .97, 0, [[.86, 0], [.86, .13], [.75, .19], [.75, 1.9], [.84, 2.04], [.84, 2.18]], 8, tilt)
  for (const y of [.38, .66, 1.12, 2.92, 3.07]) shaft(y === .66 || y === 2.92 ? copper : brass, 0, y, 0, y < .9 ? 1 : .875, .045, 8)
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8, x = Math.sin(a), z = Math.cos(a)
    box(i % 2 ? basalt : ashlar, .771 * x, 1.92, .771 * z, .45, 2.01, .28, a)
    box(black, .92 * x, 2.01, .92 * z, .31, 1.61, .07, a)
    box(i % 2 ? copper : brass, .968 * x, 2.01, .968 * z, .064, 1.73, .046, a)
    for (const y of [1.18, 2.84]) gem(brass, x, y, z, .062, .076)
    if (i % 2) continue
    gem(brass, .98 * x, 2, .98 * z, .206 - Math.abs(x) * .13, .425, .076 + Math.abs(x) * .13)
    gem(glass, 1.042 * x, 2, 1.042 * z, .135 - Math.abs(x) * .09, .297, .045 + Math.abs(x) * .09)
  }
  profile(basalt, 0, 3.12, 0, [[.83, 0], [1.11, .24], [1.11, .35], [1.04, .39], [.66, .39]], 8, tilt)
  shaft(brass, 0, 3.28, 0, 1.08, .042, 8)
  shaft(iron, 0, 3.495, 0, .76, .16)
  shaft(wick, 0, 3.59, 0, .772, .032)
}

// A swallowtail hanging by its top seam. Cut and pleat the cloth here, then
// give each thread more freedom in the wind as it approaches the hem.
function standard({ rod, gem, pour }, x, y, z, w, h) {
  const g = new T.PlaneGeometry(w, h, 9, 11), { position: pos, uv } = g.attributes
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), t = 1 - uv.getY(i), bite = 1 - Math.abs(u * 2 - 1)
    pos.setY(i, pos.getY(i) + t * h * (.23 * bite + .067 * Math.sin(38 * u)))
    pos.setZ(i, .055 * Math.sin(u * 14 + t * 1.3) * (1 + .54 * t))
  }
  g.computeVertexNormals(); g.translate(x, y - .5 * h, z); pour(g, cloth)
  rod(iron, [x - w * .63, y, z], [x + w * .63, y, z], .042)
  for (const side of signs) gem(brass, x + side * w * .63, y, z, .075, .11)
}

function relay(b) {
  const { profile, sweep, rod, gem, ring, jointed } = b
  profile(iron, 0, 3.63, 0, [[.72, 0], [.62, .32], [.43, .41], [.43, .65], [.34, .68], [.28, .91]])
  for (const s of signs) {
    sweep(brass, [[s * .52, 3.72, 0], [s * 1.55, 4.54, 0], [s * 1.91, 5.67, 0], [s * 1.94, 6.49, 0]], .102)
    rod(iron, [s * 1.91, 5.67, 0], [s * 1.31, 5.67, 0], .105)
    gem(glass, s * 1.945, 6.55, 0, .155, .46)
    standard(b, s * 1.66, 4.59, .16, .72, 1.53)
  }
  // Gimbals within a meridian ring. The two pad currents meet at the axis.
  ring(iron, 0, 5.70, 0, 1.39, .114)
  for (const z of [-.115, .115]) ring(brass, 0, 5.70, z, 1.39, .026)
  jointed(1, () => {
    ring(brass, 0, 5.70, 0, 1.135, .069, half)
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12
      gem(i % 3 ? brass : glass, 0, 5.7 + Math.sin(a) * 1.132, Math.cos(a) * 1.132, .116)
    }
  })
  jointed(2, () => {
    ring(copper, 0, 5.70, 0, .86, .062, 0, .35)
    ring(wick, 0, 5.70, 0, .8, .025, 0, .35)
    gem(glass, 0, 5.70, 0, .376, .74)
  })
  for (let i = -3; i <= 3; i++) {
    const a = i * .31, x = Math.sin(a), y = Math.cos(a)
    rod(brass, [x * 1.46, 5.7 + y * 1.46, 0], [x * 1.88, 5.7 + y * (!i ? 2.38 : 1.88), 0], .118, true)
  }
  return 5.7
}

function hunt(b) {
  const { gem, shaft, rod, sweep, ring, box } = b
  shaft(oak, 0, 3.64, 0, .46, 1.98, 9, .36)
  box(iron, 0, 5.38, 0, 3.82, .195, .19)
  for (const s of signs) {
    const h = x => x * s
    standard(b, h(1.72), 5.32, .18, .84, 2.22)
    rod(iron, [h(.36), 4.11, 0], [h(1.56), 5.42, 0], .097)
    // An iron stag with ivory antlers. The tips split from a curved beam.
    sweep(horn, [[h(.42), 5.7, .07], [h(.8), 6.12, .06], [h(1.72), 6.35, .12], [h(2.08), 6.88, 0]], .14)
    rod(horn, [h(2.08), 6.77, 0], [h(1.99), 7.77, -.22], .15, true)
    rod(horn, [h(1.48), 6.22, .06], [h(1.46), 7.35, .39], .143, true)
    rod(horn, [h(.85), 6.03, .11], [h(.63), 6.94, .24], .12, true)
    rod(horn, [h(1.95), 6.58, .1], [h(2.43), 6.97, .37], .094, true)
    gem(brass, h(.64), 5.92, .2, .27, .38)
    gem(iron, h(.39), 5.46, .43, .376, .48)
    gem(glass, h(.394), 5.49, .71, .152, .083)
    rod(brass, [h(.18), 5.57, .81], [h(.72), 5.81, .57], .074)
    rod(horn, [h(.27), 5.06, .68], [h(.31), 4.61, .93], .073, true)
  }
  gem(iron, 0, 5.48, .24, .82, 1.03, .59)
  gem(brass, 0, 5.12, .75, .366, .87, .28)
  gem(black, 0, 4.86, .91, .262, .208, .174)
  ring(brass, 0, 4.59, 1, .21, .037, 0, 0, 16)
  gem(glass, 0, 5.93, .61, .188, .39, .137)
  return 5.94
}

function choir(b) {
  const { profile, ring, sweep, rod, shaft, box, gem, jointed } = b
  box(basalt, 0, 3.76, 0, 4.18, .28, .95)
  box(brass, 0, 3.91, 0, 4.2, .056, .94)
  for (const s of signs) {
    for (let i = 0; i < 3; i++) {
      const x = s * (1.43 + .28 * i), y = 7.12 - i * .74
      shaft(i ? copper : ashlar, x, 3.94, 0, i ? .112 : .203, y - 3.94, 8)
      for (const level of [4, y - .22, y]) shaft(brass, x, level, 0, i ? .144 : .235, .076, 8)
      rod(brass, [x, y + .07, 0], [x, y + .57, 0], i ? .118 : .19, true)
      gem(glass, x, y + .49, 0, .083, .2)
    }
    const arch = [[1.43 * s, 6.05, 0], [1.41 * s, 6.9, 0], [.78 * s, 7.42, 0], [0, 8.13, 0]]
    sweep(ashlar, arch, .19)
    for (const side of signs) sweep(brass, arch.map(([x,y]) => [x, y, .186 * side]), .046)
    standard(b, s * 1.9, 5.51, .25, .74, 2.31)
  }
  gem(brass, 0, 8.17, 0, .181, .56)
  box(iron, 0, 6.67, 0, 3, .19, .41)
  ring(brass, 0, 7.26, 0, .42, .059, 0, 0, 20)
  gem(glass, 0, 7.26, 0, .27, .46)
  // The clapper hangs from the crown on its own pivot.
  jointed(1, () => {
    profile(copper, 0, 4.64, 0, [[.82, .09], [.87, 0], [.92, .052], [.9, .14], [.76, .2], [.63, .4], [.53, .74], [.47, 1.34], [.42, 1.49], [.25, 1.58], [.153, 1.61], [.153, 2]], 22)
    for (const [y, r] of [[.11, .889], [.27, .714], [1.34, .47], [1.53, .376]])
      ring(brass, 0, 4.64 + y, 0, r, .046, 0, half, 22)
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10
      gem(i % 2 ? brass : glass, .53 * Math.cos(a), 5.54, .53 * Math.sin(a), .092, .26)
    }
  })
  jointed(2, () => { shaft(iron, 0, 4.398, 0, .063, 2.27, 8); gem(glass, 0, 4.444, 0, .198, .265) })
  return 7.26
}

function convoy(b) {
  const { shaft, rod, box, gem, ring, sweep, jointed } = b
  // A wagon's wheel pressed into service as a hoist. Its lanterns travel
  // up the outer chains once the column has made it through.
  shaft(oak, 0, 3.62, 0, .344, 3.08, 8, .217)
  box(oak, 0, 6.64, 0, 4.24, .248, .36)
  box(brass, 0, 6.77, 0, 4.31, .056, .387)
  for (const s of signs) {
    rod(oak, [s * .19, 5.65, 0], [s * 1.66, 6.64, 0], .147)
    box(iron, s * 1.89, 6.64, 0, .239, .344, .402)
    gem(brass, s * 2.13, 6.64, 0, .206, .23)
    standard(b, s * .84, 6.57, -.226, .69, 2.6)
    const x = s * 1.89
    jointed(3, () => rod(iron, [x, 4.92, 0], [x, 6.63, 0], .044))
    sweep(copper, [[0, 7.72, 0], [s * .74, 7.15, 0], [x, 6.72, 0]], .038)
    jointed(2, () => {
      shaft(iron, x, 3.99, 0, .36, .133, 6)
      shaft(glass, x, 4.1, 0, .301, .63, 6)
      for (let i = 0; i < 6; i++) shaft(black, x + .3 * Math.cos(i * TAU / 6), 4.08, .3 * Math.sin(i * TAU / 6), .04, .72, 5)
      shaft(copper, x, 4.73, 0, .385, .34, 6, .102)
      gem(brass, x, 3.95, 0, .119, .257)
    })
  }
  shaft(iron, 0, 6.8, 0, .072, .99, 8)
  gem(wick, 0, 7.74, 0, .144, .395)
  rod(black, [0, 5.21, 0], [0, 5.21, .693], .155)
  jointed(1, () => {
    ring(oak, 0, 5.21, .5, 1.058, .132)
    ring(iron, 0, 5.21, .49, 1.17, .056)
    ring(brass, 0, 5.21, .61, 1.072, .05)
    for (let i = 0; i < 10; i++) {
      const x = Math.cos(i * TAU / 10), y = Math.sin(i * TAU / 10)
      rod(i % 2 ? oak : brass, [0, 5.21, .5], [x, 5.21 + y, .5], .065)
      gem(brass, x, 5.21 + y, .6, .078)
    }
    ring(brass, 0, 5.21, .66, .32, .073, 0, 0, 18)
    gem(glass, 0, 5.21, .68, .282, .299, .183)
  })
  return 5.21
}

function forge(b) {
  const { shaft, profile, sweep, rod, box, gem, ring } = b
  // A furnace feeding a fan of black iron stacks. Breaks in the jacket
  // reveal the molten core, hottest at the bottom of the crucible.
  profile(iron, 0, 3.6, 0, [[.73, 0], [.93, .18], [.93, .38], [.79, .46], [.79, 1.85], [1, 2.05], [.98, 2.2], [.59, 2.6], [.48, 2.63]], 12)
  shaft(glass, 0, 4.29, 0, .821, 1.08, 12)
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12, x = Math.sin(a), z = Math.cos(a)
    box(black, x * .84, 4.84, z * .84, .187, 1.43, .24, a)
    for (const y of [4.29, 5.35]) gem(brass, x * .976, y, z * .976, .07)
  }
  for (const y of [4.143, 5.504, 5.755]) ring(copper, 0, y, 0, y > 5.6 ? 1.01 : .896, .076, 0, half, 20)
  for (const s of signs) {
    sweep(copper, [[s * .83, 4.343, .21], [s * 1.41, 4.1, .08], [s * 1.62, 4.67, 0], [s * 1.62, 5.32, 0]], .184)
    sweep(brass, [[s * .69, 5.79, .37], [s * 1.25, 5.59, .5], [s * 1.61, 5.14, .02]], .074)
    standard(b, s * 1.76, 4.51, .262, .78, 1.41)
    rod(iron, [s * .84, 5.78, .01], [s * 1.72, 5.16, 0], .136)
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * .81, y = Math.abs(i) === 2 ? 4.87 : 5.58, top = 8.27 - .66 * Math.abs(i), r = i ? .305 : .48
    shaft(iron, x, y, 0, r, top - y, 9, r * .8)
    for (const h of [y + .24, top - .58, top - .17]) shaft(copper, x, h, 0, r * 1.04, .114, 9)
    shaft(wick, x, top - .31, 0, .92 * r, .086, 9)
    shaft(black, x, top, 0, r, .18, 9, r * 1.12)
  }
  return 8.46
}

// An airborne astrolabe. The three nested wheels have different pivots and
// clear one another through the entire lift. No upright crosses the exit.
const liftHeight = 7.15
function lift({ rod, box, ring, gem, jointed }) {
  const y = liftHeight
  for (let k = 0; k < 3; k++) jointed(k + 1, () => {
    const r = [2.42, 1.92, 1.39][k], count = 12 - k * 2
    ring(k === 1 ? copper : iron, 0, y, 0, r, .131, 0, 0, 44)
    for (const z of [-.123, .123]) ring(brass, 0, y, z, r, .034, 0, 0, 36)
    ring(wick, 0, y, 0, r - .13, .025, 0, 0, 44)
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count, x = Math.sin(a), h = Math.cos(a)
      const at = d => [x * d, y + h * d, 0]
      box(brass, ...at(r), .204, .381, .331, 0, 0, -a)
      for (const s of signs) gem(glass, x * r, y + h * r, s * .152, .093, .119, .086)
      if (!k) rod(brass, at(r + .16), at(r + (i % 2 ? .54 : .92)), .168, true)
    }
  })
  gem(glass, 0, y, 0, .604, 1.16)
  return y
}

function cache({ gem, rod, ring }) {
  // A pierced brass cage with a floating shard, small enough to read as a
  // thing to collect. The whole assembly folds into the carrier on contact.
  gem(glass, 0, 0, 0, .248, .416)
  for (const s of signs) {
    gem(brass, 0, s * .565, 0, .143, .221)
    ring(copper, 0, s * .471, 0, .161, .034, 0, half, 10)
    for (let i = 0; i < 4; i++) {
      const a = i * half
      rod(brass, [Math.cos(a) * .41, 0, Math.sin(a) * .41], [Math.cos(a) * .132, s * .48, Math.sin(a) * .132], .026)
    }
  }
  ring(iron, 0, 0, 0, .422, .047, 0, half, 16)
  ring(wick, 0, 0, 0, .46, .017, 0, half, 16)
  return 0
}

// Keep the visible model and its shadow on the same rig. Each joint is rigid
// except for the vertical chains, whose side normals stay horizontal.
const casting = `
  attribute vec4 details;
  uniform float wind;
  uniform mat4 drive[3];
  vec3 animate(vec3 p) {
    if(details.y>.5) p=(drive[int(details.y)-1]*vec4(p,1.)).xyz;
    if(details.x==3.){
      float u=details.z, t=1.-details.w, a=wind*2.3-t*3.9+p.x;
      p.z+=sign(p.z)*t*(.22+.24*sin(a)+.048*sin(a*2.6-u*7.));
      p.x+=t*t*(.109+.114*sin(a+u*.6));
      p.y+=t*(.081+.077*cos(a*.94-u*.3));
    }
    return p;
  }
`
const pose = casting + 'varying vec4 castInfo; varying vec3 localPart, vGround, onField, bare;\n'
const coat = fast + `
  uniform float weather;
  uniform vec3 lamp, banner;
  varying vec4 castInfo;
  varying vec3 localPart,vGround,onField,bare;
  vec3 scratch;
  float matt, steel;
`
const coatColor = `
  {
    vec3 q=localPart, n=normalize(bare);
    float kind=castInfo.x, grain_=n31(q*12.+2.2), rain=n31(q*vec3(31.,2.,31.)), far_=smoothstep(16.,48.,-vViewPosition.z);
    float broad=n31(q*2.13);
    vec3 base=diffuseColor.rgb;
    matt=.78; steel=0.; scratch=vec3(0.);
    if(kind<.5){
      // Slate rubbed smooth at the foot, damp around the mortar courses.
      Leaf cut=leaf(q,n,0.,1.3);
      float damp=.35*smoothstep(.42,.73,rain)+.32*(1.-smoothstep(0.,1.5,q.y));
      base*=vec3(.48,.50,.56)+.42*broad+.31*grain_+.2*cut.tone;
      if(weather==1.) base*=vec3(.56,.47,.43);
      base*=1.-damp; matt=.93-.61*damp; scratch=cut.slope*1.7;
    } else if(kind<2.5){
      // Salt leaves green verdigris around the rivets. Hot air leaves
      // oxide on the iron and soot in streaks running up the stacks.
      Leaf scale=leaf(q,n,4.,.46);
      float rub=smoothstep(.31,.67,.46*scale.tone+.16*broad+.38*grain_);
      float stain=smoothstep(.47,.67,.50*rain+.27*broad+.23*scale.proud);
      vec3 crust=weather==1.?vec3(.099,.035,.012):vec3(.016,.069,.068);
      float patina=stain*(.98-.75*rub);
      base*=.47+.54*scale.tone+.42*rub;
      base=mix(base,crust,patina);
      matt=.59-.33*rub+.25*patina;
      steel=.82-.55*patina; scratch=scale.slope*1.36;
    } else if(kind<3.5){
      // A dark damask pennant with a pair of thin selvedges and a sunburst.
      vec2 uv=castInfo.zw, p=vec2(uv.x-.5,(uv.y-.70)*3.);
      float r=length(p), a=atan(p.y,p.x+.00001);
      float rays=abs(fract(a*1.90986+.5)-.5);
      float seam=abs(abs(p.x)-.421);
      float cut=min(abs(r-.16)-.024,max(abs(r-.267)-.077,rays*.11-.014));
      cut=min(cut,min(seam-.014,abs(seam-.039)-.006));
      float ink=1.-smoothstep(-.006,.007+min(fwidth(cut),.035),cut);
      base=mix(banner,vec3(.75,.44,.15),ink*.94)*(.59+.66*grain_+.16*broad);
      base*=.70+.30*uv.y; matt=.95-.34*ink; steel=ink*.45;
      scratch=leaf(q,n,5.,.12).slope;
    } else if(kind<5.5){
      float facet=.71+.46*dot(n,vec3(-.8,.55,.19));
      float heart=kind>4.5?1.8:1.31*mix(facet,1.,far_);
      totalEmissiveRadiance+=lamp*heart*(.8+.39*grain_+.29*far_);
      base=lamp*.25; steel=.36; matt=.17;
    } else if(kind<6.5){
      float thread=n31(q*vec3(31.,1.5,31.)+broad*1.74);
      base*=.46+.62*thread+.42*grain_; matt=.77; scratch=leaf(q,n,0.,.7).slope*.57;
    } else {
      base*=.64+.37*broad+.28*grain_; matt=.55;
    }
    // Snow rests on upward-facing facets and breaks up around the lights.
    if(weather==2. && (kind<2.5 || kind>5.5)){
      float coat=smoothstep(.51,.86,n.y+.38*(grain_-.5)+.22*(broad-.5));
      base=mix(base,vec3(.73,.79,.91),coat*.95);
      matt=mix(matt,.89,coat); steel*=1.-coat;
    }
    scratch*=1.-far_;
    diffuseColor.rgb=base;
  }
`

function surface(uniforms) {
  const material = new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, vertexColors: true })
  const shadow = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  const move = source => source.replace('#include <begin_vertex>', 'vec3 transformed=animate(position);')
  material.customProgramCacheKey = () => 'instrument'
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, grain)
    s.vertexShader = pose + move(s.vertexShader)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if(details.y>.5) objectNormal=mat3(drive[int(details.y)-1])*objectNormal;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        castInfo=details; bare=normal; localPart=position;
        vec4 point_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          point_=instanceMatrix*point_;
        #endif
        onField=(modelMatrix*point_).xyz;
        // The camera cuts the whole obstructing post away at once.
        // Give the pennants and tines the same footprint as their base.
        vGround=onField;
        #ifndef USE_INSTANCING
          vGround.xz=modelMatrix[3].xz;
        #endif`)
    s.fragmentShader = coat + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + coatColor)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=matt;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=steel;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=dent(-vViewPosition,normal,localPart,scratch,faceDirection);`)
    bask(s, 'onField')
  }
  shadow.customProgramCacheKey = () => 'instrument-shadow'
  shadow.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = casting + move(s.vertexShader)
  }
  return { material: parts(material), shadow }
}

// A tender from the relief fleet. Its keel gun is the local origin.
// The hull, stitched envelope, rigging and both screws share one draw.
function tender(b) {
  const { shaft, rod, box, gem, ring, sweep, jointed, pour } = b
  const canvas = [7, 0xc09b71], keel = [1, 0x373038]
  const bands = [[-11, .02], [-9.2, 1.48], [-7, 2.51], [-4, 3.12], [0, 3.33], [4, 3.19], [7, 2.77], [9.45, 1.87], [10.6, .96], [10.95, .015]]
  function shell(profile, y, material, width = 1, sides = 24) {
    const g = new T.LatheGeometry(profile.map(([x,r]) => new T.Vector2(r, x)), sides)
    g.rotateZ(-half).scale(1, 1, width).translate(0, y, 0)
    pour(g, material)
  }
  shell(bands, 8.65, canvas)
  for (const [x,r] of bands.slice(1,-1)) {
    ring(Math.abs(x) > 8 ? brass : iron, x, 8.65, 0, r, .084, half, 0, 24)
  }
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12
    const points = bands.map(([x,r]) => [x, 8.65 + (r + .02) * Math.sin(a), (r + .02) * Math.cos(a)])
    for (let j = 1; j < points.length; j++) rod(i % 3 ? oak : copper, points[j - 1], points[j], i % 3 ? .031 : .066)
  }
  // Broad armour belt, folded prow, glazed stern cabin and belly cannon.
  shell([[-8.5, .04],[-6, 1.08],[-3, 1.39],[3.5, 1.37],[6.7, 1.05],[9.35, .04]], 2.67, keel, 1.56, 12)
  shaft(iron, 0, .20, 0, .43, 1.42, 12, .67)
  for (const y of [.08, .52, 1.26]) shaft(brass, 0, y, 0, .52 + y * .16, .16, 12)
  shaft(wick, 0, 0, 0, .38, .11)
  box(oak, -4.6, 3.87, 0, 3.2, 1.2, 2.56)
  box(copper, -4.6, 4.57, 0, 3.55, .23, 2.88)
  rod(iron, [-10.9, 8.65, 0], [-13.68, 8.65, 0], .2)
  rod(brass, [9, 2.72, 0], [11.9, 3.55, 0], .108)
  gem(glass, 11.86, 3.57, 0, .18, .41)
  for (const s of signs) {
    // Fins and trim reach past the fabric at the narrow end.
    box(oak, -10.75, 8.65 + 1.86*s, 0, 3.05, 3.5, .21, 0, 0, .33*s)
    box(copper, -12.17, 8.65 + 1.40*s, 0, .21, 3.54, .25, 0, 0, .33*s)
    box(oak, -10.82, 8.65, 1.77*s, 3.3, .15, 3.38, -.19*s)
    for (const h of [2.31, 3.36]) {
      sweep(brass, [[-7.5,h,.65*s],[-4.7,h,1.87*s],[3.7,h,2*s],[7.1,h,1.41*s],[9,h,.23*s]], .081)
    }
    for (let i = -4; i <= 4; i++) {
      const x = i*1.02
      box(brass, x, 2.83, 2.13*s, .65, .6, .15)
      box(i % 3 ? glass : black, x, 2.83, 2.22*s, .38, .38, .10)
    }
    for (const x of [-5.5, -4.65, -3.8]) box(wick, x, 4.09, 1.29*s, .61, .48, .04)
    for (const [x,r] of bands.slice(1,-1)) {
      const end = [x*.73, 3.24, 1.66*s]
      rod(black, [x, 8.65, r*s], end, .046)
      if (Math.abs(x) === 4) rod(copper, [x, 8.65, r*s], [-x*.73, 3.24, 1.66*s], .04)
    }
    rod(iron, [-3.2, 3.1, s*1.76], [-4.4, 3.23, s*4.01], .245)
    rod(copper, [-5.7, 3.23, s*4.01], [-3.67, 3.23, s*4.01], .47)
    ring(brass, -5.5, 3.23, s*4.01, 1.83, .086, half, 0, 24)
    jointed(s === 1 ? 1 : 2, () => {
      for (const angle of [0,half]) box(black, -5.5, 3.23, s*4.01, .16, .34, 3.4, .08*s, angle)
      gem(glass, -5.89, 3.23, s*4.01, .3)
    })
    standard(b, 5.73, 3.01, 1.94*s, 1.46, 2.47)
  }
  return 0
}

// The blockade ship carries twin gas cells and a ram above its ventral
// mortar. The return round aims at the muzzle, the origin of the model.
function keel({ box, rod, shaft, ring, gem, jointed, pour }) {
  const skin = [7, 0x783536], armour = [1, 0x342f33]
  function hull(mat, profile, y, z, breadth, sides) {
    const g = new T.LatheGeometry(profile.map(([x,r]) => new T.Vector2(r,x)), sides)
    g.rotateZ(-half).scale(1,1,breadth).translate(0,y,z)
    pour(g, mat)
  }
  hull(armour, [[-9,.3],[-7,.94],[-4,1.34],[4,1.24],[7,.81],[12,.055]], 2.15, 0, 1.27, 10)
  box(black, -1, 3.12, 0, 12.7, .23, 2.5)
  shaft(black, 0, 0, 0, .63, 1.56, 12, .85)
  shaft(wick, 0, -.04, 0, .43, .12, 12)
  for (const y of [.05,.33,.76]) shaft(copper, 0, y, 0, .7 + y * .15, .11, 12)
  const cells = [[-11,.03],[-10,.84],[-8,1.56],[-4,1.99],[1,2.06],[5,1.78],[8,1.06],[10,.04]]
  for (const side of signs) {
    const z = 2.6 * side
    hull(skin, cells, 5.47, z, 1, 14)
    for (const [x,r] of cells.slice(1,-1)) {
      ring(iron, x, 5.47, z, r, .09, half, 0, 14)
      rod(brass, [x,5.47-r,z], [x*.74,2.5,side], .067)
      rod(black, [x,5.47,z + r*side], [x*.74,2.32,1.18*side], .054)
    }
    for (let i = -5; i <= 5; i++) {
      gem(copper, i, 2.56, side * 1.39, .6, .63, .44)
      box(glass, i, 2.5, side * 1.73, .28, .18, .18)
      if (i % 2 === 0) rod(iron, [i,2.24,side*1.27], [i+.42,1.55,side*3.32], .22, true)
    }
    box(iron, -6.8, 2.9, side*2.9, 2.4, .22, 5.8)
    rod(brass, [-6.9,2.9,5.2*side], [-3.6,1.66,side], .12)
    ring(iron, -7.21, 2.85, side*5.2, 1.42, .095, half, 0, 18)
    jointed(side === 1 ? 1 : 2, () => {
      box(black, -7.21, 2.85, side*5.2, .12, 2.76, .24)
      box(black, -7.21, 2.85, side*5.2, .12, .24, 2.76)
      gem(wick, -7.21, 2.85, side*5.2, .35)
    })
    rod(copper, [6,2.1,side], [12.6,2.16,0], .23, true)
  }
  return 0
}

const models = { relay, choir, hunt, convoy, forge, lift, cache, tender, keel }
const cinder = new T.Color(0x8d372b), sky = new T.Color(0x346367), ember = new T.Color(0xbf5227)

// Each machine keeps its own uniforms. The shader programs are shared
// between the five posts and the lift, including their shadow pass.
export function castBeacon(kind, count = 1) {
  const cast = foundry()
  if (!['lift', 'cache', 'tender', 'keel'].includes(kind)) pedestal(cast)
  const lantern = models[kind](cast), geometry = cast.finish()
  const drive = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()]
  const uniforms = {
    lamp: { value: new T.Color() }, banner: { value: cinder.clone() }, wind: { value: 0 },
    weather: { value: 0 }, drive: { value: drive }
  }
  const { material, shadow } = surface(uniforms)
  const body = count > 1 ? new T.InstancedMesh(geometry, material, count) : new T.Mesh(geometry, material)
  body.name = kind
  body.userData = { part: kind, joint: 'world', material: 'bronze', settings: [], source: 'design/beacon-art.js' }
  body.castShadow = body.receiveShadow = true; body.customDepthMaterial = shadow
  if (count > 1) {
    body.instanceMatrix.setUsage(T.DynamicDrawUsage)
    body.frustumCulled = false
  } else {
    // All moving parts rotate about the vertical centre line.
    geometry.boundingSphere.radius += .75
  }
  const rot = new T.Euler()
  function pivot(id, h, x, y, z) {
    const m = drive[id].makeRotationFromEuler(rot.set(x, y, z, 'YXZ')), e = m.elements
    m.setPosition(-e[4] * h, (1 - e[5]) * h, -e[6] * h)
  }
  function pose(biome, t, hue, energy, raised, progress, pulse) {
    uniforms.weather.value = biome === 'shoals' ? 0 : biome === 'caldera' ? 1 : 2
    uniforms.lamp.value.copy(hue).multiplyScalar(energy)
    uniforms.banner.value.copy(cinder).lerp(ember, progress).lerp(sky, raised)
    uniforms.wind.value = t
    if (kind === 'tender' || kind === 'keel') {
      for (const [i, sign] of [1, -1].entries()) {
        const m = drive[i].makeRotationX(sign * t * 13.55), e = m.elements
        const y = kind === 'keel' ? 2.85 : 3.23, z = sign * (kind === 'keel' ? 5.2 : 4.01)
        m.setPosition(0, y - e[5]*y - e[9]*z, z - e[6]*y - e[10]*z)
      }
    } else if (kind === 'relay') {
      pivot(0, lantern, 0, t * .49 + .44 * progress, 0)
      pivot(1, lantern, -.36, 0, -t * .54)
    } else if (kind === 'choir') {
      const k = .061 + .11 * progress + .38 * pulse
      pivot(0, 6.67, k * Math.sin(t * 4.1), 0, k * .20 * Math.cos(t * 4.1))
      pivot(1, 6.67, k * .84 * Math.sin(t * 4.1 - .45), 0, k * .15 * Math.cos(t * 4.1 - .45))
    } else if (kind === 'convoy') {
      pivot(0, lantern, 0, 0, -.11 * t - raised * 2.4)
      drive[1].makeTranslation(0, raised * 1.36, 0)
      const wound = raised * 1.36 / (6.63 - 4.92)
      drive[2].makeScale(1, 1 - wound, 1).setPosition(0, 6.63 * wound, 0)
    } else if (kind === 'lift') {
      const flat = raised * (.52 + .48 * progress), spin = t * .32
      pivot(0, lantern, .89 * flat, .17 * Math.sin(spin), -.15 * t - progress * TAU)
      pivot(1, lantern, -1.54 * flat, .67 * Math.cos(spin), spin + progress * TAU)
      pivot(2, lantern, .49 * flat, -.53 * Math.sin(spin), -2 * spin)
    }
  }
  function dispose() {
    geometry.dispose(); material.dispose(); shadow.dispose()
    if (body.isInstancedMesh) body.dispose()
  }
  return { body, lantern, pose, dispose }
}
