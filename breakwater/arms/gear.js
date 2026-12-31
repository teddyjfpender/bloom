// What the weapons leave in the air and on the ground: lines of light, tracers,
// lightning, balls of water, cable, stakes, leads, tins, gas, flares and scrap.
// Two small shaders draw all the light, a third all the metal.
import * as T from 'three'
import { ensurePack } from '../view/foundry.js'
import { castings } from '../arms/castings.js'
import { air, createSkin, room, still } from './skin.js'
import { build, kits } from './weapons.js'
const RIBBONS = 72, ORBS = 24
export function createGear({ scene, foundry }) {
  // ---- ribbons: a flat strip from a to b that always faces the eye ----
  const g = new T.InstancedBufferGeometry(), cut = 24, pos = [], idx = []; for (let i = 0; i <= cut; i++) pos.push(i / cut, -1, 0, i / cut, 1, 0); for (let i = 0; i < cut; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const strip = new T.InstancedInterleavedBuffer(new Float32Array(RIBBONS * 12), 12).setUsage(T.DynamicDrawUsage); g.setAttribute('from', new T.InterleavedBufferAttribute(strip, 4, 0)); g.setAttribute('to', new T.InterleavedBufferAttribute(strip, 4, 4)); g.setAttribute('ink', new T.InterleavedBufferAttribute(strip, 4, 8)); g.instanceCount = 0
  // from.w width, to.w age 0 to 1, ink rgb and kind: 0 tracer, 1 beam, 2 lightning, 3 a trail of smoke, 4 a hanging line.
  const light = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }
  const lines = new T.Mesh(g, new T.ShaderMaterial({ ...light, uniforms: { ...room }, vertexShader: `attribute vec4 from,to,ink; varying vec2 p; flat varying vec4 hue; flat varying float age,span,seed; uniform float armsNow; float rnd(float n){ return fract(sin(n)*43758.5453); }
      void main(){ hue=ink; age=to.w; vec3 a=from.xyz,b=to.xyz,d=b-a; span=length(d); float t=position.x,k=ink.w; seed=fract(dot(from.xyz,vec3(1.3,2.7,3.1))); vec3 way=d/max(span,.001),at=mix(a,b,t); p=vec2(t,position.y);
        if(k==0.){ float head=min(1.,age*2.6),tail=max(0.,head-min(.45,7./max(span,1.))); at=mix(a,b,mix(tail,head,t)); }
        if(k==2.){ float f=floor(armsNow*36.)+seed*50.,amp=min(1.,span*.09)*(ink.w==2.?1.:0.); vec3 u=normalize(cross(way,vec3(.13,1.,.21))),w=cross(way,u); float j=t*${cut}.; at+=(u*(rnd(j+f)-.5)+w*(rnd(j*1.7+f+9.)-.5))*amp*sin(t*3.1416)*1.6; at+=(u*sin(t*9.+f)+w*cos(t*7.+f))*amp*.22*sin(t*3.1416); }
        vec3 side=normalize(cross(way,cameraPosition-at)); float wide=from.w*(k==3.?.4+age*2.6:1.); float far=distance(at,cameraPosition); wide=max(wide,far*.0012); at+=side*position.y*wide; gl_Position=projectionMatrix*viewMatrix*vec4(at,1.); }`,
    fragmentShader: air + `varying vec2 p; flat varying vec4 hue; flat varying float age,span,seed; void main(){ float x=abs(p.y),k=hue.w,on=1.-age; vec3 c=hue.rgb;
      if(k==0.){ float a=exp(-x*x*8.)*smoothstep(0.,.9,p.x)*smoothstep(1.,.97,p.x); gl_FragColor=vec4(c*a*3.2,0.); }
      else if(k==1.){ float core=exp(-x*x*60.),halo=exp(-x*3.2)*(1.-x),n=.75+.5*fb(vec3(p.x*span*1.4-armsNow*6.,p.y*2.,seed*20.)); gl_FragColor=vec4((vec3(6.)*core+c*halo*1.6*n)*on*on,0.); }
      else if(k==2.){ float core=exp(-x*x*70.),halo=exp(-x*4.5)*(1.-x); gl_FragColor=vec4((vec3(5.,6.,8.)*core+c*halo*1.2)*on,0.); }
      else if(k==3.){ float n=fb(vec3(p.x*span*1.7+seed*9.,p.y*.9,age*1.1+seed*30.)),a=smoothstep(1.,.1,x+(n-.5)*1.4)*on*on*.30; gl_FragColor=vec4(c*(skyHue*2.4+.03+lampHue*.3*inside),1.)*a; }
      else { float core=exp(-x*x*40.),halo=exp(-x*3.)*(1.-x),n=.6+.6*sp(vec3(p.x*span*2.-armsNow*1.3,1.,seed*9.)); gl_FragColor=vec4((c*halo*.7*n+vec3(1.6)*core*(.5+.5*n))*on,0.); } }` })); lines.frustumCulled = false; lines.renderOrder = 8; scene.add(lines)
  // ---- orbs: round things made of water, air or gas ----
  const o = new T.InstancedBufferGeometry().copy(new T.IcosahedronGeometry(1, 5)), balls = new T.InstancedInterleavedBuffer(new Float32Array(ORBS * 8), 8).setUsage(T.DynamicDrawUsage); o.setAttribute('spot', new T.InterleavedBufferAttribute(balls, 4, 0)); o.setAttribute('sort', new T.InterleavedBufferAttribute(balls, 4, 4)); o.instanceCount = 0
  // sort: kind, age 0 to 1, strength, seed. 0 water, 1 a ring of pressure, 2 gas, 3 a glow, 4 a dish of sound that stands.
  const round = new T.Mesh(o, new T.ShaderMaterial({ ...light, side: T.FrontSide, uniforms: { ...room }, vertexShader: still + `attribute vec4 spot,sort; varying vec3 n,q,to_; flat varying vec4 s; void main(){ s=sort; vec3 v=position; q=v; if(sort.x==0.){ float w=sp(v*2.3+vec3(0.,armsNow*1.6,sort.w*9.))-.5,w2=sp(v*5.1-vec3(armsNow*2.3,0.,sort.w))-.5; v*=1.+w*.20+w2*.07; } if(sort.x==2.) v*=vec3(1.,.55,1.)*(1.+.5*(sp(v*1.7+armsNow*.25+sort.w*7.)-.5)); vec3 at=spot.xyz+v*spot.w; n=normalize(v); to_=cameraPosition-at; gl_Position=projectionMatrix*viewMatrix*vec4(at,1.); }`,
    fragmentShader: air + `varying vec3 n,q,to_; flat varying vec4 s; void main(){ vec3 v=normalize(to_); float f=1.-abs(dot(normalize(n),v)),on=s.z;
      if(s.x==0.){ // Deep water: dark within, turning, the sky caught on it, foam where it tears.
        vec3 w=q*3.2+vec3(armsNow*1.9,-armsNow*.8,s.w*8.); float a=sp(w),b=sp(w*2.3+4.),foam=smoothstep(.60,.78,fb(q*4.+vec3(armsNow*2.6,0.,s.w*5.))); vec3 m=normalize(n+.5*vec3(a-.5,b-.5,sp(w+7.)-.5)); vec3 deep=mix(vec3(.004,.028,.034),vec3(.03,.15,.15),pow(1.-f,2.)*a*1.2); vec3 c=deep*(skyHue*6.+.35)+around(reflect(-v,m),.12)*(.06+.94*pow(1.-clamp(dot(m,v),0.,1.),4.))*1.5+foam*(skyHue*3.+.10)*(.35+f); c+=vec3(.05,.55,.50)*pow(1.-f,6.)*.22*(1.+s.y*4.); gl_FragColor=vec4(c,1.)*on*mix(.86,.97,f); }
      else if(s.x==1.){ float band=exp(-pow((f-.80)*7.,2.)),n_=.6+.8*fb(q*5.+armsNow*3.); gl_FragColor=vec4(vec3(.75,.95,.95)*(skyHue*3.+.05)*band*n_,band*.25)*on*(1.-s.y)*(1.-s.y); }
      else if(s.x==2.){ float n_=fb(q*2.2+vec3(armsNow*.22,armsNow*.1,s.w*9.)),a=smoothstep(.95,.1,f+(.5-n_)*1.3)*.5*on; vec3 c=vec3(.40,.46,.20)*(skyHue*3.+.06+lampHue*.4*inside)*(.6+n_); gl_FragColor=vec4(c,1.)*a; }
      else if(s.x==3.){ float a=pow(1.-f,3.); gl_FragColor=vec4(mix(vec3(6.,1.0,.35),vec3(1.2,3.4,4.),s.y)*a*on*(.8+.2*sin(armsNow*37.+s.w*9.)),0.); }
      else { float w=.5+.5*sin((q.y+q.x*.3)*26.-armsNow*22.),b=smoothstep(.1,.9,f); gl_FragColor=vec4(vec3(.35,1.,.80)*(.05+.30*w*w)*b*on,b*.10*on); } }` })); round.frustumCulled = false; round.renderOrder = 7; scene.add(round)
  // ---- the lamp's own light in the wet air ----
  const cone = new T.Mesh(new T.CylinderGeometry(1, .0, 1, 40, 12, true).translate(0, .5, 0).rotateX(-Math.PI / 2), new T.ShaderMaterial({ ...light, side: T.DoubleSide, uniforms: { ...room, on: { value: 0 }, near: { value: .07 }, wide: { value: .2 }, far: { value: 10 }, hue: { value: new T.Color(1, .86, .56) } }, vertexShader: 'varying vec3 q,to_,n; uniform float near,wide,far; void main(){ float t=-position.z; vec2 r=normalize(position.xy+1e-5)*(near+wide*far*t); q=vec3(r,t*far); vec4 w=modelMatrix*vec4(r,-t*far,1.); to_=cameraPosition-w.xyz; n=mat3(modelMatrix)*normalize(vec3(r,wide)); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: air + 'varying vec3 q,to_,n; uniform float on,far; uniform vec3 hue; void main(){ float f=abs(dot(normalize(n),normalize(to_))),t=q.z/far,d=fb(vec3(q.xy*1.6,q.z*.9-armsNow*.7))*1.5; gl_FragColor=vec4(hue*pow(f,1.6)*on*d*(1.-t)*(1.-t)*smoothstep(0.,.02,t)*.95,0.); }' })); cone.frustumCulled = false; cone.visible = false; cone.renderOrder = 7; scene.add(cone)
  // ---- cable ----
  const PTS = 140, SIDES = 6
  function cableMesh() {
    const t = new T.BufferGeometry(), n = PTS * SIDES, list = []; t.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); t.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); t.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage)); for (let i = 0; i < PTS - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES; list.push(a, a + SIDES, b, b, a + SIDES, b + SIDES) } t.setIndex(list)
    const u = { hot: { value: 0 }, soft: { value: 0 }, ...room }, m = new T.Mesh(t, Object.assign(new T.MeshStandardMaterial({ color: 0x7c7d7a, roughness: .35, metalness: 1 }), { onBeforeCompile: s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 lay; varying vec3 look_;').replace('#include <project_vertex>', '#include <project_vertex>\n lay=uv; look_=-mvPosition.xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + air + 'varying vec2 lay; varying vec3 look_; uniform float hot,soft;').replace('#include <color_fragment>', '#include <color_fragment>\n float twist=abs(sin(lay.x*70.+lay.y*6.2832)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.35,.23),soft)*(.35+.65*twist);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 r_=(vec4(reflect(-normalize(look_),normal),0.)*viewMatrix).xyz; totalEmissiveRadiance+=around(r_,.35)*(1.-soft)*.7*twist+vec3(9.,2.6,.5)*hot*(.5+.5*twist); }') } })); m.frustumCulled = false; m.castShadow = true; m.visible = false; m.own = u; scene.add(m); return m
  }
  const tubes = [cableMesh()], nodes = Array.from({ length: 32 }, () => [0, 0, 0])
  const p0 = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3(), p3 = new T.Vector3(), c = new T.Vector3(), last = new T.Vector3(), way = new T.Vector3(), side = new T.Vector3(), rise = new T.Vector3()
  // Points of the line, as the rules have them, made into a smooth round rope.
  function rope(tube, points, n, thick, hot, soft) {
    // The rescue line is taut between two points. Only the Capstan's
    // articulated cable needs curved subdivisions.
    const rings = n === 2 ? 2 : PTS
    tube.geometry.setDrawRange(0, (rings - 1) * SIDES * 6)
    const P = tube.geometry.attributes.position.array, N = tube.geometry.attributes.normal.array, U = tube.geometry.attributes.uv.array; tube.visible = n > 1; if (n < 2) return; tube.own.hot.value = hot; tube.own.soft.value = soft; let run = 0, w = 0; const get = (v, i) => v.fromArray(points[Math.max(0, Math.min(n - 1, i))]), of = (t, a, b, d, e) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)
    for (let i = 0; i < rings; i++) { const f = i / (rings - 1) * (n - 1), k = Math.min(n - 2, Math.floor(f)), t = f - k; get(p0, k - 1); get(p1, k); get(p2, k + 1); get(p3, k + 2); c.set(of(t, p0.x, p1.x, p2.x, p3.x), of(t, p0.y, p1.y, p2.y, p3.y), of(t, p0.z, p1.z, p2.z, p3.z)); way.copy(p2).sub(p1); if (i) { run += c.distanceTo(last); if (c.distanceToSquared(last) > 1e-7) way.copy(c).sub(last) } last.copy(c); way.normalize(); side.set(way.z, 0, -way.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); rise.crossVectors(way, side)
      for (let j = 0; j < SIDES; j++, w++) { const a = j / SIDES * 6.2832, x = Math.cos(a), y = Math.sin(a), q = w * 3; N[q] = side.x * x + rise.x * y; N[q + 1] = side.y * x + rise.y * y; N[q + 2] = side.z * x + rise.z * y; P[q] = c.x + N[q] * thick; P[q + 1] = c.y + N[q + 1] * thick; P[q + 2] = c.z + N[q + 2] * thick; U[w * 2] = run; U[w * 2 + 1] = j / SIDES } }
    for (const k of ['position', 'normal', 'uv']) {
      const attr = tube.geometry.attributes[k]
      attr.clearUpdateRanges()
      if (rings < PTS) attr.addUpdateRange(0, rings * SIDES * attr.itemSize)
      attr.needsUpdate = true
    }
  }
  // ---- metal that has left the hand: up to six of each, on bones of their own ----
  const most = 8, sorts = { 2: ['stake', 1], 3: ['lead', .9], 5: ['tin', 1], anchor: ['anchor', 1] }, forms = { stake: [331, 8], lead: [340, 10], tin: [346, 'tin'], anchor: [320, 'hook'] }, racks = {}, raw = new Float32Array(3 * 80 * 4), joints = new T.DataTexture(raw, 3, 80, T.RGBAFormat, T.FloatType), place = new T.Matrix4(), quat = new T.Quaternion(), euler = new T.Euler(), size = new T.Vector3()
  const ready = ensurePack(foundry, 'arms', castings).then(() => { let base = 0; for (const [name, [form, kit]] of Object.entries(forms)) { const names = ['plate', 'trim', 'under', 'steel', 'bone', 'ember', 'edge', 'glass'], table = [], solid = [], clear = [], k = kits[kit]; names.forEach((l, i) => { const mesh = foundry.get(form, i); if (!mesh) return; const s = k.tint?.[l] ?? kits.usual[l]; table.push(s); for (let n = 0; n < (name === 'anchor' ? 2 : most); n++) (l === 'glass' ? clear : solid).push({ mesh, bone: base + n, stuff: table.length - 1, tag: 1 }) })
    const skin = createSkin({ joints, table }), m = new T.Mesh(build(solid), skin.face); m.customDepthMaterial = skin.shade; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; scene.add(m); racks[name] = { base, meshes: [m], skin }; if (k.glow) skin.own.glowHue.value.setRGB(...k.glow); if (clear.length) { const s2 = createSkin({ joints, table, glass: true }), g2 = new T.Mesh(build(clear), s2.face); g2.frustumCulled = false; g2.visible = false; g2.renderOrder = 4; scene.add(g2); racks[name].meshes.push(g2); racks[name].glass = s2; s2.own.glowHue.value.setRGB(...(k.glow ?? [1, 1, 1])) } base += name === 'anchor' ? 2 : most } })
  const used = {}, stand = (name, x, y, z, rx, ry, rz, k = 1) => { const r = racks[name]; if (!r) return; const i = used[name] = (used[name] ?? 0) + 1; if (i > (name === 'anchor' ? 2 : most)) return; place.compose(p0.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.setScalar(k)); const e = place.elements, q = (r.base + i - 1) * 12; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) raw[q + a * 4 + b] = e[b * 4 + a] }
  // Scrap: nails, buckles, blades, and now and then a plate.
  const junk = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1, 2, 1, 2).toNonIndexed(), new T.MeshStandardMaterial({ roughness: .42, metalness: 1 }), 260); { const a = junk.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, a.getY(i) + .5 * Math.sin(x * 3.1) * Math.cos(z * 2.7)) } junk.geometry.computeVertexNormals() } junk.setColorAt(0, new T.Color()); junk.frustumCulled = false; junk.count = 0; junk.castShadow = true; junk.receiveShadow = true; scene.add(junk); const hue = new T.Color(), m4 = new T.Matrix4(); let pieces = 0
  const piece = (x, y, z, i, turn, plate) => { if (pieces >= 260) return; quat.setFromEuler(euler.set(turn * 1.3 + i, i * 2.1, turn + i * .7)); size.set(...plate ? [.42, .020, .34] : i % 3 === 0 ? [.020, .010, .12] : i % 3 === 1 ? [.055, .008, .045] : [.013, .013, .085]); junk.setMatrixAt(pieces, m4.compose(p0.set(x, y, z), quat, size)); junk.setColorAt(pieces++, hue.setRGB(...(i % 4 ? [.30, .28, .26] : [.28, .14, .07]))) }
  const live = []; let n = 0, b = 0
  return {
    ready, lines, round, cone, tubes, racks,
    // A light that is drawn for `life` seconds. kind as above.
    line(ax, ay, az, bx, by, bz, width, kind, rgb, life) { live.push({ ax, ay, az, bx, by, bz, width, kind, rgb, life, t: 0 }); if (live.length > RIBBONS - 12) live.shift() },
    orb(x, y, z, r, kind, life, grow = 0, power = 1) { live.push({ orb: true, x, y, z, r, kind, life, grow, power, t: 0, seed: Math.random() }) },
    step({ dt, state, me, muzzle, lineHook, clock, look, camera, view }) {
      n = b = pieces = 0; for (const k in used) used[k] = 0; const L = strip.array, B = balls.array, ribbon = (ax, ay, az, bx, by, bz, w, k, [r, g_, b_], age) => { if (n >= RIBBONS) return; L.set([ax, ay, az, w, bx, by, bz, age, r, g_, b_, k], n++ * 12) }, ball = (x, y, z, r, k, age, on, seed) => { if (b >= ORBS) return; B.set([x, y, z, r, k, age, on, seed], b++ * 8) }
      for (let i = live.length; i--;) { const l = live[i]; if ((l.t += dt) >= l.life) { live.splice(i, 1); continue } const a = l.t / l.life; l.orb ? ball(l.x, l.y, l.z, l.r + l.grow * (1 - (1 - a) ** 2), l.kind, a, l.power, l.seed) : ribbon(l.ax, l.ay, l.az, l.bx, l.by, l.bz, l.width, l.kind, l.rgb, a) }
      state.things.forEach((t, i) => { if (!t.on) return; const turn = clock * 9 + i
        if (t.kind === 2) { if (t.state === 1) { const lean = Math.sin(i * 7.3) * .08; stand('stake', t.x, t.y + .40, t.z, lean, i, Math.cos(i * 5.1) * .08); ball(t.x, t.y + .86, t.z, .10 + .02 * Math.sin(clock * 40 + i), 3, 1, .5, i * .13) } else stand('stake', t.x, t.y, t.z, Math.atan2(t.vy, Math.hypot(t.vx, t.vz)) - Math.PI / 2 + Math.PI, Math.atan2(t.vx, t.vz), 0) }
        else if (t.kind === 3) stand('lead', t.x, t.y, t.z, turn, turn * .4, 0, 1.5)
        else if (t.kind === 4) { const born = Math.min(1, (t.d || 1)), pulse = 1 + .03 * Math.sin(clock * 9); ball(t.x, t.y, t.z, Math.max(.1, t.a || 1.5) * pulse * born, 0, Math.min(1, t.b / 10), 1, i * .17) }
        else if (t.kind === 5) stand('tin', t.x, t.y + .05, t.z, Math.hypot(t.vx, t.vz) > .3 ? turn : 1.57, i, turn * .3, 1.25)
        else if (t.kind === 6) { const r = Math.max(.6, t.a); for (let q = 0; q < 3; q++) ball(t.x + Math.sin(q * 2.1 + i) * r * .45, t.y + .7 + q * .22, t.z + Math.cos(q * 2.1 + i) * r * .45, r * .62, 2, 0, Math.min(1, t.ttl), q * .31 + i * .07) }
        else if (t.kind === 7) { ball(t.x, t.y + .06, t.z, .26 + .05 * Math.sin(clock * 50), 3, 0, Math.min(1, t.ttl), .3); ball(t.x, t.y + .06, t.z, .75, 3, 0, .16 * Math.min(1, t.ttl), .7) }
        else if (t.kind === 10) { const a = (clock * .9 + i * .2) % 1; ball(t.x, t.y + .5, t.z, .3 + 2.6 * a, 1, a, 1.5, .4) }
        else if (t.kind === 11) { const k = Math.min(9, Math.max(1, t.a)); for (let q = 0; q < k; q++) { const a = q * 2.4 + i, r = t.state === 0 ? .07 + .035 * q : .10, up = t.state === 0 ? .012 + .004 * (q % 3) : Math.sin(turn + q) * .1; piece(t.x + Math.sin(a) * r, t.y + up, t.z + Math.cos(a) * r, q + i, t.state ? turn : 0, q < t.b) } }
        else if (t.kind === 15) for (let q = 0; q < 3; q++) ball(t.x, t.y + q * .05, t.z, 1.25 + .10 * Math.sin(clock * 30 + q * 2), 4, 0, Math.min(1, t.ttl) * .8, q * .3)
        else if (t.kind === 16) ribbon(t.x, t.y, t.z, t.a, t.b, t.c, .075, 4, [.35, .95, 1.25], 1 - Math.min(1, t.ttl / 1.4)) })
      // What hangs before the Lodestone, or grinds round its owner once refitted.
      const gun = state.arms[state.me.slot]; if (gun.id === 6 && state.world.over !== 1) { const m = Math.min(40, gun.mag), ring = gun.refit; for (let q = 0; q < m; q++) { const a = q * 2.39996 + clock * (ring ? 5.2 : 1.7) * (q % 2 ? 1 : .8), r = ring ? 1.0 + .22 * Math.sin(q * 3.7) : .16 + .012 * q; if (ring) piece(me.x + Math.sin(a) * r, me.y + .9 + .45 * Math.sin(q * 1.7 + clock), me.z + Math.cos(a) * r, q, turnOf(q, clock), q === 0 && gun.d > 0); else { way.set(Math.sin(a) * r, Math.cos(a) * r * .8 - .02, -.20 - .10 * Math.sin(q * 5.1 + clock * 2)).applyEuler(euler.set(look.pitch, look.yaw, 0, 'YXZ')).add(muzzle); piece(way.x, way.y, way.z, q, turnOf(q, clock), q === 0 && gun.d > 0) } } }
      junk.count = pieces; junk.instanceMatrix.needsUpdate = junk.instanceColor.needsUpdate = pieces > 0
      // Cable 0 belongs to the keeper. The Diver's breathing hose
      // in slot 1 already has its own mesh in dead/tackle.js.
      const cable = state.cables[0], tube = tubes[0]
      if (!cable?.on || cable.count < 2) tube.visible = false
      else {
        const rescue = cable.kind === 2, count = cable.count
        for (let k = 0; k < count; k++) {
          const p = nodes[k]
          p[0] = cable.node[k * 3]
          p[1] = cable.node[k * 3 + 1] + .02
          p[2] = cable.node[k * 3 + 2]
        }
        // The first link is always the anchor, even while passing it.
        // With both hands busy, the line runs from the body harness.
        const hand = rescue ? lineHook : gun.id === 5 ? muzzle : null
        if (hand) hand.toArray(nodes[count - 1])
        const a = nodes[0], d = nodes[1]
        stand('anchor', a[0], a[1], a[2], Math.atan2(a[1] - d[1], Math.hypot(a[0] - d[0], a[2] - d[2])), Math.atan2(-(a[0] - d[0]), -(a[2] - d[2])), 0, rescue ? .55 : 1.15)
        rope(tube, nodes, count, rescue ? .011 : .013, !rescue && cable.state === 2 ? 1 : 0, rescue ? 1 : 0)
      }
      for (const k in racks) { const r = racks[k], on = used[k] ?? 0, cap = k === 'anchor' ? 2 : most; for (let i = Math.min(on, cap); i < cap; i++) raw.fill(0, (r.base + i) * 12, (r.base + i) * 12 + 12); for (const m of r.meshes) m.visible = on > 0; r.skin.own.glow.value = 1.2; if (r.glass) r.glass.own.glow.value = .35 + .15 * Math.sin(clock * 33) } joints.needsUpdate = true
      // The Lamplighter's beam.
      const pour = gun.id === 7 ? gun.b : 0; cone.visible = pour > .02; if (cone.visible) { cone.position.copy(muzzle); cone.quaternion.setFromEuler(euler.set(look.pitch + me.kick_y, look.yaw + me.kick_x, 0, 'YXZ')); const u = cone.material.uniforms; u.on.value = pour * (.9 + .1 * Math.sin(clock * 43)); u.wide.value = gun.a; u.far.value = gun.c }
      void camera; void view; g.instanceCount = n; o.instanceCount = b; lines.visible = n > 0; round.visible = b > 0; strip.needsUpdate = n > 0; balls.needsUpdate = b > 0
    }
  }
}
const turnOf = (q, clock) => clock * (3 + q % 5) + q
