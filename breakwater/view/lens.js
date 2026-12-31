// The camera's glass: contact shade and the air of the place, several frames
// rebuilt into one sharper picture, then bloom, film and grading. Adapted from
// design/lens.js, without the parts that belong to that hall.
//
// The hands and the gun are drawn with their depth squeezed into the nearest
// tenth of the range (see `inHand`), so they never sink into a wall, and
// anything nearer than that here is treated as held: no contact shade, and it
// moves with the camera and not with the world.
import * as T from 'three'
import { preserveMotion, shutterFraction } from '../../afterglow/shutter.js'
import { developMotion, velocity } from './motion.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { FIRES, hall, reach } from '../place/glow.js'

const vertexShader = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }'
const view = `varying vec2 at; uniform sampler2D depth; uniform mat4 unproject; uniform vec2 size;
  vec3 seen(vec2 p){vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.);return q.xyz/q.w;}\n`
// Noise that never lines up between neighbours, moved on every frame so that the
// frames before it fill the gaps.
const dither = 'uniform float tick; float grit(vec2 p){ return fract(52.9829189*fract(dot(floor(p)+5.588238*tick,vec2(.06711056,.00583715)))); }\n'
// Red: how open each point is to its surroundings. Blue: whether something close
// by keeps the main light off it. Noisy here and blurred when used.
const gather = view + dither + `uniform float veil; uniform vec3 burst,keyDir; uniform mat4 project;
  // What is held in the hand shades nothing in the world.
  vec3 past(vec2 p){ return texture2D(depth,p).r<.1?vec3(0.,0.,-1e4):seen(p); }
  void main(){ vec2 px=1./size,here=(floor(at*size)+.5)*px; vec3 o=seen(here); float grain=grit(gl_FragCoord.xy),shaft=0.,shade=1.,touch=1.;
    if(burst.z>0.&&veil>0.){ vec2 way=(burst.xy-at)/12.; for(int i=0;i<12;i++) shaft+=step(.99985,texture2D(depth,clamp(at+way*(float(i)+grain),0.,1.)).r); vec2 off=(burst.xy-at)*vec2(size.x/size.y,1.); shaft=shaft/12.*exp(-dot(off,off)*3.)*burst.z; }
    if(-o.z<90.&&texture2D(depth,here).r>.1){ vec3 r=seen(here+vec2(px.x,0.))-o,l=o-seen(here-vec2(px.x,0.)),u=seen(here+vec2(0.,px.y))-o,d=o-seen(here-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      // Two rings: one the size of a hand for contact, one the size of a body.
      float turn=grain*6.2832,sum=0.;
      for(int i=0;i<12;i++){ bool wide=i>5; float world=wide?.75:.17,span=clamp(world/-o.z*size.y*1.6,3.,size.y*.16),k=(float(wide?i-6:i)+.3+.7*grain)/6.,a=turn+float(i)*2.39996; vec3 v=past(at+vec2(cos(a),sin(a))*k*span*px)-o; float m=length(v)+1e-5; sum+=max(0.,dot(n,v)/m-.10)*smoothstep(world*2.,world*.4,m); }
      shade=clamp(1.-sum*.24,0.,1.); shade*=shade;
      if(veil>0.&&-o.z<16.&&dot(n,keyDir)>.05){ vec3 p=o+n*(.004-.002*o.z); for(int i=0;i<7;i++){ vec3 q=p+keyDir*(.045*(float(i)+grain+.2)); vec4 c=project*vec4(q,1.); vec2 e=c.xy/c.w*.5+.5; float z=past(e).z-q.z; if(z>.012&&z<.22) touch=min(touch,.12*float(i)); } } }
    gl_FragColor=vec4(shade,shaft,touch,1.); }`
