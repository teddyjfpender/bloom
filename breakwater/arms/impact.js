// Impact frames. On the few blows a night that deserve it the picture turns to
// ink for about a sixth of a second: bodies black on bone-coloured paper, the
// strokes driven out from where it landed, and the rules at a tenth of their
// speed so that it can be read. One a second at most, out of the purse in
// view/flash.js; in comfort mode there is only the ring the blow sends out.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
let blow = null
// Asked by the effects: power 0 to 1, where in the world, and `night` for white strokes on black.
export const strike = (power, x, y, z, night = 0) => { if (!blow || blow.power < power) blow = { power, x, y, z, night } }
export function createImpact({ renderer, camera, lens, flash }) {
  const u = { from: { value: null }, depth: lens.air.depth, unproject: lens.air.unproject, at: { value: new T.Vector2(.5, .5) }, on: { value: 0 }, beat: { value: 0 }, wide: { value: 1.6 }, seed: { value: 0 }, night: { value: 0 }, px: { value: new T.Vector2() } }, v = new T.Vector3(); let left = 0, all = .16, slowed = null
  const page = new FullScreenQuad(new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 at_; void main(){ at_=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 at_; uniform sampler2D from,depth; uniform mat4 unproject; uniform vec2 at,px; uniform float on,beat,wide,seed,night;
    float h(float n){ return fract(sin(n*127.1+seed*311.7)*43758.5453); } float lum(vec2 p){ vec3 c=texture2D(from,p).rgb; return dot(c,vec3(.30,.55,.15)); } float away(vec2 p){ vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.); return -q.z/q.w; }
    void main(){ vec2 d=(at_-at)*vec2(wide,1.); float r=length(d),a=atan(d.y,d.x); vec2 p=at_-normalize(d+1e-5)/vec2(wide,1.)*.012*beat*smoothstep(0.,.4,r); float l=lum(p),z=away(p),e=abs(l-lum(p+vec2(px.x*2.,0.)))+abs(l-lum(p+vec2(0.,px.y*2.)))+min(1.,abs(z-away(p+px*2.))*.6/max(z,.5));
      // Two tones by light, with whatever stands close always in ink.
      float mean=0.; for(int i=0;i<4;i++) for(int j=0;j<4;j++) mean+=lum(vec2(.125+.25*float(i),.125+.25*float(j)))/16.; float ink=1.-smoothstep(.72,1.02,l/max(mean,.004)); float held=step(texture2D(depth,p).r,.1),near=max(held,smoothstep(16.,6.,z));  ink=max(ink*(.45+.55*near),smoothstep(.10,.22,e)*near);
      // Strokes: driven out from the blow, broken, thicker away from it.
      float n=floor(a*26.),w=h(n),line=smoothstep(.5,.42,abs(fract(a*26.)-.5)/(w*1.1))*step(.52,w)*smoothstep(.14+.35*h(n+7.),.55+.3*w,r); float thin=step(.72,h(floor(a*90.)+3.))*smoothstep(.35,.75,r); ink=max(ink*smoothstep(.0,.10,r),max(line,thin*.8)); float burst=smoothstep(.115,.095,r*(1.+.55*pow(abs(cos(a*3.5+seed)),6.))-.03*beat); ink*=1.-burst;
      vec3 c=texture2D(from,p).rgb; float blood=smoothstep(.06,.16,c.r-1.6*max(c.g,c.b)); vec3 paper=vec3(.40,.365,.30),dark=vec3(.030,.026,.030); vec3 o=night>.5?mix(dark*1.4,paper*.95,max(ink*(1.-near)+line+smoothstep(.10,.2,e)*near,burst)):mix(paper,dark,ink); o=mix(o,vec3(.42,.055,.030),blood*.85);
      gl_FragColor=vec4(mix(c,o,on),1.); }` }))
  return {
    hear() {}, get left() { return left },
    // Called before the rules' next step; `slow` is main.js's.
    step(dt, slow, comfort, ring) {
      left = Math.max(0, left - dt); if (slow) slowed = slow; if (!blow) return; const b = blow; blow = null; if (left > 0) return; ring?.(b)
      if (comfort || !flash.ask(b.power)) return; all = .13 + .09 * b.power; left = all; slowed?.(.10, all); u.seed.value = Math.random(); u.night.value = b.night; v.set(b.x, b.y, b.z).project(camera); const ok = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; u.at.value.set(ok ? v.x * .5 + .5 : .5, ok ? v.y * .5 + .5 : .5)
    },
    active: () => left > 0,
    render(from, to) { u.from.value = from.texture; u.px.value.set(1 / from.width, 1 / from.height); u.wide.value = from.width / from.height; const k = left / all; u.beat.value = 1 - k; u.on.value = Math.min(1, k * 5); renderer.setRenderTarget(to); page.render(renderer) }, quad: page
  }
}
