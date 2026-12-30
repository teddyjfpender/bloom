// The camera's glass: contact shading and light shafts from depth, height fog,
// bloom from anything molten, then one grading pass. Everything before the last
// pass stays in linear light.
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

const vertexShader = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }'
const view = `varying vec2 at; uniform sampler2D depth; uniform mat4 unproject; uniform vec2 size;
  vec3 seen(vec2 p){vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.);return q.xyz/q.w;}\n`
// Red: how open each point is to its surroundings. Green: how much sky lies
// between it and the sun. Both are noisy here and blurred when used.
const gather = view + `uniform float veil; uniform vec3 burst;
  void main(){ vec3 o=seen(at); vec2 px=1./size; float grain=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),shaft=0.,shade=1.;
    if(burst.z>0.&&veil>0.){ vec2 way=(burst.xy-at)/14.; for(int i=0;i<14;i++) shaft+=step(.99985,texture2D(depth,clamp(at+way*(float(i)+grain),0.,1.)).r); vec2 off=(burst.xy-at)*vec2(size.x/size.y,1.); shaft=shaft/14.*exp(-dot(off,off)*3.)*burst.z; }
    if(-o.z<90.){ vec3 r=seen(at+vec2(px.x,0.))-o,l=o-seen(at-vec2(px.x,0.)),u=seen(at+vec2(0.,px.y))-o,d=o-seen(at-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      float world=clamp(.16*clamp(-o.z*.22,.6,4.),.02,2.),span=clamp(world/-o.z*size.y*1.6,3.,size.y*.09),turn=grain*6.2832,sum=0.;
      for(int i=0;i<12;i++){ float k=(float(i)+.5)/12.,a=turn+float(i)*2.39996; vec3 v=seen(at+vec2(cos(a),sin(a))*k*span*px)-o; float m=length(v)+1e-5; sum+=max(0.,dot(n,v)/m-.12)*smoothstep(world*2.,world*.4,m); }
      shade=clamp(1.-sum*.18,0.,1.); }
    gl_FragColor=vec4(shade,shaft,0.,1.); }`
const settle = view + `uniform sampler2D colour,hints; uniform float veil; uniform vec3 fog,sun,dir,eye; uniform mat3 turn;
  void main(){ vec4 c=texture2D(colour,at); vec3 o=seen(at); vec2 px=1./size,sum=vec2(0.); float total=0.;
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 p=at+vec2(x,y)*px*2.6; float z=seen(p).z,w=1./(1.+abs(z-o.z)*12./max(1.,-o.z*.2)); sum+=texture2D(hints,p).rg*w; total+=w; } sum/=total;
    float bright=dot(c.rgb,vec3(.3,.6,.1)); vec3 col=c.rgb; vec3 beam=sun*sum.g*sum.g*.16;
    if(-o.z<140.){ col*=mix(sum.r,1.,smoothstep(.8,2.5,bright));
      if(veil>0.){ vec3 ray=turn*o; float far=length(ray); vec3 v=ray/far; float k=.17,rise=v.y*far*k,lay=abs(rise)<.01?1.:(1.-exp(-rise))/rise; float thick=veil*far*(exp(-max(eye.y,0.)*k)*lay*.95+.22),s=max(dot(v,dir),0.); vec3 air=fog*(.75+.35*max(v.y,0.))+sun*(.012+.10*pow(s,14.)); col=mix(air,col,exp(-thick)); } } else beam*=.3;
    gl_FragColor=vec4(col+beam,c.a); }`