// The air, lit by the lamps in it and by the harbour lamp's long shaft: nine
// steps along each ray, noisy, blurred when used.
const mist = view + dither + reach + `uniform vec3 eye; uniform mat3 turn; uniform vec4 beamAt,beamWay; uniform float thick;
  void main(){ vec3 ray=turn*seen(at); float far=min(length(ray),46.); vec3 v=normalize(ray),sum=vec3(0.); float g=grit(gl_FragCoord.xy),near=min(far,24.),stepped=near/8.,t=stepped*g;
    if(hallOn>.5) for(int i=0;i<8;i++,t+=stepped){ vec3 p=eye+v*t; Air a=airAt(p); vec3 lit=a.mean*mix(.16,.05,clamp(a.open*1.4,0.,1.)); for(int f=0;f<${FIRES};f++) lit+=fireHue[f]*(min(fireFade(length(fireAt[f].xyz-p),fireAt[f].w),.28)*a.seen[f]*.20);
      vec3 w=p*.5+vec3(now*.35,-now*.03,now*.16); float drift=.6+.4*sin(w.x+1.7*sin(w.z*.9))*sin(w.z*1.3+w.y+sin(w.x*.7)); sum+=lit*(drift*stepped*smoothstep(1.2,7.,t)*thick); }
    if(beamAt.w>.01){ // Where the ray runs inside the lamp's cone.
      float s2=far/14.,u=s2*g; for(int i=0;i<14;i++,u+=s2){ vec3 p=eye+v*u,d=p-beamAt.xyz; float l=length(d),c=dot(d/l,beamWay.xyz); if(c<beamWay.w) continue; vec4 lid=roofAt(p.xz); if(p.y<lid.x) continue; float edge=smoothstep(beamWay.w,1.-(1.-beamWay.w)*.45,c); sum+=vec3(1.,.80,.50)*(beamAt.w*edge*s2*thick*(1.+.9*storm)*1.7/(6.+l*l*.13)); } }
    sum*=.030; gl_FragColor=vec4(sum/(1.+1.4*max(sum.r,max(sum.g,sum.b))),1.); }`
// The scene with its shade laid in, what stands on wet ground shown in it, and
// the air between: thicker low down and far off, brighter towards the sky's light.
const settle = view + dither + `uniform sampler2D colour,hints,airlight; uniform vec3 fog,glare,dir,eye; uniform mat3 turn; uniform mat4 project; uniform float haze,shelter;
  void main(){ vec4 c=texelFetch(colour,ivec2(gl_FragCoord.xy),0); vec3 o=seen(at),air_=vec3(0.); vec2 px=1./size; vec3 sum=vec3(0.); float total=0.;
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 p=at+vec2(x,y)*px*2.2; float z=seen(p).z,w=1./(1.+abs(z-o.z)*12./max(1.,-o.z*.2)); sum+=texture2D(hints,p).rgb*w; air_+=texture2D(airlight,at+vec2(x,y)*px*4.).rgb*w; total+=w; } sum/=total; air_/=total;
    vec3 col=min(c.rgb,vec3(24.)); float bright=dot(col,vec3(.3,.6,.1)),held=step(.1,texture2D(depth,at).r); vec3 up=vec3(0.,1.,0.)*turn; float wet=c.a<0.?0.:clamp(1.-c.a,0.,1.)*held;
    if(wet>.10&&-o.z<70.){ vec3 to=normalize(o),w=turn*o+eye; up=normalize(up+(vec3(sin(w.x*9.+sin(w.z*5.)),0.,sin(w.z*8.+sin(w.x*6.)))*turn)*.014); vec3 r=reflect(to,up); float face=max(dot(-to,up),0.),fres=.03+.97*pow(1.-face,4.5),t=.04,grain=grit(gl_FragCoord.xy); vec3 got=vec3(0.); float hit=0.;
      for(int i=0;i<20;i++){ float s=.05+t*.24; t+=s*(i==0?grain+.3:1.); vec3 q=o+r*t; if(q.z>-.05) break; vec4 k=project*vec4(q,1.); vec2 e=k.xy/k.w*.5+.5; if(e.x<0.||e.x>1.||e.y<0.||e.y>1.) break; float raw=texture2D(depth,e).r,d=seen(e).z-q.z; if(raw>.1&&d>0.&&d<s*1.5+.12){ vec2 rim=smoothstep(vec2(0.),vec2(.10),e)*smoothstep(vec2(1.),vec2(.90),e); got=min(texture2D(colour,e).rgb,vec3(6.)); hit=rim.x*rim.y; break; } }
      col=mix(col,got,hit*fres*smoothstep(.10,.62,wet)*.94); }
    col*=mix(sum.r*mix(.45,1.,sum.b),1.,smoothstep(.8,2.5,bright));
    vec3 ray=turn*o; float far=length(ray); if(far<390.){ vec3 v=ray/far; float k=.10,rise=v.y*far*k,lay=abs(rise)<.01?1.:(1.-exp(-rise))/rise,open_=max(0.,far-9.*shelter),thick=haze*open_*(exp(-max(eye.y+1.,0.)*k)*lay*.7+.3)*mix(1.,.5,shelter),s=max(dot(v,dir),0.); col=mix(fog*(1.+.5*s)+glare*pow(s,8.),col,exp(-thick)); }
    col+=air_*held; gl_FragColor=vec4(col*6./max(6.,max(col.r,max(col.g,col.b))),c.a); }`
