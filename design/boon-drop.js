// A gilded sun hangs above each unclaimed reward. Its carved rim and enamel
// face take the light of the actual room. Even a distant drop has a live wick.
import * as T from 'three'
import { bask } from './glow.js'
import { keepLit } from './flares.js'
import { rewardDelay, rewardReach } from './rewards.js'

const capacity = 5
const gold = new T.Color(1.12, .55, .085)
const smooth = u => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k) }

// One casting for the body, raised beading, sixteen rays and inset star.
function medallion() {
  const vertices = [], normals = [], metal = [], faces = []
  const ray = new T.OctahedronGeometry()
  function cast(g, finish) {
    const start = metal.length, { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      vertices.push(position.getX(i), position.getY(i), position.getZ(i))
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      metal.push(finish)
    }
    if (g.index) for (const i of g.index.array) faces.push(start + i)
    else for (let i = 0; i < position.count; i++) faces.push(start + i)
  }
  const disk = (r, z, code) => cast(new T.CylinderGeometry(r, r, .108, 32).rotateX(Math.PI / 2).translate(0, 0, z), code)
  const bead = (r, wire, z, code) => cast(new T.TorusGeometry(r, wire, 6, 36).translate(0, 0, z), code)
  disk(.374, 0, 0)
  disk(.311, .036, 2)
  bead(.367, .034, .029, 1)
  bead(.300, .022, .086, 1)
  bead(.262, .009, .092, 3)
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, size = i % 2 ? .084 : i % 4 ? .145 : .197
    cast(ray.clone().scale(.081, size, .089).translate(0, .348 + size, 0).rotateZ(a), 1)
    cast(ray.clone().scale(.024, .024, .03).translate(0, .339, .064).rotateZ(a), i % 2 ? 1 : 3)
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2
    cast(ray.clone().scale(.066, .127, .054).translate(0, .106, .123).rotateZ(a), 4)
  }
  cast(ray.clone().scale(.083, .083, .081).translate(0, 0, .156), 4)
  const g = new T.InstancedBufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('finish', new T.Float32BufferAttribute(metal, 1))
  return g
}

// Both batches share anchor (world position and scale) and signal
// (local time, brightness, fraction unlocked, compass variant).
const common = 'attribute vec4 anchor, signal; uniform float motion;\n'
function gilt(motion) {
  const m = new T.MeshStandardMaterial({ roughness: .31, metalness: .84 })
  m.customProgramCacheKey = () => 'gilt reward'
  m.onBeforeCompile = s => {
    s.uniforms.motion = motion
    const vary = 'varying vec3 onField, tint; varying float finish_;\n'
    s.vertexShader = common + vary + 'attribute float finish;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `
        // Turn slightly towards the eye, keeping the relief visible when
        // approached from the side. Pitch and roll still belong to the sun.
        float t=signal.x;
        vec2 eye=cameraPosition.xz-anchor.xz;
        float a=atan(eye.x,eye.y+.00001)+motion*.54*sin(t*1.35);
        float b=motion*.18*cos(t*1.7)-.15;
        float c=(1.-signal.z)*1.57+motion*.12*sin(t*1.31);
        mat3 frame=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*
                   mat3(1.,0.,0.,0.,cos(b),sin(b),0.,-sin(b),cos(b))*
                   mat3(cos(c),sin(c),0.,-sin(c),cos(c),0.,0.,0.,1.);
        vec3 objectNormal=frame*normal;`)
      .replace('#include <begin_vertex>', `
        vec3 local=position;
        if(finish>3.5 && signal.w>.5) local.xy*=vec2(.54,1.13);
        vec3 transformed=anchor.xyz+frame*local*anchor.w;
        onField=transformed; finish_=finish; tint=signal.yzw;`)
    s.fragmentShader = vary + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 brass=vec3(.95,.497,.083);
        diffuseColor.rgb=finish_<.5?vec3(.186,.047,.012):brass;
        if(finish_>1.5&&finish_<2.5) diffuseColor.rgb=mix(vec3(.21,.017,.007),vec3(.006,.174,.16),tint.z);
        float glow=finish_>3.5?2.14:finish_>2.5?1.53:finish_>1.5?.38:.19;
        vec3 hot=finish_>3.5?vec3(1.21,.93,.48):diffuseColor.rgb;
        totalEmissiveRadiance+=hot*glow*tint.x;`)
    bask(s, 'onField')
  }
  return m
}

// One transparent batch for the engraving on the ground, the nimbus, a
// plume visible over a crowd, and the separate flecks travelling upwards.
function halo() {
  const vertices = [], faces = []
  for (let i = 0; i < 22; i++) {
    const n = i * 4
    vertices.push(-1,-1,i, 1,-1,i, -1,1,i, 1,1,i)
    faces.push(n,n+1,n+2, n+2,n+1,n+3)
  }
  const g = new T.InstancedBufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  return g
}
const vary = 'varying vec2 p; varying vec4 info; varying float part, power;\n'
const vertexShader = common + vary + `
  uniform float reach;
  void main(){
    p=position.xy; part=position.z; info=signal;
    float t=signal.x, scale=anchor.w;
    power=signal.y;
    vec3 center=anchor.xyz;
    vec4 v=viewMatrix*vec4(center,1.);
    if(part<.5){
      v=viewMatrix*vec4(center.x+p.x*reach*1.08,.079,center.z+p.y*reach*1.08,1.);
    } else if(part<1.5){
      v.xy+=p*(1.46*scale); v.z-=.28*scale;
    } else if(part<2.5){
      vec3 point=vec3(center.x,.096+(p.y*.5+.5)*(center.y+6.*scale),center.z);
      v=viewMatrix*vec4(point,1.); v.x+=p.x*(.55+.7*scale); v.z-=.21*scale*smoothstep(-1.,-.81,p.y);
    } else {
      float i=part-3.;
      float u=fract(i*.41421+t*(.21+.105*fract(i*.618)));
      float a=6.28*i*.618+u*1.81, r=(.36+.85*fract(i*.414))*(1.-.53*u);
      vec3 point=vec3(center.x+cos(a)*r,.085+u*(center.y+1.08),center.z+sin(a)*r);
      v=viewMatrix*vec4(point,1.);
      float d=(.022+.034*fract(i*.37))*scale;
      v.xy+=p*vec2(d,1.56*d);
      power*=sin(u*3.14159)*(.6+.4*motion);
    }
    power*=smoothstep(.7,2.6,-v.z);
    gl_Position=projectionMatrix*v;
  }`

