// The camera's glass: contact shading and light shafts from depth, height fog,
// lit air and wet reflections; several frames rebuilt into one sharper picture;
// then bloom, film and grading. Everything before the film stays in linear light.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { FIRES, hall, reach } from './glow.js'
import { brush, inks } from './impact.js'
import { FLARES, flareReach, flares } from './flares.js'
import { glass } from './smoke.js'

const vertexShader = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }'
const view = `varying vec2 at; uniform sampler2D depth; uniform mat4 unproject; uniform vec2 size;
  vec3 seen(vec2 p){vec4 q=unproject*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.);return q.xyz/q.w;}\n`
// Noise that never lines up between neighbours, moved on every frame so that the
// frames before it fill the gaps.
const dither = 'uniform float tick; float grit(vec2 p){ return fract(52.9829189*fract(dot(floor(p)+5.588238*tick,vec2(.06711056,.00583715)))); }\n'
// Red: how open each point is to its surroundings. Green: how much sky lies
// between it and the sun. Blue: whether something close by keeps the key light
// off it, too small for the shadow map. All are noisy here and blurred when used.
const gather = view + dither + `uniform float veil; uniform vec3 burst,keyDir; uniform mat4 project;
  void main(){ vec2 px=1./size,here=(floor(at*size)+.5)*px; vec3 o=seen(here); float grain=grit(gl_FragCoord.xy),shaft=0.,shade=1.,touch=1.;
    if(burst.z>0.&&veil>0.){ vec2 way=(burst.xy-at)/12.; for(int i=0;i<12;i++) shaft+=step(.99985,texture2D(depth,clamp(at+way*(float(i)+grain),0.,1.)).r); vec2 off=(burst.xy-at)*vec2(size.x/size.y,1.); shaft=shaft/12.*exp(-dot(off,off)*3.)*burst.z; }
    if(-o.z<90.){ vec3 r=seen(here+vec2(px.x,0.))-o,l=o-seen(here-vec2(px.x,0.)),u=seen(here+vec2(0.,px.y))-o,d=o-seen(here-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      // Two rings: one the size of a hand for contact, one the size of a body.
      float turn=grain*6.2832,sum=0.;
      for(int i=0;i<12;i++){ bool wide=i>5; float world=wide?.75:.17,span=clamp(world/-o.z*size.y*1.6,3.,size.y*.16),k=(float(wide?i-6:i)+.3+.7*grain)/6.,a=turn+float(i)*2.39996; vec3 v=seen(at+vec2(cos(a),sin(a))*k*span*px)-o; float m=length(v)+1e-5; sum+=max(0.,dot(n,v)/m-.10)*smoothstep(world*2.,world*.4,m); }
      shade=clamp(1.-sum*.24,0.,1.); shade*=shade;
      if(veil>0.&&-o.z<16.&&dot(n,keyDir)>.05){ vec3 p=o+n*(.004-.002*o.z); for(int i=0;i<7;i++){ vec3 q=p+keyDir*(.045*(float(i)+grain+.2)); vec4 c=project*vec4(q,1.); vec2 e=c.xy/c.w*.5+.5; float z=seen(e).z-q.z; if(z>.012&&z<.22) touch=min(touch,.12*float(i)); } } }
    gl_FragColor=vec4(shade,shaft,touch,1.); }`
// Light caught by the air: a few steps along each line of sight through the
// light of the hall, thicker near the floor and drifting.
const mist = view + dither + reach + flareReach + `uniform float clock,veil; uniform vec3 eye; uniform mat3 turn;
  void main(){ vec3 ray=turn*seen(at); float far=min(length(ray),26.); vec3 v=normalize(ray),sum=vec3(0.); float stepped=far/9.,t=stepped*grit(gl_FragCoord.xy);
    if(veil>0.&&hallOn>.5) for(int i=0;i<9;i++,t+=stepped){ vec3 p=eye+v*t; if(p.y<0.) break; Air a=airAt(p); vec3 lit=a.mean*.8; for(int f=0;f<${FIRES};f++) lit+=fireHue[f]*(min(fireFade(length(fireAt[f].xyz-p),fireAt[f].w),.30)*a.seen[f]*.30);
      for(int f=0;f<${FLARES};f++){ if(f>=flareCount) break; vec3 to=flareAt[f].xyz-p; lit+=flareHue[f]*min(flareFade(dot(to,to),flareAt[f].w),.55)*.16; }
      vec3 w=p*.55+vec3(clock*.10,-clock*.03,clock*.06); float drift=.55+.45*sin(w.x+1.7*sin(w.z*.9))*sin(w.z*1.3+w.y+sin(w.x*.7)); sum+=lit*(exp(-p.y*.38)*drift*stepped*smoothstep(2.,9.,t)); }
    sum*=.26; gl_FragColor=vec4(sum*veil/(1.+2.*max(sum.r,max(sum.g,sum.b))*veil),1.); }`
