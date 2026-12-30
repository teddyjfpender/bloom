// Blood in the air and on the place, and everything else small that flies.
// Blood integrates 1,536 slots. Only living airborne particles and actual
// marks go to the graphics card. Cases and solid fragments have their own meshes.
import * as T from 'three'
import { edges, floors } from '../data/map.js'
import { air, room } from './skin.js'
const extra = []
// Anyone among the effects may add to the next frame's list; the kinds are in spray.blood.
export const burst = (kind, x, y, z, nx = 0, ny = 1, nz = 0, amount = .5, speed = 2, wet = 0) => { if (extra.length < 90) extra.push({ kind, x, y, z, nx, ny, nz, amount, speed, wet }) }
export function createGore({ scene, spray, blood = () => 'full' }) {
  // x selects dark water. y controls opacity, including marks left by
  // earlier shots when the setting changes while the game is paused.
  const impact = { value: new T.Vector2(0, 1) }
  const { pack, run } = spray, half = 1536, boxed = o => ({ x0: o.box[0], z0: o.box[1], x1: o.box[2], z1: o.box[3] }); pack.floors_n = floors.length; floors.forEach((f, i) => Object.assign(pack.floors[i], boxed(f), { h0: f.h0, h1: f.h1, axis: f.axis, reach: f.reach })); pack.walls_n = edges.length; edges.forEach((e, i) => Object.assign(pack.walls[i], boxed(e), { base: e.base, top: e.top, door: e.door, nx: e.nx, nz: e.nz }))
  const from = pack.f.byteOffset, words = (at, n) => new Float32Array(pack.f.buffer, from + at * 4, n), whole = (at, n) => new Uint32Array(pack.f.buffer, from + at * 4, n), raw = words(pack.at.motes, half * 16), kinds = whole(pack.at.motes, half * 8), marks = words(pack.at.stains, 512 * 12), sorts = whole(pack.at.stains, 512 * 12)
  const quad = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g }, put = (g, name, b, n, at) => g.setAttribute(name, new T.InterleavedBufferAttribute(b, n, at))
  // ---- in the air ----
  const g = quad(), here = new T.InstancedInterleavedBuffer(new Float32Array(half * 8), 8).setUsage(T.DynamicDrawUsage), going = new T.InstancedInterleavedBuffer(new Float32Array(half * 8), 8).setUsage(T.DynamicDrawUsage); put(g, 'spot', here, 4, 0); put(g, 'state', here, 4, 4); put(g, 'speed', going, 4, 0); g.instanceCount = 0
  const flying = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...room, impact, comfort: { value: 0 } },
    vertexShader: `uniform float comfort; attribute vec4 spot,state,speed; varying vec2 p; flat varying float kind,life,tone,seed,long_; varying float away; void main(){ kind=state.z; life=state.y; tone=state.w; seed=fract(state.x*.159+spot.w*31.); p=position.xy;
      if(life<=0.||kind==1.||kind==6.||kind==11.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      vec4 at=viewMatrix*vec4(spot.xyz,1.); vec3 v=(viewMatrix*vec4(speed.xyz,0.)).xyz; float size=spot.w,fast=length(v.xy); away=-at.z; long_=1.; vec2 o=position.xy;
      if(kind==3.||kind==5.||kind==7.||kind==8.||kind==9.){ float c=cos(state.x),s=sin(state.x); o=mat2(c,s,-s,c)*o; if(kind==9.) size*=1.4; }
      else { vec2 d=fast>.05?v.xy/fast:vec2(0.,1.); float l=kind==2.||kind==10.?.030:.018; long_=1.+min(9.,fast*l/max(size,.004)); if(kind==4.) long_=min(long_,5.); if(kind==0.) { long_=min(long_,3.4); size=max(.65*size/sqrt(long_),away*.00042); }
        else { size=max(size,away*.0010); if(kind==4.) long_*=1.25; } o=d*o.y*long_+vec2(d.y,-d.x)*o.x; }
      // A blood drop crossing the near plane can cover the whole view for
      // one frame. Shrink the particle before the divide by eye depth.
      float nearFade=smoothstep(.10+.34*comfort,.34+1.04*comfort,away);
      float cap=kind==0.?.006:kind==5.?.072:.23;
      at.xy+=o*min(size*nearFade,max(0.,away)*cap*mix(1.,.325,comfort)); gl_Position=projectionMatrix*at; }`,
    fragmentShader: air + `uniform vec2 impact; varying vec2 p; flat varying float kind,life,tone,seed,long_; varying float away; void main(){ float r=length(p); if(r>1.) discard; vec3 lamp=skyHue*2.2*(1.-inside)+moonHue*.22*(1.-inside)+lampHue*.32*inside+.012;
      if(kind==0.){ // A drop: dark in the middle, lit through at the rim, one hard glint.
        float g=sp(vec3(p.x*1.6+seed*40.,p.y*long_*1.3,seed*9.)); r+=(g-.5)*.75*smoothstep(1.5,4.,long_); if(r>1.) discard; vec3 n=normalize(vec3(p,sqrt(1.-min(1.,r*r))+.2)); vec3 c=mix(mix(vec3(.041,.003,.002),vec3(.11,.010,.005),r*.6+tone*.35),vec3(.012,.035,.038),impact.x)*lamp*2.+moonHue*.18*pow(max(0.,dot(n,normalize(vec3(-.4,.7,.6)))),40.); gl_FragColor=vec4(c,1.)*(1.-smoothstep(.55,1.,r))*.87*impact.y; }
      else if(kind==2.||kind==10.){ float core=exp(-p.x*p.x*9.)*smoothstep(1.,.2,abs(p.y)); vec3 hot=kind==10.?vec3(1.2,2.6,7.):mix(vec3(6.,1.5,.25),vec3(9.,5.2,2.2),life); gl_FragColor=vec4(hot*core*smoothstep(0.,.35,life)*1.4,0.); }
      else if(kind==9.){ gl_FragColor=vec4((tone>.5?vec3(.6,3.4,4.):vec3(6.,2.1,.45))*exp(-r*r*5.)*life*(.6+.4*sin(armsNow*40.+seed*90.)),0.); }
      else if(kind==4.){ vec3 n=normalize(vec3(p,sqrt(1.-r*r)+.15)); float g=sp(vec3(p.x*1.5+seed*40.,p.y*long_,seed*9.)),rim=pow(r,3.); r+=(g-.5)*.8; if(r>1.) discard; gl_FragColor=vec4(lamp*(.10+.30*rim)+moonHue*.8*pow(max(0.,dot(n,normalize(vec3(-.4,.7,.6)))),40.),.10+.14*rim)*smoothstep(1.,.6,r)*min(1.,life*3.); }
      else if(kind==5.){ float n=fb(vec3(p*2.4,seed*31.+life*1.2)),a=smoothstep(.0,.85,(1.-r)*1.15+(n-.55)*1.7)*life*life*.31*impact.y; gl_FragColor=vec4(mix(mix(vec3(.068,.005,.003),vec3(.135,.009,.006),n),vec3(.012,.042,.050),impact.x)*lamp,1.)*a; }
      else if(kind==7.){ float n=fb(vec3(p*2.2,seed*17.-armsNow*1.6)),a=smoothstep(.25,.9,(1.-r)+(n-.5)*1.5); float t=life*a; gl_FragColor=vec4(vec3(7.,2.4,.5)*t*t+vec3(3.2,.45,.04)*t*smoothstep(.0,.5,life),a*.25*(1.-life)); }
      else { float n=fb(vec3(p*1.9,seed*23.+life*.8)),a=smoothstep(.05,.9,(1.-r)*1.1+(n-.55)*1.6); bool wet_=tone>1.5; float fade=kind==8.?life*life*(1.-smoothstep(.93,1.,life)*.6)*.42:life*.38; vec3 c=wet_?vec3(.75,.85,.88):kind==8.?(tone>.5?vec3(.62,.78,.80):vec3(.62,.60,.56)):vec3(.42,.38,.33); gl_FragColor=vec4(c*lamp*(1.4+.8*n),1.)*a*fade; } 
      #include <colorspace_fragment>
    }` })
  const motes = new T.Mesh(g, flying); motes.frustumCulled = false; motes.renderOrder = 6; scene.add(motes)
  // ---- solid bits: meat, bone and grit, spent cases ----
  const lump = () => { const o = new T.IcosahedronGeometry(1, 2), p = o.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .72 + .22 * Math.sin(v.x * 4.1 + v.y * 2.3) + .20 * Math.sin(v.y * 5.3 - v.z * 3.7) + .10 * Math.sin(v.z * 9 + v.x * 7); v.multiplyScalar(k); v.y *= .62; p.setXYZ(i, v.x, v.y, v.z) } o.computeVertexNormals(); return o }
  const shell = () => { const o = new T.LatheGeometry([[0, -.5], [.95, -.5], [1.05, -.485], [1.05, -.45], [.93, -.44], [1, -.42], [1, .22], [.76, .32], [.76, .5], [.66, .5], [.66, -.30], [0, -.30]].map(q => new T.Vector2(...q)), 12); return o }
  const solid = (geometry, most, material) => { const m = new T.InstancedMesh(geometry, material, most); m.setColorAt(0, new T.Color()); m.frustumCulled = false; m.count = 0; m.castShadow = false; m.receiveShadow = true; scene.add(m); return m }
  const flesh = new T.MeshStandardMaterial({ roughness: .24, metalness: 0 }); flesh.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 q_;').replace('#include <begin_vertex>', '#include <begin_vertex>\n q_=position+float(gl_InstanceID)*.37;'); Object.assign(s.uniforms, { specks: room.specks }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 q_; uniform highp sampler3D specks;').replace('#include <color_fragment>', '#include <color_fragment>\n { float n=texture(specks,q_*.05).r,f=texture(specks,q_*vec3(.03,.16,.03)+.3).r; diffuseColor.rgb*=.45+1.1*n; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.30,.20),smoothstep(.66,.80,f)*.6); }') }
  const bits = solid(lump(), 220, flesh), chips = solid(new T.TetrahedronGeometry(1, 0), 96, new T.MeshStandardMaterial({ roughness: .8 })), cases = solid(shell(), 72, new T.MeshStandardMaterial({ roughness: .26, metalness: 1 }))
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), at = new T.Vector3(), size = new T.Vector3(), tint = new T.Color(), brass = [[.0062, .028, 0xc79a45], [.0066, .056, 0xc79a45], [.0104, .062, 0x8e1f16], [.0052, .022, 0xc79a45], [.0062, .060, 0xb9ae8c], [.0049, .042, 0xb28943]]
  // ---- on the place ----
  const s = quad(), spots = new T.InstancedInterleavedBuffer(new Float32Array(512 * 12), 12).setUsage(T.DynamicDrawUsage); put(s, 'spot', spots, 3, 0); put(s, 'up', spots, 3, 3); put(s, 'shape', spots, 4, 6); put(s, 'old', spots, 2, 10); s.instanceCount = 0
  const lay = new T.MeshStandardMaterial({ roughness: .2, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  lay.onBeforeCompile = o => { Object.assign(o.uniforms, room, { impact })
    // shape: size, turn, kind, wet. old: age, stretch.
    o.vertexShader = o.vertexShader.replace('#include <common>', `#include <common>\n attribute vec3 spot,up; attribute vec4 shape; attribute vec2 old; varying vec2 blot; flat varying vec4 form; flat varying vec2 aged; flat varying float seed; varying vec3 looks_;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=up;').replace('#include <begin_vertex>', `form=shape; aged=old; seed=fract(sin(dot(spot,vec3(12.98,78.23,37.71)))*4375.5); blot=position.xy; float big=shape.x*.62; vec3 side,rise; if(up.y>.5){ float c=cos(shape.y),n=sin(shape.y); rise=vec3(n,0.,c); side=vec3(-c,0.,n); blot.y*=shape.z<.5?1.35:1.; } else { side=normalize(cross(vec3(0.,1.,0.),up)); rise=cross(up,side); if(shape.z>.5&&shape.z<1.5) blot=vec2(blot.x*1.15,blot.y*2.1-1.05); }
        if(shape.x<=0.) big=0.; vec3 transformed=spot+(side*blot.x+rise*blot.y*(shape.z<.5?old.y:1.))*big*1.5; blot*=1.5;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n looks_=-mvPosition.xyz;')
    o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\n' + air + `uniform vec2 impact; varying vec2 blot; flat varying vec4 form; flat varying vec2 aged; flat varying float seed; varying vec3 looks_;
      // How thick it lies at a point: a middle with a torn rim, thrown specks round it, and on a wall what has run down.
      float lies(vec2 p){ float a=atan(p.y,p.x),r=length(p),z=seed*50.; float rim=.62+.20*sp(vec3(cos(a)*1.7+z,sin(a)*1.7,1.))+.30*sp(vec3(cos(a)*4.6+z,sin(a)*4.6,4.))-.14; float d=(rim-r)*2.6; vec2 cell=p*4.2+z,i=floor(cell),f=fract(cell)-.5; float h=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),h2=fract(h*57.3); float speck=(h>.42?.40*h2*smoothstep(1.55,.55,r):0.)-length(f-vec2(h-.5,h2-.5)*.45); d=max(d,speck*4.);
        if(form.z>.5&&form.z<1.5){ float c=floor(p.x*5.5+z),x=fract(p.x*5.5+z)-.5,k=fract(sin(c*91.7+seed*77.)*437.5),len=(.35+1.5*k)*(1.-exp(-aged.x*(.35+.5*k)))*step(.35,k)*smoothstep(1.,.35,abs(p.x)),w=.20+.16*k; float run=(w-abs(x+.18*sin(p.y*5.+k*9.)))*2.2*smoothstep(-len-.02,-len+.10,p.y)*step(p.y,.15); float tear=w*1.35-length(vec2(x,(p.y+len)*2.2)); d=max(d,max(run,tear*2.*step(.12,len))); } return d; }`)
      .replace('#include <color_fragment>', `float thick=0.,grow=min(1.,aged.x*(form.x>.45?1.1:6.)+.35),wetness=form.w; vec2 p=blot/grow; if(form.z<1.5){ thick=lies(p); diffuseColor.a=smoothstep(.0,.10,thick)*.86*impact.y; if(diffuseColor.a<.01) discard; float deep=smoothstep(.05,.55,thick); diffuseColor.rgb=mix(vec3(.105,.008,.004),vec3(.037,.002,.002),deep); diffuseColor.rgb=mix(mix(vec3(.043,.012,.008),diffuseColor.rgb,.25+.75*wetness),vec3(.009,.029,.035),impact.x); }
        else { float r=length(blot),a=atan(blot.y,blot.x),n=sp(vec3(blot*3.,seed*40.)); if(form.z<2.5){ float hole=smoothstep(.34,.22,r+n*.12),star=smoothstep(.9,.3,r+.35*sp(vec3(cos(a)*3.,sin(a)*3.,seed*30.))); diffuseColor=vec4(mix(vec3(.30,.29,.27),vec3(.006),hole),max(hole,star*.55)); thick=star*.3-hole; } else { float k=smoothstep(1.35,.15,r+(n-.5)*.7+(sp(vec3(cos(a)*5.,sin(a)*5.,seed*9.))-.5)*.7); diffuseColor=vec4(vec3(.012,.011,.010),k*.82); } if(diffuseColor.a<.01) discard; } diffuseColor.a*=smoothstep(0.,.08,form.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=form.z<1.5?mix(.62,.10,smoothstep(.0,.5,wetness))+.12*(1.-smoothstep(.0,.3,thick)):.9;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if(form.z<1.5) normal=dents(-looks_,normal,min(thick,.35)*form.x*.060*(.4+wetness)); else if(form.z<2.5) normal=dents(-looks_,normal,thick*form.x*.2);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(form.z<1.5){ vec3 v=normalize(looks_),r_=(vec4(reflect(-v,normal),0.)*viewMatrix).xyz; float f=.04+.96*pow(1.-clamp(dot(normal,v),0.,1.),5.); vec3 sky_=around(r_,max(.22,roughnessFactor)); totalEmissiveRadiance+=mix(sky_*vec3(1.,.62,.58),sky_,.4)*min(f,.34)*(.15+.75*wetness); }') }
  const pools = new T.Mesh(s, lay); pools.frustumCulled = false; pools.receiveShadow = true; pools.renderOrder = 2; scene.add(pools)
  const stream = (buffer, count) => {
    buffer.clearUpdateRanges()
    if (!count) return
    buffer.addUpdateRange(0, count * buffer.stride)
    buffer.needsUpdate = true
  }
  return {
    pack, run, motes, pools,
    clear() { pack.task = 1; run(); pack.task = 0; extra.length = 0; s.instanceCount = g.instanceCount = bits.count = chips.count = cases.count = 0 },
    step({ dt, gore, events, state, camera, calm }) {
      const mode = blood(), full = mode === 'full'
      impact.value.set(mode === 'brine' ? 1 : 0, mode === 'less' ? .50 : 1)
      flying.uniforms.comfort.value = calm ? 1 : 0
      for (const e of events) { if (e.tag === 57) burst(4, e.x, state.world.water, e.z, 0, 1, 0, .35, 2.6); if (e.tag === 58 && e.who === 255) { burst(3, e.x, e.y, e.z, e.nx, e.ny, e.nz, .4, 2.6); burst(9, e.x, e.y, e.z, e.nx, e.ny, e.nz, Math.random(), 0) } }
      pack.dt = dt
      pack.water = state.world.water
      pack.wind[0] = state.world.wind_x
      pack.wind[1] = state.world.wind_z
      let n = 0
      for (let i = 0; i < gore.length + extra.length && n < 128; i++) {
        const e = i < gore.length ? gore[i] : extra[i - gore.length]
        if (!full && (e.kind === 1 || e.kind === 13 || e.kind === 5)) continue
        const r = pack.gore[n++]
        r.kind = e.kind
        r.x = e.x; r.y = e.y; r.z = e.z
        r.nx = e.nx; r.ny = e.ny; r.nz = e.nz
        r.amount = !full && e.kind <= 2 ? e.amount * .22 : e.amount
        r.speed = e.speed
        r.wet = e.wet ?? 0
      }
      pack.gore_n = n
      extra.length = 0
      run()
      let most = 0, a = 0, b = 0, c = 0
      for (let i = 0; i < half; i++) {
        const o = i * 8
        if (raw[o + 5] <= 0) continue
        const k = kinds[o + 6]
        if (k !== 1 && k !== 6 && k !== 11) {
          const j = most++ * 8
          for (let d = 0; d < 8; d++) here.array[j + d] = raw[o + d]
          here.array[j + 6] = k
          for (let d = 0; d < 4; d++) going.array[j + d] = raw[half * 8 + o + d]
          continue
        }
        const turn = raw[o + 4], z = raw[o + 3], end = Math.min(1, raw[o + 5] * 6), wild = i * 2.4; at.set(raw[o], raw[o + 1], raw[o + 2]); if (camera && at.distanceToSquared(camera.position) < (calm ? .42 : .04)) continue; q.setFromEuler(e.set(turn, wild + turn * .7, turn * .4 + wild))
        if (full && k === 1 && a < 220) { size.set(z * (.8 + (i % 5) * .16), z * .8, z * (1 + (i % 3) * .3)).multiplyScalar(end * .8); bits.setMatrixAt(a, m4.compose(at, q, size)); bits.setColorAt(a++, tint.setRGB(.07 + .033 * raw[o + 7], .006, .004)) }
        else if (k === 11 && b < 96) { size.setScalar(z * end); chips.setMatrixAt(b, m4.compose(at, q, size)); chips.setColorAt(b++, tint.setRGB(.42, .36, .27)) }
        else if (k === 6 && c < 72) { const [r, l, hue] = brass[raw[o + 7] | 0]; if (raw[half * 8 + o + 3] === 0) { q.setFromEuler(e.set(Math.PI / 2, 0, wild)); at.y += r } cases.setMatrixAt(c, m4.compose(at, q, size.set(r, l, r))); cases.setColorAt(c++, tint.set(hue)) } }
      for (const [m, k] of [[bits, a], [chips, b], [cases, c]]) { m.count = k; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = k > 0 }
      g.instanceCount = most
      stream(here, most)
      stream(going, most)
      let active = 0
      for (let i = 0; i < pack.stains_n; i++) {
        const o = i * 12
        if (marks[o + 6] <= 0) continue
        const j = active++ * 12
        for (let d = 0; d < 12; d++) spots.array[j + d] = marks[o + d]
        spots.array[j + 8] = sorts[o + 8]
      }
      s.instanceCount = active
      stream(spots, active)
    }
  }
}