const fragmentShader = vary + `
  float line(float f,float w){
    float px=min(.032,.74*fwidth(f))+.0005;
    return 1.-smoothstep(w-px,w+px,abs(f));
  }
  void main(){
    float r=length(p), t=info.x, loaded=info.z;
    float a=atan(p.x,p.y+.0001)/6.2831853+.5;
    float ink=0., amber=0., ivory=0.;
    if(part<.5){
      // The outer circle coincides with the reach of the hand. Its arc
      // closes on the same beat that the player can claim the reward.
      float teeth=abs(fract(a*32.+.5)-.5);
      float points=abs(fract(a*8.+.5)-.5);
      float lock=line(r-.926,.007);
      float arc=line(r-.902,.012)*step(a,loaded);
      float rune=line(abs(r-.785)+points*.49-.082,.009);
      float studs=line(teeth,.039)*line(r-.834,.025);
      float inner=line(r-.266,.016)+.45*line(r-.345,.007);
      ink=.39*line(r-.87,.08)+.43*exp(-r*4.);
      amber=lock+.68*arc+.53*rune+.47*studs+.45*inner+.28*exp(-abs(r-.91)*22.);
      ivory=.62*arc+.18*inner;
    } else if(part<1.5){
      float rays=pow(.5+.5*cos(6.2831853*(16.*a-.22*t)),6.);
      float ring=line(r-.55,.007)+.41*line(r-.59,.003);
      amber=.4*ring+(.21+.37*rays)*exp(-abs(r-.42)*6.)+1.8*exp(-r*6.);
      ivory=.36*line(r-.55,.004)*pow(.5+.5*sin(a*25.13+t*2.),3.);
      ink=.13*exp(-r*r*2.);
    } else if(part<2.5){
      float u=.5+.5*p.y;
      float x=abs(p.x+.015*u*sin(9.*u-t));
      float dust=pow(.5+.5*sin(71.*p.x+5.*u-t),6.);
      float fade=smoothstep(0.,.026,u)*(1.-smoothstep(.01,1.,u));
      amber=(.48*exp(-x*24.)+(.096+.125*dust)*exp(-x*3.7))*fade;
      ivory=.72*exp(-x*57.)*fade;
    } else {
      ivory=1.71*(1.-smoothstep(.06,.71,abs(p.x)+abs(p.y)));
      amber=.57*exp(-r*3.);
    }
    vec3 hue=mix(vec3(1.26,.58,.071),vec3(1.25,.853,.24),info.w);
    vec3 light=amber*hue+ivory*vec3(1.22,1.07,.68);
    gl_FragColor=vec4(light*power,min(.68,ink*power));
  }`

export function createBoonDrops() {
  const root = new T.Group()
  root.name = 'Earned rewards'
  const motion = { value: 1 }
  const anchor = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  const signal = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  function batch(name, geometry, material) {
    geometry.setAttribute('anchor', anchor)
    geometry.setAttribute('signal', signal)
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name; mesh.frustumCulled = false
    root.add(mesh)
  }
  batch('Sun medal', medallion(), gilt(motion))
  batch('Sun halo', halo(), new T.ShaderMaterial({
    uniforms: { motion, reach: { value: rewardReach } }, vertexShader, fragmentShader,
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor
  }))
  const count = n => {
    root.visible = n > 0
    for (const mesh of root.children) mesh.geometry.instanceCount = n
  }
  const clear = () => count(0)
  clear()
  function update(state, calm = false) {
    const drops = state?.rewards, n = Math.min(capacity, drops?.length ?? 0)
    if (!n) return clear()
    motion.value = calm ? .28 : 1
    for (let i = 0; i < n; i++) {
      const o = drops[i], age = Math.max(0, o.age), ready = o.ready
      const t = age * (calm ? .44 : 1) + .044 * o.x + .072 * o.z
      const rise = smooth(age / (rewardDelay * .88)), near = ready && o.near && (!state.reward || state.reward.id === o.id)
      const pulse = Math.sin(t * 1.81) * motion.value
      const y = .18 + 1.66 * rise + rise * .097 * pulse
      const size = smooth(age / .91) * (near ? 1.08 : 1)
      const power = smooth(age / .46) * (ready ? near ? 1.72 : 1.16 : .54 + .35 * rise)
      const energy = power * (1 + .065 * pulse) * (calm ? .78 : 1)
      anchor.setXYZW(i, o.x, y, o.z, size)
      const delay = o.delay ?? rewardDelay
      signal.setXYZW(i, t, energy, ready ? 1 : .98 * smooth(age / delay), o.kind === 'route' ? 1 : 0)
      if (Math.hypot(o.x - state.x, o.z - state.z) < 14) keepLit(o.x, .89, o.z, gold, 6.86 * energy, 4.7)
    }
    anchor.needsUpdate = signal.needsUpdate = true
    count(n)
  }
  function dispose() {
    clear()
    for (const mesh of root.children) { mesh.geometry.dispose(); mesh.material.dispose() }
  }
  return { root, update, clear, dispose }
}