const settle = view + dither + `uniform sampler2D colour,hints,airlight,smoke; uniform float smoky; uniform float veil,veilRange; uniform vec3 fog,sun,dir,eye; uniform mat3 turn; uniform mat4 project; uniform float clock;
  void main(){ vec4 c=texture2D(colour,at); vec3 o=seen(at),air_=vec3(0.); vec2 px=1./size; vec3 sum=vec3(0.); float total=0.;
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 p=at+vec2(x,y)*px*2.2; float z=seen(p).z,w=1./(1.+abs(z-o.z)*12./max(1.,-o.z*.2)); sum+=texture2D(hints,p).rgb*w; air_+=texture2D(airlight,at+vec2(x,y)*px*4.).rgb*w; total+=w; } sum/=total; air_/=total;
    vec3 col=min(c.rgb,vec3(24.)); float bright=dot(col,vec3(.3,.6,.1)); vec3 beam=sun*sum.g*sum.g*.16;
    if(-o.z<veilRange){
      // Wet stone shows what stands on it. Its surface writes how wet it is into alpha.
      float wet=clamp(1.-c.a,0.,1.); if(wet>.12&&veil>0.&&-o.z<40.){ vec3 up=vec3(0.,1.,0.)*turn,to=normalize(o); vec3 w=turn*o+eye; up=normalize(up+vec3(sin(w.x*9.+sin(w.z*5.)),0.,sin(w.z*8.+sin(w.x*6.)))*.012); vec3 r=reflect(to,up); float fres=.05+.95*pow(1.-max(dot(-to,up),0.),4.),t=.05,grain=grit(gl_FragCoord.xy); vec3 got=vec3(0.); float hit=0.;
        for(int i=0;i<18;i++){ float s=.05+t*.22; t+=s*(i==0?grain+.3:1.); vec3 q=o+r*t; if(q.z>-.05) break; vec4 k=project*vec4(q,1.); vec2 e=k.xy/k.w*.5+.5; if(e.x<0.||e.x>1.||e.y<0.||e.y>1.) break; float d=seen(e).z-q.z; if(d>0.&&d<s*1.4+.12){ vec2 rim=smoothstep(vec2(0.),vec2(.08),e)*smoothstep(vec2(1.),vec2(.92),e); got=min(texture2D(colour,e).rgb,vec3(5.)); hit=rim.x*rim.y; break; } }
        col=mix(col,got,hit*fres*smoothstep(.12,.6,wet)*.85); }
      col*=mix(sum.r*mix(.45,1.,sum.b),1.,smoothstep(.8,2.5,bright));
      if(veil>0.){ vec3 ray=turn*o; float far=length(ray); vec3 v=ray/far; float k=.17,rise=v.y*far*k,lay=abs(rise)<.01?1.:(1.-exp(-rise))/rise; float thick=veil*far*(exp(-max(eye.y,0.)*k)*lay*.95+.22)*(1.+.42*smoothstep(11.,24.,far)),s=max(dot(v,dir),0.); vec3 air=fog*(.75+.35*max(v.y,0.))+sun*(.012+.10*pow(s,14.)); col=mix(air,col,exp(-thick)); } } else beam*=.3;
    // No point may hand bloom more light than molten steel has, or one glint floods the picture.
    if(smoky>.5){ vec4 k=texture2D(smoke,at); col=col*(1.-k.a)+k.rgb; }
    col+=beam+air_; gl_FragColor=vec4(col*5./max(5.,max(col.r,max(col.g,col.b))),1.); }`
// Each frame looks through a slightly different corner of every pixel. This lays
// it over the frames before, moved to where the camera and the bodies are now,
// and keeps only what the new frame could still agree with, so nothing trails.
const resolve = view + `uniform sampler2D now,past,drift; uniform vec2 shake,wide; uniform mat4 toWorld,wasSeen; uniform vec4 field; uniform float keep;
  vec3 squash(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.25,.5,-.25))); }
  vec3 open(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y*.5,y.x+y.z,t-y.y*.5),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
  void main(){ vec2 px=1./size,q=at*size,mid=floor(q)+.5; vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.); float total=0.,near=1.,best=0.; vec2 closest=mid*px; vec3 lo=vec3(9.),hi=vec3(-9.);
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 s=mid+vec2(x,y),p=s*px; vec3 c=squash(texture2D(now,p).rgb); vec2 d=s-shake-q; float w=exp(-2.4*dot(d,d)); sum+=c*w; total+=w; best=max(best,w); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c); float z=texture2D(depth,p).r; if(z<near){ near=z; closest=p; } }
    vec3 fresh=clamp(sum/total,lo,hi); if(keep<=0.){ gl_FragColor=vec4(open(fresh),1.); return; }
    vec4 v=unproject*vec4(vec3(closest,near)*2.-1.,1.),w=toWorld*vec4(v.xyz/v.w,1.); vec2 moved=vec2(0.),f=(w.xz-field.xy)/field.z+.5; if(w.y>.05&&w.y<4.&&all(lessThan(abs(f-.5),vec2(.5)))) moved=texture2D(drift,f).rg; vec4 b=wasSeen*vec4(w.x-moved.x,w.y,w.z-moved.y,1.),a=project_*vec4(v.xyz/v.w,1.); vec2 then=at+(b.xy/b.w-a.xy/a.w)*.5;
    if(any(lessThan(then,vec2(0.)))||any(greaterThan(then,vec2(1.)))||b.w<=0.){ gl_FragColor=vec4(open(fresh),1.); return; }
    // A sharp cubic read, in five taps.
    vec2 t=then*wide-.5,g=fract(t),h=floor(t)+.5; vec2 w0=g*(-.5+g*(1.-.5*g)),w1=1.+g*g*(-2.5+1.5*g),w2=g*(.5+g*(2.-1.5*g)),w3=g*g*(-.5+.5*g),w12=w1+w2,p0=(h-1.)/wide,p3=(h+2.)/wide,p12=(h+w2/w12)/wide;
    float k0=w12.x*w0.y,k1=w0.x*w12.y,k2=w12.x*w12.y,k3=w3.x*w12.y,k4=w12.x*w3.y; vec3 old=squash(max((texture2D(past,vec2(p12.x,p0.y)).rgb*k0+texture2D(past,vec2(p0.x,p12.y)).rgb*k1+texture2D(past,p12).rgb*k2+texture2D(past,vec2(p3.x,p12.y)).rgb*k3+texture2D(past,vec2(p12.x,p3.y)).rgb*k4)/(k0+k1+k2+k3+k4),0.));
    m1/=9.; vec3 dev=sqrt(max(m2/9.-m1*m1,0.)),span=dev*mix(1.6,1.1,min(1.,length((then-at)*wide)*.12))+.002,off=(old-fresh)/span; float far=max(abs(off.x),max(abs(off.y),abs(off.z))); if(far>1.){ old=fresh+(old-fresh)/far;
      // An edge just uncovered has no past to smooth it: spread it a little instead.
      fresh=mix(fresh,m1,.55*smoothstep(1.5,5.,far)); }
    float blend=mix(.05,.13,best); blend=mix(blend,.6,smoothstep(2.,7.,far)); gl_FragColor=vec4(open(mix(old,fresh,blend)),1.); }`.replace('project_*', 'steady*').replace('uniform float keep;', 'uniform float keep; uniform mat4 steady;')
