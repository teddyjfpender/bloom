// Weather is evaluated from time in the vertex shaders. The small, fast
// particles tile in world space. The fog has much longer drifts and remains
// tied to its source even when the view is turned away.
import * as T from 'three'
import { grain, fast } from './surface.js'
import { randomStream } from './horizon.js'

function squall({ id, clock }) {
  const dice = randomStream(24322), n = id === 'shoals' ? 5200 : 3800
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length: n * 3 }, dice), 3))
  const m = new T.ShaderMaterial({
    uniforms: { clock }, defines: { [id.toUpperCase()]: 1 },
    depthWrite: false, transparent: true,
    vertexShader: `
      uniform float clock;
      varying float fade, across;
      varying vec3 tint;
      varying vec2 wind;
      void main(){
        float seed=position.y*93.;
        vec3 q=position*vec3(44.,15.,44.);
        float sway=sin(seed+clock*1.12+q.x*.3);
        float width_=1., power=1.;
        vec3 breeze=vec3(-.36,-1.,.28);
        #ifdef SHOALS
          q+=clock*breeze*(12.+2.5*position.x)+.06*sway;
          width_=.29; power=.39;
          tint=vec3(.43,.63,.71);
        #elif defined(CALDERA)
          q+=vec3(clock*1.36+sway,clock*(.47+.32*position.x),clock*.57+.45*sin(clock*.81+seed));
          width_=.076; power=.92;
          tint=mix(vec3(.13,.11,.12),vec3(3.6,.72,.084),smoothstep(.64,.93,position.y));
        #else
          q+=vec3(-clock*1.32+sway*.59,-clock*(1.03+.58*position.x),clock*.33+.49*sin(seed+clock*.77));
          width_=.104; power=.78;
          tint=mix(vec3(.39,.48,.59),vec3(1.19,1.24,1.29),position.y);
        #endif
        q.y=mod(q.y,15.);
        vec2 delta=mod(q.xz-cameraPosition.xz+22.,44.)-22.;
        q.xz=cameraPosition.xz+delta;
        vec4 p=viewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*p;
        fade=power*smoothstep(1.6,3.6,-p.z)*(1.-smoothstep(14.,22.,length(delta)))*smoothstep(0.,1.,q.y);
        vec3 v=mat3(viewMatrix)*breeze;
        wind=normalize(v.xy+.001);
        gl_PointSize=clamp(width_*(.75+position.z*.45)*460./max(1.,-p.z),1.,24.);
        across=gl_PointSize;
      }`,
    fragmentShader: `
      varying float fade, across;
      varying vec3 tint;
      varying vec2 wind;
      void main(){
        vec2 p=gl_PointCoord-.5;
        #ifdef SHOALS
          p.y=-p.y;
          p=vec2(dot(p,vec2(wind.y,-wind.x))*max(1.,across*.48),dot(p,wind));
        #endif
        float a=fade*(1.-smoothstep(.035,.5,length(p)));
        if(a<.004) discard;
        gl_FragColor=vec4(tint,a);
      }`
  })
  const mesh = new T.Points(g,m)
  mesh.frustumCulled = false
  mesh.name = id === 'shoals' ? 'Spindrift' : id === 'caldera' ? 'Embers' : 'Flurries'
  mesh.renderOrder = 4
  return mesh
}