const grade = { uniforms: { tDiffuse: { value: null }, clock: { value: 0 }, hurt: { value: 0 } }, vertexShader,
  fragmentShader: `varying vec2 at; uniform sampler2D tDiffuse; uniform float clock,hurt;
    void main(){ vec2 c=at-.5; float r=dot(c,c); vec2 o=c*r*(.0035+.02*hurt); vec3 p=vec3(texture2D(tDiffuse,at+o).r,texture2D(tDiffuse,at).g,texture2D(tDiffuse,at-o).b);
      float l=dot(p,vec3(.3,.59,.11)); p=mix(vec3(l),p,1.08); p=mix(p*vec3(.91,.99,1.08),p*vec3(1.05,1.,.94),smoothstep(.05,.6,l)); p*=1.-.85*r; p=mix(p,p*vec3(1.1,.30,.22)+vec3(.10,0.,0.),hurt*smoothstep(.06,.5,r));
      p+=(fract(sin(dot(gl_FragCoord.xy+fract(clock)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014*(1.-l*.6); gl_FragColor=vec4(p,1.); }` }

export function createLens(renderer, scene, camera) {
  const half = { type: T.HalfFloatType }, target = new T.WebGLRenderTarget(1, 1, { ...half, samples: 2 }), hints = new T.WebGLRenderTarget(1, 1, half), settled = new T.WebGLRenderTarget(1, 1, half)
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const eye = { depth: { value: target.depthTexture }, unproject: { value: new T.Matrix4() }, size: { value: new T.Vector2() }, veil: { value: 0 }, burst: { value: new T.Vector3() }, colour: { value: target.texture }, hints: { value: hints.texture }, fog: { value: new T.Color() }, sun: { value: new T.Color() }, dir: { value: new T.Vector3() }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() } }
  const quad = shader => new FullScreenQuad(new T.ShaderMaterial({ uniforms: eye, vertexShader, fragmentShader: shader, depthTest: false, depthWrite: false })), first = quad(gather), second = quad(settle)
  // The composer starts from the settled image rather than drawing the scene.
  const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(1, 1, half)), start = new ShaderPass(new T.ShaderMaterial({ uniforms: { source: { value: settled.texture } }, vertexShader, fragmentShader: 'varying vec2 at; uniform sampler2D source; void main(){ gl_FragColor=texture2D(source,at); }' }), 'unused')
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), .5, .5, 1.1), last = new ShaderPass(grade), spot = new T.Vector3()
  for (const pass of [start, bloom, new OutputPass(), last]) composer.addPass(pass)
  let frame = { calls: 0, triangles: 0 }; renderer.info.autoReset = false
  return {
    get frame() { return frame },
    resize(w, h, ratio) { const x = Math.max(1, Math.round(w * ratio)), y = Math.max(1, Math.round(h * ratio)); for (const t of [target, settled]) t.setSize(x, y); hints.setSize(Math.ceil(x / 2), Math.ceil(y / 2)); composer.setPixelRatio(1); composer.setSize(x, y); eye.size.value.set(x, y) },
    render(strength, veil, hurt = 0) {
      renderer.info.reset(); renderer.setRenderTarget(target); renderer.render(scene, camera); frame = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      eye.unproject.value.copy(camera.projectionMatrixInverse); eye.veil.value = veil ? veil.density : 0; eye.burst.value.z = 0
      if (veil) {
        eye.fog.value.copy(veil.fog); eye.sun.value.copy(veil.sun); eye.dir.value.copy(veil.dir); eye.eye.value.copy(camera.position); eye.turn.value.setFromMatrix4(camera.matrixWorld)
        const ahead = -spot.copy(veil.dir).transformDirection(camera.matrixWorldInverse).z; spot.copy(veil.dir).multiplyScalar(100).add(camera.position).project(camera); eye.burst.value.set(spot.x * .5 + .5, spot.y * .5 + .5, T.MathUtils.smoothstep(ahead, .15, .6))
      }
      renderer.setRenderTarget(hints); first.render(renderer); renderer.setRenderTarget(settled); second.render(renderer); renderer.setRenderTarget(null)
      bloom.strength = strength; last.uniforms.clock.value = performance.now() / 1000; last.uniforms.hurt.value = hurt; composer.render()
    }
  }
}