// Bloom: halve the picture five times, then add the sizes back together.
const shrink = `varying vec2 at; uniform sampler2D from; uniform vec2 px; uniform float cut; void main(){ vec3 s=vec3(0.); float n=0.; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec3 c=texture2D(from,at+(vec2(x,y)-.5)*2.*px).rgb; float l=max(c.r,max(c.g,c.b)); if(cut>0.) c*=smoothstep(cut*.8,cut*2.,l); c=min(c,vec3(9.)); float w=1./(1.+(cut>0.?l:0.)*.5); s+=c*w; n+=w; } gl_FragColor=vec4(s/n,1.); }`
const spread = `varying vec2 at; uniform sampler2D from; uniform vec2 px; void main(){ vec3 s=texture2D(from,at).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.); s+=texture2D(from,at+d*px).rgb*2.+texture2D(from,at+vec2(d.x*(i%2==0?2.:0.),d.y*(i%2==0?0.:2.))*px).rgb; } gl_FragColor=vec4(s/16.*.92,1.); }`
// Develop the film: sharpen, add the glow, then a curve with a soft shoulder that
// bends hot colours toward white late and never quite reaches it. Shadows take
// the colour of the air of the place.
const develop = `varying vec2 at; uniform sampler2D from,glowing; uniform vec2 wide; uniform float glow,exposure,crisp; uniform vec3 air;
  vec3 curve(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c; }
  void main(){ vec2 px=1./wide; vec3 c=texture2D(from,at).rgb,n=texture2D(from,at+vec2(0.,px.y)).rgb,s=texture2D(from,at-vec2(0.,px.y)).rgb,e=texture2D(from,at+vec2(px.x,0.)).rgb,w=texture2D(from,at-vec2(px.x,0.)).rgb;
    vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))); float edge=max(hi.g-lo.g,hi.r-lo.r)/(max(hi.g,hi.r)+.04); c=clamp(c+(c-(n+s+e+w)*.25)*crisp*(1.-.75*smoothstep(.35,.85,edge))/(1.+hi),lo*.8,hi*1.15);
    c+=texture2D(glowing,at).rgb*glow; float l=dot(c,vec3(.3,.6,.1)); c+=air*.014*exp(-l*14.); c=curve(c*exposure/.6); c=clamp(c,0.,1.)*.975; c=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,vec3(lessThan(c,vec3(.0031308)))); gl_FragColor=vec4(c,1.); }`
const grade = { uniforms: { tDiffuse: { value: null }, clock: { value: 0 }, hurt: { value: 0 }, tinge: { value: new T.Vector3(1, 1, 1) }, pale: { value: 0 } }, vertexShader,
  fragmentShader: `varying vec2 at; uniform sampler2D tDiffuse; uniform float clock,hurt,pale; uniform vec3 tinge;
    void main(){ vec2 c=at-.5; float r=dot(c,c); vec2 o=c*r*(.0022+.02*hurt); vec3 p=vec3(texture2D(tDiffuse,at+o).r,texture2D(tDiffuse,at).g,texture2D(tDiffuse,at-o).b);
      float l=dot(p,vec3(.3,.59,.11)); // The colour of the place, and how much of it the dark has taken. Red is what is left.
      p=mix(vec3(l),p,1.06*(1.-pale*(1.-smoothstep(.12,.5,p.r-max(p.g,p.b)))))*tinge; p=mix(p*vec3(.92,.99,1.07),p*vec3(1.045,1.,.95),smoothstep(.05,.6,l)); p=mix(p,p*p*(3.-2.*p),.26); p*=1.-.7*r; p=mix(p,p*vec3(1.1,.30,.22)+vec3(.10,0.,0.),hurt*smoothstep(.06,.5,r));
      p+=(fract(sin(dot(gl_FragCoord.xy+fract(clock)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016*(1.-l*.6); gl_FragColor=vec4(p,1.); }` }