// Each frame looks through a slightly different corner of every pixel. This lays
// it over the frames before, moved to where the camera and the bodies are now,
// and keeps only what the new frame could still agree with, so nothing trails.
const resolve = view + velocity + `uniform sampler2D now,past; uniform vec2 shake,wide; uniform mat4 toWorld,wasSeen,steady; uniform float keep,draw;
  vec3 squash(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.25,.5,-.25))); }
  vec3 open(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y*.5,y.x+y.z,t-y.y*.5),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
  void main(){ vec2 px=1./size,q=at*size,mid=floor(q)+.5; vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.); float total=0.,near=1.,best=0.,tag=1.; vec2 closest=mid*px; vec3 lo=vec3(9.),hi=vec3(-9.);
    // A separable Gaussian has six distinct factors for the nine neighbours.
    // Read colour, motion and depth from exactly the same clamped texel.
    vec2 d=mid-shake-q;
    vec3 wx=vec3(-1.,0.,1.)+d.x,wy=vec3(-1.,0.,1.)+d.y;
    wx=exp(-2.4*wx*wx); wy=exp(-2.4*wy*wy);
    total=dot(wx,vec3(1.))*dot(wy,vec3(1.));
    best=max(max(wx.x,wx.y),wx.z)*max(max(wy.x,wy.y),wy.z);
    for(int y=0;y<3;y++) for(int x=0;x<3;x++){
      vec2 s=mid+vec2(x,y)-1.;
      ivec2 cell=ivec2(clamp(s,vec2(.5),size-.5));
      vec4 current=texelFetch(now,cell,0);
      vec3 c=squash(current.rgb);
      sum+=c*(wx[x]*wy[y]); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c);
      float z=texelFetch(depth,cell,0).r;
      if(z<near){ near=z; closest=s*px; tag=current.a; }
    }
    vec3 fresh=clamp(sum/total,lo,hi); if(keep<=0.){ gl_FragColor=vec4(open(fresh),0.); return; }
    if(near<.1||tag>1.5){ vec3 old=squash(texture2D(past,at).rgb); m1/=9.; vec3 dev=sqrt(max(m2/9.-m1*m1,0.))*1.4+.002; old=clamp(old,m1-dev,m1+dev); gl_FragColor=vec4(open(mix(old,fresh,mix(.18,.68,draw))),0.); return; }
    // Camera motion comes from the actual view projection. The bone
    // texture already includes the camera, so use either source once.
    vec4 v=unproject*vec4(vec3(closest,near)*2.-1.,1.);
    vec4 b=wasSeen*toWorld*vec4(v.xyz/v.w,1.),a=steady*v;
    vec2 delta=tag<0.?unpackFlow(tag):(b.xy/max(.001,b.w)-a.xy/a.w)*.5;
    vec2 then=at+delta;
    float flow=tag<0.?tag:packFlow(delta);
    if(any(lessThan(then,vec2(0.)))||any(greaterThan(then,vec2(1.)))||b.w<=0.){ gl_FragColor=vec4(open(fresh),flow); return; }
    // A sharp cubic read, in five taps.
    vec2 t=then*wide-.5,g=fract(t),h=floor(t)+.5; vec2 w0=g*(-.5+g*(1.-.5*g)),w1=1.+g*g*(-2.5+1.5*g),w2=g*(.5+g*(2.-1.5*g)),w3=g*g*(-.5+.5*g),w12=w1+w2,p0=(h-1.)/wide,p3=(h+2.)/wide,p12=(h+w2/w12)/wide;
    float k0=w12.x*w0.y,k1=w0.x*w12.y,k2=w12.x*w12.y,k3=w3.x*w12.y,k4=w12.x*w3.y; vec3 old=squash(max((texture2D(past,vec2(p12.x,p0.y)).rgb*k0+texture2D(past,vec2(p0.x,p12.y)).rgb*k1+texture2D(past,p12).rgb*k2+texture2D(past,vec2(p3.x,p12.y)).rgb*k3+texture2D(past,vec2(p12.x,p3.y)).rgb*k4)/(k0+k1+k2+k3+k4),0.));
    m1/=9.; vec3 dev=sqrt(max(m2/9.-m1*m1,0.)),span=dev*mix(1.6,1.1,min(1.,length((then-at)*wide)*.12))+.002,off=(old-fresh)/span; float far=max(abs(off.x),max(abs(off.y),abs(off.z))); if(far>1.){ old=fresh+(old-fresh)/far;
      // An edge just uncovered has no past to smooth it: spread it a little instead.
      fresh=mix(fresh,m1,.55*smoothstep(1.5,5.,far)); }
    float blend=mix(.05,.13,best); blend=mix(blend,.6,smoothstep(2.,7.,far)); gl_FragColor=vec4(open(mix(old,fresh,blend)),flow); }`
