// Sky, rain and wind. The dome is a storm with a band of copper under it, going
// to moonlight behind torn cloud; the rain is three depths of streaks round the
// camera, lit by whatever burns near them and kept out from under every roof,
// with drops bursting where they land.
import * as T from 'three'
import { hall, reach } from './glow.js'
import { fast, grain } from './surface.js'
const quad = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g }
const dice = (n, k) => { let s = 9; const d = new Float32Array(n * k); for (let i = 0; i < d.length; i++) d[i] = (s = s * 16807 % 2147483647) / 2147483647; return new T.InstancedBufferAttribute(d, k) }
export function createWeather({ scene, lens, camera }) {
  const own = { wind: { value: new T.Vector2() }, moon: { value: new T.Vector3(-.42, .72, .55).normalize() }, night: { value: 0 }, bolt: { value: new T.Vector4(0, 0, 1, 0) }, gone: { value: new T.Vector2() }, clear: { value: 0 }, eyeAt: { value: camera.position }, beamAt: lens.air.beamAt, beamWay: lens.air.beamWay, fogged: lens.air.fog }
  const dome = new T.Mesh(new T.SphereGeometry(380, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { ...hall, ...grain, ...own },
    vertexShader: 'varying vec3 v; void main(){ v=normalize(position); vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 v; uniform vec3 moon,fogged; uniform float night,clear; uniform vec4 bolt; uniform vec2 gone; ` + reach + fast + `
      // Two decks of cloud on a flat ceiling, the lower torn and quick.
      void main(){ vec3 d=normalize(v); float up=max(d.y,0.)+.045; vec2 q=d.xz/up; float fade=smoothstep(.0,.10,d.y);
        vec3 a=vec3(q*.30+gone*.018,now*.006),b=vec3(q*.95+gone*.055+3.,now*.014); float high=fbm(a+.6*fbm(a*1.7+2.)),low=fbm(b+.5*fbm(b*1.9+5.)),thick=smoothstep(.30,.62,high),rag=smoothstep(.44,.66,low);
        vec3 base=skyThat(d); float s=max(dot(d,skyDir),0.),m=max(dot(d,moon),0.);
        // Lit from under along the horizon while there is still a sun, black against it above.
        float under=exp(-d.y*5.5)*(1.-night); vec3 col=base*(1.32-.62*thick); col+=skyGlow*under*(.55+.9*s*s)*smoothstep(.62,.34,high)*1.1; col=mix(col,base*(.42+.28*low)+skyGlow*under*.20*s,rag*(.50+.25*thick)*fade);
        col+=skyGlow*.9*pow(s,26.)*smoothstep(.70,.36,high)*(1.-night);
        // The moon behind it, and a silver edge where the cloud is thin.
        float veil_=smoothstep(.66,.36,high)*smoothstep(.70,.46,low); col+=night*vec3(.16,.21,.24)*(pow(m,14.)*.40+pow(m,220.)*4.*veil_+pow(m,60.)*veil_*.8); vec2 h=vec2(atan(d.x,d.z)*90.,d.y*130.); vec2 c=floor(h); float star=step(.988,h31(vec3(c,3.)))*smoothstep(.35,.05,length(fract(h)-.5)); col+=star*clear*smoothstep(.1,.4,d.y)*vec3(.5,.55,.6)*(1.-rag);
        // A bolt lights the cloud from inside, near where it falls.
        float near=pow(max(dot(normalize(d*vec3(1.,.4,1.)),normalize(bolt.xyz)),0.),5.); col+=bolt.w*vec3(.75,.92,1.10)*(.10+near*(.45+1.1*(1.-thick)+.5*rag));
        vec2 to=normalize(bolt.xz); float side=dot(d.xz,vec2(-to.y,to.x)),front=step(0.,dot(d.xz,to)),path=.05*(fbm(vec3(d.y*9.,bolt.x*7.,1.))-.5)*3.+.02*(fbm(vec3(d.y*34.,bolt.z*5.,2.))-.5)*3.; col+=front*bolt.w*vec3(3.2,3.9,4.6)*smoothstep(.0045,.0008,abs(side-path))*step(d.y,.42)*step(.35,bolt.w);
        // Curtains of rain far off.
        float curtain=smoothstep(.40,.75,fbm(vec3(atan(d.x,d.z)*3.5+gone.x*.01,d.y*.6,1.)))*exp(-max(d.y,0.)*5.)*(.4+.6*storm); col=mix(col,fogged*1.1,curtain*.62); col=mix(col,mix(fogged,base,.45),smoothstep(.045,-.01,d.y)*.8);
        gl_FragColor=vec4(col,1.); }` })); dome.frustumCulled = false; dome.renderOrder = -1; dome.name = 'sky'; scene.add(dome)
  const lit = `vec3 litBy(vec3 p){ vec3 c=vec3(.5)*skyLow+skyHigh*.6; if(hallOn>.5){ Air a=airAt(p); c+=a.mean*.42; for(int i=0;i<4;i++) c+=fireHue[i]*min(fireFade(length(fireAt[i].xyz-p),fireAt[i].w),.8)*a.seen[i]*.25; } vec3 d=p-beamAt.xyz; float l=length(d); c+=vec3(1.,.82,.54)*beamAt.w*.55*smoothstep(beamWay.w,1.,dot(d/l,beamWay.xyz))*20./(20.+l*l*.35); return c; }`
  // ---- rain ----
  const N = 3400, rainG = quad(); rainG.setAttribute('seed', dice(N, 4)); rainG.instanceCount = N
  const rain = new T.Mesh(rainG, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...hall, ...own },
    vertexShader: `attribute vec4 seed; uniform vec3 eyeAt; uniform vec2 wind; uniform vec4 beamAt,beamWay; varying vec3 hue; varying vec2 u; varying float a; ` + reach + lit + `
      void main(){ // Three depths: near drops are long and few, far ones many and fine.
        float deep=seed.w<.16?0.:seed.w<.5?1.:2.,size=deep<.5?7.:deep<1.5?18.:42.,fall=deep<.5?11.5:13.; vec3 way=normalize(vec3(wind.x*2.6,-fall,wind.y*2.6)),box=vec3(size,deep<1.5?12.:20.,size);
        vec3 p=seed.xyz*box+way*(now*fall*(.92+.16*seed.w)); p=mod(p-eyeAt,box)-box*.5; p.y+=deep<1.5?1.5:5.; p+=eyeAt; vec4 lid=roofAt(p.xz); float show=p.y>max(lid.x,lid.z)-.05?1.:0.; if(seed.w>.35+.65*storm&&seed.x>.55) show=0.;
        float long_=(deep<.5?.34:deep<1.5?.52:1.0)*(.7+.6*seed.y); vec3 to=normalize(p-eyeAt),side=normalize(cross(way,to)); float far=length(p-eyeAt),w=clamp(far*.00062,.0009,.02); vec3 at_=p+side*position.x*w-way*position.y*long_;
        u=vec2(position.x,position.y); a=(deep<.5?.20:deep<1.5?.25:.20)*(.45+.55*storm)*smoothstep(.8,2.2,far)*show; hue=litBy(p); gl_Position=show>.5?projectionMatrix*viewMatrix*vec4(at_,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec3 hue; varying vec2 u; varying float a; void main(){ float k=(1.-u.x*u.x)*smoothstep(0.,.25,u.y)*smoothstep(1.,.5,u.y)*a; gl_FragColor=vec4(hue*k*1.5,k*.30); }' })); rain.frustumCulled = false; rain.renderOrder = 6; rain.name = 'rain'; scene.add(rain)
  // ---- where drops land ----
  const M = 900, dropG = quad(); dropG.setAttribute('seed', dice(M, 4)); dropG.instanceCount = M
  const burst = new T.Mesh(dropG, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...hall, ...own },
    vertexShader: `attribute vec4 seed; uniform vec3 eyeAt; uniform vec4 beamAt,beamWay; varying vec3 hue; varying vec2 u; varying float age,kind; ` + reach + lit + `
      float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ float beat=now*(2.6+1.4*seed.w)+seed.z*17.,n=floor(beat); age=fract(beat); vec2 q=vec2(hash(vec2(seed.x*91.,n)),hash(vec2(seed.y*77.,n+3.)))*26.-13.; q=mod(q-eyeAt.xz,26.)-13.+eyeAt.xz; vec4 lid=roofAt(q); float y=max(lid.z,tideAt),show=lid.y*step(-8.,y)*step(seed.w,.35+.65*storm); vec3 p=vec3(q.x,y+.004,q.y); float far=length(p-eyeAt); if(far>13.) show=0.;
        float s=(.030+.030*seed.y)*(.6+.8*age); vec3 to=normalize(eyeAt-p),side=normalize(vec3(to.z,0.,-to.x)); kind=seed.x; u=position.xy; hue=litBy(p+vec3(0.,.2,0.)); vec3 at_=p+side*position.x*s+vec3(0.,position.y*s*(1.5-.4*age),0.); gl_Position=show>.5?projectionMatrix*viewMatrix*vec4(at_,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec3 hue; varying vec2 u; varying float age,kind;
      void main(){ // A flat ring running out, and a few beads thrown up from the middle of it.
        float r=length(vec2(u.x,(u.y-.16)*3.2)),ring=exp(-pow((r-age*.95)*7.,2.))*step(u.y,.5),k=ring*.55; for(int i=0;i<4;i++){ float f=float(i),a_=(fract(sin(kind*91.+f*7.3)*43.7)-.5)*1.5,v=.75+.35*fract(kind*17.+f*.37); vec2 b=vec2(a_*age,.12+v*age*(1.35-age)*1.25); k+=smoothstep(.075,.02,length((u-b)*vec2(1.,1.25)))*.8; } k*=(1.-age)*(1.-age)*.75; gl_FragColor=vec4(hue*k*1.3,k*.35); }` })); burst.frustumCulled = false; burst.renderOrder = 5; burst.name = 'splashes'; scene.add(burst)
  let slow = 0; const weather = {
    hear() {},
    step({ dt, state, events, calm }) {
      const w = state.world, n = Math.min(1, Math.max(0, (w.round - .6 + (w.phase === 0 ? 0 : .3)) / 4)); own.night.value = n; own.wind.value.set(w.wind_x, w.wind_z); own.gone.value.x += dt * (.8 + 2.4 * w.wind_x); own.gone.value.y += dt * 2 * w.wind_z; own.clear.value = w.over >= 2 ? 1 : 0
      for (const e of events) if (e.tag === 63) { own.bolt.value.set(e.x - camera.position.x, 14, e.z - camera.position.z, calm ? 0 : 1); slow = calm ? 1 : 0 }
      const b = own.bolt.value; if (slow > 0) { slow -= dt / 1.6; b.w = .28 * Math.sin(Math.PI * Math.max(0, slow)) } else b.w *= Math.exp(-dt * 7); if (b.w < .003) b.w = 0
    }
  }
  return weather
}