// An impact frame. As it gathers, lines run in to the blow. Then the scene is
// crushed to page, ink and one hot colour from its brightness and the edges in
// its depth, with strokes of ink around the hit and a mark of its own for each kind
// of blow. Fighters are cut out as solid shapes: `folk` says where they stand, the
// suit first, so the walls never pass for one of them. As it lets go, the last
// strokes fly off the picture's edges and a ring of bent light runs outward.
const looks = { cut: 0, slam: 1, parry: 2, execute: 3, boss: 4, sweep: 5, burst: 6, ring: 7, thrust: 8 }, FOLK = 7
const press = view + `uniform sampler2D tDiffuse,rays,relic; uniform vec3 self; uniform float blaze,tall; uniform mat3 turn; uniform vec3 eye,hit,page,ink,hot; uniform vec4 ring,folk[${FOLK}]; uniform vec2 centre,way; uniform float amount,lines,zoom,night,slash,seed,boil,ground,out_,shear,sink,metre,look,crowd,reach_;
${brush}  // Every stroke is a wedge between two radii, ragged down its sides and split
  // into bristles where the brush runs dry.
  float strokes(vec2 d){ float r=length(d)-out_,turnTo=atan(d.y,d.x)-atan(way.y,way.x)*(1.-ground),s=fract(turnTo/6.2831853+1.)*128.,home=floor(s),sum=0.;
    for(float j=-3.;j<4.;j++){ float i=mod(home+j,128.); vec4 k=texelFetch(rays,ivec2(int(i),0),0); float t=(r-k.x)/k.y; if(k.y<=0.||t<0.||t>1.) continue;
      float line=step(2.,k.y),half_=k.z*mix(smoothstep(0.,.16,t)*(1.-.75*t*t),min(1.,(r-k.x)*2.6),line); half_*=1.+k.w*(n2(vec2(r*(22.+18.*line),i*7.3+boil))-.5)*1.5;
      float off=abs(s-(home+j+.5)),edge=fwidth(r)*20.4/max(length(d),.02)+.02,body=smoothstep(half_+edge,half_-edge,off);
      float dry=smoothstep(.45,1.,line>.5?1.-min(1.,(r-k.x)*3.):t),hair=n2(vec2(s*9.,r*5.+i)); body*=smoothstep(dry-.22,dry+.02,hair+.02); sum=max(sum,body); }
    return sum; }
  // x: how much of a fighter is here. y: whether it is the suit.
  vec2 whose(vec3 w){ float best=1.,rim=1.,you=0.; for(int i=0;i<${FOLK};i++){ if(float(i)>=crowd) break; vec4 f=folk[i]; float k=length(w.xz-f.xy)/(i==0&&w.y<.8?1.25:f.z); float claim=i==0?k*.7:k; if(w.y<f.w&&k<1.&&claim<best){ best=claim; rim=k; you=i==0?1.:0.; } } return vec2(smoothstep(1.,.93,rim)*smoothstep(.05,.13,w.y),you); }
  // Fire: yellow at its heart, orange, then a burnt red at its edges.
  vec3 fire(float heat){ return mix(mix(vec3(.50,.13,.025),vec3(.93,.36,.045),smoothstep(.12,.48,heat)),mix(vec3(1.,.66,.12),vec3(1.,.93,.55),smoothstep(.72,1.05,heat)),smoothstep(.40,.74,heat)); }
  // Torn scraps carried out from the blow. x: how much is here, y: which one.
  vec2 scraps(vec2 d,float many,float s){ float r=length(d),a=atan(d.y,d.x); vec2 g=vec2(a*many*.55,log(r+.02)*many*.42)+s,c=floor(g),f=fract(g)-.5; float k=h2(c+s),b=h2(c*1.7+s+4.); f-=(vec2(h2(c+9.),h2(c+17.))-.5)*.5; float t=k*6.28; f=mat2(cos(t),-sin(t),sin(t),cos(t))*f; f.x*=1.+2.4*b; f+=(n2(f*9.+c)-.5)*.22; return vec2(smoothstep(.16*b+.05,.16*b,length(f))*step(.52,k),b); }
  void main(){ vec2 asp=vec2(size.x/size.y,1.),p=centre+(at-centre)/zoom,d=(p-centre)*asp;
    // A cut picture slides apart along the blade's path.
    vec2 q=vec2(dot(d,way),dot(d,vec2(-way.y,way.x))); float bow=q.y+q.x*q.x*.10; if(shear>0.) p-=way/asp*sign(bow)*shear*.013;
    vec2 e=vec2(d.x,d.y/ring.w); float r=length(d),R=length(e);
    float band=ring.y>0.?(R-ring.x)/(.030+.10*ring.x):9.,push=band*exp(-band*band)*ring.y*smoothstep(0.,.05,R); vec2 bend=normalize(d+1e-5)/asp*push*.050;
    vec3 c=vec3(texture2D(tDiffuse,p-bend*1.18).r,texture2D(tDiffuse,p-bend).g,texture2D(tDiffuse,p-bend*.82).b); float crest=exp(-band*band*7.)*ring.y; c+=c*crest*.55+hot*crest*.05;
    float mark=strokes(vec2(d.x,d.y/mix(1.,ring.w,ground)));
    if(amount>0.){
      float grain=n2(gl_FragCoord.xy*.55),wash=n2(at*asp*vec2(7.,9.)+seed); vec2 px=1.5/size; vec3 o=seen(p),world=turn*o+eye;
      // One over depth is flat across any flat surface, so only real edges bend it.
      float z=1./-o.z,l=1./-seen(p-vec2(px.x,0.)).z,g=1./-seen(p+vec2(px.x,0.)).z,u=1./-seen(p+vec2(0.,px.y)).z,b=1./-seen(p-vec2(0.,px.y)).z,bent=(abs(l+g-2.*z)+abs(u+b-2.*z))/z,line=smoothstep(.010,.035,bent)*step(reach_,-o.z); // Stone thinned out close to the lens has no edges worth drawing.
      vec2 who=whose(world); float figure=who.x*step(-o.z,60.),mine=who.y,halo=0.; vec2 wide=vec2(.0052)/asp;
      for(int i=0;i<6;i++){ float a=float(i)*1.0472; halo=max(halo,whose(turn*seen(p+vec2(cos(a),sin(a))*wide)+eye).x); } halo*=1.-figure;
      float lum=dot(c,vec3(.3,.59,.11)),warm=smoothstep(.38,.46,c.r-c.b+(grain-.5)*.1)*smoothstep(.74,.84,c.r); lum+=(grain-.5)*.10;
      // Metres from the blow: on the glass, and along the floor.
      float m=r/metre,far=length(world.xz-hit.xz),floor_=smoothstep(.10,.03,abs(world.y))*(1.-figure),ragged=(n2(d/max(r,1e-4)*7.+seed)-.5)*.5+(n2(d/max(r,1e-4)*24.+boil)-.5)*.22;
      // Behind the fighters: the page, with the architecture brushed in.
      float near=smoothstep(1.15,.12,r),shade=smoothstep(.02,-.02,lum-mix(.20,.10,near)-(wash-.5)*.10); float back=mix(1.-shade*.72,0.,night); back=mix(back,1.-back,line*.8*(1.-night)+line*.42*night);
      if(night<.5) back*=mix(.52,1.,smoothstep(1.25,.25,r+(wash-.5)*.3));
      // A pale sun behind whoever the blow lands on, so that both of them stand clear of the dark.
      float sun=look==3.?1.25:look==6.?2.5:look==2.?.42:0.; if(sun>0.) back=max(back,smoothstep(.05,-.05,m-sun*(1.+ragged*.55)));
      back=mix(back,night,mark);
      // Along the floor: the edge of a blast, a slam's broken circle, a ring drawn on the stone.
      if(look==6.||look==7.||look==1.){ vec2 fromHit=world.xz-hit.xz; float a=atan(fromHit.y,fromHit.x),rough=(n2(fromHit/max(far,1e-3)*6.+seed)-.5)+(n2(fromHit/max(far,1e-3)*22.+boil)-.5)*.4,edge=look==7.?3.1:look==6.?4.6:2.7,w=look==7.?.16:.30,rim=smoothstep(w+.06,w-.04,abs(far-edge-rough*(look==7.?.22:.7)));
        float spoke=smoothstep(.62,.72,n2(vec2(a*(look==7.?13.:9.),far*.7+seed)))*smoothstep(edge,edge*.35,far)*smoothstep(.4,1.,far); back=mix(back,look==1.?0.:1.,max(rim,spoke*(look==1.?.9:.75))*floor_);
        if(look==7.) back=mix(back,1.,smoothstep(.10,.02,abs(far-edge*.62))*floor_); }
      // A thrust drags the whole picture along with it, and leaves a clear lane.
      if(look==8.){ float lane=smoothstep(.10,.42,abs(q.y)),streak=n2(vec2(q.x*1.3+seed,q.y*58.))*.6+n2(vec2(q.x*2.1,q.y*21.+seed))*.4; back=mix(back,0.,smoothstep(.60-.20*lane,.52-.20*lane,1.-streak)*lane); }
      // Fighters: solid ink on a rim of page. The suit keeps the lines of its plates
      // and a few hard lights. Whoever it is fighting is one flat shape, and what is
      // bright on them burns. Against a furnace blast nobody has a lit side.
      float lit=smoothstep(-.02,.03,lum-mix(.60,.45,near)),body=mix(line*.22,max(lit*mix(.85,1.,night)*step(look,5.5),line*.62),mine); warm=max(warm*step(look,5.5),(1.-mine)*lit*step(look,5.5));
      float v=mix(back,mix(1.,max(back,.86*night+back*.2),night),halo*.95); v=mix(v,body,figure);
      if(look==2.){ vec2 k=mat2(.94,-.342,.342,.94)*d; float s=.0055/(abs(k.x*k.y)*9.+.0042)*smoothstep(.75,.0,r); v=max(v,smoothstep(.42,.60,s+smoothstep(.055,.015,r))); }
      // The path of the blade once round, over whoever stands in front of it.
      if(look==5.){ vec2 k=vec2(d.x,(d.y+.10*metre)/.36)/metre; float a=atan(k.y,k.x*sign(way.x+1e-4)),along=fract(a/6.2831853+.30),w=.62*smoothstep(0.,.55,along)*smoothstep(1.,.93,along),off=length(k)-3.0+(n2(k/max(length(k),1e-3)*4.+seed)-.5)*.16,hair=n2(vec2(length(k)*17.,a*2.+seed)),over=max(step(k.y,0.),1.-figure);
        float brush_=smoothstep(w+.02,w-.05,abs(off))*step(.02,w)*smoothstep(.24,.36,hair+along*.75),core=smoothstep(w*.20+.02,w*.20-.02,abs(off-w*.42))*step(.08,w); v=mix(v,0.,brush_*over); v=mix(v,1.,core*over); }
      if(look==8.){ float t=(q.x+.34)/1.5,w=.034*smoothstep(0.,.25,t)*(1.-t),on=step(0.,t)*step(t,1.)*(1.-figure*mine),x=abs(q.y)+(n2(vec2(q.x*24.,boil))-.5)*.008; v=mix(v,0.,smoothstep(w*2.1+.004,w*2.1-.004,x)*on); v=mix(v,1.,smoothstep(w+.003,w-.003,x)*on); }
      if(slash>0.){ float t=abs(q.x)/(.86*slash),w=.013*slash*(1.-t*t)*(1.+.5*(n2(vec2(q.x*26.,boil))-.5)),cut=t<1.?smoothstep(w+.002,w-.002,abs(bow)):0.,lip=t<1.?smoothstep(w*2.6+.004,w*2.6-.004,abs(bow+w*.5))*step(.35,n2(vec2(q.x*13.,bow*190.+boil))):0.; float past=1.-figure*mine; v=mix(v,0.,lip*past); v=mix(v,1.,cut*past); }
      vec3 tone=mix(ink,page*(.93+.10*grain),clamp(v,0.,1.)); tone=mix(tone,hot,warm*figure*(1.-mark*.5));
      if(blaze>0.){
        // The bones inside whoever is struck, wherever the suit does not stand in front.
        vec4 rel=texture2D(relic,p); float there=rel.a*step(.02,rel.z)/max(rel.a,.001); float ahead=rel.a>.01?rel.z/rel.a:0.; float bone=smoothstep(.25,.75,rel.a)*(mine>.5&&figure>.5?step(z,ahead):step(-o.z-1.3,1./max(ahead,1e-4))),hollow=rel.a>.01?rel.g/rel.a:0.,glow=rel.a>.01?rel.r/rel.a:0.;
        float foe=figure*(1.-mine),you=figure*mine,hush=(n2(at*asp*46.+seed)-.5);
        // Power pours off the suit: tongues torn upward and away from it.
        vec2 off=(p-self.xy)*asp; float ring_=atan(off.x,off.y),lean=ring_+length(off)/tall*.55*sin(ring_*3.+seed),wild=1.-abs(n2(vec2(lean*4.6,boil*.7+seed))*2.-1.),aura=0.; wild=wild*wild*.70+n2(vec2(lean*17.,boil+3.))*.30; vec2 back_=normalize(-off+vec2(0.,-.55)*tall+1e-5);
        for(int i=1;i<=14;i++){ float t=(float(i)-.5+(h2(gl_FragCoord.xy)-.5)*.45)/14.; vec2 w2=whose(turn*seen(p+(back_*t*.40+vec2(sin(ring_*11.+boil)*.02*t,0.))*tall/asp)+eye); aura=max(aura,w2.x*w2.y*(1.-t)); } aura*=1.-figure; float tongue=smoothstep(.40,.45,aura+(wild-.42)*.80)*smoothstep(.02,.07,aura),heart=smoothstep(.70,.76,aura+(wild-.42)*.62)*smoothstep(.02,.07,aura);
        if(blaze>1.5){
          float swirl=n2(d*2.6/max(.35,r+.25)+seed),heat=.86-.50*smoothstep(0.,1.15,r)+(swirl-.5)*.62+(n2(d*8.+seed+swirl*3.)-.5)*.34+(n2(d*23.+seed)-.5)*.16; vec3 f=fire(heat);
          // Stone stands dark in it; strokes of the blow stay white-hot.
          f=mix(f,f*vec3(.60,.36,.26),clamp(shade*.55+line*.55,0.,.85)*(1.-figure)); f=mix(f,vec3(1.,.95,.70),mark*.75*(1.-figure));
          vec2 s1=scraps(d,15.,seed),s2=scraps(d,27.,seed+31.),s3=scraps(d,44.,seed+77.); f=mix(f,vec3(.25,.05,.02),s1.x*.80); f=mix(f,vec3(.33,.08,.02),s2.x*step(.45,s2.y)*.85); f=mix(f,vec3(1.,.97,.78),s3.x*step(.5,s3.y));
          // Flesh is a shadow being eaten; what is left is bone.
          float flesh=foe*smoothstep(.36,.52,n2(at*asp*17.+seed)*.6+n2(at*asp*41.+seed)*.4+.10); vec3 burnt=mix(f,vec3(.46,.12,.03)*(.8+.6*heat),flesh*.62); f=mix(burnt,vec3(1.,.90,.46),halo*.55*(1.-mine));
          vec3 rib=mix(vec3(.105,.024,.012),vec3(.62,.21,.05),smoothstep(.16,.62,glow+hush*.25)); rib=mix(rib,vec3(1.,.90,.60),smoothstep(.70,.84,glow+hush*.5)); rib=mix(rib,f*1.02,hollow); f=mix(f,rib,bone);
          tone=mix(f,tone,you);
          tone=mix(tone,vec3(.045,.010,.020),tongue*(1.-bone*.6)); tone=mix(tone,vec3(1.,.98,.90),heart);
        } else {
          vec3 rib=mix(ink,page,smoothstep(.10,.30,glow+hush*.12)); rib=mix(rib,ink,hollow); tone=mix(tone,ink,foe*.92); tone=mix(tone,rib,bone); tone=mix(tone,hot,tongue*(1.-bone*.6)); tone=mix(tone,page*1.12,heart);
        }
        // The suit in three flat tones, the way a hero is inked: black, one colour, a hard white edge.
        float cel=lum*(look==6.?.84:1.)+line*.35; vec3 hero=mix(ink*.7,mix(hot,vec3(1.,.55,.14),step(1.5,blaze)),smoothstep(.36,.39,cel+hush*.04)); hero=mix(hero,vec3(1.,.96,.84),smoothstep(.70,.74,cel)); float edge_=0.; for(int i=0;i<6;i++){ float a=float(i)*1.0472; vec2 w3=whose(turn*seen(p+vec2(cos(a),sin(a))*.0042/asp)+eye); edge_=max(edge_,1.-w3.x*w3.y); } hero=mix(hero,vec3(1.,.98,.90),edge_); tone=mix(tone,hero,you*(1.-bone));
      }
      c=mix(c,tone,amount);
    } else { c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*.82,sink*.8*smoothstep(.10,.75,r)); c=mix(c,ink,mark*lines); }
    gl_FragColor=vec4(c,1.); }`