// Bloom: halve the picture five times, then add the sizes back together.
const shrink = `varying vec2 at; uniform sampler2D from; uniform vec2 px; uniform float cut; void main(){ vec3 s=vec3(0.); float n=0.; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec3 c=texture2D(from,at+(vec2(x,y)-.5)*2.*px).rgb; float l=max(c.r,max(c.g,c.b)); if(cut>0.) c*=smoothstep(cut*.8,cut*2.,l); c=min(c,vec3(9.)); float w=1./(1.+(cut>0.?l:0.)*.5); s+=c*w; n+=w; } gl_FragColor=vec4(s/n,1.); }`
const spread = `varying vec2 at; uniform sampler2D from; uniform vec2 px; void main(){ vec3 s=texture2D(from,at).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.); s+=texture2D(from,at+d*px).rgb*2.+texture2D(from,at+vec2(d.x*(i%2==0?2.:0.),d.y*(i%2==0?0.:2.))*px).rgb; } gl_FragColor=vec4(s/16.*.92,1.); }`
// Develop the film: sharpen, add the glow, then a curve with a soft shoulder.
const develop = velocity + `varying vec2 at; uniform sampler2D from,glowing; uniform vec2 wide; uniform float glow,exposure,crisp; uniform vec3 air;
  vec3 curve(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c; }
  ${developMotion}
  void main(){ vec3 c=developPixel(at);
    c+=texture2D(glowing,at).rgb*glow; float l=dot(c,vec3(.3,.6,.1)); c+=air*.014*exp(-l*14.); c=curve(c*exposure/.6); c=clamp(c,0.,1.)*.975; c=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,vec3(lessThan(c,vec3(.0031308)))); gl_FragColor=vec4(c,1.); }`
