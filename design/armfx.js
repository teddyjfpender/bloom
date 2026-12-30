// What the weapons themselves give off: muzzle blasts, brass, shells in flight,
// tracers and beams, barrels that glow and spin, steam, and a blade that heats
// with the combo. Blows landing belong to vfx.js and cinders.js.
//
// Four draw calls whatever happens: one batch of flat cards for all fire and
// light, one of points for sparks and steam, one of brass and one of shells. Blood
// moves the points and the brass (brass.blood) and writes what is drawn. Everything is made up front, so the first shot never stutters.
import * as T from 'three'
import { noise } from './surface.js'
import { keepLit } from './flares.js'
const V = T.Vector3, CARDS = 128, BRASS = 64, SHELLS = 8, STONES = 21, GPU = STONES + 64, MATRIX = GPU + 480 * 8, WORDS = MATRIX + BRASS * 16 + 480 * 12 + BRASS * 14, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a)
// How a card lies: turned to the camera, stretched along an axis, or square to it.
const FACE = 0, ALONG = 1, ACROSS = 2
// What is drawn on it.
const GLINT = 0, TONGUE = 1, STAR = 2, TRACER = 3, BEAM = 4, RING = 5, GATHER = 6

const cardVertex = `attribute vec3 at,axis,tint; attribute vec4 shape,look; varying vec2 p; varying vec3 c; varying vec4 l; varying float len;
  void main(){ p=position.xy; c=tint; l=look; vec3 w; float s=sin(shape.w),k=cos(shape.w); len=length(axis);
    if(shape.z<.5){ vec2 q=vec2(k*p.x-s*p.y,s*p.x+k*p.y)*shape.xy; vec4 v=viewMatrix*vec4(at,1.); v.xy+=q; gl_Position=projectionMatrix*v; return; }
    vec3 d=axis/max(len,1e-5);
    if(shape.z<1.5){ vec3 mid=at+axis*(p.x*.5+.5),eye=normalize(cameraPosition-mid),side=cross(d,eye); side/=max(length(side),.004); w=mid+side*p.y*shape.y; }
    else { vec3 u=normalize(abs(d.y)<.9?cross(d,vec3(0.,1.,0.)):vec3(1.,0.,0.)),v=cross(d,u); vec2 q=vec2(k*p.x-s*p.y,s*p.x+k*p.y)*shape.x; w=at+u*q.x+v*q.y; }
    gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`
// look: kind, age 0 to 1, seed, one number each kind reads its own way.
const cardFragment = noise + `varying vec2 p; varying vec3 c; varying vec4 l; varying float len;
  // Hottest in the middle, but never plain white: the class keeps its colour.
  vec3 heat(float v){ return mix(c,vec3(1.,.93,.84)*.62+c*.45,clamp(v*v*.7,0.,1.))*v; }
  void main(){ float k=l.x,u=l.y,seed=l.z,e=l.w,r=length(p),v=0.; vec3 col=vec3(0.); float solid=0.;
    if(k<.5){ v=pow(max(0.,1.-r),3.)*1.6; float a=max(0.,1.-abs(p.x))*exp(-abs(p.y)*26.),b=max(0.,1.-abs(p.y))*exp(-abs(p.x)*26.); v+=(a*a+b*b)*e; col=heat(v)*(1.-u); }
    else if(k<1.5){ float x=p.x*.5+.5,n=fbm(vec3(x*3.2-seed-u*3.,p.y*1.7,seed)),m=n31(vec3(x*11.-u*9.,p.y*6.,seed+4.)); float body=sin(3.1416*pow(x,.42))*(.30+.95*n)*(.8+.3*e); v=smoothstep(body,body*.10,abs(p.y)+m*.12); float tail=smoothstep(1.02,.30,x+u*.55+m*.25); v*=tail*(1.-u*u); float core=smoothstep(.5,.0,abs(p.y)/(body+.01)+x*.9); col=heat(v*.75+core*.85)*v*1.55; }
    else if(k<2.5){ float a=atan(p.y,p.x),n=fbm(vec3(cos(a)*2.3,sin(a)*2.3,seed)),lobes=pow(.5+.5*cos(a*e+seed),5.); float edge=.20+.80*lobes*(.45+.75*n)+.10*n; v=smoothstep(edge,edge*.08,r*(1.+u*.5)); float bore=smoothstep(.0,.16,r); col=heat(v*1.0+exp(-r*r*30.)*.8)*v*mix(1.,bore,.25)*(1.-u*u)*1.25; }
    else if(k<3.5){ float x=p.x*.5+.5,w=.10+.90*pow(x,1.6); v=exp(-pow(abs(p.y)/w*2.1,2.))*pow(x,1.4)*smoothstep(1.,.97,x); col=heat(v*1.5)*(1.-u)*2.4; }
    else if(k<4.5){ float x=(p.x*.5+.5)*len,n=fbm(vec3(x*1.6,p.y*1.2+seed,u*2.2+seed)),thin=mix(1.,.10,smoothstep(0.,.55,u)); float core=exp(-pow(p.y/(.10*thin+.012),2.)),wave=sin(x*3.3-u*7.)*.42*u,wave2=-wave; float wisp=exp(-pow((p.y-wave)/.075,2.))+exp(-pow((p.y-wave2)/.075,2.)); float sheath=exp(-pow(p.y/(.42*thin+.05),2.))*(.25+.9*n);
      float ends=smoothstep(0.,.5,x)*smoothstep(0.,1.2,len-x); col=(heat(core*1.35)*1.9*pow(1.-u,1.6)+c*sheath*1.35*pow(1.-u,1.7)+c*wisp*(.35+.9*n)*u*pow(1.-u,1.4)*2.2)*ends*e; }
    else if(k<5.5){ float at=mix(.30,.86,1.-pow(1.-u,2.6)),n=fbm(vec3(p*3.4,seed+u*1.4)),w=mix(.05,.17,u); v=exp(-pow((r-at-(n-.5)*.26)/w,2.)); col=heat(v)*pow(1.-u,2.4)*1.9; solid=e*v*(.25+.75*n)*(1.-u)*smoothstep(.02,.25,u)*.55; col+=vec3(.060,.055,.052)*solid; }
    else { float a=atan(p.y,p.x),n=n31(vec3(cos(a)*5.,sin(a)*5.,seed)),at=1.-fract(u+n*.55); v=smoothstep(.05,.0,abs(fract(a*2.546+n)-.5)*r)*smoothstep(.22,.0,abs(r-at))*smoothstep(1.,.7,r); v=v*e+exp(-r*r*26.)*e*e*1.3; col=heat(v)*1.7; }
    if(max(max(col.r,col.g),max(col.b,solid))<.003) discard; gl_FragColor=vec4(col,solid); }`