// Where in the pixel each frame looks: eight spots that cover it evenly.
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r }, spots = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5])
export function createLens(renderer, scene, camera) {
  const half = { type: T.HalfFloatType }, make = (o = {}) => new T.WebGLRenderTarget(1, 1, { ...half, depthBuffer: false, ...o }), target = make({ depthBuffer: true }), hints = make(), air = make(), fumes = make(), settled = make(), history = [make(), make()], plain = { type: T.UnsignedByteType }, print = [make(plain), make(plain)], glows = Array.from({ length: 6 }, () => make())
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  // A plan of the floor that says how far each body moved since the last frame.
  const plots = 96, span = 40, chart = new Float32Array(plots * plots * 2), driftMap = new T.DataTexture(chart, plots, plots, T.RGFormat, T.FloatType), was = new Map(); let drawn = []; driftMap.needsUpdate = true
  const eye = { depth: { value: target.depthTexture }, unproject: { value: new T.Matrix4() }, project: { value: new T.Matrix4() }, size: { value: new T.Vector2() }, veil: { value: 0 }, veilRange: { value: 140 }, burst: { value: new T.Vector3() }, keyDir: { value: new T.Vector3() }, tick: { value: 0 }, clock: { value: 0 }, colour: { value: target.texture }, hints: { value: hints.texture }, airlight: { value: air.texture }, smoke: { value: fumes.texture }, smoky: { value: 0 }, fog: { value: new T.Color() }, sun: { value: new T.Color() }, dir: { value: new T.Vector3() }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() } }
  const quad = (shader, own = eye) => new FullScreenQuad(new T.ShaderMaterial({ uniforms: own, vertexShader, fragmentShader: shader, depthTest: false, depthWrite: false })), first = quad(gather), hazy = quad(mist, { ...eye, ...hall, ...flares }), second = quad(settle)
  const blend = quad(resolve, { ...eye, now: { value: settled.texture }, past: { value: null }, drift: { value: driftMap }, shake: { value: new T.Vector2() }, wide: { value: new T.Vector2() }, toWorld: { value: new T.Matrix4() }, wasSeen: { value: new T.Matrix4() }, steady: { value: new T.Matrix4() }, field: { value: new T.Vector4(0, 0, span, 0) }, keep: { value: 0 } })
  const down = quad(shrink, { from: { value: null }, px: { value: new T.Vector2() }, cut: { value: 0 } }), up = quad(spread, { from: { value: null }, px: { value: new T.Vector2() } }), film = quad(develop, { from: { value: null }, glowing: { value: glows[0].texture }, wide: blend.material.uniforms.wide, glow: { value: .5 }, exposure: { value: 1 }, crisp: { value: .5 }, air: { value: new T.Color() } }), last = quad(grade.fragmentShader, T.UniformsUtils.clone(grade.uniforms)), spot = new T.Vector3()
  up.material.blending = T.CustomBlending; up.material.blendSrc = up.material.blendDst = T.OneFactor; up.material.transparent = true
  const strokes = new T.DataTexture(new Float32Array(512), 128, 1, T.RGBAFormat, T.FloatType), stamp = quad(press, { ...eye, tDiffuse: { value: null }, rays: { value: strokes }, hit: { value: new T.Vector3() }, page: { value: new T.Color() }, ink: { value: new T.Color() }, hot: { value: new T.Color() }, ring: { value: new T.Vector4(0, 0, 1, 1) }, centre: { value: new T.Vector2(.5, .5) }, way: { value: new T.Vector2(1, 0) }, relic: { value: null }, self: { value: new T.Vector3() }, folk: { value: Array.from({ length: FOLK }, () => new T.Vector4()) },
    ...Object.fromEntries(['amount', 'lines', 'zoom', 'night', 'slash', 'seed', 'boil', 'ground', 'out_', 'shear', 'sink', 'metre', 'look', 'crowd', 'reach_', 'blaze', 'tall'].map(k => [k, { value: k === 'zoom' ? 1 : 0 }])) })
  strokes.needsUpdate = true
  // Find the blow on the glass: its centre, which way it runs and how big a metre is there.
  const ahead = new T.Vector3(); function aim(punch) {
    const u = stamp.material.uniforms, tone = inks[punch.kind], [x, y, z] = punch.at, d = punch.dir; spot.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const far = Math.max(1.2, -spot.z), behind = spot.z > -.1
    spot.set(x, y, z).project(camera); if (behind) spot.set(0, 0, 0); u.centre.value.set(T.MathUtils.clamp(spot.x * .5 + .5, .08, .92), T.MathUtils.clamp(spot.y * .5 + .5, .08, .92))
    ahead.set(d[0], d[1], d[2]).normalize().multiplyScalar(.3); ahead.set(ahead.x + x, ahead.y + y, ahead.z + z).project(camera); let wx = (ahead.x - spot.x) * camera.aspect, wy = ahead.y - spot.y; const long = Math.hypot(wx, wy)
    // A blow straight into the picture has no direction there: lean it instead.
    if (behind || !(long > .02)) { wx = punch.seed % 2 ? .88 : -.88; wy = .47 } u.way.value.set(wx, wy).normalize()
    u.hit.value.set(x, y, z); u.page.value.fromArray(tone.page); u.ink.value.fromArray(tone.ink); u.hot.value.fromArray(tone.hot); u.night.value = tone.night
    const ground = punch.shock.flat < .9; u.ground.value = ground ? 1 : 0; u.ring.value.set(punch.shock.radius * camera.projectionMatrix.elements[5] / (2 * far), punch.shock.strength, 0, punch.shock.flat); u.look.value = looks[punch.kind]; u.out_.value = punch.out; u.metre.value = camera.projectionMatrix.elements[5] / (2 * far)
    u.shear.value = punch.amount && punch.slash && punch.size !== 'medium' ? punch.shear : 0; u.sink.value = punch.sink; u.reach_.value = far * .5
    for (const k of ['amount', 'lines', 'zoom', 'slash', 'seed', 'boil']) u[k].value = punch[k]; if (strokes.image.data !== punch.rays) strokes.image.data = punch.rays; strokes.needsUpdate = true
  }
  // Who is cut out of the picture: the suit, then the nearest to the blow.
  function cast_(punch, bodies) {
    const u = stamp.material.uniforms, [x, , z] = punch.at, you = bodies.find(b => b.id === 'you'), near = bodies.filter(b => b !== you).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)), list = [...(you ? [you] : []), ...near].slice(0, FOLK)
    list.forEach((b, i) => u.folk.value[i].set(b.x, b.z, b === you ? b.room ?? 1.7 : b.r + .55, (b.h ?? 2.5) * (b === you ? 1.5 : 1.35))); u.crowd.value = list.length
    // Where the suit is on the glass, and how tall it stands there.
    u.blaze.value = you && lens.relic ? punch.blaze ?? 0 : 0; if (you) { spot.set(you.x, 1.15, you.z); const far = Math.max(1, -spot.clone().applyMatrix4(camera.matrixWorldInverse).z); u.tall.value = 2.4 * camera.projectionMatrix.elements[5] / (2 * far); spot.project(camera); u.self.value.set(spot.x * .5 + .5, spot.y * .5 + .5, 0); }
  }
  const paint = (pass, to) => { renderer.setRenderTarget(to); pass.render(renderer) }, straight = new T.Matrix4(), seenFrom = new T.Matrix4(), from = new T.Vector3(), facing = new T.Quaternion(); let turnOf = 0, tick = 0, held = 0
  // Lay every body's last step on the plan. Only the cells touched are cleared.
  function trace(bodies) {
    for (const i of drawn) chart[i] = chart[i + 1] = 0; const mark = drawn.length; drawn = []; const [mx, mz] = [camera.position.x, camera.position.z], cell = span / plots; blend.material.uniforms.field.value.set(mx, mz, span, 0)
    for (const b of bodies) { const o = was.get(b.id), dx = o ? b.x - o.x : 0, dz = o ? b.z - o.z : 0; was.set(b.id, { x: b.x, z: b.z, tick }); if (!o || o.tick !== tick - 1 || Math.abs(dx) + Math.abs(dz) < 1e-5 || Math.hypot(dx, dz) > 1.5) continue
      const r = b.r + .35, cx = (b.x - mx) / cell + plots / 2, cz = (b.z - mz) / cell + plots / 2, n = Math.ceil(r / cell); for (let z = Math.max(0, Math.floor(cz - n)); z <= Math.min(plots - 1, cz + n); z++) for (let x = Math.max(0, Math.floor(cx - n)); x <= Math.min(plots - 1, cx + n); x++) if (Math.hypot(x + .5 - cx, z + .5 - cz) * cell < r) { const i = (z * plots + x) * 2; chart[i] = dx; chart[i + 1] = dz; drawn.push(i) } }
    if (mark || drawn.length) driftMap.needsUpdate = true
  }
  const bare = new T.Color()
  // The bones of the struck, apart from the scene. Drawn from the moment a great
  // blow lands, so the first drawing never waits for them.
  const relics = make({ depthBuffer: true, samples: 4 }); stamp.material.uniforms.relic.value = relics.texture
  function unearth() { if (!lens.relic) return; const was = renderer.getClearColor(bare).clone(), alpha = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(relics); renderer.clear(); renderer.render(lens.relic, camera); renderer.setClearColor(was, alpha) }
  // you: whoever the picture is of. Smoke between them and the camera is kept thin.
  function fume(veil, you) {
    const on = !!lens.soft?.children.some(o => o.visible); eye.smoky.value = on ? 1 : 0; if (!on) return
    glass.depth.value = target.depthTexture; glass.page.value.set(fumes.width, fumes.height); glass.reachOf.value.set(camera.near, camera.far); glass.hero.value = you ? Math.max(0, -spot.set(you.x, 1.2, you.z).applyMatrix4(camera.matrixWorldInverse).z) : 0; if (veil) { glass.sunIn.value.copy(veil.dir).transformDirection(camera.matrixWorldInverse); glass.sunHue.value.copy(veil.sun) }
    const was = renderer.getClearColor(bare).clone(), alpha = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(fumes); renderer.clear(); renderer.render(lens.soft, camera); renderer.setClearColor(was, alpha)
  }
  let frame = { calls: 0, triangles: 0 }, glazed, steamed = null; renderer.info.autoReset = false
  const lens = {
    get frame() { return frame },
    // Build the shaders of these things for the target they will be drawn to, side
    // by side and off this thread.
    compile(list) { renderer.setRenderTarget(target); try { return renderer.compileAsync({ traverse: f => list.forEach(f), traverseVisible() { } }, camera, scene) } finally { renderer.setRenderTarget(null) } },
    // The same for the glass's own passes, once. They are drawn on a card without
    // normals: with them, three would build each shader twice. The smoke comes and
    // goes with the class, so it is built again whenever it is a new one.
    glaze: () => Promise.all([glazed ??= (() => {
      const card = new T.PlaneGeometry(2, 2).deleteAttribute('normal'), cards = new T.Scene(); for (const q of [first, hazy, second, blend, down, up, film, stamp, last]) cards.add(new T.Mesh(card, q.material)); renderer.setRenderTarget(print[0])
      // Then draw once with the ink, so the first great blow finds it ready.
      try { return renderer.compileAsync(cards, camera).then(() => { stamp.material.uniforms.tDiffuse.value = print[1].texture; stamp.material.uniforms.amount.value = 1; paint(stamp, print[0]); renderer.setRenderTarget(null) }) } finally { renderer.setRenderTarget(null) }
    })(), lens.soft === steamed ? null : (() => {
      const soft = steamed = lens.soft; renderer.setRenderTarget(fumes)
      try { return renderer.compileAsync(soft, camera).then(() => { if (soft !== lens.soft) return; const m = soft.children[0], was = m.visible; m.visible = true; fume(null, null); m.visible = was; renderer.setRenderTarget(null) }) } finally { renderer.setRenderTarget(null) }
    })()]),
    // The scene alone, for nobody to see: a shader costs most the first time it is drawn with.
    rehearse() { unearth(); renderer.setRenderTarget(target); try { renderer.render(scene, camera) } finally { renderer.setRenderTarget(null) } },
    // The scene is drawn at one ratio and rebuilt from several frames at another.
    resize(w, h, ratio, inner = ratio) {
      const x = Math.max(1, Math.round(w * inner)), y = Math.max(1, Math.round(h * inner)), X = Math.max(1, Math.round(w * ratio)), Y = Math.max(1, Math.round(h * ratio)); for (const t of [target, settled]) t.setSize(x, y); for (const t of [hints, fumes]) t.setSize(Math.ceil(x / 2), Math.ceil(y / 2)); air.setSize(Math.ceil(x / 4), Math.ceil(y / 4)); for (const t of [...history, ...print, relics]) t.setSize(X, Y); glows.forEach((t, i) => t.setSize(Math.max(1, X >> i + 1), Math.max(1, Y >> i + 1)))
      eye.size.value.set(x, y); blend.material.uniforms.wide.value.set(X, Y); held = 0; lens.held = false; lens.sharper = x / X
    },
    sharper: 1,
    // A scene of smoke, drawn after everything solid. It hides itself when there is none.
    soft: null,
    // A scene of bones, laid into the greatest impact frames (relic.js).
    relic: null,
    // punch is an impact frame from impact.js, or null. bodies: { id, x, z, r } of all that walks.
    render(strength, veil, hurt = 0, punch = null, { bodies = [], keyDir = null, clock = 0, cast = null, pale = 0, fallen = [] } = {}) {
      tick++; const u = blend.material.uniforms, size = eye.size.value, cut = from.distanceToSquared(camera.position) > 4 || facing.angleTo(camera.quaternion) > .6; if (cut) held = 0; from.copy(camera.position); facing.copy(camera.quaternion)
      const lens_ = camera.projectionMatrix, e = lens_.elements; straight.multiplyMatrices(lens_, camera.matrixWorldInverse); u.steady.value.copy(lens_)
      const [jx, jy] = held ? spots[tick % 16] : [0, 0]; e[8] -= jx * 2 / size.x; e[9] -= jy * 2 / size.y; camera.projectionMatrixInverse.copy(lens_).invert(); u.shake.value.set(jx, jy)
      renderer.info.reset(); renderer.setRenderTarget(target); renderer.render(scene, camera); frame = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
      eye.unproject.value.copy(camera.projectionMatrixInverse); eye.project.value.copy(lens_); eye.veil.value = veil ? veil.density : 0; eye.veilRange.value = veil?.range ?? 140; eye.burst.value.z = 0; eye.eye.value.copy(camera.position); eye.turn.value.setFromMatrix4(camera.matrixWorld); eye.tick.value = tick % 64; eye.clock.value = clock
      if (keyDir) eye.keyDir.value.copy(keyDir).transformDirection(camera.matrixWorldInverse)
      if (veil) {
        eye.fog.value.copy(veil.fog); eye.sun.value.copy(veil.sun); eye.dir.value.copy(veil.dir)
        const ahead = -spot.copy(veil.dir).transformDirection(camera.matrixWorldInverse).z; spot.copy(veil.dir).multiplyScalar(100).add(camera.position).project(camera); eye.burst.value.set(spot.x * .5 + .5, spot.y * .5 + .5, T.MathUtils.smoothstep(ahead, .15, .6)); film.material.uniforms.air.value.copy(veil.fog)
      } else film.material.uniforms.air.value.setRGB(0, 0, 0)
      paint(first, hints); if (veil) paint(hazy, air); else { renderer.setRenderTarget(air); renderer.clear() } fume(veil, bodies.find(b => b.id === 'you')); paint(second, settled)
      trace(bodies); u.keep.value = held; u.past.value = history[turnOf].texture; u.wasSeen.value.copy(seenFrom); u.toWorld.value.copy(camera.matrixWorld); turnOf ^= 1; paint(blend, history[turnOf]); held = 1; seenFrom.copy(straight)
      const clear = renderer.autoClear; renderer.autoClear = false; let source = history[turnOf]; glows.forEach((t, i) => { const d = down.material.uniforms; d.from.value = source.texture; d.px.value.set(.5 / source.width, .5 / source.height); d.cut.value = i ? 0 : 1.1; paint(down, t); source = t }); for (let i = glows.length - 1; i > 0; i--) { up.material.uniforms.from.value = glows[i].texture; up.material.uniforms.px.value.set(.5 / glows[i].width, .5 / glows[i].height); paint(up, glows[i - 1]) } renderer.autoClear = clear
      const f = film.material.uniforms; f.from.value = history[turnOf].texture; f.glow.value = strength * .28; f.exposure.value = renderer.toneMappingExposure; f.crisp.value = lens.sharper < .95 ? .85 : .35; paint(film, print[0]); let done = print[0]
      if (punch) { aim(punch); cast_(punch, [...bodies, ...fallen]); if (punch.blaze) unearth(); stamp.material.uniforms.tDiffuse.value = done.texture; paint(stamp, print[1]); done = print[1] }
      last.material.uniforms.tDiffuse.value = done.texture; if (cast) last.material.uniforms.tinge.value.fromArray(cast); last.material.uniforms.pale.value = pale; last.material.uniforms.clock.value = performance.now() / 1000; last.material.uniforms.hurt.value = hurt * (1 - (punch?.amount ?? 0)); paint(last, null)
      camera.updateProjectionMatrix(); lens.held = !!punch
    },
    // The same picture again while the fight stands still: only the drawing over it
    // is made anew, so nothing in it shimmers and the frame costs almost nothing.
    held: false,
    hold(punch) {
      aim(punch); stamp.material.uniforms.tDiffuse.value = print[0].texture; paint(stamp, print[1]); const u = last.material.uniforms; u.tDiffuse.value = print[1].texture; u.clock.value = performance.now() / 1000; paint(last, null)
    }
  }
  return lens
}
