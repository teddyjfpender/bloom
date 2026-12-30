// The sea. Near the station its height, foam and blood come from blood/sea; past
// that the same table of waves runs on to the horizon in the vertex shader. A
// poke (a splash, a body, blood) goes in sea.pack.pokes; see blood/sea/sea.blood.
// A great wave over the mole is a ridge that runs through both.
import * as T from 'three'
import { floorAt, heightAt } from '../data/map.js'
import { reach } from './glow.js'
import { outcrop, rise } from './land.js'
import { fast, grain } from './surface.js'
const waves = [[.196, .092, .210, 1.46], [.300, -.120, .120, 1.78], [.410, .330, .085, 2.27], [.735, .080, .050, 2.69], [.620, -.690, .040, 3.02], [1.310, .520, .022, 3.72], [1.050, -1.600, .016, 4.33], [2.350, .900, .010, 4.97]], cols = 144, rows = 116, RINGS = 12
const f = n => n.toFixed(4)
export function createWater({ scene, sea }) {
  const { pack, run } = sea, bed = pack.ground
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = i * .5 - 35.75, z = j * .5 - 23.75; bed[j * cols + i] = floorAt(x, z) < 0 ? Math.max(rise(x, z), outcrop(x, z)) : heightAt(x, z) }
  // height above the tide, foam, blood, bed
  const sheet = new Float32Array(cols * rows * 4), map = new T.DataTexture(sheet, cols, rows, T.RGBAFormat, T.FloatType); map.magFilter = map.minFilter = T.LinearFilter; map.needsUpdate = true
  // One sheet of points, half a metre apart near by and wider and wider to the horizon.
  const line = (lo, hi) => { const l = []; for (let v = lo; v <= hi + .001; v += .5) l.push(v); for (let v = hi, s = .5; v < 420;) { s *= 1.2; l.push(v += s) } for (let v = lo, s = .5; v > -420;) { s *= 1.2; l.unshift(v -= s) } return l }, xs = line(-35.75, 35.75), zs = line(-23.75, 47.75), pos = [], idx = []
  for (const z of zs) for (const x of xs) pos.push(x, 0, z); for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i; idx.push(a, a + xs.length, a + 1, a + 1, a + xs.length, a + xs.length + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(idx)
  const own = { sheet: { value: map }, wakes: { value: Array.from({ length: RINGS }, () => new T.Vector4(0, 0, 9, 0)) }, surge: { value: new T.Vector4(0, 0, 0, 0) }, clockAt: { value: 0 } }, m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .1, metalness: 0 })
  const shared = `uniform sampler2D sheet; uniform vec4 surge; uniform float clockAt;
    // surge: how high the great wave stands, where its crest is in z, which way it runs, how far along x it reaches in.
    float ridge(vec2 p){ if(surge.x<.01) return 0.; float d=(p.y-surge.y-1.1*sin(p.x*.23+surge.y*.2)-.5*sin(p.x*.61))*surge.z; return surge.x*(d<0.?exp(-d*d*.055):exp(-d*d*.85))*(.95+.05*sin(p.x*.9+surge.y)); }
    // It keeps to the sea and the mole: not through walls into the yard.
    float runs(vec2 p,float bed){ return max(smoothstep(24.5,26.5,p.y),smoothstep(-.6,-1.4,bed)); }
    vec4 sheetAt(vec2 p){ return texture2D(sheet,(p-vec2(-36.,-24.))/vec2(72.,58.)); }
    float inside(vec2 p){ vec2 e=vec2(36.,29.)-abs(p-vec2(0.,5.)); return smoothstep(0.,3.,min(e.x,e.y)); }
    float swellAt(vec2 p){ float h=0.,s; ${waves.map(([x, z, a, w]) => `s=sin(p.x*${f(x)}+p.y*(${f(z)})-clockAt*${f(w)}); h+=${f(a)}*(s+.28*(s*s-.5));`).join(' ')} return h; }`
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, grain)
    s.vertexShader = 'varying vec3 seaAt; uniform float tideNow,rough_; ' + shared + '\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; { float k=inside(position.xz); vec4 near=sheetAt(position.xz); float h=mix(swellAt(position.xz)*rough_,near.x,k); transformed.y=tideNow+h+ridge(position.xz)*runs(position.xz,mix(-7.,near.w,k)); seaAt=transformed; }`)
    s.uniforms.tideNow = tideNow; s.uniforms.rough_ = rough
    s.fragmentShader = `varying vec3 seaAt; uniform vec4 wakes[${RINGS}]; uniform float rough_; float wetness; ` + shared + reach + fast + s.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 seaN; float seaRough;
        { vec2 q=seaAt.xz; float k=inside(q),far=length(cameraPosition.xz-q),e=.25+far*.02; vec4 s0=sheetAt(q); s0.yz*=k; vec2 slope;
          // The long waves' slope is worked out here for each point, not left to the points of the sheet.
          float a=swellAt(q+vec2(e,0.))-swellAt(q-vec2(e,0.)),b=swellAt(q+vec2(0.,e))-swellAt(q-vec2(0.,e)); float bedAt=mix(-7.,s0.w,k),depth=max(seaAt.y-bedAt,0.),calm_=k>0.?mix(1.,clamp(depth*.34,0.,1.),k):1.; slope=vec2(a,b)/(2.*e)*rough_*(.12+.88*calm_);
          float r1=ridge(q+vec2(e,0.))-ridge(q-vec2(e,0.)),r2=ridge(q+vec2(0.,e))-ridge(q-vec2(0.,e)); float run_=runs(q,bedAt); slope+=vec2(r1,r2)/(2.*e)*run_;
          // Wind ripples: three sheets of noise sliding across each other.
          float dull=exp(-far*.018); vec3 p1=vec3(q*1.1+vec2(now*.55,now*.2),now*.25),p2=vec3(q*2.9-vec2(now*.5,-now*.7),now*.4),p3=vec3(q*7.3+vec2(now*1.1,now*.5),now*.6); float d=.05;
          float n0=n31(p1)*.42+n31(p2)*.17+n31(p3)*.055*dull,nx=n31(p1+vec3(d*1.1,0.,0.))*.42+n31(p2+vec3(d*2.9,0.,0.))*.17+n31(p3+vec3(d*7.3,0.,0.))*.055*dull,nz=n31(p1+vec3(0.,d*1.1,0.))*.42+n31(p2+vec3(0.,d*2.9,0.))*.17+n31(p3+vec3(0.,d*7.3,0.))*.055*dull;
          vec2 fine=(vec2(nx,nz)-n0)/d*(.20+.42*storm)*(.35+.65*calm_); slope+=fine*(.4+.6*dull);
          for(int i=0;i<${RINGS};i++){ vec4 g=wakes[i]; if(g.z>2.5) continue; vec2 o=q-g.xy; float r=length(o),w=r-g.z*1.9; slope+=o/max(r,.05)*sin(w*9.)*exp(-w*w*5.)*g.w*.5*(1.-g.z/2.5); }
          vec4 lid=roofAt(q); float open_=seaAt.y>lid.x-.1?1.:0.; if(open_>.5&&far<16.) slope+=rings(q,.35+.5*storm)*.35*smoothstep(16.,5.,far);
          seaN=normalize(vec3(-slope.x,1.,-slope.y));
          // Foam: old lace that tears as it thins.
          float torn=fbm(vec3(q.x*1.9,seaAt.y*1.3-now*1.1,q.y*.8)),big_=ridge(q)*run_/max(surge.x,.01)*step(.2,surge.x);
          float lace=fbm(vec3(q*1.7+fine*.4,now*.10)),cells=abs(n31(vec3(q*3.1,now*.16))-.5)*2.,foam=s0.y+big_*.35+(1.-k)*smoothstep(.45,.75,swellAt(q)*rough_+.25*(lace-.5))*.55*storm;
                    float white=smoothstep(1.-foam*.95,1.12-foam*.60,lace*.75+(1.-cells)*.42)*step(.02,foam);
          float whip=smoothstep(1.02,1.22,big_*.95+torn*.62)+.55*smoothstep(.52,.70,torn)*smoothstep(.2,.6,big_); white=max(white,min(1.,whip)*smoothstep(.25,.6,cells*.5+lace*.7)); seaN=normalize(seaN+vec3(torn-.5,0.,lace-.5)*1.3*white*step(.05,big_));
          float shore=smoothstep(.22,.02,depth)*k; white=max(white,shore*smoothstep(.42,.62,lace+.2*sin(now*1.3+q.x))*.75);
          vec3 deepC=vec3(.0045,.0120,.0135),green=vec3(.012,.046,.044),bedC=vec3(.070,.066,.052); float thin_=exp(-depth*2.6);
          vec3 col=mix(deepC,green,clamp(.35+.9*(seaAt.y-tideAt)+.9*ridge(q),0.,1.)); col=mix(col,bedC,thin_*.7); float gore=s0.z*(.75+.5*lace); col=mix(col,vec3(.085,.0035,.003),clamp(gore*1.3,0.,.94));
          col=mix(col,mix(vec3(.50,.54,.52)*(.42+.75*lace),vec3(.42,.12,.10),clamp(gore*1.2,0.,.85)),white*.86); diffuseColor.rgb=col; seaRough=mix(mix(.07,.24,min(1.,far/90.)),.75,white); wetness=1.-white*.9; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=seaRough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(seaN,0.)).xyz);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-wetness*.9;')
  }
  const tideNow = { value: -1.6 }, rough = { value: .5 }; m.customProgramCacheKey = () => 'breakwater-sea'
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'sea'; scene.add(mesh)
  let beat = 0, ring = 0, wash = null; const poke = (x, z, hard = .5, blood = 0) => { if (pack.pokes_n >= 64) return; pack.pokes.set([x, z, hard, blood], pack.pokes_n++ * 4); if (!blood) { own.wakes.value[ring = (ring + 1) % RINGS].set(x, z, 0, hard) } }
  const wades = new Map()
  // Spray: where the great wave meets a wall it goes up as white water and drifts down.
  const DROPS = 900, drop = new Float32Array(DROPS * 4), fly = new Float32Array(DROPS * 4), dg = new T.BufferGeometry(), da = new T.BufferAttribute(drop, 4).setUsage(T.DynamicDrawUsage); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(DROPS * 3), 3)); dg.setAttribute('drop', da); let alive = 0, next = 0
  const dm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall: { value: 1000 }, hue: { value: new T.Color(.16, .19, .20) } }, vertexShader: 'attribute vec4 drop; uniform float tall; varying float thin; void main(){ vec4 p=viewMatrix*vec4(drop.xyz,1.); float k=1.-drop.w; thin=drop.w>0.?smoothstep(0.,.35,drop.w)*smoothstep(.4,2.2,-p.z):0.; gl_Position=projectionMatrix*p; gl_PointSize=thin>0.?min(tall*(.35+1.9*k)/max(.3,-p.z),tall*.6):0.; if(thin<=0.) gl_Position=vec4(2.); }', fragmentShader: 'varying float thin; uniform vec3 hue; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float g=(1.-r)*(1.-r)*(.6+.4*sin(q.x*7.+q.y*4.)*sin(q.y*9.-q.x*3.)); gl_FragColor=vec4(hue,g*thin*.10); }' }), dots = new T.Points(dg, dm); dots.frustumCulled = false; dots.visible = false; dots.name = 'spray'; scene.add(dots)
  const burst = (z, way, me) => { for (let i = 0; i < 380; i++) { const n = next = (next + 1) % DROPS, o = n * 4, up = Math.random(); drop.set([me.x + (Math.random() - .5) * 44, .5 + Math.random(), z + (Math.random() - .5) * .8, 1], o); fly.set([(Math.random() - .5) * 2, 3 + 7 * up * up, way * (1.5 + 3.5 * Math.random()), .5 + .5 * Math.random()], o) } alive = 2.6 }
  const spray = dt => { dots.visible = alive > 0; if (alive <= 0) return; alive -= dt; dm.uniforms.tall.value = innerHeight * Math.min(2, devicePixelRatio); for (let i = 0; i < DROPS; i++) { const o = i * 4; if (drop[o + 3] <= 0) continue; drop[o] += fly[o] * dt; drop[o + 1] += fly[o + 1] * dt; drop[o + 2] += fly[o + 2] * dt; fly[o + 1] -= 8.5 * dt; drop[o + 3] = Math.max(0, drop[o + 3] - fly[o + 3] * dt * .8) } da.needsUpdate = true }
  return {
    poke, material: m, mesh,
    step({ dt, clock, state, me, foes, events }) {
      const w = state.world; tideNow.value = w.water; own.clockAt.value = clock; rough.value = .395 + .85 * w.storm; for (const r of own.wakes.value) r.z += dt
      for (const e of events) if (e.tag === 62) wash = { t: 0, way: e.kind ? -1 : 1 }
      if (wash) { wash.t += dt; const k = wash.t / 2.6, z = wash.way > 0 ? 46 - 26 * k : 14 + 26 * k; own.surge.value.set((3.5 - w.water) * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** .6 || 0, z, -wash.way, 0); for (const wall of wash.way > 0 ? [35, 27] : [25.6, 33]) if ((z - wall) * wash.way <= 0 && !wash[wall]) { wash[wall] = 1; burst(wall, -wash.way, me) } if (k >= 1) { wash = null; own.surge.value.x = 0 } }
      spray(dt)
      // Whatever wades leaves rings and froth behind it.
      for (const b of [{ at: 'me', ...me }, ...foes]) { if (w.water - b.y < .05) { continue } const id = b.at ?? b.id, o = wades.get(id); if (!o || Math.hypot(o.x - b.x, o.z - b.z) > .55) { wades.set(id, { x: b.x, z: b.z }); if (o) poke(b.x, b.z, .22) } }
      if (beat++ % 2 && beat > 3) return
      pack.dt = dt * 2; pack.clock = clock; pack.water = w.water; pack.storm = w.storm; pack.wind[0] = w.wind_x; pack.wind[1] = w.wind_z; run()
      const { height, foam, blood } = pack; for (let i = 0, o = 0; i < height.length; i++, o += 4) { sheet[o] = height[i] - w.water; sheet[o + 1] = foam[i]; sheet[o + 2] = blood[i]; sheet[o + 3] = bed[i] } map.needsUpdate = true
    }
  }
}
