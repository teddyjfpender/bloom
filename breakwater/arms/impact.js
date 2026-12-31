// A short ink impression near a heavy hit. The rest of the frame,
// including the weapon and horizon, keeps the scene's own colour.
// Comfort keeps just the world-space pressure ring.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
let blow = null
// Asked by the effects: power 0 to 1, where in the world, and `night` for white strokes on black.
export const strike = (power, x, y, z, night = 0) => { if (!blow || blow.power < power) blow = { power, x, y, z, night } }
export function createImpact({ renderer, camera, lens, flash }) {
  const u = { from: { value: null }, depth: lens.air.depth, unproject: lens.air.unproject, at: { value: new T.Vector2(.5, .5) }, on: { value: 0 }, beat: { value: 0 }, wide: { value: 1.6 }, seed: { value: 0 }, night: { value: 0 }, px: { value: new T.Vector2() } }, v = new T.Vector3(); let left = 0, all = .16, slowed = null
  const page = new FullScreenQuad(new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 at_; void main(){ at_=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 at_; uniform sampler2D from,depth; uniform mat4 unproject; uniform vec2 at,px; uniform float on,beat,wide,seed,night;
    float h(float n){ return fract(sin(n*127.1+seed*311.7)*43758.5453); } float lum(vec2 p){ vec3 c=texture2D(from,p).rgb; return dot(c,vec3(.30,.55,.15)); } float away(vec2 p){ vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.); return -q.z/q.w; }
    void main(){
      vec2 d=(at_-at)*vec2(wide,1.);
      // Even on a portrait display the entire footprint is smaller
      // than 18% of the picture. Skip the edge taps outside the mark.
      float radius=min(.265,.235*sqrt(wide)), r=length(d)/radius;
      vec3 c=texture2D(from,at_).rgb;
      if(r>=1.){ gl_FragColor=vec4(c,1.); return; }
      vec2 p=at_;
      float a=atan(d.y,d.x+1e-7), z=away(p), l=dot(c,vec3(.30,.55,.15));
      float e=abs(l-lum(p+vec2(px.x*2.,0.)))+abs(l-lum(p+vec2(0.,px.y*2.)))
        +min(1.,abs(z-away(p+px*2.))*.6/max(z,.5));
      float near=1.-smoothstep(6.,16.,z);
      float edge=smoothstep(.10,.22,e);
      float ink=max((1.-smoothstep(.16,.29,l))*(.45+.55*near),edge*near);
      float n=floor(a*26.), w=h(n);
      float line=(1.-smoothstep(.35,.48,abs(fract(a*26.)-.5)/max(.01,w)))
        *step(.52,w)*smoothstep(.14+.25*h(n+7.),.5+.2*w,r);
      float ray=r*(1.+.55*pow(abs(cos(a*3.5+seed)),6.));
      float burst=1.-smoothstep(.18,.29,ray-.08*beat);
      ink=max(ink,line)*(1.-burst);
      vec3 paper=vec3(.40,.365,.30), dark=vec3(.030,.026,.030);
      vec3 o=night>.5 ? mix(dark*1.4,paper*.95,clamp(max(edge+line,burst),0.,1.)) : mix(paper,dark,ink);
      float fade=(1.-smoothstep(.36,1.,r))*(.38+.62*smoothstep(.01,.14,r));
      gl_FragColor=vec4(mix(c,o,.78*fade*on),1.);
    }` }))
  return {
    hear() {}, get left() { return left },
    // Called before the rules' next step; `slow` is main.js's.
    step(dt, slow, comfort, ring) {
      left = comfort ? 0 : Math.max(0, left - dt); if (slow) slowed = slow; if (!blow) return; const b = blow; blow = null; if (left > 0) return; ring?.(b)
      if (comfort || !flash.ask(b.power)) return; all = .13 + .09 * b.power; left = all; slowed?.(.65, .05); u.seed.value = Math.random(); u.night.value = b.night; v.set(b.x, b.y, b.z).project(camera); const ok = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; u.at.value.set(ok ? v.x * .5 + .5 : .5, ok ? v.y * .5 + .5 : .5)
    },
    active: () => left > 0,
    render(from, to) { u.from.value = from.texture; u.px.value.set(1 / from.width, 1 / from.height); u.wide.value = from.width / from.height; const k = left / all; u.beat.value = 1 - k; u.on.value = Math.min(1, k * 3.5, (1 - k) * 7 + .15); renderer.setRenderTarget(to); page.render(renderer) }, quad: page
  }
}