function banks({ id, veil, clock, front, chimneys }) {
  const dice = randomStream(897), origin = [], eddy = []
  function put(x, y, z, radius, rise, spread, opacity) {
    origin.push(x, y, z, radius)
    eddy.push(rise, spread, dice(), opacity)
  }
  for (let i = 0; i < 68; i++) put(190 * dice() - 95, .91, 190 * dice() - 95, 16 + dice() * 22, 2.2, .13, .32)
  if (id === 'shoals') for (let i = 0; i < 22; i++) put(-91 - dice() * 36, -1.4, 202 * dice() - 101, 23, 4, .28, .61)
  if (id === 'caldera') {
    for (const [x,y,z] of chimneys) {
      for (let k = 0; k < 6; k++) put(x, y, z, 5.7, 17 + 4 * dice(), 1, .77)
    }
    for (const [x,z] of front.pools) for (let i = 0; i < 4; i++) put(x + 3 * dice() - 1.5, .11, z + 3 * dice() - 1.5, 5, 5, .86, .21)
    for (let i = 0; i < 21; i++) put(50 + 10 * dice() - 5, 52, -154, 39, 71, 1.23, .86)
  }
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  g.setAttribute('source_', new T.InstancedBufferAttribute(new Float32Array(origin), 4))
  g.setAttribute('eddy', new T.InstancedBufferAttribute(new Float32Array(eddy), 4))
  g.instanceCount = origin.length / 4
  const m = new T.ShaderMaterial({
    uniforms: { ...grain, clock, mistColour: { value: veil.fog } }, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 source_, eddy;
      varying vec2 billow;
      varying float alpha_,seed,height_,fire;
      uniform float clock;
      void main(){
        seed=eddy.z;
        fire=step(.8,eddy.y);
        float age=fract(seed+clock*mix(.034,.094,fire));
        height_=age;
        vec3 centre=source_.xyz;
        centre.y+=age*eddy.x;
        centre.x+=mix(11.*(age-.5),eddy.x*age*age*.5,fire);
        centre.z+=sin(6.*age+seed*71.)*.071*source_.w;
        vec4 p=viewMatrix*vec4(centre,1.);
        float size=source_.w*mix(1.,.53+1.42*age,fire);
        p.xy+=position.xy*vec2(size,size*eddy.y);
        gl_Position=projectionMatrix*p;
        billow=position.xy;
        float show=mix(smoothstep(11.,31.,-p.z),smoothstep(3.,9.,-p.z),fire);
        alpha_=show*eddy.w*smoothstep(.0,.17,age)*(1.-smoothstep(.49,1.,age));
      }`,
    fragmentShader: fast + `
      varying vec2 billow;
      varying float alpha_,seed,height_,fire;
      uniform vec3 mistColour;
      uniform float clock;
      void main(){
        float d=length(billow);
        if(d>.5||alpha_<.02) discard;
        vec3 cloud=vec3(billow*vec2(4.,2.3),seed*31.)+clock*vec3(-.13,-.08,.094);
        float curls=fbm(cloud);
        float shape=1.-smoothstep(.09,.5,d+(.52-curls)*.49);
        vec3 mist=mistColour*(.65+curls*.59);
        vec3 soot=mix(vec3(.029,.021,.031),mistColour*.36,smoothstep(.28,.82,curls)+height_*.4);
        soot+=vec3(.58,.083,.015)*(1.-smoothstep(.0,.33,height_))*curls;
        gl_FragColor=vec4(mix(mist,soot,fire),shape*alpha_);
      }`
  })
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.name = 'Banks of mist'
  mesh.renderOrder = 3
  return mesh
}

function gulls({ clock }) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([
    0,0,.29, -.51,.13,0, -1.11,-.19,-.18, -.39,.08,-.18, 0,0,-.3, .39,.08,-.18, 1.11,-.19,-.18, .51,.13,0
  ], 3))
  g.setIndex([0,1,3, 1,2,3, 0,3,4, 0,4,5, 5,6,7, 5,7,0])
  g.instanceCount = 43
  const m = new T.ShaderMaterial({
    uniforms: { clock }, side: T.DoubleSide,
    vertexShader: `
      uniform float clock; varying float altitude;
      void main(){
        float n=float(gl_InstanceID);
        float t=n*5.97+clock*.161;
        float ring=19.+14.*sin(n*26.);
        vec3 p=position;
        float wing=sin(n*71.+clock*6.)*smoothstep(.09,.89,sin(n+clock*.94));
        p.y+=wing*abs(p.x)*.38;
        p.xz=mat2(cos(t),sin(t),-sin(t),cos(t))*p.xz;
        p+=vec3(-32.+ring*cos(t),10.+4.*sin(n*5.7+clock*.26),-25.+ring*sin(t));
        if(n>18.) p+=vec3(-82.,-.8,28.);
        altitude=p.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: 'varying float altitude; void main(){gl_FragColor=vec4(vec3(.044,.052,.057)*(.63+.064*altitude),1.);}'
  })
  const mesh = new T.Mesh(g,m)
  mesh.frustumCulled = false
  mesh.name = 'Gulls'
  return mesh
}

export function weather(ctx) {
  ctx.root.add(banks(ctx), squall(ctx))
  if (ctx.id === 'shoals') ctx.root.add(gulls(ctx))
}