const grade = { uniforms: { tDiffuse: { value: null }, clock: { value: 0 }, hurt: { value: 0 }, comfort: { value: false }, tinge: { value: new T.Vector3(1, 1, 1) }, pale: { value: 0 } }, vertexShader,
  fragmentShader: view + `uniform sampler2D tDiffuse; uniform float clock,hurt,pale; uniform bool comfort; uniform vec3 tinge;
    void main(){ vec2 c=at-.5; float r=dot(c,c); vec2 o=comfort?vec2(0.):c*r*(.0022+.02*hurt); vec3 p=vec3(texture2D(tDiffuse,at+o).r,texture2D(tDiffuse,at).g,texture2D(tDiffuse,at-o).b);
      float l=dot(p,vec3(.3,.59,.11)); // The colour of the place, and how much of it the dark has taken. Red is what is left.
      p=mix(vec3(l),p,1.06*(1.-pale*(1.-smoothstep(.12,.5,p.r-max(p.g,p.b)))))*tinge; p=mix(p*vec3(.92,.99,1.07),p*vec3(1.045,1.,.95),smoothstep(.05,.6,l)); p=mix(p,p*p*(3.-2.*p),.26); p*=1.-.7*r; p=mix(p,p*vec3(1.1,.30,.22)+vec3(.10,0.,0.),hurt*smoothstep(.06,.5,r));
      if(comfort){
        // Subdue bright surfaces uncovered by a close swing. A soft
        // shoulder preserves shadow detail and hue without frame history.
        p=clamp(p,0.,1.);
        float shoulder=max(0.,max(p.r,max(p.g,p.b))-.36);
        p*=1.-.52*shoulder*shoulder;
        // Up against a wall, a single plank can fill the screen when
        // an arm clears the lens. Roll off just the nearby highlights.
        // The reserved weapon depth and distant scenery keep their tone.
        float surface=texture2D(depth,at).r;
        if(surface>.1) {
          vec4 v=unproject*vec4(at*2.-1.,surface*2.-1.,1.);
          float close=1.-smoothstep(.24,.72,-v.z/v.w);
          float peak=max(p.r,max(p.g,p.b)),above=max(0.,peak-.28);
          p*=1.-close*above*above/((above+.27)*max(peak,.001));
        }
      }else{
        p+=(fract(sin(dot(gl_FragCoord.xy+fract(clock)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016*(1.-l*.6);
      }
      // At arm's length a wet wound or an impact print can fill the view.
      // After all effects, keep G+B >= .95 R in display space. Even an
      // equal split leaves headroom below 80% red after linearisation.
      p=clamp(p,0.,1.);
      float excess=max(0.,.95*p.r-p.g-p.b)/3.33;
      p+=excess*vec3(-1.4,1.,1.);
      gl_FragColor=vec4(p,1.); }` }