// A round case, and a shell with a nose, bands and a tail.
function turned(list, sides, stripes) {
  const g = new T.LatheGeometry(list.map(([r, y]) => new T.Vector2(r, y)), sides), n = g.attributes.position.count, c = new Float32Array(n * 3), rows = list.length
  for (let i = 0; i < n; i++) c.set(stripes[Math.min(stripes.length - 1, i % rows)], i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g
}
// The Blood side: one block of memory that both languages read, laid out as VigilBrass.
export function createBrass(code, stones, long, round) {
  const e = new WebAssembly.Instance(code).exports; e.__wasm_call_ctors?.()
  const base = e.blood_alloc(WORDS * 4, 16); if (!base) throw Error('Could not allocate the brass')
  const f = new Float32Array(e.memory.buffer, base, WORDS), u = new Uint32Array(e.memory.buffer, base, 6); f.fill(0)
  u[3] = Math.min(32, stones.length); f[7] = long; f[8] = round; stones.slice(0, 32).forEach(([x, z], i) => { f[STONES + i * 2] = x; f[STONES + i * 2 + 1] = z }); e.brass(base, 3, 0, 0)
  const from = (at, wx, wy, wz, spread, loose) => { f[9] = at.x; f[10] = at.y; f[11] = at.z; f[12] = spread; f[13] = wx; f[14] = wy; f[15] = wz; f[16] = loose }
  return {
    gpu: f.subarray(GPU, MATRIX), matrix: f.subarray(MATRIX, MATRIX + BRASS * 16), get live() { return u[0] }, get moving() { return u[5] }, get clink() { return f[6] },
    puff(n, at, wx, wy, wz, loose, life, size, fall, smoke, spread = .05) { if (n < .5) return; from(at, wx, wy, wz, spread, loose); f[17] = life; f[18] = size; f[19] = fall; f[20] = smoke; e.brass(base, 1, Math.round(n), 0) },
    eject(at, wx, wy, wz) { from(at, wx, wy, wz, 0, .9); e.brass(base, 2, 0, 0) },
    step(dt) { e.brass(base, 0, 0, dt) }, clear() { e.brass(base, 3, 0, 0) }
  }
}
export function createArmFx({ doc, code, map }) {
  const root = new T.Group(); root.name = 'arm effects'; const hot = new T.Color(doc.palette.ember), brassy = new T.Color(doc.palette.trim), v = doc.vfx, big = doc.body.height / 2.34
  const quiet = o => { o.frustumCulled = false; root.add(o); return o }
  // ---- Cards
  const quad = new T.PlaneGeometry(2, 2), cards = new T.InstancedBufferGeometry(); cards.index = quad.index; cards.setAttribute('position', quad.attributes.position)
  const lanes = Object.fromEntries([['at', 3], ['axis', 3], ['tint', 3], ['shape', 4], ['look', 4]].map(([n, s]) => { const a = new T.InstancedBufferAttribute(new Float32Array(CARDS * s), s).setUsage(T.DynamicDrawUsage); cards.setAttribute(n, a); return [n, a] })); cards.instanceCount = 0
  const fire = quiet(new T.Mesh(cards, new T.ShaderMaterial({ vertexShader: cardVertex, fragmentShader: cardFragment, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }))); fire.renderOrder = 6
  const pool = Array.from({ length: CARDS }, () => ({ life: 0, at: new V(), axis: new V(), vel: new V(), tint: new T.Color() })); let turn = 0
  // One card. life in seconds, grow: size gained over its life.
  function card(kind, lay, at, { axis, life = .06, wide = .3, tall = wide, roll = rnd(0, 6.28), tint = hot, power = 1, extra = 1, grow = 0, vel, seed = rnd(0, 60), wait = 0, tag = '' } = {}) {
    const o = pool[turn = (turn + 1) % CARDS]; Object.assign(o, { kind, lay, life, fresh: true, age: -wait, wide, tall, roll, power, extra, grow, seed, tag }); o.at.copy(at); axis ? o.axis.copy(axis) : o.axis.set(0, 0, 0); vel ? o.vel.copy(vel) : o.vel.set(0, 0, 0); o.tint.copy(tint); return o
  }
  // A new card is drawn once before it ages, so a slow frame cannot swallow a muzzle flash.
  function lay(dt) {
    let n = 0
    for (const o of pool) { if (!(o.life > 0)) continue; const h = o.fresh ? 0 : dt; o.fresh = false; o.age += h; if (o.age < 0) continue; if (o.age >= o.life) { o.life = 0; continue }
      const u = o.age / o.life, k = 1 + o.grow * u; o.at.addScaledVector(o.vel, h); lanes.at.setXYZ(n, o.at.x, o.at.y, o.at.z); lanes.axis.setXYZ(n, o.axis.x, o.axis.y, o.axis.z)
      lanes.tint.setXYZ(n, o.tint.r * o.power, o.tint.g * o.power, o.tint.b * o.power); lanes.shape.setXYZW(n, o.wide * k, o.tall * k, o.lay, o.roll); lanes.look.setXYZW(n, o.kind, u, o.seed, o.extra); n++ }
    cards.instanceCount = n; fire.visible = n > 0; if (n) for (const a of Object.values(lanes)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
  // ---- Sparks and steam, and brass that bounces and stays where it falls
  const long = doc.kit.gun === 'mortar', caseLong = (long ? .15 : .085) * big, caseWide = (long ? .040 : .0148) * big, dark = [.08, .05, .03], full = [1, 1, 1]
  const metal = createBrass(code, map.stones, caseLong * .5, caseWide * 1.12), stream = new T.InterleavedBuffer(metal.gpu, 8).setUsage(T.DynamicDrawUsage), cloud = new T.BufferGeometry(); cloud.setAttribute('position', new T.InterleavedBufferAttribute(stream, 3, 0)); cloud.setAttribute('size', new T.InterleavedBufferAttribute(stream, 1, 3)); cloud.setAttribute('look', new T.InterleavedBufferAttribute(stream, 4, 4)); cloud.setDrawRange(0, 0)
  const points = quiet(new T.Points(cloud, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { px: { value: 800 }, clock: { value: 0 }, hue: { value: hot } },
    // look: above nothing a spark's strength, below it how thick the steam is; seed; life left.
    vertexShader: 'attribute vec4 look; attribute float size; uniform float px; varying vec4 c; void main(){ c=look; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(size*px/-q.z,1.,200.); }',
    // Steam is torn, pale and lit from above. Sparks are small and hard, white while young.
    fragmentShader: noise + 'uniform float clock; uniform vec3 hue; varying vec4 c; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float r=length(p); if(r>1.) discard; if(c.x<0.){ float n=fbm(vec3(p*1.5+c.y*40.,clock*.7+c.y*9.)),a=smoothstep(1.,.15,r+(n-.5)*1.1)*-c.x*.55; if(a<.004) discard; gl_FragColor=vec4(vec3(.26,.255,.25)*(.72-.38*p.y)*a,a*.70); } else { float k=(1.-r)*(1.-r); gl_FragColor=vec4((hue+vec3(.5,.35,.12)*c.x)*c.x*k*2.8,0.); } }' }))); points.renderOrder = 5
  // Steam: how thick, 0 to 1. It rises.
  const steam = (n, at, dir, speed, size = .22, life = .9, thick = .7) => metal.puff(n, at, dir.x * speed, Math.max(.2, dir.y * speed), dir.z * speed, speed * .22, life, size, -.9, thick)
  const sparks = (n, at, dir, speed, size = .022, life = .4) => metal.puff(n, at, dir.x * speed, 1.2 + dir.y * speed, dir.z * speed, speed * .45, life, size, 9.8, 0, .04)
  const brass = quiet(new T.InstancedMesh(turned([[0, -.5], [1, -.5], [1.12, -.48], [1.12, -.42], [.96, -.40], [1, -.36], [.94, .30], [.80, .36], [.80, .5], [.62, .5], [.58, .1], [0, .1]].map(([r, y]) => [r * caseWide, y * caseLong]), 9, [dark, full, full, full, full, full, full, full, full, dark, dark, dark]), new T.MeshStandardMaterial({ color: brassy.clone().lerp(new T.Color(0xd9a659), .6), roughness: .33, metalness: 1, vertexColors: true }), BRASS)); brass.castShadow = true
  brass.instanceMatrix = new T.InstancedBufferAttribute(metal.matrix, 16).setUsage(T.DynamicDrawUsage)
  const M = new T.Matrix4(), none = new T.Matrix4().makeScale(0, 0, 0), Q = new T.Quaternion(), R = new T.Quaternion(), S = new V(), A = new V(), B = new V(), C = new V(), C2 = new V(), up = new V(0, 1, 0)
  const eject = () => { const k = rnd(1.6, 2.8), b = -rnd(.1, .9); metal.eject(port, side.x * k + aim.x * b, rnd(1.6, 2.6), side.z * k + aim.z * b) }
  // ---- Shells in flight
  const bone = new T.Color(doc.palette.bone).toArray(), trim = brassy.toArray(), soot = [.03, .03, .03]
  const flying = quiet(new T.InstancedMesh(turned([[0, -.150], [.030, -.150], [.034, -.128], [.046, -.120], [.046, -.092], [.042, -.088], [.044, .02], [.047, .024], [.047, .050], [.043, .054], [.036, .098], [.020, .130], [0, .142]].map(([r, y]) => [r * 1.35, y * 1.35]), 14, [soot, soot, soot, trim, trim, bone, bone, trim, trim, bone, bone, trim, trim]), new T.MeshStandardMaterial({ roughness: .5, metalness: .35, vertexColors: true }), SHELLS)); flying.castShadow = true; flying.count = SHELLS; for (let i = 0; i < SHELLS; i++) flying.setMatrixAt(i, none)
  const wakes = new Map(); let had = 0
  function shells(dt, list) {
    list.length ? 0 : wakes.clear(); if (!list.length && !had) return; had = list.length
    for (let i = 0; i < SHELLS; i++) { const s = list[i]; if (!s) { flying.setMatrixAt(i, none); continue }
      let w = wakes.get(s.id); if (!w) wakes.set(s.id, w = { puff: 0, tick: 0, turn: rnd(0, 6) }); A.set(s.vx, s.vy, s.vz); const speed = A.length()
      if (s.on) A.set(-s.dx, .35, -s.dz); if (A.lengthSq() < .01) A.set(1, .1, 0); w.turn += dt * speed * (s.bounced ? 1.4 : .35); Q.setFromUnitVectors(up, A.normalize()); if (s.bounced && !s.on) Q.premultiply(R.setFromAxisAngle(B.set(-A.z, 0, A.x).normalize(), w.turn))
      A.set(s.x, s.y, s.z); flying.setMatrixAt(i, M.compose(A, Q, S.setScalar(big * .85)))
      // Smoke while it moves; then a pulse that quickens until it goes.
      if (!s.on && speed > 2 && (w.puff -= dt) <= 0) { w.puff = .022; steam(1, A, C.set(-s.vx, .3, -s.vz).normalize(), .4, .15, .75, .8); sparks(1, A, C, 1.2, .018, .28) }
      if (!s.on && speed > 2) { if ((w.tick -= dt) <= 0) { w.tick = .03; card(GLINT, FACE, A.set(s.x, s.y, s.z), { life: .13, wide: .34 * big, extra: .35, power: 1.5, roll: 0 }) } }
      else if ((w.tick -= dt) <= 0) { w.tick = (.17 - .125 * s.hot); card(GLINT, FACE, A, { life: .085 + .02 * s.hot, wide: .22 + .34 * s.hot, extra: .5 + s.hot, power: 1 + 1.6 * s.hot, roll: 0 }) } }
    flying.instanceMatrix.needsUpdate = true
  }
  // ---- Hot metal. The barrels and blade get their own copy of the steel, which can glow.
  const warmth = { barrel: { value: 0 }, wire: { value: 0 }, coals: { value: 1 }, blade: { value: 0 }, sweat: { value: 0 }, clock: { value: 0 }, hue: { value: hot }, span: { value: new T.Vector2(.2, doc.gun.length) }, cut: { value: new T.Vector2(doc.blade.width, doc.blade.length) } }
  const glowing = { // each adds light to `totalEmissiveRadiance` at q, the point on the part in metres
    barrel: `float x=clamp((-q.z-span.x)/(span.y-span.x),0.,1.),g=barrel*barrel*(.10+.90*smoothstep(.05,1.,x*x))*(.65+.6*fbm(q*vec3(30.,30.,7.)-vec3(0.,0.,clock*.4))); g=min(g,1.); totalEmissiveRadiance+=mix(vec3(1.,.085,.008),vec3(1.,.30,.05),g*g)*g*g*(.42*mix(.25,1.,smoothstep(.05,.45,dot(normal,normalize(vViewPosition)))))+hue*wire*wire*.10*smoothstep(.2,1.,x);`,
    blade: `float d=clamp(-q.z/cut.y,0.,1.),low=smoothstep(.10,-.62,(q.y+.05*cut.x)/cut.x),n=fbm(q*vec3(1.,16.,9.)-vec3(0.,0.,-clock*.5)),g=blade*(.07+low*low)*(.45+1.*n)*smoothstep(.06,.35,d); totalEmissiveRadiance+=mix(hue*vec3(.9,.55,.45),vec3(1.,.72,.42),clamp(g*g*.35,0.,.55))*g*g*1.05;`,
    // Coals: never one flat colour, and they breathe.
    coals: `float n=fbm(q*vec3(24.,24.,15.)+vec3(clock*.13,-clock*.35,clock*.21)),m=n31(q*70.-vec3(0.,clock*.8,0.)); float lump=smoothstep(.22,.74,n*.8+m*.28); totalEmissiveRadiance*=(.16+1.55*lump*lump)*coals; totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance*vec3(1.,.55,.35),smoothstep(.6,.2,lump));`,
    // The long gun's wire carries the charge toward the muzzle in pulses.
    wire: `float x=clamp((-q.z-span.x)/(span.y-span.x),0.,1.),run=pow(.5+.5*sin((x*7.-clock*(3.+wire*16.))*6.283*.5),4.); totalEmissiveRadiance*=.22+coals*.35*barrel+wire*(1.1+2.2*run)*step(x,wire*1.15+.05);`
  }
  const made = []; let worn = null
  function dress(warden) {
    worn = warden; for (const m of made.splice(0)) m.dispose(); const copies = new Map()
    // A plain clone would write the shared pictures in userData out as PNG, and take half a second.
    const copy = (material, kind) => { const id = material.uuid + kind; if (copies.has(id)) return copies.get(id); const extra = material.userData; material.userData = {}; const m = material.clone(); material.userData = extra; const base = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? ''; if (material.userData.own) m.userData.own = material.userData.own
      m.onBeforeCompile = (s, r) => { base?.call(material, s, r); Object.assign(s.uniforms, warmth); const has = s.fragmentShader.includes('varying vec3 vAt')
        if (!has && !s.fragmentShader.includes(',vAt')) { s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvAt=position;'); s.fragmentShader = 'varying vec3 vAt;\n' + noise + s.fragmentShader }
        s.fragmentShader = 'uniform float barrel,wire,coals,blade; uniform vec3 hue; uniform vec2 span,cut;\n' + (/uniform float[^;]*\bclock\b/.test(s.fragmentShader) ? '' : 'uniform float clock;\n') + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 q=vAt; ${glowing[kind]} }`) }
      m.customProgramCacheKey = () => key + '-hot-' + kind; copies.set(id, m); made.push(m); return m }
    for (const [name, joint] of [['barrels', 'barrel'], ['blade', 'blade'], ['gun', 'gun']]) for (const o of warden.joints[name].children) { if (!o.isMesh) continue; const kind = o.userData.material; o.userData.plain ??= o.material
      if (kind === 'ember' || kind === 'edge') o.material = copy(o.userData.plain, name === 'barrels' && doc.kit.gun === 'longgun' ? 'wire' : 'coals')
      else if (kind === 'steel' && joint !== 'gun' || kind === 'trim' && joint === 'barrel') o.material = copy(o.userData.plain, joint) }
  }
  // ---- Muzzles
  const muzzle = new V(), aim = new V(), side = new V(), port = new V(), tip = new V(), heel = new V(), pipe = new V(), turnTo = new T.Quaternion(), white = new T.Color(1, .86, .66), warmTint = new T.Color()
  // How far a round goes before stone, the wall or a body stops it.
  let ends = 0, met = false
  function far(from, dir, foes, through) {
    if (ends && met && !through) return ends
    const [half, near, end] = map.hall, wall = half + .8; let d = 34; if (dir.x) d = Math.min(d, ((dir.x > 0 ? wall : -wall) - from.x) / dir.x); if (dir.z) d = Math.min(d, ((dir.z > 0 ? end + 1 : near - 1) - from.z) / dir.z)
    const meet = (x, z, r) => { const dx = x - from.x, dz = z - from.z, a = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x); if (a > 0 && off < r) d = Math.min(d, a - Math.sqrt(r * r - off * off)) }
    // Walls are boxes turned by yaw: where the line first enters one.
    for (const [x, z, w, h, yaw = 0] of map.walls ?? []) {
      const c = Math.cos(yaw), e = Math.sin(yaw), ox = from.x - x, oz = from.z - z, u = c * ox - e * oz, v = e * ox + c * oz, du = c * dir.x - e * dir.z || 1e-6, dv = e * dir.x + c * dir.z || 1e-6
      const a = Math.max(Math.min((-w - u) / du, (w - u) / du), Math.min((-h - v) / dv, (h - v) / dv)), b = Math.min(Math.max((-w - u) / du, (w - u) / du), Math.max((-h - v) / dv, (h - v) / dv)); if (b > a && a > .3) d = Math.min(d, a)
    }
    if (from.y < 1.35) for (const [x, z] of map.stones) meet(x, z, .95); if (!through && !ends) for (const f of foes) if (!f.out) meet(f.x, f.z, .62); return Math.max(.6, ends && !through ? Math.min(d, ends) : d)
  }
  const small = Math.sqrt(doc.gun.bore / .055)
  const blast = {
    // A chattering star, never twice the same, with jets from the ported brake.
    rotary(e, foes) {
      const m = v.muzzle, fat = e.heat > 0 && e.warm, k = fat ? .8 + .7 * e.heat : .75 + .45 * e.spin; warmTint.copy(hot).lerp(white, fat ? e.heat * .45 : .12)
      card(STAR, FACE, muzzle, { life: .045, wide: .40 * k * small * big, extra: fat ? 5 : 6, power: 1.2 * m, tint: warmTint })
      card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar((fat ? 1.25 : .85) * k * rnd(.75, 1.2) * big), tall: (fat ? .30 : .17) * k * big, life: fat ? .075 : .05, power: 1.15 * m, extra: fat ? 1.4 : .8, tint: warmTint })
      for (const s of [-1, 1]) card(TONGUE, ALONG, B.copy(muzzle).addScaledVector(aim, -.05), { axis: A.copy(side).multiplyScalar(s * .34 * k * rnd(.6, 1.2)).addScaledVector(aim, -.06).setY(rnd(-.12, .2)), tall: .075 * k, life: .04, power: .9 * m, extra: .6, tint: hot })
      // The suit stands between the player and this gun, so the glow has to spill
      // round it, and the round has to show on its way and where it stops.
      card(GLINT, FACE, muzzle, { life: .06, wide: 1.15 * k * big, extra: .5, roll: 0, power: .55 * m, tint: hot })
      const d = far(muzzle, aim, foes); streak(d, fat ? .075 : .060, 1.25 * v.tracer, 95, 3.4); smack(d, 95, fat ? .30 + .14 * e.heat : .26, v.tracer)
      if (fat) sparks(3 + 4 * e.heat, muzzle, aim, 7, .020, .34); else if (Math.random() < .35) sparks(2, muzzle, aim, 6)
      if (Math.random() < .3) steam(1, muzzle, aim, 1.4, .16, .7, .45)
    },
    // A cough: a fat ball of fire, a ring of smoke rolling off the rim, and a shove of dust.
    mortar() {
      const m = v.muzzle; card(STAR, FACE, muzzle, { life: .10, wide: .60 * big, extra: 3, power: .55 * m, tint: hot }); card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(1.15 * big), tall: .46 * big, life: .13, power: .65 * m, extra: 1.6, tint: warmTint.copy(hot).lerp(white, .25) })
      card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .08), { axis: aim, wide: .32 * big, grow: 1.1, life: .50, extra: 1, power: .45 * m, vel: A.copy(aim).multiplyScalar(2.6) }); card(RING, ACROSS, muzzle, { axis: aim, wide: .30 * big, grow: 1.4, life: .20, extra: 0, power: .6 * m, vel: A.copy(aim).multiplyScalar(5) })
      steam(14, muzzle, aim, 3.4, .30, 1.3, .8); steam(4, port, A.copy(up), 1.4, .2, .9, .6); sparks(16, muzzle, aim, 8, .028, .5)
    },
    // Two hard spears of light from twin barrels and a cross of gas from the brake.
    longgun(e, foes) {
      const m = v.muzzle, k = e.beat ? 1.35 : 1, l = e.lance ?? 0; warmTint.copy(hot).lerp(white, .15 + (e.beat ? .25 : 0))
      const gas = (long, tall, life) => { for (const s of [-1, 1]) card(TONGUE, ALONG, B.copy(muzzle).addScaledVector(aim, -.06), { axis: A.copy(side).multiplyScalar(s * long).addScaledVector(aim, -long * .35), tall, life, power: m, extra: .5, tint: hot }); card(TONGUE, ALONG, B, { axis: A.copy(up).multiplyScalar(long * .8).addScaledVector(aim, -long * .3), tall: tall * .8, life, power: .8 * m, extra: .5, tint: hot }) }
      if (!l) { card(TONGUE, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(1.25 * k * big), tall: .085 * k * big, life: .06, power: 1.3 * m, extra: .4, tint: warmTint }); card(STAR, FACE, muzzle, { life: .05, wide: .30 * k * big, extra: 4, power: 1.1 * m, tint: warmTint, roll: .785 }); gas(.36 * k, .06, .055); const d = far(muzzle, aim, foes); streak(d, e.beat ? .075 : .055, (e.beat ? 1.6 : 1.2) * v.tracer, 130, 4.2); smack(d, 130, e.beat ? .46 : .32, v.tracer); steam(2, muzzle, aim, 1.6, .13, .6, .4); return }
      // The big one: a line of light that stays a moment, curls apart and goes.
      const d = Math.min(34, far(muzzle, aim, foes, l > .9)), w = .10 + .26 * l; card(BEAM, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(d), tall: w * big, life: .22 + .40 * l, extra: .55 + .75 * l + (e.crest ? .35 : 0), power: v.tracer, tint: hot })
      for (let i = 0; i < 1 + 2 * l; i++) card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .25 + i * i * .22 + i * .5), { axis: aim, wide: (.13 + .045 * i) * (1 + l), grow: 1.8, life: .20 + .05 * i, wait: i * .012, extra: 0, power: (1.5 - i * .16) * m })
      card(STAR, FACE, muzzle, { life: .10, wide: (.36 + .42 * l) * big, extra: 4, power: 1.25 * m, tint: warmTint, roll: .785 }); card(GLINT, FACE, muzzle, { life: .16, wide: .9 * l * big, extra: 1.6, roll: 0, power: 1.2 * m }); gas(.55 + .45 * l, .10, .12)
      for (let i = 0; i < 9 * l; i++) steam(1, B.copy(muzzle).addScaledVector(aim, .4 + i * d / 16), A.set(rnd(-1, 1), .4, rnd(-1, 1)), .35, .12, 1.1, .4); steam(6 * l, muzzle, aim, 2.4, .2, .9, .6); sparks(18 * l, B.copy(muzzle).addScaledVector(aim, d - .1), A.copy(aim).multiplyScalar(-1), 4, .026, .5)
    }
  }
  // Where a round stops: a small star on the armour or the stone, and chips thrown back.
  function smack(d, speed, wide, power) { if (power <= 0 || d > 30) return; B.copy(muzzle).addScaledVector(aim, d - .1); card(STAR, FACE, B, { wait: d / speed, life: .07, wide: wide * big, extra: 5, power: 1.1 * power, tint: warmTint.copy(hot).lerp(white, .45) }); sparks(2, B, A.copy(aim).multiplyScalar(-1).addScaledVector(up, .5), 3.5, .024, .35) }
  // A round you can follow: a short bright dash that covers the ground to d.
  function streak(d, wide, power, speed, length) { if (power <= 0) return; const o = card(TRACER, ALONG, muzzle, { axis: A.copy(aim).multiplyScalar(Math.min(length, d)), tall: wide * big, life: Math.max(.03, (d - Math.min(length, d)) / speed), power: 1.5 * power, tint: warmTint.copy(hot).lerp(white, .3) }); o.vel.copy(aim).multiplyScalar(speed) }

  // Where a charge is held: the edge of the weapon, or the furnace door when the fist opens it or a ring is fed.
  let grip = null; const heldAt = to => grip === 'ring' || grip === 'special' && doc.kit.weapon === 'fist' ? worn.joints.spine.localToWorld(to.set(0, .32, -.34)) : to.lerpVectors(heel, tip, .72)
  let coalRing = 0, spill = 0
  const later = []
  const reacts = {
    shot(e, foes) {
      // A round leaves the barrel for the spot the rules say it hit, and stops there.
      const barrel = C2.copy(aim); ends = 0; met = !!e.met; if (e.to) { A.set(e.to.x, e.to.y, e.to.z).sub(muzzle); const d = A.length(); A.normalize(); if (A.dot(aim) > .2) { aim.copy(A); ends = d } }
      (blast[e.gun] ?? blast.rotary)(e, foes); flash = Math.max(flash, .35 + .65 * (e.power ?? .5))
      // The mortar throws its case out a moment later, once the breech has opened.
      aim.copy(barrel); ends = 0; if (e.gun === 'mortar') later.push(.26); else eject()
    },
    locked() { venting = 1.4; steam(10, pipe, A.copy(side).setY(1.2), 3, .24, .9, .9); card(RING, ACROSS, pipe, { axis: A.copy(side).multiplyScalar(.6).setY(1), wide: .16, grow: 2, life: .3, extra: 1 }) },
    // The wink: let go now.
    charged() { card(GLINT, FACE, muzzle, { life: .20, wide: .62 * big, extra: 2.2, roll: 0, power: 1.8, tint: warmTint.copy(hot).lerp(white, .3) }); card(RING, FACE, muzzle, { life: .24, wide: .20 * big, grow: 1.6, extra: 0, power: 1.4 }) },
    loaded() { card(GLINT, FACE, port, { life: .22, wide: .42, extra: 1.6, roll: 0, power: 1.4 }); steam(3, port, side, 1.5, .10, .5, .5) },
    onbeat() { card(RING, ACROSS, B.copy(muzzle).addScaledVector(aim, .12), { axis: aim, wide: .16 * big, grow: 1.6, life: .16, extra: 0, power: 1.4 }) },
    reloaded() { card(GLINT, FACE, port, { life: .2, wide: .34, extra: 1.2, roll: 0 }) },
    momentum(e) { if (e.n > 1) card(GLINT, FACE, tip, { life: .16, wide: .16 + .07 * e.n, extra: 1.4, power: .9 + .2 * e.n }) },
    vented(e) { const k = e.power; cuff = .10 + .30 * k; card(RING, ACROSS, tip, { axis: A.subVectors(tip, heel).normalize(), wide: .34 * big * (.6 + k), grow: 3.2 * k, life: .16 + .22 * k, extra: .7, power: .7 + 1.2 * k }); if (k > .4) { card(TONGUE, ALONG, heel, { axis: A.subVectors(tip, heel).multiplyScalar(1.6 + 1.6 * k), tall: .40 * k * big, life: .13, power: 1.3 * k, extra: 1.6, tint: warmTint.copy(hot).lerp(white, .3 * k) }); sparks(26 * k, tip, A.subVectors(tip, heel).normalize(), 9, .03, .6) } },
    // A charge kept until it is ready winks where it is held; let go, it goes out with a breath of steam.
    ready() { heldAt(C); card(GLINT, FACE, C, { life: .22, wide: .75 * big, extra: 2.4, roll: 0, power: 1.8, tint: warmTint.copy(hot).lerp(white, .3) }); card(RING, FACE, C, { life: .26, wide: .24 * big, grow: 2, extra: 0, power: 1.5 }) },
    poured() { heldAt(C); card(RING, FACE, C, { life: .20, wide: .30 * big, grow: 2.2, extra: .4, power: 1.5 }); steam(7, C, up, 2.2, .2, .7, .6); sparks(14, C, up, 3.5, .026, .5) },
    dry() { heldAt(C); steam(6, C, up, 1.2, .16, .6, .5); sparks(3, C, up, 1.2, .018, .3) },
    stuck(e) { A.set(e.x, e.y, e.z); card(GLINT, FACE, A, { life: .12, wide: .34, extra: 1.2 }); sparks(8, A, up, 1.5, .02, .4) },
    shellhop(e) { A.set(e.x, e.y, e.z); sparks(5, A, up, 1, .018, .3); steam(2, A, up, .5, .16, .7, .5) }
  }
  let heard = [], flash = 0, venting = 0, vent = 0, wisp = 0, drip = 0, ring = 0, blade = 0, coil = 0, cuff = 0
  return {
    root, dress,
    hear(events) { for (const e of events) if (e.type in reacts) heard.push(e) },
    // warden: the rig, already posed. arms: createArms().state. foes only say where tracers end.
    update(dt, { warden, arms, clock, px, foes = [], calm = false, moves = null }) {
      if (worn !== warden) dress(warden); points.material.uniforms.px.value = px; points.material.uniforms.clock.value = warmth.clock.value = clock
      const gun = warden.joints.gun, kind = doc.kit.gun; warden.muzzle.getWorldPosition(muzzle); aim.set(0, 0, -1).applyQuaternion(gun.getWorldQuaternion(turnTo)); side.set(-1, 0, 0).applyQuaternion(turnTo)
      port.set(-.13, .06, kind === 'longgun' ? -.05 : -.02); gun.localToWorld(port); pipe.set(-.16, .17, .05); gun.localToWorld(pipe); warden.tip.getWorldPosition(tip); warden.joints.blade.getWorldPosition(heel)
      const heat = arms?.heat ?? 0, locked = !!arms?.locked, charge = arms?.charge ?? 0, loaded = (arms?.loaded ?? 0) > 0, run = arms?.run ?? 0, e = heard; heard = []; if (moves?.winding) grip = moves.winding.slot
      for (const x of e) reacts[x.type](x, foes, arms)
      for (let i = later.length; i--;) if ((later[i] -= dt) <= 0) { later.splice(i, 1); eject(); steam(3, port, side, 1.6, .12, .7, .6) }
      // Barrels take a while to warm and longer to cool.
      const want = locked ? 1 : kind === 'rotary' ? Math.max(heat * .95, (arms?.spin ?? 0) * .35) : kind === 'mortar' ? heat * .8 : heat * .55, b = warmth.barrel; b.value += (want - b.value) * (1 - Math.exp(-dt * (want > b.value ? 5 : .9)))
      coil += ((loaded ? 1 : charge) - coil) * (1 - Math.exp(-dt * 22)); warmth.wire.value = coil; warmth.coals.value = .75 + .9 * heat + .15 * Math.sin(clock * 5.3) * Math.sin(clock * 2.1)
      // The blade: momentum for the cleaver, banked heat for the fist, a loaded gun for the glaive.
      const wound = moves?.winding, fed = moves && (moves.fed || moves.mouth || moves.leap || moves.bell > 0 && moves.bell < 1), edge = Math.max(wound && wound.slot !== 'ring' ? .25 + .85 * wound.k : fed ? 1 : 0, doc.kit.weapon === 'fist' ? heat * 1.15 : loaded ? .7 : run / 4); blade += (edge - blade) * (1 - Math.exp(-dt * (edge > blade ? 12 : 2.2))); warmth.blade.value = blade * 1.5
      if (blade > .45 && (drip -= dt) <= 0) { drip = .10 / blade; sparks(1, A.lerpVectors(heel, tip, rnd(.45, 1)), B.set(0, -.3, 0), .5, .020, .6) }
      // Charging draws light in to the muzzle, and winks when it is ready to let go.
      if (charge > .02 && (ring -= dt) <= 0) { ring = .05; card(GATHER, FACE, muzzle, { life: .16, wide: (.42 - .14 * charge) * big, extra: .35 + .75 * charge, power: .8 + .7 * charge }) }
      // So does a charged move, wherever it is held, and the metal on its chain throws sparks as it flies.
      if (wound && (coalRing -= dt) <= 0) { coalRing = .05; heldAt(C); card(GATHER, FACE, C, { life: .18, wide: (.62 - .20 * wound.k) * big, extra: .4 + .8 * wound.k, power: .8 + .8 * wound.k }); if (wound.ready) sparks(2, C, up, 1.4, .02, .4) } if (wound) { heldAt(C); keepLit(C.x, C.y, C.z, hot, (calm ? .5 : 1) * (2 + 9 * wound.k), 4) }
      if (moves && (moves.haul || moves.bell > 0 && moves.bell < 1) && (spill -= dt) <= 0) { spill = .016; sparks(moves.haul ? 1 : 3, A.lerpVectors(heel, tip, rnd(.3, 1)), B.set(rnd(-1, 1), .1, rnd(-1, 1)), 2, .026, .5) }
      // The furnace door open: tongues thrown out one over another in the shape of
      // what they burn. They climb as they go, or the suit would hide them all from behind.
      if (moves?.mouth) for (spill -= dt; spill <= 0; spill += .018) { const far = rnd(0, 1), a = moves.yaw + rnd(-.66, .66), long = rnd(2.2, 4.2); A.set(-Math.sin(a), .02 + .34 * far * rnd(.4, 1), -Math.cos(a)); C.set(moves.x, rnd(.7, 1.2), moves.z).addScaledVector(A, .75 + 3.0 * far); card(TONGUE, ALONG, C, { axis: A.multiplyScalar(long), tall: rnd(.6, 1.0) * (1 + .7 * far), life: rnd(.18, .34), power: calm ? .5 : .9, extra: 1.3, vel: S.copy(A).multiplyScalar(.9), tint: hot }) }
      // Overheated: three pipes shriek until it cools. Hot barrels go on smoking after.
      if (locked && venting < 1) venting = 1; if (!locked) venting = Math.max(0, venting - dt * 3)
      if (venting > 0 && (vent -= dt) <= 0) { vent = .024; const k = locked ? .45 + .55 * heat : venting * .3; steam(3, pipe, A.copy(side).multiplyScalar(.55).addScaledVector(aim, -.45).setY(1), 5.2 * k, .15 + .10 * k, .8, k); steam(1, B.copy(muzzle).addScaledVector(aim, -rnd(.1, .7)), up, 1.1, .16, .9, .6 * k) }
      if (b.value > .35 && (wisp -= dt) <= 0) { wisp = .10 / b.value; steam(1, A.copy(muzzle).addScaledVector(aim, -rnd(0, .55)), up, .7, .09, 1.1, .32 * b.value) }
      if (cuff > 0) { cuff -= dt; steam(2, heel, A.set(rnd(-1, 1), .8, rnd(-1, 1)), 3.2, .2, .8, .75) }
      shells(dt, arms?.shells ?? []); lay(dt); metal.step(dt); if (metal.moving) brass.instanceMatrix.needsUpdate = true; const live = metal.live; cloud.setDrawRange(0, live); points.visible = live > 0; if (live) { stream.clearUpdateRanges(); stream.addUpdateRange(0, live * 8); stream.needsUpdate = true }
      // Fast guns light the floor as a steady glow that shivers, not as a strobe.
      flash = Math.max(0, flash - dt * (kind === 'longgun' ? 12 : 6.5)); A.copy(muzzle).addScaledVector(aim, .25); const steady = coil * 5 + b.value ** 3 * 3 + 0; keepLit(A.x, A.y, A.z, hot, (calm ? .4 : 1) * flash * (kind === 'mortar' ? 9 : kind === 'rotary' ? 15 : 20) + steady, 9)
      // A hot edge and a lit shell carry their light with them.
      if (blade > .3) { A.lerpVectors(heel, tip, .75); keepLit(A.x, A.y, A.z, hot, 7 * (blade - .2), 3.2) } for (const s of arms?.shells ?? []) keepLit(s.x, s.y + .1, s.z, hot, 6 + 8 * (s.hot ?? 0), 4)
      return { clink: metal.clink, barrel: b.value }
    },
    // A new run starts with a clean floor.
    clear() { metal.clear(); brass.instanceMatrix.needsUpdate = true; for (const o of pool) o.life = 0; wakes.clear(); heard = []; later.length = 0; venting = cuff = flash = 0 },
    // What is alive, for the tests and the curious.
    get count() { return { cards: cards.instanceCount, moving: metal.moving, puffs: metal.live } },
    dispose() { for (const m of made.splice(0)) m.dispose(); root.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); quad.dispose(); brass.dispose(); flying.dispose(); if (worn) for (const n of ['barrels', 'blade', 'gun']) for (const o of worn.joints[n].children) if (o.userData.plain) o.material = o.userData.plain }
  }
}
