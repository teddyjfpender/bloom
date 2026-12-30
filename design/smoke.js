// Smoke and dust with body. Blood rolls the puffs (`embers` in vigil.blood);
// here each is a ball of torn vapour, lit by the hall where it hangs and by
// whatever is burning beside it. It is drawn at half size after the scene, so
// it can read how far away the stone behind it is: it thins out against walls,
// floor and bodies where a flat card would be cut off in a line, and covers
// the picture for a quarter of the cost.
import * as T from 'three'
import { FIRES, hall, reach } from './glow.js'
import { FLARES, flareReach, flares } from './flares.js'
import { fast, grain } from './surface.js'
// The camera's glass (lens.js) fills these in before the smoke is drawn.
export const glass = { depth: { value: null }, page: { value: new T.Vector2(1, 1) }, reachOf: { value: new T.Vector2(.05, 320) }, hero: { value: 0 }, burning: { value: 1 }, calmer: { value: 1 }, sunIn: { value: new T.Vector3(0, 1, 0) }, sunHue: { value: new T.Color(0) } }
export function smokeMaterial(tick) {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, uniforms: { ...hall, ...flares, ...glass, ...grain, tick },
    vertexShader: `attribute vec4 spot,tone,going; ${reach}${flareReach} varying vec2 p; varying float away,big; flat varying float seed,age,heat,cover; flat varying vec3 body,up,near,nearTo; void main(){ p=position.xy; float kind=floor(going.w); seed=fract(going.w); if(kind!=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      age=going.x; heat=going.y; body=tone.rgb; cover=tone.a; big=spot.w*.72; vec4 q=viewMatrix*vec4(spot.xyz,1.); away=-q.z; vec3 at=spot.xyz;
      // The hall's light where it hangs, from all round and from above; then the lamps and what burns close by.
      vec3 all=vec3(.10,.10,.12); up=vec3(.05); near=vec3(0.); nearTo=vec3(0.,0.,.001);
      if(hallOn>.5){ Air a=airAt(at); all=a.mean; up=a.y; for(int i=0;i<${FIRES};i++){ vec3 to=fireAt[i].xyz-at; float d=length(to); if(d>fireAt[i].w) continue; vec3 c=fireHue[i]*(min(fireFade(d,fireAt[i].w),.35)*a.seen[i]); near+=c; nearTo+=(viewMatrix*vec4(to/max(d,.01),0.)).xyz*dot(c,vec3(.4)); } }
      for(int i=0;i<${FLARES};i++){ if(i>=flareCount) break; vec3 to=flareAt[i].xyz-at; float d2=dot(to,to); vec3 c=flareHue[i]*flareFade(d2+.5,flareAt[i].w)*.30; near+=c; nearTo+=(viewMatrix*vec4(to/sqrt(d2+.04),0.)).xyz*dot(c,vec3(.4)); }
      near=near/(1.+.55*max(near.r,max(near.g,near.b))); nearTo/=max(length(nearTo),1e-4); up=max(vec3(0.),up); all_=all; q.xy+=p*big*1.25; gl_Position=projectionMatrix*q; }`.replace('varying vec2 p;', 'varying vec2 p; flat varying vec3 all_;'),
    fragmentShader: fast + `varying vec2 p; flat varying vec3 all_; varying float away,big; flat varying float seed,age,heat,cover; flat varying vec3 body,up,near,nearTo; uniform sampler2D depth; uniform vec2 page,reachOf; uniform float hero,burning,calmer; uniform vec3 sunIn,sunHue; uniform float tick;
      void main(){ float r=length(p); if(r>1.) discard; float z=texture2D(depth,gl_FragCoord.xy/page).r,behind=reachOf.x*reachOf.y/(reachOf.y-z*(reachOf.y-reachOf.x)),round_=sqrt(1.-r*r),front=away-round_*big*.75;
        float soft=clamp((behind-front)/(big*1.15+.05),0.,1.)*smoothstep(1.,3.4,away)*(hero>0.?mix(.22,1.,smoothstep(hero-1.5,hero+.3,away)):1.); if(soft<=.003) discard;
        // Torn from the outside in as it ages, and never the same ball twice.
        float turn=seed*6.283+age*(seed-.5)*2.6,cs=cos(turn),sn=sin(turn); vec2 e=mat2(cs,sn,-sn,cs)*p; vec3 at=vec3(e*(1.15+.5*seed),seed*37.+age*.9); float n=n31(at*1.9)*.56+n31(at*4.3+3.)*.29+n31(at*9.7+tick*.05)*.15;
        float thick=round_*round_+(n-.52)*(1.5+.9*age)-.34*age; float a=smoothstep(.02,.70,thick)*cover*.68*calmer*soft; if(a<.004) discard;
        // Its own shape: a ball, dented by the noise.
        float lump=n31(at*4.3+vec3(.35,0.,3.))-n31(at*4.3+vec3(-.35,0.,3.)),lift=n31(at*4.3+vec3(0.,.35,3.))-n31(at*4.3+vec3(0.,-.35,3.)); vec2 lean=mat2(cs,-sn,sn,cs)*vec2(lump,lift); vec3 N=normalize(vec3(p*.95-lean*1.5,round_+.25));
        float over=.5+.5*N.y,hollow=mix(.45,1.,smoothstep(.1,.9,thick)); vec3 light=all_*(.55+.5*over)*hollow+up*over*.8+near*(pow(.5+.5*dot(N,nearTo),2.)*1.5+.18*(1.-a));
        light+=sunHue*max(0.,dot(N,sunIn))*.35; light/=1.+.30*max(light.r,max(light.g,light.b)); vec3 c=body*light*mix(.65,1.,calmer);
        // Fire inside, seen through the cracks in it, dying from the edge in.
        if(heat>0.){ float core=heat*(1.-age)*(1.-age),k=smoothstep(.80-.65*core,1.55-.45*core,thick*.8+n*.55); k*=k; c=c*(1.-.85*k)+mix(vec3(.50,.035,.005),vec3(1.,.30,.045),smoothstep(.1,.75,k*core))*k*core*(.5+2.6*core)*burning; }
        gl_FragColor=vec4(c*a,a); }` })
}