// Where in the pixel each frame looks: eight spots that cover it evenly.
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r }, spots = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5])
// Put on a material once: what it draws is held in the hand.
export function inHand(material) {
  const was = material.onBeforeCompile; material.onBeforeCompile = (shader, r) => { was?.(shader, r); shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z=gl_Position.z*.1-gl_Position.w*.9;') }
  material.customProgramCacheKey = () => 'held' + (material.userData.key ?? ''); return material
}
export function createLens(renderer, scene, camera) {
  const half = { type: T.HalfFloatType }, make = (o = {}) => new T.WebGLRenderTarget(1, 1, { ...half, depthBuffer: false, ...o }), target = make({ depthBuffer: true }), hints = make(), air = make(), settled = make(), history = [make(), make()], plain = { type: T.UnsignedByteType }, print = [make(plain), make(plain)], glows = Array.from({ length: 6 }, () => make())
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const eye = { depth: { value: target.depthTexture }, unproject: { value: new T.Matrix4() }, project: { value: new T.Matrix4() }, size: { value: new T.Vector2() }, veil: { value: 0 }, burst: { value: new T.Vector3() }, keyDir: { value: new T.Vector3(0, 1, 0) }, tick: { value: 0 }, colour: { value: target.texture }, hints: { value: hints.texture }, fog: { value: new T.Color(.05, .07, .08) }, glare: { value: new T.Color() }, dir: { value: new T.Vector3(0, 0, -1) }, haze: { value: .012 }, shelter: { value: 0 }, airlight: { value: air.texture }, beamAt: { value: new T.Vector4(0, 0, 0, 0) }, beamWay: { value: new T.Vector4(0, 0, 1, .9) }, thick: { value: 1 }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() } }
  const quad = (shader, own = eye) => new FullScreenQuad(new T.ShaderMaterial({ uniforms: own, vertexShader, fragmentShader: shader, depthTest: false, depthWrite: false })), first = quad(gather), hazy = quad(mist, { ...eye, ...hall }), second = quad(settle)
  const blend = quad(resolve, { ...eye, now: { value: settled.texture }, past: { value: null }, draw: { value: 0 }, shake: { value: new T.Vector2() }, wide: { value: new T.Vector2() }, toWorld: { value: new T.Matrix4() }, wasSeen: { value: new T.Matrix4() }, steady: { value: new T.Matrix4() }, keep: { value: 0 } })
  const down = quad(shrink, { from: { value: null }, px: { value: new T.Vector2() }, cut: { value: 0 } }), up = quad(spread, { from: { value: null }, px: { value: new T.Vector2() } }), film = quad(develop, { shutter: { value: 0 }, from: { value: null }, glowing: { value: glows[0].texture }, wide: blend.material.uniforms.wide, glow: { value: .5 }, exposure: { value: 1 }, crisp: { value: .5 }, air: { value: new T.Color() } }), last = quad(grade.fragmentShader, { ...T.UniformsUtils.clone(grade.uniforms), depth:eye.depth, unproject:eye.unproject })
  up.material.blending = T.CustomBlending; up.material.blendSrc = up.material.blendDst = T.OneFactor; up.material.transparent = true
  const paint = (pass, to) => { renderer.setRenderTarget(to); pass.render(renderer) }, straight = new T.Matrix4(), seenFrom = new T.Matrix4(), from = new T.Vector3(), facing = new T.Quaternion(); let turnOf = 0, tick = 0, held = 0
  let lastAim = 0, firstDraw = true
  let frame = { calls: 0, triangles: 0 }; renderer.info.autoReset = false
  const lens = {
    get frame() { return frame },
    motion: { previousView: { value: seenFrom }, renderSize: eye.size, jitterPixels: blend.material.uniforms.shake },
    get shutter() { return film.material.uniforms.shutter.value },
    reset() { held = 0 },
    // fog, glare (its colour towards `dir`) and haze (how thick, about .01) are the place's to set.
    air: eye,
    // Passes over the finished picture, each { active(), render(from, to, camera) }: the impact frame goes here.
    after: [],
    // Build shaders for the target they will be drawn to, off this thread where the browser can.
    compile() {
      scene.traverse(o => { if (Array.isArray(o.material)) o.material.forEach(preserveMotion); else if (o.material) preserveMotion(o.material) })
      renderer.setRenderTarget(target); try { return renderer.compileAsync(scene, camera) } finally { renderer.setRenderTarget(null) } },
    // The same for the glass's own passes, on a card without normals so that three builds each only once.
    glaze() {
      const card = new T.PlaneGeometry(2, 2).deleteAttribute('normal')
      const cards = new T.Scene()
      for (const q of [first,hazy,second,blend,down,up,film,last]) cards.add(new T.Mesh(card,q.material))
      for (const pass of lens.after) if (pass.quad) cards.add(new T.Mesh(card,pass.quad.material))
      renderer.setRenderTarget(print[0])
      try { return renderer.compileAsync(cards,camera) }
      finally { renderer.setRenderTarget(null) }
    },
    // The scene is drawn at one ratio and rebuilt from several frames at another.
    resize(w, h, ratio, inner = ratio) {
      const x = Math.max(1, Math.round(w * inner)), y = Math.max(1, Math.round(h * inner)), X = Math.max(1, Math.round(w * ratio)), Y = Math.max(1, Math.round(h * ratio))
      for (const t of [target, settled]) t.setSize(x, y)
      for (const t of [hints, air]) t.setSize(Math.ceil(x / 2), Math.ceil(y / 2))
      for (const t of [...history, ...print]) t.setSize(X, Y)
      // Bloom is diffuse. At high density start between the scene and
      // output resolutions. Sight and body detail bypass the bloom chain.
      const gw = Math.round((x + X) / 2), gh = Math.round((y + Y) / 2)
      glows.forEach((t, i) => t.setSize(Math.max(1, gw >> (i + 1)), Math.max(1, gh >> (i + 1))))
      eye.size.value.set(x, y); blend.material.uniforms.wide.value.set(X, Y); held = 0; lens.sharper = x / X
    },
    sharper: 1,
    // hurt 0 to 1. cast: the grade's tint, three numbers. pale: how much colour the dark takes.
    render({ glow = .5, hurt = 0, calm = false, dt = 0, blur = 0, aim = 0, grip = 0, keyDir = null, cast = null, pale = 0, clock = 0 } = {}) {
      tick++; const u = blend.material.uniforms, size = eye.size.value; if (dt > .055 || from.distanceToSquared(camera.position) > 4 || facing.angleTo(camera.quaternion) > .6) held = 0; from.copy(camera.position); facing.copy(camera.quaternion)
      const p = camera.projectionMatrix, e = p.elements; straight.multiplyMatrices(p, camera.matrixWorldInverse); u.steady.value.copy(p)
      const [jx, jy] = held ? spots[tick % 16] : [0, 0]; e[8] -= jx * 2 / size.x; e[9] -= jy * 2 / size.y; camera.projectionMatrixInverse.copy(p).invert(); u.shake.value.set(jx, jy)
      renderer.info.reset(); renderer.setRenderTarget(target); renderer.render(scene, camera); frame = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      eye.unproject.value.copy(camera.projectionMatrixInverse); eye.project.value.copy(p); eye.eye.value.copy(camera.position); eye.turn.value.setFromMatrix4(camera.matrixWorld); eye.tick.value = tick % 64; eye.veil.value = keyDir ? 1 : 0
      if (keyDir) eye.keyDir.value.copy(keyDir).transformDirection(camera.matrixWorldInverse); film.material.uniforms.air.value.copy(eye.fog.value)
      paint(first, hints); paint(hazy, air); paint(second, settled)
      u.draw.value = Math.min(1, Math.max(grip, Math.abs(aim-lastAim)*8)); lastAim = aim
      film.material.uniforms.shutter.value = held ? shutterFraction(dt, .42 * blur * (1 - .66 * aim)) : 0
      u.keep.value = held; u.past.value = history[turnOf].texture; u.wasSeen.value.copy(seenFrom); u.toWorld.value.copy(camera.matrixWorld); turnOf ^= 1; paint(blend, history[turnOf]); held = 1; seenFrom.copy(straight)
      const clear = renderer.autoClear; renderer.autoClear = false; let source = history[turnOf]; glows.forEach((t, i) => { const d = down.material.uniforms; d.from.value = source.texture; d.px.value.set(.5 / source.width, .5 / source.height); d.cut.value = i ? 0 : 1.1; paint(down, t); source = t }); for (let i = glows.length - 1; i > 0; i--) { up.material.uniforms.from.value = glows[i].texture; up.material.uniforms.px.value.set(.5 / glows[i].width, .5 / glows[i].height); paint(up, glows[i - 1]) } renderer.autoClear = clear
      const f = film.material.uniforms; f.from.value = history[turnOf].texture; f.glow.value = glow * (calm ? .10 : .28); f.exposure.value = renderer.toneMappingExposure; f.crisp.value = lens.sharper < .95 ? .85 : .35; paint(film, print[0]); let done = 0
      // Exercise the real target and vertex layout once behind the menu.
      // Only active effects supply the final image. This never requests
      // an impact, changes the clock or consumes the player's flash budget.
      for (const pass of lens.after) {
        if (pass.active()) pass.render(print[done],print[done^=1],camera)
        else if (firstDraw && pass.quad) pass.render(print[done],print[done^1],camera)
      }
      firstDraw=false
      const g = last.material.uniforms; g.tDiffuse.value = print[done].texture; if (cast) g.tinge.value.fromArray(cast); g.pale.value = pale; g.clock.value = clock; g.hurt.value = calm ? 0 : hurt; g.comfort.value = calm; paint(last, null)
      camera.updateProjectionMatrix()
    }
  }
  return lens
}
